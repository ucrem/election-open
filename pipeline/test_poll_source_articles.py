from datetime import date
from unittest.mock import Mock

from pipeline.poll_source_articles import article_reports, parse_article, published_ballot
from pipeline.poll_source_catalog import archive_series


BALLOT = """
<h2>Intenzioni di voto</h2>
<ul>
  <li>Fratelli d’Italia: 28%</li>
  <li>Partito Democratico: 20%</li>
  <li>Movimento 5 Stelle: 15%</li>
  <li>Forza Italia: 9%</li>
  <li>Lega: 8%</li>
  <li>Alleanza Verdi e Sinistra: 7%</li>
  <li>Futuro Nazionale: 7%</li>
  <li>Italia Viva: 6%</li>
</ul>
"""


def test_source_article_imports_complete_ballot_with_exact_fieldwork():
    article = f"""
    <meta property="article:published_time" content="2026-12-02T09:00:00+01:00">
    <main>
      <h1>Il sondaggio sulle intenzioni di voto</h1>
      <p>Rilevazione di YouTrend per Sky TG24 dal 27 al 30 novembre 2026.</p>
      {BALLOT}
      <h2>Altri quesiti</h2>
      <p>Scenario alternativo con Fratelli d’Italia al 35%.</p>
    </main>
    """
    report = parse_article("https://example.com/sondaggio", article,
                           {"require": "youtrend"}, date(2026, 12, 8))
    assert report["surveyDate"] == "2026-11-30"
    assert report["publishedAt"] == "2026-12-02T09:00:00+01:00"
    assert report["transcription"] == "needs-review"
    assert len(report["results"]) == 8
    assert report["results"][0]["share"] == 28


def test_photo_only_or_scenario_report_keeps_source_without_supplying_baseline_values():
    article = """
    <main><h1>Noto · Intenzioni di voto nelle elezioni politiche</h1>
    <a href="/sondaggi/intenzioni_di_voto.png">Grafico</a></main>
    """
    report = parse_article(
        "https://example.com/2026/12/02/sondaggio", article, {"scenario": True}, date(2026, 12, 8),
    )
    assert report["evidence"] == ["https://example.com/sondaggi/intenzioni_di_voto.png"]
    assert "results" not in report


def test_aggregation_does_not_open_a_poll_draft():
    assert parse_article(
        "https://example.com/2026/12/02/supermedia",
        "<main><h1>Supermedia sulle intenzioni di voto</h1>" + BALLOT + "</main>",
        {}, date(2026, 12, 8),
    ) is None


def test_discovery_reads_recent_unseen_articles_without_backfilling():
    listing = "https://example.com/sondaggi/"
    new = "https://example.com/2026/12/10/sondaggio"
    known = "https://example.com/2026/12/08/sondaggio"
    old = "https://example.com/2026/11/01/sondaggio"
    historical = "https://example.com/sondaggio-storico"
    aggregate = "https://example.com/2026/12/10/supermedia"
    links = "".join(f'<a href="{url}">Sondaggio</a>' for url in (known, old, aggregate, new))
    article = f"<main><h1>Sondaggio sulle intenzioni di voto</h1>{BALLOT}</main>"
    fetch = Mock(side_effect={listing: links, new: article}.__getitem__)
    channel = {"url": listing, "candidate": "sondaggio", "examples": [historical]}

    reports = list(article_reports(
        channel, date(2026, 12, 10), fetch, Mock(), known_urls={known},
    ))
    assert [report["url"] for report in reports] == [new]
    assert [call.args[0] for call in fetch.call_args_list] == [listing, new]


