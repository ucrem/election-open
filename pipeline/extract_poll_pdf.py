"""Extract national party-vote questions and explicit scenarios from reviewed PDFs."""

import argparse
from datetime import datetime
from hashlib import sha256
from io import BytesIO
import json
import re
import sys

from pypdf import PdfReader
from pypdf.errors import PdfReadError

from pipeline.fetch_polls import NON_EXPRESSED, PARTY_QUESTION, SWG_QUESTION, UNDECIDED_AND_ABSTENTION, normalize, party_id
from pipeline.poll_database import load_pdf


SECTION = re.compile(r"(Domanda|Risposta|Allegato Domanda):\s*(.*)", re.I)
PAGE_FOOTER = re.compile(r"Pagina\s+\d+\s+di(?:\s+\d+)?", re.I)
SCENARIO_HEADING = re.compile(r"(?:IPOTESI|SCENARIO)\s*(?:\d+|[IVX]+|[A-Z])\b", re.I)
NUMBER = r"\d{1,3}(?:[,.]\d{1,2})?"
ROW = re.compile(rf"(.+?)\s*:\s*({NUMBER})\s*%?$|(.+?)\s+({NUMBER})\s*%?$")
ATTACHMENT_ROW = re.compile(rf"\s+(\S.*?)\s{{2,}}({NUMBER}\s*%)$")
STANDALONE_PERCENT = re.compile(rf"({NUMBER})\s*%$")
MISSING_ROW = re.compile(r"(.+?)\s*(?::\s*%?|[—–]|%)$")
NON_PARTY_INDICATOR = re.compile(
    r"^(?:(?:affluenza(?:\s+(?:stimata|prevista))?|bianche\s*/\s*nulle)\s*:?\s*\d|"
    r"La voce «Altri» comprende i partiti al di sotto del\s+\d+(?:[,.]\d+)?\s*%\s*\.?$)", re.I
)
VOTE_BASE_NON_EXPRESSION = re.compile(
    rf"Base:\s*esprimono un['’]intenzione di voto\s*\(indecisi\s*[-–]\s*astenuti\s+({NUMBER})\s*%\)", re.I,
)
CHANGE_SUFFIX = re.compile(rf"\s+\([+-]{NUMBER}\s*%?\)$")
DATE = r"(\d{1,2}[-/]\d{1,2}[-/]\d{4})"
MODE = r"\b(CATI|CAMI|CAWI|CAPI)\b"
REQUIRED_PARTIES = {"it-ir-04", "it-ir-29", "it-ir-63", "it-ir-20"}
NATIONAL_AREAS = {
    "NAZIONALE", "NAZIONALETOTALEITALIA", "ITALIA", "TOTALEITALIA",
    "TUTTOILTERRITORIOITALIANO", "TUTTOILTERRITORIONAZIONALEITALIANO",
    "INTEROTERRITORIONAZIONALE", "RAPPRESENTARELAPOPOLAZIONEITALIANAMAGGIORENNE",
}
PARTY_ALIASES = {
    "LEGAMATTEOSALVINI": "it-ir-41",
    "NOIMODERATIMAURIZIOLUPI": "it-ir-56",
    "EUROPARICCARDOMAGI": "it-ir-47",
    "PIUEUROPA": "it-ir-47",
    "PARTITOLIBERALDEMOCRATICO": "it-ir-74",
}


def incomplete(note, question="Intenzioni di voto per le politiche nazionali", page=None, rows=()):
    return {
        "status": "incomplete",
        "sourcePage": page,
        "question": question,
        "note": note,
        "results": list(rows),
    }


def restricted_ballot(key):
    return any(fragment in key for fragment in (
        "PRIMARIE", "REGIONAL", "COMUNAL", "EUROPEE", "COALIZION", "SIMULAZION", "DIFFERENZIALE",
        "REGIONEPERREGIONE", "RISULTATITRAGLIINTERVISTATI", "RISULTATIAGGREGATI",
    ))


