from datetime import date
from email.message import Message
from hashlib import sha256
import json

from bs4 import BeautifulSoup
import pytest

from pipeline import fetch_polls
from pipeline.fetch_polls import UnsupportedReport, source_name, vote_rows


def answer(*rows):
    return BeautifulSoup("<p>" + "<br>".join(rows) + "</p>", "html.parser").p


def test_swg_archive_check_preserves_the_general_archive_status():
    review = fetch_polls.PollReview(documents_only=True)
    review.latest_deposit_on = date(2026, 12, 8)
    previous = {
        "checkedAt": "2026-12-07T10:00:00+00:00", "since": "2026-12-01",
        "latestDepositOn": "2026-12-06", "complete": False, "deposits": [], "polls": [],
        "unavailable": [{"reason": "timeout"}], "warnings": ["Partial check"],
    }
    scoped = review.result(date(2026, 11, 24), [], set(), previous, archive_only=True)
    assert scoped["checkedAt"] != previous["checkedAt"]
    assert scoped["generalCheckedAt"] == previous["checkedAt"]
    assert scoped["latestDepositOn"] == previous["latestDepositOn"]
    assert scoped["warnings"] == previous["warnings"]
    assert scoped["sourceArchiveCheck"] == {
        "checkedAt": scoped["checkedAt"], "latestDepositOn": "2026-12-08", "complete": True,
    }
    general = review.result(date(2026, 12, 1), [], set(), scoped)
    assert general["complete"] is True
    assert "generalCheckedAt" not in general
    assert general["sourceArchiveCheck"] == scoped["sourceArchiveCheck"]


def test_historical_source_search_uses_fieldwork_or_the_original_release_date():
    release = {"series": "lab21-riformista", "surveyDate": "2026-11-11", "publications": [{}]}
    end, published = date(2026, 11, 7), date(2026, 11, 11)
    query = fetch_polls.SourceArchiveQuery.from_wave(release)
    assert query.matches("lab21-riformista", end, published)
    assert not query.matches("lab21-affari", end, published)

    release.update(surveyDate="2026-11-07", publications=[{"fieldworkEnd": "2026-11-07"}])
    query = fetch_polls.SourceArchiveQuery.from_wave(release)
    assert query.matches("lab21-riformista", end, published)
    assert not query.matches("lab21-riformista", published, end)


def test_incomplete_or_historical_scan_does_not_advance_the_discovery_cursor():
    previous = {"deposits": [], "polls": [], "discoveryThrough": "2026-12-08"}
    since = date(2026, 12, 8)
    review = fetch_polls.PollReview(documents_only=True)
    review.latest_deposit_on = date(2026, 12, 10)
    review.fail("Partial check")
    partial = review.result(since, [], set(), previous, discovery=True)
    assert partial["discoveryThrough"] == "2026-12-08"
    assert partial["sourceArchiveCheck"]["complete"] is False

    review = fetch_polls.PollReview(documents_only=True)
    review.latest_deposit_on = date(2026, 12, 10)
    complete = review.result(since, [], set(), previous, discovery=True)
    assert complete["discoveryThrough"] == "2026-12-10"
    assert complete["sourceArchiveCheck"]["checkedAt"] == complete["checkedAt"]

    historical = fetch_polls.PollReview(
        documents_only=True, sources_only=True,
        source_query=fetch_polls.SourceArchiveQuery("youtrend-sky", since, since, True),
    )
    result = historical.result(since, [], set(), complete, archive_only=True)
    assert result["discoveryThrough"] == "2026-12-10"
    assert result["sourceArchiveCheck"] == complete["sourceArchiveCheck"]


