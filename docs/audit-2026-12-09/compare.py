"""Replay the audit on a frozen production capture and on the reviewed corrections."""

import argparse
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

from reproduce import ROOT, load

PUBLIC = ROOT / "public/data/v1/it"


def run_audit(data, html=None):
    command = [sys.executable, str(Path(__file__).with_name("reproduce.py")), str(data)]
    if html:
        command.extend(["--polls-html", str(html)])
    return json.loads(subprocess.check_output(command))


def compare(before_path, output, polls_html=None, after_polls_html=None):
    before = run_audit(before_path, polls_html)
    corrections = load(PUBLIC / "poll-rectifications.json")["corrections"]
    with tempfile.TemporaryDirectory() as work:
        after_path = Path(work)
        for file in before_path.glob("*.json*"):
            shutil.copyfile(file, after_path / file.name)
        for filename in ["national-polls.json", "national-polls-history.json"]:
            path = after_path / filename
            payload = load(path)
            by_id = {poll["documentId"]: poll for poll in payload["polls"]}
            for entry in corrections:
                poll = by_id.get(entry["documentId"])
                if poll and poll[entry["field"]] == entry["previousValue"]:
                    poll[entry["field"]] = entry["value"]
            path.write_text(json.dumps(payload), encoding="utf-8")
        for filename in ["party-details.json", "program-parliamentary-votes.json"]:
            shutil.copyfile(PUBLIC / filename, after_path / filename)
        after = run_audit(after_path, after_polls_html)
    output.mkdir(parents=True, exist_ok=True)
    for name, result in (("before", before), ("after", after)):
        (output / f"{name}.json").write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
    print(f"Audited {len(corrections)} source corrections")
    for key in ["asOf", "selected", "orientations", "municipalCoverage", "simplifiedSeats"]:
        print(key, before[key], "->", after[key])
    print("National shares unchanged:", before["national"] == after["national"])
    print("Confirmed historical corrections:", len(before["historicalFieldworkDateReplay"]["deltas"]),
          "->", len(after["historicalFieldworkDateReplay"]["deltas"]))
    print("Parliamentary events:", before["programs"]["voteCount"], "->", after["programs"]["voteCount"])
    print("Historical points:", len(before["historicalTimeline"]), "->", len(after["historicalTimeline"]))
    print("Largest projection difference (pp):", after["mapReplay"]["maxAbsDifference"])


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("before", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--polls-html", type=Path)
    parser.add_argument("--after-polls-html", type=Path)
    args = parser.parse_args()
    compare(args.before, args.output, args.polls_html, args.after_polls_html)