def is_party_question(question):
    key = normalize(question)
    if restricted_ballot(key):
        return False
    return key in PARTY_QUESTION | {
        "INTENZIONIDIVOTOAIPARTITI", "INTENZIONIDIVOTOHAIPARTITI",
        "INTENZIONIDIVOTOPERLISTA", "INTENZIONIDIVOTOALLEPOLITICHE",
        "QUALISONOLEINTENZIONIDIVOTO",
    } or (
        any(target in key for target in (
            "ELEZIONIPOLITICHE", "ELEZIONINAZIONALI", "CAMERADEIDEPUTATI", "PARLAMENTOITALIANO", "SESITORNASSEAVOTAREABREVE",
        ))
        and any(option in key for option in ("QUALEPARTITO", "QUALELISTA", "QUALETRAQUESTELISTEOPARTITI", "QUALEDEISEGUENTIPARTITI"))
        and "VOT" in key
    )


def lines_with_pages(pages):
    for number, page in enumerate(pages, 1):
        for line in page.splitlines():
            clean = line.strip()
            if clean and not PAGE_FOOTER.fullmatch(clean):
                yield number, line.rstrip()


def questions(lines):
    question, answer, attachment = [], [], []
    section = None
    for page, line in lines:
        heading = SECTION.fullmatch(line.strip())
        if heading:
            name, line = heading.groups()
            if name.lower() == "domanda":
                if question:
                    yield question, answer, attachment
                question, answer, attachment = [], [], []
            section = {"domanda": question, "risposta": answer, "allegato domanda": attachment}[name.lower()]
        if section is not None and line:
            section.append((page, line if section is attachment else line.strip()))
    if question:
        yield question, answer, attachment


def questionnaire(pages):
    lines = list(lines_with_pages(pages))
    heading_index = next(
        (i for i, (_, text) in enumerate(lines) if text.strip().lower().startswith("domanda:")),
        len(lines),
    )
    return "\n".join(text.strip() for _, text in lines[:heading_index]), list(questions(lines))


def vote_questions(institute, sections):
    standard, scenarios = [], []
    preceding = ""
    for question, answer, attachment in sections:
        name = " ".join(text for _, text in question)
        key = normalize(name)
        preceding_question, preceding = preceding, key
        tables = [table for table in (answer, attachment) if table]
        if any(normalize(table[0][1]).startswith("AREAPOLITICAINTENZIONIDIVOTO") for table in tables):
            continue
        if institute in {"SWG", "SWGSPA"} and key.startswith(SWG_QUESTION):
            standard.append((name, answer, attachment))
            continue
        explicit_choice = any(term in key for term in ("QUALEPARTITO", "QUALELISTA", "PERQUALEVOT"))
        inherited_ballot = explicit_choice and not restricted_ballot(key) and (
            "PARLAMENTOITALIANO" in preceding_question or "ELEZIONIPOLITICHE" in preceding_question
        )
        ballot_title = key.startswith(("INTENZIONIDIVOTO", "IINTENZIONIDIVOTO"))
        scenario = (
            SCENARIO_HEADING.search(name)
            or any(term in key for term in ("CANDIDATOPREMIER", "CANDIDATAPREMIER", "SIPRESENTASSERO"))
            or any(SCENARIO_HEADING.match(text) for table in tables for _, text in table)
        )
        if scenario and (ballot_title or explicit_choice):
            scenarios.append((name, answer, attachment))
        elif is_party_question(name) or inherited_ballot:
            standard.append((name, answer, attachment))
    return standard, scenarios


def classify_pages(pages):
    header, sections = questionnaire(pages)
    if normalize(field(header, "Estensione territoriale")) not in NATIONAL_AREAS:
        return "unclassified"
    standard, scenarios = vote_questions(normalize(field(header, "Realizzatore")), sections)
    if len(standard) == 1:
        return "standard"
    if not standard and scenarios:
        return "scenarios"
    return "unclassified"