def test_swg_subtotals_and_joint_lists_do_not_enter_party_results_twice():
    rows, non_expressed, kind = vote_rows(
        answer(
            "Coalizione Centrosinistra 40,0",
            "P. DEMOCRATICO 28,0",
            "MOV. 5 STELLE 12,0",
            "Coalizione Centrodestra 50,0",
            "FRATELLI D'ITALIA 40,0",
            "FORZA ITALIA 10,0",
            "AZIONE - IL CENTRO 5,0",
            "ITALIA VIVA–C.RIF. 5,0",
            "Non si esprime 31%",
        ),
        swg=True,
    )
    assert non_expressed == 31
    assert kind is None
    assert sum(row["share"] for row in rows) == 100
    assert [row.get("partyId") for row in rows] == [
        "it-ir-29", "it-ir-63", "it-ir-04", "it-ir-20", None, None,
    ]


def test_direct_coalition_ballot_retains_its_reported_rounding():
    rows, undecided, kind = vote_rows(
        answer("Centrosinistra 46,3", "Centrodestra 42,9", "Futuro Nazionale 5,4", "Azione 3,9", "Altri 1,6"),
        coalition=True,
    )
    assert undecided is None
    assert kind is None
    assert [row["id"] for row in rows] == ["centre-left", "centre-right", "it-ir-78", "it-ir-51", "other"]
    assert sum(row["share"] for row in rows) == pytest.approx(100.1)


def test_joint_undecided_and_abstention_share_has_an_explicit_kind():
    _, share, kind = vote_rows(answer(
        "FRATELLI D'ITALIA 40", "FORZA ITALIA 10", "P. DEMOCRATICO 28",
        "MOV. 5 STELLE 22", "Indecisi + Astenuti 35,7",
    ))
    assert (share, kind) == (35.7, "undecided-and-abstention")


def test_unknown_research_series_or_ambiguous_results_require_review():
    assert source_name("Youtrend", "Sky TG24") == ("YouTrend", "Sky TG24")
    assert source_name("YouTrend", "Other commissioner") is None
    with pytest.raises(UnsupportedReport, match="rounding tolerance"):
        vote_rows(answer("Centrosinistra 45", "Centrodestra 40", "Altri 10"), coalition=True)
    with pytest.raises(UnsupportedReport, match="coalition option"):
        vote_rows(answer("Centrosinistra 45", "Centrodestra 42", "Possibile alleanza 13"), coalition=True)


def test_partial_review_preserves_downloaded_pdfs_and_removes_published_deposits(tmp_path, monkeypatch):
    monkeypatch.setattr(fetch_polls, "REVIEW_DIRECTORY", tmp_path)
    since = date(2026, 11, 29)
    pdf = b"%PDF-1.4 fixture"
    review = fetch_polls.PollReview()
    for identifier in (1, 2):
        review.add(
            pdf, documentId=identifier, title="Fixture", pollster="Test",
            commissioner="Test", publishedAt=since.isoformat(),
        )
    review.save(since, [], set())

    retry = fetch_polls.PollReview()
    retry.fail("The archive timed out")
    retry.save(since, [], {1})

    saved = json.loads((tmp_path / "latest.json").read_bytes())
    assert not saved["complete"]
    assert [deposit["documentId"] for deposit in saved["deposits"]] == [2]
    assert (tmp_path / "pdf" / f"{sha256(pdf).hexdigest()}.pdf").read_bytes() == pdf


def test_review_records_latest_visible_deposit_even_when_no_pdfs_are_downloaded(monkeypatch):
    listing = BeautifulSoup("""
        <table><tr>
            <td><input type="submit" name="List_Row1_DataInserimento" value="03/12/2026"></td>
            <td><input name="List_Row1_Realizzatore" value="SWG S.p.A."></td>
            <td><input name="List_Row1_Committente" value="La7"></td>
        </tr></table>
    """, "html.parser")
    monkeypatch.setattr(fetch_polls, "open_listing", lambda review: (None, fetch_polls.ARCHIVE, listing))
    monkeypatch.setattr(fetch_polls, "read_deposit", lambda *args: None)
    review = fetch_polls.PollReview(documents_only=True)
    today = date(2026, 12, 8)
    since = date(2026, 12, 1)

    assert list(fetch_polls.scan(set(), today, since, 2, review)) == []
    assert review.result(since, [], set(), None)["latestDepositOn"] == "2026-12-03"


