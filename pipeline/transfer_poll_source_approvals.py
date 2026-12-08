"""Transfer existing source poll approvals between ElectionOpen databases."""

import argparse
from hashlib import sha256
import json
from pathlib import Path

from pipeline.poll_database import rpc
from pipeline.poll_source_catalog import SERIES


def approvals_digest(approvals):
    payload = json.dumps(approvals, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    return sha256(payload.encode("utf-8")).hexdigest()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("operation", choices=("export", "check", "apply"))
    parser.add_argument("manifest", type=Path)
    parser.add_argument("--expected-count", type=int)
    args = parser.parse_args()

    if args.operation == "export":
        approvals = rpc("export_poll_source_approvals")
    else:
        manifest = json.loads(args.manifest.read_bytes())
        approvals = manifest.get("approvals")
        if manifest.get("version") != 1 or manifest.get("sha256") != approvals_digest(approvals):
            parser.error("The manifest version or checksum is invalid.")
    if not isinstance(approvals, list) or not approvals:
        parser.error("The manifest must contain existing approvals.")
    if args.expected_count is not None and len(approvals) != args.expected_count:
        parser.error(f"Expected {args.expected_count} approvals, found {len(approvals)}.")

    if args.operation == "export":
        manifest = {"version": 1, "sha256": approvals_digest(approvals), "approvals": approvals}
        args.manifest.parent.mkdir(parents=True, exist_ok=True)
        with args.manifest.open("x", encoding="utf-8", newline="\n") as output:
            json.dump(manifest, output, ensure_ascii=False, indent=2)
            output.write("\n")
        print(f"Exported {len(approvals)} approvals. SHA-256: {manifest['sha256']}")
    else:
        result = rpc("transfer_poll_source_approvals", {
            "p_approvals": approvals,
            "p_series": list(SERIES.values()),
            "p_apply": args.operation == "apply",
        })
        print(f"{'Applied' if result['applied'] else 'Checked'} {len(approvals)} approvals. "
              f"New: {result['new']}. Already present: {result['alreadyPresent']}.")


if __name__ == "__main__":
    main()