def scenario_table(title, rows):
    results, subtotals = [], []
    non_expressed = None
    for _, text in rows:
        match = ROW.fullmatch(text)
        if not match:
            return None
        before, explicit, plain, spaced = match.groups()
        label = (before or plain).strip().rstrip('"')
        share = float((explicit or spaced).replace(",", "."))
        if not 0 <= share <= 100:
            return None
        key = normalize(label)
        if key.startswith("TOTALE"):
            subtotals.append({"label": label, "share": share})
        elif key in NON_EXPRESSED:
            if non_expressed is not None:
                return None
            non_expressed = {"label": label, "share": share}
        else:
            results.append({"label": label, "share": share})
    if not results or not subtotals:
        return None
    return {
        "title": title, "sourcePage": rows[0][0], "results": results, "subtotals": subtotals,
        **({"nonExpressed": non_expressed} if non_expressed else {}),
    }


def poll_scenarios(institute, sections):
    scenarios = []
    if institute == "SOCIALCOMITALIA":
        for question, answer, _ in sections:
            heading = " ".join(text for _, text in question)
            match = re.fullmatch(r"I?INTENZIONI DI VOTO (Ipotesi [12]: .+)", heading, re.I)
            if match:
                scenarios.append(scenario_table(match[1], answer))
        question = "Intenzioni di voto per lista nelle due ipotesi di candidato premier"
        note = "Le due tabelle provengono dalla stessa rilevazione. I subtotali di coalizione sono riportati separatamente."
    elif institute == "EMGSRL":
        for index, (question_lines, answer, _) in enumerate(sections):
            key = normalize(" ".join(text for _, text in question_lines))
            if not index or not key.startswith("EPERQUALEPARTITOVOTEREBBE"):
                continue
            preceding = " ".join(text for _, text in sections[index - 1][0])
            if "PARLAMENTOITALIANO" not in normalize(preceding):
                continue
            markers = [i for i, (_, text) in enumerate(answer) if re.fullmatch(r"SCENARIO [12]", text, re.I)]
            if len(markers) != 2 or markers[0] != 0:
                return None
            rows = answer
            end = next((i for i, (_, text) in enumerate(rows) if text.lower() == "conclusioni:"), len(rows))
            first = scenario_table("Scenario 1 · Centrodestra senza PLD", rows[1:markers[1]])
            second = scenario_table("Scenario 2 · Centrodestra con PLD", rows[markers[1] + 1:end])
            if not first or not second:
                return None
            if not any("CDXSENZAPLD" in normalize(row["label"]) for row in first["subtotals"]):
                return None
            if not any("CDXCONPLD" in normalize(row["label"]) for row in second["subtotals"]):
                return None
            scenarios = [first, second]
            break
        question = "Intenzioni di voto per lista tra chi dichiara che andrebbe a votare"
        note = (
            "Ogni scenario mostra le quote riportate sotto la sua intestazione. "
            "Nel secondo scenario il PDF non ripete le quote dei partiti del centrodestra riportate nel primo."
        )
    else:
        return None

    if len(scenarios) != 2 or not all(scenarios) or scenarios[0]["title"] == scenarios[1]["title"]:
        return None
    return {
        "status": "scenarios", "sourcePage": scenarios[0]["sourcePage"],
        "question": question, "note": note, "scenarios": scenarios,
    }


def map_party(label):
    # Keep a joint list unmapped unless the archive mapping identifies it.
    bare_label = re.sub(r"\s*\([^)]*\)\s*$", "", label)
    key = normalize(bare_label)
    if key == "PD" and "PARTITODEMOCRATICO" in normalize(label):
        return "it-ir-29"
    if key == "AZIONESPAZIOPOLITICO":
        return None
    return PARTY_ALIASES.get(key, party_id(bare_label))


def attachment_vote_rows(lines):
    """Rejoin wrapped labels in attachments whose percentages are aligned on the right."""
    if not any(normalize(text) == "SUVOTIVALIDI" for _, text in lines):
        yield from lines
        return

    pending = None
    for page, text in lines:
        match = ATTACHMENT_ROW.fullmatch(text)
        if (
            pending and pending[0] == page and text.startswith(" ") and not match
            and "%" not in text and re.fullmatch(r"[\w\s'’/.,!–-]+", text.strip())
        ):
            pending[1] += " " + text.strip()
            continue
        if pending:
            row_page, label, share = pending
            yield row_page, f"{label} {share}"
            pending = None
        if match:
            pending = [page, match[1], match[2]]
        else:
            yield page, text
    if pending:
        row_page, label, share = pending
        yield row_page, f"{label} {share}"


