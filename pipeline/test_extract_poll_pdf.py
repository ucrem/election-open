import pytest

from pipeline.extract_poll_pdf import classify_pages, extract_pages, extract_pdf, report_metadata


HEADER = """Realizzatore:
Only Numbers
da Data Realizzazione:
10-08-2026
a Data Realizzazione:
12-08-2026
Data Pubblicazione:
13-08-2026
Popolazione di riferimento:
Popolazione italiana maggiorenne
Estensione territoriale:
Nazionale
Metodo raccolta informazioni:
C.A.T.I.-C.A.M.I.-C.A.W.I.
Consistenza numerica campione intervistati:
1.000 interviste valide"""

QUESTION = "Domanda:\nSe si votasse oggi, per quale lista voterebbe alla Camera dei Deputati?"
RESULTS = """Fratelli d’Italia 30,25
Partito Democratico 25,75
Movimento 5 Stelle 20
Forza Italia 14
Altre liste 10"""


def test_extracts_only_the_national_ballot_and_preserves_percentages():
    unrelated = "Domanda:\nPer le primarie chi voterebbe?\nRisposta:\nNon so 78%"
    result = extract_pages([HEADER, f"{unrelated}\n{QUESTION}\nRisposta:\n{RESULTS}\nIndecisi - astensione 29,7"])
    assert result["status"] == "ready"
    assert result["sourcePage"] == 2
    assert result["averagePolicy"] == "eligible"
    poll = result["poll"]
    assert poll["sampleSize"] == 1000
    assert poll["mode"] == "CAMI/CATI/CAWI"
    assert poll["nonExpressedShare"] == 29.7
    assert [row["share"] for row in poll["results"]] == [30.25, 25.75, 20, 14, 10]


def test_extracts_national_vote_worded_as_a_question_with_an_other_lists_note():
    header = HEADER.replace("Only Numbers", "Emg")
    page = f"{header}\nDomanda:\nQuali sono le intenzioni di voto?\nRisposta:\n{RESULTS}\n"
    page += "La voce «Altri» comprende i partiti al di sotto del 2%.\nDomanda:\nQuanto si fida del governo?"
    result = extract_pages([page])
    assert classify_pages([page]) == "standard"
    assert result["status"] == "ready"
    assert result["averagePolicy"] == "requires-review"
    assert result["poll"]["nonExpressedShare"] is None


def test_extracts_split_piepoli_ballot_without_subtotals_and_metadata_rows():
    header = HEADER.replace("Only Numbers", "Istituto Piepoli").replace(
        "1.000 interviste valide",
        "interviste complete metodologia C.A.T.I.: 357\n"
        "interviste complete metodologia C.A.W.I.: 156\n"
        "totale complete: 513",
    )
    result = extract_pages([
        f"{header}\nDomanda:\nINTENZIONI DI VOTO\nRisposta:\nCENTRO DESTRA 44,6%\nCAMPO LARGO 44,5%",
        RESULTS.replace("Movimento 5 Stelle 20", "Movimento 5 Stelle 20 (+0,5)")
        + "\nBase: esprimono un’intenzione di voto (indecisi-astenuti 27%)"
        + "\nConclusioni:\nCampione 513",
    ])
    assert result["status"] == "ready"
    assert result["poll"]["sampleSize"] == 513
    assert result["poll"]["nonExpressedShare"] == 27
    assert len(result["poll"]["results"]) == 5


def test_uses_the_attachment_page_and_excludes_a_historical_sample():
    result = extract_pages([
        f"{HEADER}\nRappresentatività del campione:\nLa stima usa un archivio di circa 5.000 interviste.\n{QUESTION}",
        f"Allegato Domanda:\n{RESULTS}\nTotale 100,0\nIndecisi/astensione/bianche/nulle 40,3",
    ])
    assert result["status"] == "ready"
    assert result["sourcePage"] == 2
    assert result["averagePolicy"] == "excluded"
    assert result["poll"]["nonExpressedShare"] == 40.3
    assert len(result["poll"]["results"]) == 5


def test_keeps_the_missing_share_visible_without_making_the_extraction_ready():
    result = extract_pages([f"{HEADER}\n{QUESTION}\nRisposta:\n{RESULTS.replace('Forza Italia 14', 'Forza Italia: %')}"])
    assert result["status"] == "incomplete"
    assert result["results"][3] == {"label": "Forza Italia", "share": None, "partyId": "it-ir-20"}


def test_recognizes_the_party_table_and_skips_a_separate_political_area_summary():
    result = extract_pages([
        f"{HEADER}\nDomanda:\nINTENZIONI DI VOTO HAI PARTITI\nRisposta:\nUltima rilevazione\n{RESULTS}",
        "Domanda:\nINTENZIONI DI VOTO\nRisposta:\nArea politica Intenzioni di voto\nCentrosinistra 45\nCentrodestra 55",
    ])
    assert result["status"] == "ready"
    assert result["sourcePage"] == 1
    assert len(result["poll"]["results"]) == 5