def test_review_reuses_pdf_for_archive_metadata_changes_only():
    original = b"""%PDF-1.4
Contents: A
19 0 obj
<</CreationDate(D:20261206185207+01'00')/ModDate(D:20261206185207+01'00')>>
endobj
trailer
<</Root 18 0 R/Info 19 0 R/ID [<abcd><abcd>]>>
startxref
50
%%EOF"""
    refreshed = original.replace(b"185207", b"185656").replace(b"abcd", b"ef01")
    revised = refreshed.replace(b"Contents: A", b"Contents: B")
    original_digest = sha256(original).hexdigest()
    previous = {"deposits": [{"documentId": 1, "pdfSha256": original_digest}]}

    for candidate, expected in ((refreshed, original_digest), (revised, sha256(revised).hexdigest())):
        review = fetch_polls.PollReview()
        review.add(candidate, documentId=1)
        polls = [{"documentId": 1, "pdfSha256": sha256(candidate).hexdigest()}]
        review.reuse_equivalent_pdfs(previous, polls, lambda _: original)
        assert review.deposits[1]["pdfSha256"] == polls[0]["pdfSha256"] == expected


def test_review_command_keeps_published_files_unchanged(tmp_path, monkeypatch):
    snapshot = tmp_path / "published.json"
    history = tmp_path / "history.json"
    original = b'{"retrievedOn":"2026-12-06","polls":[]}'
    snapshot.write_bytes(original)
    history.write_bytes(original)
    monkeypatch.setattr(fetch_polls, "SNAPSHOT", snapshot)
    monkeypatch.setattr(fetch_polls, "HISTORY", history)
    monkeypatch.setattr(fetch_polls, "REVIEW_DIRECTORY", tmp_path / "private")
    pdf = b"%PDF-1.4 fixture"
    candidate = {"documentId": 3, "pdfSha256": sha256(pdf).hexdigest()}

    def scan(_known, _today, since, _pages, review):
        review.add(pdf, documentId=3, title="Fixture", pollster="Test", commissioner="Test", publishedAt=since.isoformat())
        yield candidate

    monkeypatch.setattr(fetch_polls, "scan", scan)
    monkeypatch.setattr("sys.argv", ["fetch_polls", "--review"])

    fetch_polls.main()

    assert snapshot.read_bytes() == history.read_bytes() == original
    result = json.loads((tmp_path / "private" / "latest.json").read_bytes())
    assert result["polls"] == [candidate]


def test_database_review_stops_at_the_pdf_before_reading_answer_rows(monkeypatch):
    detail = BeautifulSoup("""
        <p id="ReadOnly_Realizzatore">Youtrend</p>
        <p id="ReadOnly_Committente">Sky TG24</p>
        <p id="ReadOnly_Estensione_Territoriale">Italia</p>
        <p id="ReadOnly_Popolazione_Riferimento">Italiani maggiorenni</p>
        <p id="ReadOnly_Titolo">Osservatorio Italia</p>
        <p id="ReadOnly_Data_Pubblicazione">02/12/2026</p>
        <input type="submit" name="OpenDomandeRisposte">
    """, "html.parser")
    questions = BeautifulSoup("""
        <input type="submit" name="Questions_Row1_Domanda" value="Intenzioni di voto">
    """, "html.parser")
    pdf = b"%PDF-1.4 fixture"
    monkeypatch.setattr(fetch_polls, "submit", lambda *_: ("questions", questions))
    monkeypatch.setattr(fetch_polls, "request", lambda *_: (
        "pdf", {"Content-Disposition": 'attachment; filename="Sondaggio14482.pdf"'}, pdf,
    ))

    def reject_extraction(*_):
        pytest.fail("The review download should not read voting data")

    monkeypatch.setattr(fetch_polls, "read_question", reject_extraction)
    review = fetch_polls.PollReview(documents_only=True)
    assert fetch_polls.report(
        None, "detail", detail, ("YouTrend", "Sky TG24"), set(), date(2026, 12, 6), review,
    ) is None
    result = review.result(date(2026, 11, 29), [], set(), None)
    assert result["polls"] == []
    assert result["deposits"][0]["documentId"] == 14482
    assert result["deposits"][0]["importedAt"] == result["checkedAt"]