def read_rows(lines, *, attachment=False):
    rows = []
    unmatched = False
    undecided = []
    undecided_base = None
    conditional_base = False
    totals = []
    last_row = None
    for page, text in (attachment_vote_rows(lines) if attachment else lines):
        text = text.strip()
        if re.fullmatch(r"[-─]{3,}", text):
            continue
        text = re.sub(r"^[-–]\s+", "", text)
        key = normalize(text)
        if key == "CONCLUSIONI" or key.startswith("AREAPOLITICAINTENZIONIDIVOTO"):
            break
        if base := VOTE_BASE_NON_EXPRESSION.fullmatch(text):
            undecided.append((float(base[1].replace(",", ".")), "INDECISIEASTENUTI"))
            continue
        if NON_PARTY_INDICATOR.match(text):
            continue
        if key.startswith("STIMASUTOTALE") or "ELETTRICIELETTORI" in key:
            conditional_base = False
            continue
        if "ANDREBBEAVOTARE" in key or "ANDREBBEROAVOTARE" in key:
            conditional_base = True
            if not any(stem in key for stem in ("INDECIS", "ASTENSION")):
                continue
        match = ROW.fullmatch(CHANGE_SUFFIX.sub("", text))
        if not match:
            standalone = STANDALONE_PERCENT.fullmatch(text)
            if attachment and rows and standalone:
                totals.append(float(standalone[1].replace(",", ".")))
                continue
            missing = MISSING_ROW.fullmatch(text)
            if missing and (rows or map_party(missing[1])):
                rows.append((page, {"label": missing[1].rstrip(" :"), "share": None}))
                unmatched = True
            elif last_row and last_row["label"].count("(") > last_row["label"].count(")") and ")" in text:
                last_row["label"] += f" {text}"
            elif rows and not (attachment and key in {"LLE", "TOTALE", "VALIDE"}):
                unmatched = True
            continue
        before, explicit, plain, spaced = match.groups()
        label = (before or plain).strip()
        if re.search(rf"\s+{NUMBER}\s+{NUMBER}$", label):
            unmatched = True
            continue
        share = float((explicit or spaced).replace(",", "."))
        key = normalize(label)
        if key in {"TOTALE", "TOTALEDICHIARAZIONIVALIDE"}:
            totals.append(share)
        elif key in {"CENTRODESTRA", "CENTROSINISTRA", "CAMPOLARGO"}:
            continue
        elif key in NON_EXPRESSED or key.startswith(("INDECISIASTENSIONE", "INDECISITRACHIANDREBBEAVOTARE")) or key in {"INDECISI", "INDECISINONVOTO"}:
            undecided.append((share, key))
            if conditional_base:
                undecided_base = "intending-to-vote"
        else:
            last_row = {"label": label, "share": share if 0 <= share <= 100 else None}
            rows.append((page, last_row))
    return rows, undecided, undecided_base, totals, unmatched


def field(text, label):
    # Capture the heading independently of its value. A blank heading must not
    # consume the next field, and ambiguous repeated headings need review.
    pattern = rf"^{re.escape(label)}:[ \t]*([^\n]*(?:\n(?![^:\n]+:)[^\n]*)*)"
    matches = re.findall(pattern, text, re.I | re.M)
    return " ".join(matches[0].split()) if len(matches) == 1 else ""


