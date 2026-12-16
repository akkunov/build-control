"""Bounded transport for 32 shell preview PNGs and their manifest."""
import base64
import hashlib
import io
import json
from pathlib import Path
import re
import struct
import sys
import zipfile

EXPECTED = {
    f"{role}-{lang}-{theme}-{width}.png": (width, height)
    for role in ("DIR", "ENG", "BRG", "WH")
    for lang in ("ru", "ky")
    for theme in ("light", "dark")
    for width, height in ((1440, 960), (390, 900))
}
FILES = set(EXPECTED) | {"manifest.json"}
LIMIT = 8 * 1024 * 1024


def digest(data):
    return hashlib.sha256(data).hexdigest()


def validate(data):
    if not 0 < len(data) <= LIMIT:
        raise ValueError("Invalid archive size")
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        if len(z.namelist()) != len(FILES) or set(z.namelist()) != FILES:
            raise ValueError("Invalid archive entries")
        if sum(entry.file_size for entry in z.infolist()) > 2 * LIMIT:
            raise ValueError("Invalid content size")
        manifest = json.loads(z.read("manifest.json"))
        if not re.fullmatch("[a-f0-9]{40}", manifest["sha"]):
            raise ValueError("Missing source SHA")
        rows = manifest["captures"]
        if len(rows) != 32 or {row["name"] for row in rows} != set(EXPECTED):
            raise ValueError("Invalid capture matrix")
        for row in rows:
            name = row["name"]
            png = z.read(name)
            if not png.startswith(b"\x89PNG\r\n\x1a\n") or digest(png) != row["sha256"]:
                raise ValueError(name)
            if struct.unpack(">II", png[16:24]) != EXPECTED[name]:
                raise ValueError(name)
        return manifest


def emit(folder):
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        for name in sorted(FILES):
            p = folder / name
            if p.is_symlink():
                raise ValueError(name)
            z.writestr(name, p.read_bytes())
    data = buf.getvalue()
    validate(data)
    print("BC_SHELL_SHA", digest(data))
    for i in range(0, len(data), 2304):
        print("BC_SHELL_DATA", base64.b64encode(data[i:i+2304]).decode())


def recover(log, output):
    text = log.read_text(encoding="utf-8")
    data = base64.b64decode("".join(re.findall(r"BC_SHELL_DATA ([\w+/=]+)", text)), validate=True)
    if re.findall(r"BC_SHELL_SHA ([a-f0-9]{64})", text) != [digest(data)]:
        raise ValueError("Log checksum mismatch")
    manifest = validate(data)
    with output.open("xb") as f:
        f.write(data)
    print(manifest["sha"], digest(data), "32 verified PNGs")


if __name__ == "__main__":
    if sys.argv[1] == "emit":
        emit(Path(sys.argv[2]))
    elif sys.argv[1] == "recover":
        recover(Path(sys.argv[2]), Path(sys.argv[3]))
    else:
        raise ValueError("Unknown command")