def test_only_numbers_source_records_the_lists_and_dates_without_assuming_the_sample():
    rows = (
        ("Fratelli d’Italia-Giorgia Meloni", 28), ("Partito Democratico", 20),
        ("Movimento 5 Stelle", 15), ("Forza Italia–Berlusconi", 9),
        ("Lega – Italia Federale", 8), ("Alleanza Verdi e Sinistra", 7),
        ("Futuro Nazionale", 7), ("Altri", 6),
    )
    ballot = "".join(f"<li>{label}: {share}% (+0,1)</li>" for label, share in rows)
    page = (
        '<meta property="article:published_time" content="2026-12-09T08:22:46Z">'
        '<div class="the_content_wrapper"><h1>Sondaggio Only Numbers per Realpolitik</h1>'
        f"<p><span><strong>Intenzioni di voto</strong></span></p><ul>{ballot}</ul>"
        "<p>Indecisi e astenuti: 40,6%.</p>"
        "<p>Fonte: Only Numbers per Realpolitik, rilevazione del 2-3 dicembre 2026.</p></div>"
    )
    channel = {"require": "only numbers", "alsoRequire": "realpolitik", "explicitBallot": True}
    report = parse_article("https://example.com/sondaggio-only-numbers", page, channel, date(2026, 12, 10))
    assert report["surveyDate"] == "2026-12-03"
    assert report["fieldworkStart"] == "2026-12-02"
    assert report["publishedOn"] == "2026-12-09"
    assert report["nonExpressedShare"] == 40.6
    assert report["results"] == [{"label": label, "share": share} for label, share in rows]
    assert report["transcription"] == "needs-review"
    assert "sampleSize" not in report


def test_linked_ixe_report_imports_the_current_estimates_without_approving(monkeypatch):
    channel = {"nationalReport": r"/Ixe-Politico[^/]*\.pdf$"}
    article = """
    <main><h1>Intenzioni di voto Ixè</h1>
    <p>Interviste dal 2 al 9 novembre 2026.</p>
    <a href="/Ixe-Politico_Nov2026.pdf">Osservatorio</a></main>
    """
    report = parse_article("https://example.com/2026/11/11/sondaggio", article,
                           channel, date(2026, 12, 8), historical=True)
    methodology = "METODO DI RACCOLTA DATI: CATI/CAMI/CAWI\nDIMENSIONE CAMPIONARIA: 1.000 CASI\nDal 2 al 9 novembre 2026"
    ballot = "Intenzioni di voto\n  Stima      Stima\n" + "\n".join(
        f"{label}      {share}      12,0      +0,1"
        for label, share in zip(
            ("FdI", "PD", "M5S", "Forza Italia", "Lega", "AVS", "Azione", "Altri"),
            ("26,5", "20,9", "13,9", "7,5", "5,1", "6,3", "2,6", "17,2"),
        )
    )
    pages = [Mock(extract_text=Mock(return_value=methodology)), Mock(extract_text=Mock(return_value=ballot))]
    monkeypatch.setattr("pipeline.poll_source_articles.PdfReader", lambda _: Mock(pages=pages))
    assert report["evidence"] == ["https://example.com/Ixe-Politico_Nov2026.pdf"]
    published_ballot(report, lambda _: b"test pdf", lambda _: "", channel)
    assert report["sampleSize"] == 1000
    assert report["mode"] == "CATI/CAMI/CAWI"
    assert report["results"][0] == {"label": "FdI", "share": 26.5}
    assert report["transcription"] == "needs-review"


def test_archive_matching_distinguishes_commissioners_and_programmes():
    assert archive_series("SWG S.p.A.", "La7", "") == "swg-la7-national"
    assert archive_series("Youtrend", "Sky TG24", "") == "youtrend-sky"
    assert archive_series("LAB21 SRL", "Il Riformista", "sito web") == "lab21-riformista"
    assert archive_series("LAB21 SRL", "IDV-INTENZIONI DI VOTO", "sito web") is None
    assert archive_series("Only Numbers", "RAI · Porta a Porta", "") == "only-numbers-rai"
    assert archive_series("Only Numbers", "RTI-Reti Televisive Italiane S.p.A.", "Rete 4 - Realpolitik") == "only-numbers-rti"
    assert archive_series("Only Numbers", "RTI-Reti Televisive Italiane S.p.A.", "Rete 4 - Cartabianca") is None