def report_metadata(header):
    # Some deposits repeat the field label inside the value after an empty heading.
    sample_header = re.sub(
        r"(?im)^(Consistenza numerica campione intervistati:)[ \t]*\n(?=Consistenza numerica campione intervistati:)",
        "",
        header,
    )
    sample = field(sample_header, "Consistenza numerica campione intervistati")
    sample_pattern = re.compile(
        r"\b(?:(?:totale\s+)?interviste\s*(?:valide\s*)?|totale\s+complete)\s*:\s*([\d.]+)\b|"
        r"\b([\d.]+)\s+(?:interviste|intervistati|casi)\b",
        re.I,
    )
    sample_count = sample_pattern.search(sample)
    if not sample_count and re.search(r"^Consistenza numerica campione intervistati:", header, re.I | re.M):
        complete_totals = re.findall(r"^totale complete:\s*[\d.]+\s*$", header, re.I | re.M)
        if len(complete_totals) == 1:
            sample_count = sample_pattern.search(complete_totals[0])
    if not sample_count:
        swapped = re.search(
            r"^Rappresentatività del campione:[ \t]*\n?"
            r"Consistenza numerica campione intervistati:[ \t]*([^\n]+)",
            header, re.I | re.M,
        )
        if swapped:
            sample_count = sample_pattern.search(swapped[1])
    dates = []
    for label in ("da Data Realizzazione", "a Data Realizzazione", "Data Pubblicazione"):
        match = re.fullmatch(DATE, field(header, label))
        if not match:
            return None
        try:
            dates.append(datetime.strptime(match[1].replace("/", "-"), "%d-%m-%Y").date().isoformat())
        except ValueError:
            return None
    area = normalize(field(header, "Estensione territoriale"))
    population = normalize(field(header, "Popolazione di riferimento"))
    if (
        not sample_count or not dates[0] <= dates[1] <= dates[2]
        or area not in NATIONAL_AREAS
        or not any(token in population for token in ("MAGGIORENN", "18ANNI", "ETADIVOTO"))
    ):
        return None
    sample_size = int(next(value for value in sample_count.groups() if value).replace(".", ""))
    modes = sorted(set(re.findall(MODE, field(header, "Metodo raccolta informazioni").upper().replace(".", ""))))
    if not sample_size or not modes:
        return None
    return {
        "sampleSize": sample_size,
        "fieldworkStart": dates[0],
        "fieldworkEnd": dates[1],
        "publishedAt": dates[2],
        "mode": "/".join(modes),
    }


