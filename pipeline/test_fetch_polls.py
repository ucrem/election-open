from bs4 import BeautifulSoup
import pytest

from pipeline.fetch_polls import UnsupportedReport, source_name, vote_rows


def answer(*rows):
    return BeautifulSoup("<p>" + "<br>".join(rows) + "</p>", "html.parser").p


def test_swg_subtotals_and_joint_lists_do_not_enter_party_results_twice():
    rows, non_expressed = vote_rows(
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
    assert sum(row["share"] for row in rows) == 100
    assert [row.get("partyId") for row in rows] == [
        "it-ir-29", "it-ir-63", "it-ir-04", "it-ir-20", None, None,
    ]


def test_direct_coalition_ballot_retains_its_reported_rounding():
    rows, undecided = vote_rows(
        answer("Centrosinistra 46,3", "Centrodestra 42,9", "Futuro Nazionale 5,4", "Azione 3,9", "Altri 1,6"),
        coalition=True,
    )
    assert undecided is None
    assert [row["id"] for row in rows] == ["centre-left", "centre-right", "it-ir-78", "it-ir-51", "other"]
    assert sum(row["share"] for row in rows) == pytest.approx(100.1)


def test_unknown_research_series_or_ambiguous_results_require_review():
    assert source_name("Youtrend", "Sky TG24") == ("YouTrend", "Sky TG24")
    assert source_name("YouTrend", "Other commissioner") is None
    with pytest.raises(UnsupportedReport, match="rounding tolerance"):
        vote_rows(answer("Centrosinistra 45", "Centrodestra 40", "Altri 10"), coalition=True)
    with pytest.raises(UnsupportedReport, match="coalition option"):
        vote_rows(answer("Centrosinistra 45", "Centrodestra 42", "Possibile alleanza 13"), coalition=True)
