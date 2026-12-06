"""Convert the official Istat 2026 generalized boundaries to SVG paths."""

import argparse
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path
from zipfile import ZipFile

import shapefile

from pipeline.build import ROOT

SOURCE = "https://www.istat.it/storage/cartografia/confini_amministrativi/generalizzati/2026/Limiti01012026_g.zip"
OUTPUT = ROOT / "public/data/v1/it/boundaries-2026.json"
HEIGHT = 760
PADDING = 8
REGIONS = "Reg01012026_g/Reg01012026_g_WGS84"
PROVINCES = "ProvCM01012026_g/ProvCM01012026_g_WGS84"


def read_layer(archive, stem):
    files = {suffix: BytesIO(archive.read(f"{stem}.{suffix}")) for suffix in ("shp", "shx", "dbf")}
    return shapefile.Reader(**files, encoding="utf-8")


def geometry(shape, left, top, scale):
    rings = []
    for start, end in zip(shape.parts, [*shape.parts[1:], len(shape.points)]):
        points = []
        for x, y in shape.points[start:end]:
            point = (round((x - left) * scale) + PADDING, round((top - y) * scale) + PADDING)
            if not points or point != points[-1]:
                points.append(point)
        if points and points[0] == points[-1]:
            points.pop()
        if len(set(points)) >= 3:
            rings.append("M" + " ".join(f"{x},{y}" for x, y in points) + "Z")
    if not rings:
        raise ValueError("A territory collapsed during coordinate rounding")
    return "".join(rings)


def build(archive_bytes):
    with ZipFile(BytesIO(archive_bytes)) as archive:
        with read_layer(archive, REGIONS) as regions, read_layer(archive, PROVINCES) as provinces:
            left, bottom, right, top = regions.bbox
            scale = (HEIGHT - 2 * PADDING) / (top - bottom)
            width = round((right - left) * scale) + 2 * PADDING

            def feature(entry, code_field, name_field):
                return {
                    "id": entry.record[code_field],
                    "regionId": entry.record["COD_REG"],
                    "name": entry.record[name_field],
                    "path": geometry(entry.shape, left, top, scale),
                }

            return {
                "source": SOURCE,
                "publisher": "Istat",
                "license": "https://creativecommons.org/licenses/by/4.0/",
                "asOf": "2026-01-01",
                "inputSha256": sha256(archive_bytes).hexdigest(),
                "width": width,
                "height": HEIGHT,
                "regions": sorted(
                    (feature(entry, "COD_REG", "DEN_REG") for entry in regions.iterShapeRecords()),
                    key=lambda entry: entry["id"],
                ),
                "provinces": sorted(
                    (feature(entry, "COD_UTS", "DEN_UTS") for entry in provinces.iterShapeRecords()),
                    key=lambda entry: entry["id"],
                ),
            }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    content = json.dumps(build(args.archive.read_bytes()), ensure_ascii=False, separators=(",", ":")) + "\n"
    if args.check:
        if OUTPUT.read_bytes() != content.encode("utf-8"):
            parser.exit(1, f"{OUTPUT} differs from the generated geometry\n")
    else:
        OUTPUT.parent.mkdir(parents=True, exist_ok=True)
        OUTPUT.write_bytes(content.encode("utf-8"))


if __name__ == "__main__":
    main()
