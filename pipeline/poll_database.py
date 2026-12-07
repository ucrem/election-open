"""Load the checked-in archive and existing review files into local Supabase."""

from base64 import b64decode, b64encode
import json
import os
import re
from urllib.error import HTTPError
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener


class LocalDatabaseRedirects(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def rpc(name, payload=None):
    url = os.environ.get("SUPABASE_URL", "").rstrip("/")
    key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY")
    address = urlsplit(url)
    if (
        not key or address.scheme != "http"
        or address.hostname not in {"127.0.0.1", "localhost", "::1"}
        or address.username or address.password or address.path or address.query or address.fragment
    ):
        raise RuntimeError("Configure a loopback Supabase URL and the local service role key.")

    request = Request(
        f"{url}/rest/v1/rpc/{name}",
        data=json.dumps(payload or {}).encode("utf-8"),
        headers={"apikey": key, "Authorization": f"Bearer {key}", "Content-Type": "application/json"},
    )
    try:
        with build_opener(LocalDatabaseRedirects()).open(request, timeout=15) as response:
            data = response.read()
            return json.loads(data) if data else None
    except HTTPError as error:
        raise RuntimeError(f"Local Supabase returned HTTP {error.code} for {name}.") from error


def load_pdf(digest):
    encoded = rpc("admin_poll_review_pdf", {"p_digest": digest})
    return b64decode(encoded) if encoded else None


def save_review(data, pdfs, previous):
    if not rpc("save_admin_poll_review", {
        "p_review": data,
        "p_pdfs": {key: b64encode(value).decode("ascii") for key, value in pdfs.items()},
        "p_previous_checked_at": previous.get("checkedAt") if previous else None,
    }):
        raise RuntimeError("The local review was updated by another import. Retry from the latest review.")


def main():
    from pipeline.fetch_polls import HISTORY, REVIEW_DIRECTORY, SNAPSHOT

    data = rpc("admin_poll_datasets")
    if not data.get("current") or not data.get("history"):
        rpc("seed_admin_poll_archive", {
            "p_current": json.loads(SNAPSHOT.read_bytes()),
            "p_history": json.loads(HISTORY.read_bytes()),
        })

    legacy = REVIEW_DIRECTORY / "latest.json"
    if not data.get("review") and legacy.exists():
        review = json.loads(legacy.read_bytes())
        pdfs = {}
        for deposit in review["deposits"]:
            digest = deposit["pdfSha256"]
            if not re.fullmatch(r"[a-f0-9]{64}", digest):
                raise ValueError("Invalid PDF digest in the local review")
            if digest not in pdfs:
                pdfs[digest] = (REVIEW_DIRECTORY / "pdf" / f"{digest}.pdf").read_bytes()
        save_review(review, pdfs, None)

    saved = rpc("admin_poll_datasets")
    print(f"Local Supabase: {len(saved['current']['polls'])} current polls, "
          f"{len(saved['history']['polls'])} historical polls, "
          f"{len((saved.get('review') or {}).get('deposits', []))} draft deposits.")


if __name__ == "__main__":
    main()
