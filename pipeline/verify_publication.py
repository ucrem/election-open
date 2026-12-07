"""Verify that the public origin serves the same static export as the data commit."""

import argparse
from datetime import datetime, timezone
from hashlib import sha256
import json
from pathlib import Path
from time import sleep
from urllib.error import URLError
from urllib.parse import urlsplit
from urllib.request import Request, urlopen

ASSET_ROOT = "/data/v1/it/"


def verify(expected, manifest, read_asset, commit):
    if manifest.get("commit") != commit:
        raise ValueError(f"Public build identifies commit {manifest.get('commit')!r}; waiting for {commit}")
    if manifest.get("sha256") != expected:
        raise ValueError("The live publication manifest has different snapshot hashes")
    for name, digest in expected.items():
        if sha256(read_asset(name)).hexdigest() != digest:
            raise ValueError(f"The live contents of {name} differ from the build")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--origin", required=True)
    parser.add_argument("--commit", required=True)
    parser.add_argument("--manifest", type=Path, required=True)
    parser.add_argument("--attempts", type=int, default=8)
    args = parser.parse_args()
    origin = urlsplit(args.origin)
    if origin.scheme != "https" or not origin.netloc or origin.path not in ("", "/") or origin.query or origin.fragment:
        parser.error("Provide the HTTPS production origin without a path")
    if args.attempts < 1:
        parser.error("At least one verification attempt is required")
    expected = json.loads(args.manifest.read_bytes())["sha256"]

    def read(name):
        url = args.origin.rstrip("/") + ASSET_ROOT + name
        request = Request(url, headers={"Accept-Encoding": "identity", "Cache-Control": "no-cache"})
        with urlopen(request, timeout=12) as result:
            return result.read()

    for attempt in range(args.attempts):
        try:
            manifest = json.loads(read("publication.json"))
            verify(expected, manifest, read, args.commit)
        except (URLError, TimeoutError, ValueError) as error:
            print(error, flush=True)
            if attempt + 1 == args.attempts:
                raise SystemExit("Unable to confirm the public deployment for the committed snapshot") from error
            sleep(20)
        else:
            print(f"Verified public commit {args.commit} at {datetime.now(timezone.utc).isoformat()}")
            print(f"Production build completed at {manifest['builtAt']}")
            return


if __name__ == "__main__":
    main()