def test_keeps_turnout_and_blank_ballots_out_of_the_party_distribution():
    result = extract_pages([
        f"{HEADER}\n{QUESTION}\nRisposta:\n{RESULTS}\nBianche/Nulle 1,8%\nAffluenza 55-59%\nIndecisi 24%",
    ])
    assert result["status"] == "ready"
    assert len(result["poll"]["results"]) == 5
    assert result["poll"]["nonExpressedShare"] == 24


def test_socialcom_keeps_each_premier_hypothesis_separate():
    header = HEADER.replace("Only Numbers", "Socialcom Italia")
    result = extract_pages([
        f"{header}\nDomanda:\nIINTENZIONI DI VOTO\nIpotesi 1: Elly Schlein candidata premier del Campo Largo\n"
        "Risposta:\nMovimento 5 Stelle 12,1\nTotale Campo Largo 42,8\nIndecisi - astenuti 41,0",
        "Domanda:\nINTENZIONI DI VOTO\nIpotesi 2: Giuseppe Conte candidato premier del Campo Largo\n"
        "Risposta:\nMovimento 5 Stelle 13,5\nTotale Campo Largo 43,2\nIndecisi - astenuti 40,8",
    ])
    assert result["status"] == "scenarios"
    assert "poll" not in result and "averagePolicy" not in result
    first, second = result["scenarios"]
    assert (first["sourcePage"], second["sourcePage"]) == (1, 2)
    assert (first["results"][0]["share"], second["results"][0]["share"]) == (12.1, 13.5)
    assert (first["nonExpressed"]["share"], second["nonExpressed"]["share"]) == (41, 40.8)
    assert (first["subtotals"][0]["share"], second["subtotals"][0]["share"]) == (42.8, 43.2)


def test_emg_does_not_copy_party_rows_between_scenarios():
    header = HEADER.replace("Only Numbers", "Emg srl")
    result = extract_pages([
        f"{header}\nDomanda:\nNell’ipotesi che si torni a votare per l’elezione del Parlamento italiano, andrebbe a votare?\n"
        "Risposta:\nAffluenza stimata: 62%\nDomanda:\nE per quale partito voterebbe?\n"
        "Risposta:\nSCENARIO 1\nTotale cdx senza PLD 44,2%\nFratelli d’Italia 26,2%",
        "SCENARIO 2\nTotale cdx con PLD 45,7%\nPartito Liberal Democratico 1,5%\nConclusioni:\n....",
    ])
    assert result["status"] == "scenarios"
    first, second = result["scenarios"]
    assert first["results"] == [{"label": "Fratelli d’Italia", "share": 26.2}]
    assert second["results"] == [{"label": "Partito Liberal Democratico", "share": 1.5}]
    assert second["sourcePage"] == 2
    assert second["subtotals"][0]["share"] == 45.7


def test_classifies_explicit_scenarios_without_requiring_percentages():
    hypotheses = (
        "Domanda:\nINTENZIONI DI VOTO\nIpotesi 1: Elly Schlein candidata premier del Campo Largo\nRisposta:\n"
        "Domanda:\nINTENZIONI DI VOTO\nIpotesi 2: Giuseppe Conte candidato premier del Campo Largo\nRisposta:"
    )
    assert classify_pages([f"{HEADER}\n{hypotheses}"]) == "scenarios"
    assert classify_pages([f"{HEADER}\n{QUESTION}\nRisposta:\n{hypotheses}"]) == "standard"


def test_scenario_headings_in_a_response_keep_it_off_the_standard_path():
    pdf = (
        f"{HEADER}\n{QUESTION}\nRisposta:\nSCENARIO 1\nFratelli d’Italia 30\n"
        "SCENARIO 2\nFratelli d’Italia 28"
    )
    assert classify_pages([pdf]) == "scenarios"
    assert extract_pages([pdf])["status"] == "incomplete"


def test_classifies_multiple_unlabelled_ballots_as_unresolved():
    assert classify_pages([f"{HEADER}\n{QUESTION}\nRisposta:\n{QUESTION}"]) == "unclassified"


def test_recognizes_the_reference_ballot_alongside_a_hypothetical_list():
    questions = (
        "Domanda:\nSe si tornasse a votare a breve, lei per quale tra queste liste o partiti voterebbe?\n"
        "Domanda:\nE se alle prossime elezioni politiche si presentassero le seguenti liste/partiti, lei per quale voterebbe?"
    )
    assert classify_pages([f"{HEADER}\n{questions}"]) == "standard"