def test_archive_page_uses_its_declared_character_encoding(monkeypatch):
    headers = Message()
    headers["Content-Type"] = "text/html; charset=utf-8"
    encoded = '<p id="ReadOnly_Committente">Banijaý Italia srl</p>'.encode("utf-8")
    monkeypatch.setattr(fetch_polls, "request", lambda *_, **__: ("detail", headers, encoded))
    _, html = fetch_polls.page(None, "detail")
    assert fetch_polls.load_field(html, "Committente").get_text(strip=True) == "Banijaý Italia srl"


def test_source_check_keeps_termometro_deposit_with_eligible_voter_sample(monkeypatch):
    detail = BeautifulSoup("""
        <p id="ReadOnly_Realizzatore">Termometro Politico</p>
        <p id="ReadOnly_Committente">True Data</p>
        <p id="ReadOnly_Estensione_Territoriale">Italia</p>
        <p id="ReadOnly_Popolazione_Riferimento">Popolazione residente in Italia avente diritto al voto</p>
        <p id="ReadOnly_Titolo">Sondaggio su Di Battista</p>
        <p id="ReadOnly_Data_Pubblicazione">27/11/2026</p>
        <p id="ReadOnly_DataRealizzazioneA">26/11/2026</p>
        <input type="submit" name="OpenDomandeRisposte">
    """, "html.parser")
    questions = BeautifulSoup("""
        <input type="submit" name="Questions_Row1_Domanda" value="Cosa voterebbe alle prossime elezioni politiche?">
    """, "html.parser")
    monkeypatch.setattr(fetch_polls, "submit", lambda *_: ("questions", questions))
    monkeypatch.setattr(fetch_polls, "request", lambda *_: (
        "pdf", {"Content-Disposition": "attachment; filename=Sondaggio14476.pdf"}, b"%PDF-1.4 fixture",
    ))
    review = fetch_polls.PollReview(documents_only=True, sources_only=True)
    fetch_polls.report(None, "detail", detail, None, set(), date(2026, 12, 9), review)
    assert review.deposits[14476]["sourceSeries"] == "termometro-national"
    assert review.deposits[14476]["fieldworkEnd"] == "2026-11-26"


def test_download_time_and_existing_transcription_are_tied_to_the_pdf_version():
    since = date(2026, 11, 29)
    review = fetch_polls.PollReview(documents_only=True)
    review.add(b"%PDF-1.4 original", documentId=3, publishedAt="2026-11-28")
    digest = review.deposits[3]["pdfSha256"]
    original = {"documentId": 3, "pdfSha256": digest}
    earlier = {
        "deposits": [{**original, "importedAt": "2026-12-01T10:00:00+00:00"}],
        "polls": [{**original, "transcription": {"page": 2}}],
    }

    unchanged = review.result(since, [], set(), earlier)
    assert unchanged["deposits"][0]["importedAt"] == earlier["deposits"][0]["importedAt"]
    assert unchanged["polls"] == earlier["polls"]

    review.add(b"%PDF-1.4 corrected", documentId=3, publishedAt="2026-11-28")
    revised = review.result(since, [], set(), earlier)
    assert revised["deposits"][0]["importedAt"] == revised["checkedAt"]
    assert revised["polls"] == []