def test_discovery_ignores_navigation_and_checks_the_next_listing_page():
    root = "https://example.com/sondaggi"
    next_page = root + "/page/2"
    newest = "https://example.com/123_sondaggio-11-12-2026.html"
    second = "https://example.com/124_sondaggio-10-12-2026.html"
    nav = "".join(f'<a href="/sondaggi/{i}">Sondaggi</a>' for i in range(15))
    fetch = Mock(side_effect={
        root: f'<nav>{nav}</nav><main><a href="{newest}">Sondaggio</a></main>'
              f'<a rel="next" href="{next_page}">Successivo</a>',
        next_page: f'<main><a href="{second}">Sondaggio</a></main>',
        newest: f'<main><h1>Intenzioni di voto</h1>{BALLOT}</main>',
        second: f'<main><h1>Intenzioni di voto</h1>{BALLOT}</main>',
    }.__getitem__)
    channel = {
        "url": root, "candidate": "sondaggio", "listingPages": 2, "datedLinks": True,
        "links": r"^/[0-9]+_.+\.html$",
    }
    observed = list(article_reports(channel, date(2026, 12, 12), fetch, Mock()))
    assert [poll["surveyDate"] for poll in observed] == ["2026-12-11", "2026-12-10"]
    assert [call.args[0] for call in fetch.call_args_list] == [root, next_page, newest, second]


def test_two_part_poll_discovery_keeps_only_the_national_ballot_and_chart():
    page = """
    <meta property="article:published_time" content="2026-12-11T09:00:00+01:00">
    <article><h1>Sondaggio dell'istituto / 1</h1>
    <p>Le intenzioni di voto dei partiti.</p>
    <h2>Le intenzioni di voto</h2><h2><img src="/chart-2.png"></h2>
    <h2>Le coalizioni</h2><img src="/chart-3.png">
    <p>Interviste tra il 7 e il 9 dicembre 2026 effettuate con metodo CAWI.</p>
    <p>Consistenza numerica del campione: 1000 intervistati su 1643 contatti.</p></article>
    """
    channel = {"ballotImages": True, "excludeTitle": r"/ 2$"}
    url = "https://example.com/2026/12/11/sondaggio"
    poll = parse_article(url, page, channel, date(2026, 12, 12))
    assert poll["evidence"] == ["https://example.com/chart-2.png"]
    assert poll["surveyDate"] == "2026-12-09"
    assert poll["sampleSize"] == 1000
    assert parse_article(url, page.replace("/ 1", "/ 2"), channel, date(2026, 12, 12)) is None


def test_human_index_matches_its_own_commissioner():
    assert archive_series("Emg", "Adnkronos", "Giornali on line") == "emg-adnkronos"

def test_discovery_uses_the_publishers_news_sitemap_when_a_story_leaves_the_listing():
    root = "https://example.com/politica/"
    sitemap = "https://example.com/sitemap-news.xml"
    article = "https://example.com/politica/sondaggio-human-index_article"
    external = "https://another.example/politica/sondaggio-human-index_article"
    old = "https://example.com/politica/sondaggio-human-index_old"
    urls = ((article, "2026-12-11"), (external, "2026-12-11"), (old, "2026-10-10"))
    entries = "".join(
        f'<url><loc>{url}</loc><news:news><news:title>Intenzioni di voto Human Index</news:title>'
        f'<news:publication_date>{day}</news:publication_date></news:news></url>'
        for url, day in urls
    )
    fetch = Mock(side_effect={
        root: "<main>Ultime notizie</main>",
        sitemap: '<urlset xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">' + entries + '</urlset>',
        article: '<meta property="article:published_time" content="2026-12-11">'
                 f'<main><h1>Intenzioni di voto Human Index</h1>{BALLOT}</main>',
    }.__getitem__)
    channel = {"url": root, "newsSitemap": sitemap, "links": "^/politica/[^/]+_", "candidate": "human.index"}
    observed = list(article_reports(channel, date(2026, 12, 12), fetch, Mock()))
    assert [poll["url"] for poll in observed] == [article]
    assert [call.args[0] for call in fetch.call_args_list] == [root, sitemap, article]