def extract_pages(pages):
    header, sections = questionnaire(pages)
    institute = normalize(field(header, "Realizzatore"))
    candidates, scenarios = vote_questions(institute, sections)
    if not candidates and scenarios:
        return poll_scenarios(institute, sections) or incomplete(
            "Il PDF contiene quesiti condizionati a uno scenario. Verifica le ipotesi separatamente."
        )
    if len(candidates) != 1:
        note = (
            "Il PDF contiene più quesiti di voto per lista. Seleziona quello nazionale dalla fonte."
            if candidates else "Non ho riconosciuto una tabella testuale di voto per lista alle politiche nazionali."
        )
        return incomplete(note)

    question, answer, attachment = candidates[0]
    if institute in {"SWG", "SWGSPA"} and normalize(question).startswith(SWG_QUESTION):
        return incomplete("Il quesito di riferimento SWG richiede una trascrizione assistita.", question)
    answer_has_values = any(
        map_party((match[1] or match[3]).strip())
        for _, text in answer if (match := ROW.fullmatch(text))
    )
    rows, undecided, base, totals, unmatched = read_rows(
        answer if answer_has_values else attachment, attachment=not answer_has_values,
    )
    page = rows[0][0] if rows else None
    results = [row for _, row in rows]
    if answer_has_values and attachment:
        attached_rows, _, _, _, _ = read_rows(attachment, attachment=True)
        if attached_rows:
            answer_pairs = {(normalize(row["label"]), row["share"]) for row in results}
            attached_pairs = {(normalize(row["label"]), row["share"]) for _, row in attached_rows}
            if not attached_pairs.issubset(answer_pairs):
                return incomplete(
                    "Risposta e allegato riportano valori o liste diversi. Confronta le due tabelle nel PDF.",
                    question, page, results,
                )

    mapped_ids = []
    for row in results:
        mapped = map_party(row["label"])
        if mapped:
            row["partyId"] = mapped
            mapped_ids.append(mapped)
    valid_shares = all(share is not None and 0 <= share <= 100 for share in (row["share"] for row in results))
    if (
        unmatched or not valid_shares or len(undecided) > 1
        or any(not 0 <= share <= 100 for share, _ in undecided)
        or not REQUIRED_PARTIES.issubset(mapped_ids)
        or len(mapped_ids) != len(set(mapped_ids))
        or any(abs(total - 100) > 0.21 for total in totals)
        or abs(sum(row["share"] for row in results) - 100) > 0.21
    ):
        return incomplete(
            "La tabella è incompleta o non supera il controllo delle quote e delle liste. Confronta i valori con il PDF.",
            question, page, results,
        )

    metadata = report_metadata(header)
    if not metadata:
        return incomplete("Verifica date, campione nazionale e metodo di intervista nel PDF.", question, page, results)
    historical = re.search(r"\b(?:archivio\s+di\s+(?:circa\s+)?[\d.]+\s+interviste|interviste\s+storiche)\b", " ".join(header.split()), re.I)
    oversampled = "SOVRACAMPIONAMENTO" in normalize(header)
    independent_source = normalize(field(header, "Realizzatore")) in {"ONLYNUMBERS", "YOUTREND", "LAB21SRL", "EUMETRAMRSPA"}
    policy = "excluded" if historical else "eligible" if undecided and independent_source and not oversampled else "requires-review"
    note = {
        "excluded": "Il PDF indica che la stima combina interviste recenti e storiche.",
        "requires-review": (
            "Il PDF descrive un sovracampionamento. Verifica la ponderazione prima di includere la rilevazione nelle medie."
            if oversampled
            else "Verifica che il campione usato per la stima sia autonomo."
            if undecided
            else "Il PDF non riporta separatamente la quota senza un’intenzione di voto espressa."
        ),
    }.get(policy)
    non_expressed_share, non_expressed_label = undecided[0] if undecided else (None, None)
    joint_share = non_expressed_label in UNDECIDED_AND_ABSTENTION and base is None
    return {
        "status": "ready", "question": question, "sourcePage": page, "averagePolicy": policy, "note": note,
        "poll": {
            **metadata,
            "nonExpressedShare": non_expressed_share,
            **({"nonExpressedBase": base} if base else {}),
            **({"nonExpressedKind": "undecided-and-abstention"} if joint_share else {}),
            "results": results,
        },
    }


def pdf_pages(content):
    reader = PdfReader(BytesIO(content))
    if reader.is_encrypted or not 1 <= len(reader.pages) <= 80:
        raise ValueError("PDF is encrypted or outside the supported page range")
    return [page.extract_text(extraction_mode="layout", layout_mode_space_vertically=False) for page in reader.pages]


PDF_READ_ERRORS = (PdfReadError, ValueError, UnicodeError, NotImplementedError)


def classify_pdf(content):
    try:
        return classify_pages(pdf_pages(content))
    except PDF_READ_ERRORS:
        return "unclassified"


def inspect_pdf(content):
    try:
        pages = pdf_pages(content)
    except PDF_READ_ERRORS:
        return "unclassified", None
    kind = classify_pages(pages)
    return kind, extract_pages(pages) if kind == "standard" else None


def extract_pdf(content):
    try:
        pages = pdf_pages(content)
    except PDF_READ_ERRORS:
        return incomplete("Non ho potuto leggere il testo del PDF. Controlla se è una scansione.")
    return extract_pages(pages)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("digest", nargs="?")
    parser.add_argument("--classify-stdin", action="store_true", help="Classify incoming PDF bytes without extracting shares.")
    args = parser.parse_args()
    if args.classify_stdin:
        print(classify_pdf(sys.stdin.buffer.read()))
        return
    if not args.digest or not re.fullmatch(r"[a-f0-9]{64}", args.digest):
        parser.error("Expected a PDF SHA-256 digest")
    content = load_pdf(args.digest)
    if content is None or sha256(content).hexdigest() != args.digest:
        raise RuntimeError("The PDF does not match the reviewed document")
    print(json.dumps(extract_pdf(content), ensure_ascii=True))


if __name__ == "__main__":
    main()
