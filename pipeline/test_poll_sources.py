from datetime import date
from unittest.mock import patch

import pytest

from pipeline import poll_sources


def test_pilot_records_lists_separately_from_coalition_subtotals():
    pilot = poll_sources.PILOT
    assert pilot["surveyDate"] == pilot["fieldworkEnd"] == "2026-12-07"
    assert pilot["sampleSize"] == 1200
    assert pilot["nonExpressedShare"] == 28
    assert len(pilot["evidence"]) == 2
    assert len(pilot["results"]) == 15
    assert sum(row["share"] for row in pilot["results"]) == pytest.approx(100)
    assert [row["share"] for row in pilot["coalitionSubtotals"]] == [45, 43.4]


def test_ballot_import_validates_full_results_and_keeps_methodology_when_incomplete():
    pilot = poll_sources.PILOT
    rows = [f"{row['label']}    {row['share']:.1f}".replace(".", ",") for row in pilot["results"]]
    rows[0] = "P. DEMOCRATICO 20,1 -0,2 FRATELLID'ITALIA 28,4 +0,3"
    rows.remove("Fratelli d’Italia    28,4")
    notes = [
        "Coalizione Centrosinistra   45,0",
        "Non si esprime 28%",
        "tra il 2 e il 7\n& SWG dicembre 2026.",
        "CATI-CAMI-CAWI su un campione rappresentativo nazionale di 1.200 soggetti.",
    ]
    complete = poll_sources.ballot_details("\n".join(rows + notes))
    incomplete = poll_sources.ballot_details("\n".join(rows[1:] + notes))
    assert complete["results"] == pilot["results"]
    assert complete["transcription"] == "needs-review"
    assert incomplete == {
        "sampleSize": 1200, "nonExpressedShare": 28, "mode": "CATI/CAMI/CAWI",
        "fieldworkStart": "2026-12-02", "fieldworkEnd": "2026-12-07",
    }


def test_source_error_keeps_successful_observations_and_the_verified_pilot():
    report = {"surveyDate": "2026-12-14", "url": "https://tg.la7.it/sondaggi/14-dicembre"}

    def broken_listing(_today):
        yield report
        raise TimeoutError

    with (
        patch.object(poll_sources, "la7_reports", broken_listing),
        patch.object(poll_sources, "swg_reports", lambda _: []),
        patch.object(poll_sources, "rpc") as record,
        patch("sys.argv", ["poll_sources", "--record", "--include-history", "--channel", "la7", "swg"]),
    ):
        poll_sources.main()

    records = {
        call.args[1]["p_source"]: call.args[1] for call in record.call_args_list
        if call.args[0] == "save_poll_source_check"
    }
    assert records["swg"]["p_error"] is None
    assert records["la7"]["p_error"]
    assert records["la7"]["p_reports"] == [
        {**row, "series": "swg-la7-national"} for row in (poll_sources.PILOT, report)
    ]


def test_source_transcriptions_keep_the_complete_ballot_for_review():
    source = next(item for item in poll_sources.TRANSCRIPTIONS if item["source"] == "termometro")
    observation = {"url": source["url"], "surveyDate": "2026-12-04", "transcription": "partial"}
    competing = {"url": "https://www.termometropolitico.it/altro.html", "surveyDate": "2026-12-04"}
    complete, secondary = poll_sources.source_transcriptions("termometro", [competing, observation])
    assert secondary == competing
    assert complete["sampleSize"] == 4000
    assert complete["fieldworkStart"] == "2026-12-02"
    assert len(complete["results"]) == 17
    assert sum(row["share"] for row in complete["results"]) == pytest.approx(100)
    assert complete["transcription"] == "needs-review"
    assert "validatedAt" not in complete


def test_only_configured_https_publishers_are_admitted():
    assert poll_sources.admitted_url(poll_sources.LA7)
    assert poll_sources.admitted_url(poll_sources.SWG)
    assert not poll_sources.admitted_url("https://tg.la7.it.example.com/sondaggi")
    assert not poll_sources.admitted_url("http://www.swg.it/osservatorio")


def test_new_la7_article_is_imported_with_its_original_charts_without_ocr():
    url = "https://tg.la7.it/sondaggi/sondaggio-politico-14-dicembre"
    chart = "/sites/default/files/swg_orientamenti_1.jpeg"
    document = f"""
    <h1>Il sondaggio di SWG sulle intenzioni di voto</h1>
    <time datetime="2026-12-14T20:30:00+01:00"></time>
    <a href="{chart}"><img src="/sites/default/files/styles/small/swg_orientamenti_1.jpeg"></a>
    <img src="{chart}">
    """
    with (
        patch.object(poll_sources, "fetch", return_value=document.encode()),
        patch.object(poll_sources, "tesseract_text", return_value=""),
    ):
        report = poll_sources.la7_report(url, date(2026, 12, 14))
    assert report["surveyDate"] == "2026-12-14"
    assert report["evidence"] == [f"https://tg.la7.it{chart}"]
    assert "results" not in report

def test_fetch_retries_a_transient_rate_limit_but_respects_access_denial():
    from urllib.error import HTTPError

    url = poll_sources.LA7
    throttled = HTTPError(url, 429, "Too Many Requests", {"Retry-After": "1"}, None)
    blocked = HTTPError(url, 403, "Forbidden", {}, None)
    with (
        patch.object(poll_sources, "sleep") as pause,
        patch.object(poll_sources, "build_opener") as build,
    ):
        opener = build.return_value
        opener.open.side_effect = [throttled, blocked]
        with pytest.raises(HTTPError) as result:
            poll_sources.fetch(url)
        assert result.value.code == 403
        assert opener.open.call_count == 2
        pause.assert_called_once_with(1)
