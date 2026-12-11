"""Verify the Italian static election datasets before publication."""

import argparse
from collections import Counter
from datetime import datetime, timezone
import gzip
import json
import math
from pathlib import Path
import re
import zlib

from pipeline.build_municipal_projection import (
    DATA, GROUPS, MODEL_VERSION, UNATTRIBUTED_GROUPS, national_targets,
)
from pipeline.data_quality import (
    QualityReport, canonical_label, iso_date, percent, positive_integer, valid_total,
)
from pipeline.poll_identity import option_key, pollster_key
from pipeline.poll_provenance import verify_poll_provenance

BALLOT_TOLERANCE = 0.21
PROJECTED_TOLERANCE = 0.00051
MOTION_WARNING_PP = 5


def verify_polls(report, snapshots, party_ids):
    seen = {}
    hashes = {}
    fingerprints = {}
    by_wave = {}
    current = snapshots[0]
    for snapshot in snapshots:
        if not report.require(
            snapshot["schemaVersion"] == 1 and snapshot["country"] == "IT"
            and snapshot["population"] == "national-adults"
            and snapshot["base"] == "expressed-vote-intentions"
            and snapshot["sourceUrl"] == "https://www.sondaggipoliticoelettorali.it/"
            and bool(snapshot["polls"]),
            "snapshot-contract", "national polls", "Unexpected or empty Italian polling snapshot",
        ):
            continue
        retrieved = iso_date(snapshot["retrievedOn"])
        report.require(retrieved <= report.as_of, "future-retrieval", "national polls", str(retrieved))
        local_ids = set()
        for poll in snapshot["polls"]:
            doc = poll["documentId"]
            location = f"deposit {doc}"
            policy = poll.get("averagePolicy", "eligible")
            report.require(
                policy in {"eligible", "requires-review", "excluded"}
                and (snapshot is not current or policy == "eligible"),
                "average-policy", location, "Archive-only deposits cannot enter the current polling snapshot",
            )
            report.require(
                positive_integer(doc) and doc not in local_ids,
                "deposit-id", location, "Invalid or repeated archive deposit ID",
            )
            local_ids.add(doc)
            if doc in seen:
                report.require(seen[doc] == poll, "deposit-conflict", location, "Snapshots disagree on the same deposit")
                continue
            seen[doc] = poll
            digest = poll["pdfSha256"]
            report.require(
                bool(re.fullmatch(r"[a-f0-9]{64}", digest)) and digest not in hashes,
                "pdf-identity", location, f"Invalid checksum or same PDF as deposit {hashes.get(digest)}",
            )
            hashes[digest] = doc
            start, end, published = (iso_date(poll[key]) for key in ("fieldworkStart", "fieldworkEnd", "publishedAt"))
            report.require(start <= end <= published <= retrieved, "poll-dates", location, "Fieldwork, publication and retrieval are out of order")
            for key in ("title", "pollster", "commissioner", "mode"):
                report.require(bool(poll[key].strip()), "poll-metadata", location, f"Missing {key}")
            report.require(positive_integer(poll["sampleSize"]), "poll-sample", location, "Missing or invalid declared survey sample")
            non_expressed = poll["nonExpressedShare"]
            if non_expressed is None:
                report.warn("missing-non-expressed", location, "No reported share without an expressed vote")
            else:
                report.require(percent(non_expressed), "non-expressed-range", location, "Share without expressed vote lies outside 0–100")
            kind = poll["questionType"]
            report.require(
                kind in {"party-vote", "party-vote-in-coalition-scenario"},
                "question-type", location, "Unsupported party-vote question",
            )
            rows = poll["results"]
            report.require(valid_total([row["share"] for row in rows], BALLOT_TOLERANCE), "party-ballot-total", location, "Invalid share or party ballot does not sum to 100 within rounding tolerance")
            keys = [option_key(row, poll["fieldworkEnd"]) for row in rows]
            mapped = {row["partyId"] for row in rows if "partyId" in row}
            report.require(
                all(keys) and len(set(keys)) == len(keys) and mapped <= party_ids
                and all(row["label"].strip() for row in rows),
                "party-mapping", location, "Unrecognized party ID, empty label or repeated ballot option",
            )
            house = pollster_key(poll["pollster"])
            wave = (house, canonical_label(poll["commissioner"]), start, end, poll["sampleSize"], kind)
            fingerprint = (wave, tuple(sorted(zip(keys, (row["share"] for row in rows), strict=True))))
            if fingerprint in fingerprints:
                report.require(False, "duplicate-wave", location, f"Equivalent ballot deposited as {fingerprints[fingerprint]}")
            elif wave in by_wave:
                report.warn("possible-revision", location, f"Same wave metadata as deposit {by_wave[wave]}; review the differing ballot")
            fingerprints[fingerprint] = doc
            by_wave[wave] = doc
            if coalition := poll.get("coalitionBallot"):
                options = coalition["results"]
                ids = {option["id"] for option in options}
                report.require(
                    len(ids - {"other"}) >= 2 and len(ids) == len(options)
                    and all(option["label"].strip() and re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", option["id"]) for option in options)
                    and coalition["publicationUrl"].startswith("https://")
                    and valid_total([option["share"] for option in options], BALLOT_TOLERANCE),
                    "coalition-ballot", location, "Invalid or incomplete independently measured coalition ballot",
                )

    report.counts["Current deposits"] = len(current["polls"])
    report.counts["Unique deposits across snapshots"] = len(seen)
    if current["polls"]:
        latest = max(iso_date(poll["publishedAt"]) for poll in current["polls"])
        report.counts["Latest acquired publication"] = latest.isoformat()
        if (report.as_of - latest).days >= 7:
            report.warn("stale-national-polls", "national polls", f"Latest acquired publication: {latest}")
        source_dates = {}
        for poll in current["polls"]:
            name, published = poll["pollster"], iso_date(poll["publishedAt"])
            source_dates[name] = max(published, source_dates.get(name, published))
        for name, published in sorted(source_dates.items()):
            if (report.as_of - published).days >= 21:
                report.warn("stale-pollster", "national polls", f"{name}: latest acquired publication {published}")
    prior = {}
    for poll in sorted(seen.values(), key=lambda p: (p["fieldworkEnd"], p["publishedAt"], p["documentId"])):
        series = (poll["pollster"], poll["commissioner"], poll["questionType"])
        values = {row["partyId"]: row["share"] for row in poll["results"] if "partyId" in row}
        if series in prior:
            earlier, old = prior[series]
            if (iso_date(poll["fieldworkEnd"]) - iso_date(earlier["fieldworkEnd"])).days <= 21:
                for party in sorted(values.keys() & old.keys()):
                    if not percent(values[party]) or not percent(old[party]):
                        continue
                    delta = values[party] - old[party]
                    if abs(delta) >= MOTION_WARNING_PP:
                        report.warn("large-change", f"deposit {poll['documentId']}", f"{party}: {delta:+.2f} pp since deposit {earlier['documentId']}")
        prior[series] = (poll, values)


def verify_projection(report, summary, municipalities, historical, boundaries, national):
    report.require(
        summary["schemaVersion"] == historical["schemaVersion"] == 1 and historical["country"] == "IT"
        and tuple(summary["groups"]) == GROUPS and valid_total(summary["targets"], PROJECTED_TOLERANCE)
        and len(summary["targets"]) == len(GROUPS),
        "projection-contract", "projection", "Unexpected group registry or inconsistent national targets",
    )
    report.require(
        summary["baselineDate"] == historical["electionDate"]
        and summary["ballotsSha256"] == historical["sourceSha256"]
        and summary["geographySha256"] == historical["istatArchiveSha256"] == boundaries["inputSha256"]
        and historical["boundariesAsOf"] == boundaries["asOf"],
        "projection-provenance", "projection", "Historical votes, boundaries and projection version do not match",
    )
    as_of = iso_date(summary["asOf"])
    max_publication = max(iso_date(poll["publishedAt"]) for poll in national["polls"])
    known = {poll["documentId"] for poll in national["polls"] if iso_date(poll["publishedAt"]) <= as_of}
    report.require(
        as_of <= max_publication and bool(summary["polls"]) and len(set(summary["polls"])) == len(summary["polls"])
        and set(summary["polls"]) <= known,
        "projection-polls", "projection", "Projection points to missing, future or repeated deposits",
    )
    comparable = national_targets(national)
    if comparable is None:
        report.warn("retained-projection", "projection", f"No comparable current ballot; retaining {as_of}")
        comparable = national_targets({"polls": [poll for poll in national["polls"] if poll["documentId"] in known]}) if known else None
    expected = None
    if comparable is not None:
        day, deposits, targets = comparable
        expected = (day, deposits, [round(100 * float(value), 4) for value in targets])
    report.require(
        expected == (summary["asOf"], summary["polls"], summary["targets"]),
        "projection-targets", "projection", "Projection targets or ballot IDs do not reproduce the national input",
    )

    unavailable = set(summary.get("unattributedGroups", []))
    has_residual = "modelVersion" in summary
    if has_residual:
        report.require(
            summary["modelVersion"] == MODEL_VERSION
            and unavailable == set(UNATTRIBUTED_GROUPS)
            and all(municipalities.get(key) == summary[key] for key in
                    ("modelVersion", "unattributedGroups", "groups", "targets", "polls",
                     "asOf", "ballotsSha256", "geographySha256")),
            "projection-model", "projection", "Projection files disagree on model or inputs",
        )
    available_indexes = [index for index, group in enumerate(GROUPS) if group not in unavailable]
    missing_indexes = [index for index, group in enumerate(GROUPS) if group in unavailable]

    def check_result(item, location):
        shares = item["shares"]
        if len(shares) != len(GROUPS):
            return report.require(False, "territorial-total", location, "Wrong number of list shares")
        defined = [shares[index] for index in available_indexes]
        residual = item.get("unattributedShare", 0)
        valid = report.require(
            all(shares[index] is None for index in missing_indexes)
            and valid_total([*defined, residual], PROJECTED_TOLERANCE),
            "territorial-total", location, "Missing, invalid or inconsistent projected shares",
        )
        if not valid:
            return False
        lead = max(defined)
        clear = not has_residual or (lead > residual and defined.count(lead) == 1)
        correct = (item["id"] in GROUPS and item["share"] == lead
                   and shares[GROUPS.index(item["id"])] == lead) if clear else (
                       item["id"] is None and item["share"] is None)
        return report.require(
            correct,
            "territorial-leader", location, "Leading group or share differs from the projection",
        )

    region_ids = {row["id"] for row in boundaries["regions"]}
    province_regions = {row["id"]: row["regionId"] for row in boundaries["provinces"]}
    areas = municipalities["municipalities"]
    report.require(
        len(areas) == len({row["id"] for row in areas}) == summary["municipalityCount"]
        and all(positive_integer(municipalities[key]) for key in ("height", "width")),
        "municipal-coverage", "municipalities", "Invalid canvas, repeated municipal IDs or count differs from the summary",
    )
    coverage = {"regions": Counter(), "provinces": Counter()}
    for row in areas:
        where = f"municipality {row['id']}"
        region, province = row["regionId"], row["provinceId"]
        report.require(
            positive_integer(row["id"]) and region in region_ids and province_regions.get(province) == region,
            "istat-mapping", where, "Invalid regional or provincial parent",
        )
        if "projected" in row:
            check_result(row["projected"], where)
            coverage["regions"][str(region)] += 1
            coverage["provinces"][str(province)] += 1
        else:
            report.require(region == 2, "missing-municipal-projection", where, "Projection missing outside Valle d'Aosta")
    total = sum(coverage["regions"].values())
    report.counts["Projected municipalities"] = total
    report.counts["Projection cut-off"] = as_of.isoformat()
    report.require(total == summary["projectedMunicipalityCount"], "projected-municipality-count", "projection", "Coverage differs from the summary")
    national_rollups = {}
    for level in ("regions", "provinces"):
        results, baseline = summary[level], historical[level]
        complete = set(results) == set(baseline) == set(coverage[level]) and bool(results)
        if report.require(complete, "territorial-coverage", level, "Projection, history and municipalities cover different areas"):
            weights = {key: baseline[key]["totalListVotes"] for key in results}
            weights_valid = report.require(all(map(positive_integer, weights.values())), "territorial-weights", level, "Missing or invalid historical vote weights")
            checks = [check_result(row["projected"], f"{level} {key}") for key, row in results.items()]
            if weights_valid and all(checks):
                rolled = [
                    math.fsum(results[key]["projected"]["shares"][index] * weights[key] for key in results) / sum(weights.values())
                    for index in available_indexes
                ]
                targets = [summary["targets"][index] for index in available_indexes]
                if has_residual:
                    rolled.append(math.fsum(
                        results[key]["projected"]["unattributedShare"] * weights[key]
                        for key in results
                    ) / sum(weights.values()))
                    targets.append(sum(summary["targets"][index] for index in missing_indexes))
                national_rollups[level] = rolled
                error = max(abs(a - b) for a, b in zip(rolled, targets, strict=True))
                report.counts[f"{level.title()} maximum national discrepancy (pp)"] = round(error, 7)
                report.require(error <= 0.00011, "territorial-national-mismatch", level, "Historical-vote-weighted shares do not reproduce the national targets")


def audit(data, as_of, source_log=None, source_status="unchecked", previous=None):
    report = QualityReport(as_of)

    def load(name):
        return json.loads((data / f"{name}.json").read_bytes())

    def guarded(location, check):
        try:
            check()
        except (OSError, EOFError, KeyError, TypeError, ValueError, AttributeError, IndexError, zlib.error) as error:
            report.require(False, "dataset-structure", location, str(error))

    def polls():
        registry = load("party-register")["parties"]
        ids = {party["id"] for party in registry}
        details = load("party-details")["parties"]
        report.require(bool(ids) and len(ids) == len(registry) and set(details) <= ids, "party-register", "registry", "Duplicate IDs or orphan party metadata")
        current = load("national-polls")
        history = load("national-polls-history")
        verify_polls(report, [current, history], ids)
        if data == DATA or (data / "poll-rectifications.json").exists():
            verify_poll_provenance(report, load("poll-rectifications"), load("poll-source-metadata"), history, current)
        if previous is not None:
            previous_polls = json.loads(previous.read_bytes())["polls"]
            candidate = {poll["documentId"]: poll for poll in current["polls"]}
            changed = [poll["documentId"] for poll in previous_polls if candidate.get(poll["documentId"]) != poll]
            report.require(not changed, "published-deposit-loss", "national polls", f"Automatic refresh removed or changed existing deposits: {changed}")

    def geography():
        verify_projection(
            report, load("municipal-projection-summary"), load("municipal-projection"),
            load("camera-2022-territorial"), load("boundaries-2026"), load("national-polls"),
        )

    def compression():
        path = data / "municipal-projection.json"
        report.require(gzip.decompress(path.with_suffix(".json.gz").read_bytes()) == path.read_bytes(),
                       "compressed-projection", "projection", "Compressed and JSON assets differ")

    def territorial_polls():
        dataset = load("territorial-polls")
        registry = {party["id"] for party in load("party-register")["parties"]}
        boundaries = load("boundaries-2026")
        geography = {level: {row["id"] for row in boundaries[level]} for level in ("regions", "provinces")}
        report.require(dataset["schemaVersion"] == 1 and dataset["country"] == "IT" and dataset["contest"] == "general-election",
                       "territorial-poll-contract", "territorial polls", "Unexpected snapshot version, country or contest")
        for row in dataset["polls"]:
            location = f"territorial poll {row['pollster']} {row['territoryId']}"
            report.require(row["territoryId"] in geography[row["level"]] and row["leader"]["partyId"] in registry
                           and percent(row["leader"]["share"]) and positive_integer(row["sampleSize"])
                           and iso_date(row["fieldworkStart"]) <= iso_date(row["fieldworkEnd"]) <= as_of,
                           "territorial-poll", location, "Invalid area, party, sample, result or dates")
        report.counts["Territorial polls"] = len(dataset["polls"])

    guarded("national polling and party register", polls)
    guarded("geographic projection", geography)
    guarded("compressed projection", compression)
    guarded("territorial polls", territorial_polls)
    report.counts["Official archive check"] = source_status
    if source_status == "failure":
        report.warn("source-unavailable", "official archive", "Acquisition failed; the refresh job must withhold publication")
    if source_log:
        for line in source_log.read_text(encoding="utf-8", errors="replace").splitlines():
            if "needs review" in line or "Retrying with a new session" in line:
                report.warn("archive-review", "official archive", line)
            elif "scan limit" in line:
                report.warn("archive-coverage", "official archive", line)
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data-dir", type=Path, default=DATA)
    parser.add_argument("--as-of", type=iso_date, default=datetime.now(timezone.utc).date())
    parser.add_argument("--source-log", type=Path)
    parser.add_argument("--source-status", choices=["success", "failure", "unchecked"], default="unchecked")
    parser.add_argument("--previous", type=Path, help="Enforce append-only updates against the previous current snapshot")
    parser.add_argument("--output-dir", type=Path, required=True)
    args = parser.parse_args()
    report = audit(args.data_dir, args.as_of, args.source_log, args.source_status, args.previous)
    args.output_dir.mkdir(parents=True, exist_ok=True)
    (args.output_dir / "data-quality.json").write_text(report.to_json(), encoding="utf-8")
    (args.output_dir / "data-quality.md").write_text(report.to_markdown(), encoding="utf-8")
    print(report.to_markdown())
    raise SystemExit(0 if report.valid else 1)


if __name__ == "__main__":
    main()
