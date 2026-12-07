from hashlib import sha256

import pytest

from pipeline.verify_publication import verify


def test_live_commit_is_confirmed_only_when_served_asset_bytes_agree():
    assets = {"national-polls.json": b'{"polls": []}'}
    hashes = {name: sha256(value).hexdigest() for name, value in assets.items()}
    verify(hashes, {"commit": "new", "sha256": hashes}, assets.get, "new")
    with pytest.raises(ValueError, match="waiting for new"):
        verify(hashes, {"commit": "old", "sha256": hashes}, assets.get, "new")
    with pytest.raises(ValueError, match="live contents"):
        verify(hashes, {"commit": "new", "sha256": hashes}, lambda _name: b"old", "new")