def test_extracts_wrapped_reference_labels_and_a_standalone_total():
    result = extract_pages([
        f"{HEADER}\n{QUESTION}\nAllegato Domanda:\n"
        "% su voti validi\n"
        "    Fratelli d’Italia - Giorgia Meloni    30%\n"
        "    Partito Democratico - Elly          25%\n"
        "                     Schlein\n"
        "    Movimento 5 Stelle - Giuseppe       20%\n"
        "                       Conte\n"
        "    Forza Italia - Antonio Tajani       15%\n"
        "    Altre liste                         10%\n"
        "100,0%\n    INDECISI/NON VOTO                   37,7%",
    ])
    assert result["status"] == "ready"
    assert result["poll"]["nonExpressedShare"] == 37.7
    assert len(result["poll"]["results"]) == 5
    assert result["poll"]["results"][1]["label"] == "Partito Democratico - Elly Schlein"
    assert result["poll"]["results"][2]["label"] == "Movimento 5 Stelle - Giuseppe Conte"


@pytest.mark.parametrize("text", [
    f"{HEADER.replace('Nazionale', 'Lombardia, Italia')}\n{QUESTION}\nRisposta:\n{RESULTS}",
    f"{HEADER}\n{QUESTION}\nRisposta:\n{RESULTS}\n{QUESTION}\nRisposta:\n{RESULTS}",
    f"{HEADER}\n{QUESTION}\nRisposta:\n{RESULTS}\nAllegato Domanda:\n{RESULTS.replace('Forza Italia 14', 'Forza Italia 15')}",
])
def test_leaves_non_national_or_ambiguous_documents_for_review(text):
    assert extract_pages([text])["status"] == "incomplete"


def test_unreadable_pdf_does_not_invent_a_page_or_a_vote():
    result = extract_pdf(b"%PDF-1.4\n%%EOF")
    assert result["status"] == "incomplete"
    assert result["sourcePage"] is None
    assert result["results"] == []


def test_fieldwork_dates_are_independent_and_missing_end_fails_closed():
    assert report_metadata(HEADER)["fieldworkEnd"] == "2026-08-12"
    assert report_metadata(HEADER.replace("12-08-2026", "")) is None
    assert report_metadata(HEADER.replace("12-08-2026", "32-08-2026")) is None
    assert report_metadata(HEADER.replace("12-08-2026", "09-08-2026")) is None
    assert report_metadata(HEADER.replace("12-08-2026", "12-08-2026\na Data Realizzazione:\n13-08-2026")) is None


def test_swg_national_list_wording_is_not_a_coalition_ballot():
    question = "Se dovesse votare oggi alle elezioni nazionali, a quale dei seguenti partiti darebbe il suo voto più probabilmente?"
    pdf = f"{HEADER.replace('Only Numbers', 'SWG S.p.A.')}\nDomanda:\n{question}\nRisposta:\n{RESULTS}"
    assert classify_pages([pdf]) == "standard"
    assert extract_pages([pdf])["averagePolicy"] == "requires-review"


def test_official_note_with_swapped_sample_and_representativeness():
    header = HEADER.replace("1.000 interviste valide", "Campione rappresentativo; margine ±3%")
    header += "\nRappresentatività del campione:\nConsistenza numerica campione intervistati: 1200 intervistati, 4308 non rispondenti"
    assert report_metadata(header)["sampleSize"] == 1200

def test_qualified_regional_and_demographic_results_are_not_an_inherited_national_ballot():
    national = "Se domani si votasse per le elezioni politiche, lei per quale partito voterebbe?"
    body = f"{HEADER}\nDomanda:\n{national}\nRisposta:\n{RESULTS}"
    subgroup = " (risultati tra gli intervistati in possesso di laurea)"
    region = " (risultati aggregati per coalizione, regione per regione)"
    pages = [body, f"Domanda:\n{national}{subgroup}\nRisposta:\n{RESULTS}",
             f"Domanda:\n{national}{region}\nRisposta:\n{RESULTS}"]
    assert classify_pages(pages) == "standard"
    assert extract_pages(pages)["status"] == "ready"


def test_repeated_sample_label_and_presentation_separators_allow_draft_extraction():
    header = HEADER.replace("1.000 interviste valide", "Consistenza numerica campione intervistati: (1.000 interviste)")
    ballot = "\n".join(f"- {row}" for row in RESULTS.splitlines())
    result = extract_pages([f"{header}\n{QUESTION}\nRisposta:\n-----------\n{ballot}\n-----------"])
    assert result["status"] == "ready"
    assert result["poll"]["sampleSize"] == 1000
    assert [row["label"] for row in result["poll"]["results"]] == [row.rsplit(" ", 1)[0] for row in RESULTS.splitlines()]
