from urllib.error import HTTPError

import pytest

from pipeline import check_program_sources as sources


COALITION_URL = next(url for identifier, _, url in sources.TARGETS if identifier == "coalition-program")
TITLE = "Programma comune della coalizione"
BODY = "Il tavolo di lavoro ha presentato alle delegazioni una proposta per definire insieme le priorità del programma comune."


def test_coalition_digest_is_identical_in_article_and_feed(monkeypatch):
    article = f'<main id="content"><h2>{TITLE}</h2><div class="text-content"><p>{BODY}</p></div></main>'
    monkeypatch.setattr(sources, "fetch_source", lambda url, accept=None: (article.encode(), "text/html"))
    expected, _ = sources.check_source("coalition-program", COALITION_URL)

    feed = f"""<rss><channel>
      <item><link>https://www.piueuropa.eu/un-altro-comunicato</link><title>Altra notizia</title></item>
      <item><link>{COALITION_URL.replace('https:', 'http:')}/</link><title>{TITLE}</title>
        <description><![CDATA[<p>{BODY}</p>]]></description>
      </item>
    </channel></rss>"""

    def blocked_article(url, accept=None):
        if url == COALITION_URL:
            raise HTTPError(url, 403, "Forbidden", {"cf-mitigated": "challenge"}, None)
        assert url == sources.COALITION_FEED
        return feed.encode(), "application/rss+xml"

    monkeypatch.setattr(sources, "fetch_source", blocked_article)
    assert sources.check_source("coalition-program", COALITION_URL) == (
        expected, "stesso comunicato nel feed RSS ufficiale",
    )


def test_unrelated_feed_item_does_not_make_a_blocked_article_available(monkeypatch):
    def blocked_article(url, accept=None):
        if url == COALITION_URL:
            raise HTTPError(url, 403, "Forbidden", {"cf-mitigated": "challenge"}, None)
        feed = f"""<rss><channel><item><link>https://www.piueuropa.eu/un-altro-comunicato</link>
          <title>{TITLE}</title><description>{BODY}</description></item></channel></rss>"""
        return feed.encode(), "application/rss+xml"

    monkeypatch.setattr(sources, "fetch_source", blocked_article)
    with pytest.raises(ValueError, match="HTTP 403.*non è presente nel feed ufficiale"):
        sources.check_source("coalition-program", COALITION_URL)
