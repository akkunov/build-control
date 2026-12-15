"""Quota-independent transport for generated Overlay Chrome PNG evidence.
Emit a bounded, checksummed ZIP in a CI log; recover from a raw job log or logs ZIP.
No source files, credentials, or arbitrary directories are included.
"""
import argparse
import base64
import hashlib
import io
import re
import sys
import zipfile
from pathlib import Path

PREFIX = "BC_OVERLAY_CHROME_V1"
NAMES = {
    f"{lang}-{theme}-{density}-{variant}.png"
    for lang in ("ru", "ky")
    for theme in ("light", "dark")
    for density in ("desktop", "mobile")
    for variant in ("header-default", "header-no-close", "footer-default",
                    "footer-loading", "footer-destructive", "footer-single")
}
LIMIT = 2 * 1024 * 1024
CHUNK = 3072


def digest(data):
    return hashlib.sha256(data).hexdigest()


def validate(data):
    if not 0 < len(data) <= LIMIT:
        raise ValueError("Evidence ZIP exceeds size bound or is empty")
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        entries = z.infolist()
        if len(entries) != len(NAMES) or {e.filename for e in entries} != NAMES:
            raise ValueError("Expected exactly 48 named PNGs")
        if sum(e.file_size for e in entries) > 8 * LIMIT:
            raise ValueError("Uncompressed size exceeds bound")
        if z.testzip() is not None:
            raise ValueError("CRC check failed")
        for entry in entries:
            if not z.read(entry).startswith(b"\x89PNG\r\n\x1a\n"):
                raise ValueError(f"Not a PNG: {entry.filename}")


def emit(directory, sha):
    if not re.fullmatch(r"[0-9a-f]{40}", sha):
        raise ValueError("Expected exact Git SHA")
    files = {p.name: p for p in directory.glob("*.png")}
    if set(files) != NAMES:
        raise ValueError("Expected exactly 48 named screenshots")
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        for name in sorted(NAMES):
            z.writestr(name, files[name].read_bytes())
    data = buf.getvalue()
    validate(data)
    encoded = base64.b64encode(data).decode("ascii")
    chunks = [encoded[i:i+CHUNK] for i in range(0, len(encoded), CHUNK)]
    print(f"{PREFIX} BEGIN {sha} {digest(data)} {len(data)} {len(chunks)}")
    for index, chunk in enumerate(chunks, 1):
        print(f"{PREFIX} PART {index:05d} {chunk}")
    print(f"{PREFIX} END {digest(data)}")


def recover(log, output, sha):
    if output.exists():
        raise FileExistsError("Preserve previous evidence; choose a new output")
    if zipfile.is_zipfile(log):
        with zipfile.ZipFile(log) as z:
            text = "\n".join(z.read(p).decode("utf-8", "replace") for p in z.namelist() if p.endswith(".txt"))
    else:
        text = log.read_text(encoding="utf-8", errors="replace")
    pattern = re.compile(rf"{PREFIX} BEGIN ([0-9a-f]{{40}}) ([0-9a-f]{{64}}) (\d+) (\d+)\s*$", re.M)
    matches = [m for m in pattern.finditer(text) if m.group(1) == sha]
    if len(matches) != 1:
        raise ValueError("Expected exactly one evidence block for specified SHA")
    m = matches[0]
    checksum, size, count = m.group(2), int(m.group(3)), int(m.group(4))
    if not 0 < size <= LIMIT or not 0 < count <= (4 * LIMIT // 3 + CHUNK) // CHUNK:
        raise ValueError("Invalid size or chunk count")
    end = re.search(rf"{PREFIX} END ([0-9a-f]{{64}})\s*$", text[m.end():], re.M)
    if not end or end.group(1) != checksum:
        raise ValueError("Missing or mismatched end marker")
    block = text[m.end():m.end()+end.start()]
    parts = re.findall(rf"{PREFIX} PART (\d{{5}}) ([A-Za-z0-9+/=]+)\s*$", block, re.M)
    if [int(index) for index, _ in parts] != list(range(1, count+1)):
        raise ValueError("Missing, duplicate, or out-of-order chunks")
    if any(len(part) > CHUNK for _, part in parts):
        raise ValueError("Oversized chunk")
    data = base64.b64decode("".join(part for _, part in parts), validate=True)
    if len(data) != size or digest(data) != checksum:
        raise ValueError("Evidence checksum or size mismatch")
    validate(data)
    with output.open("xb") as f:
        f.write(data)
    print(f"Recovered 48 PNGs: {output}; SHA-256 {checksum}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="command", required=True)
    e = sub.add_parser("emit")
    e.add_argument("directory", type=Path)
    e.add_argument("--sha", required=True)
    r = sub.add_parser("recover")
    r.add_argument("log", type=Path)
    r.add_argument("output", type=Path)
    r.add_argument("--sha", required=True)
    args = parser.parse_args()
    if args.command == "emit":
        emit(args.directory, args.sha)
    else:
        recover(args.log, args.output, args.sha)


if __name__ == "__main__":
    main()
