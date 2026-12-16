"""Package, recover and compare static Storybook evidence without updating baselines."""
import base64
import hashlib
import io
import json
import os
from pathlib import Path
import re
import struct
import sys
import zipfile

STATES = "form approve info drawer-details sheet-actions popover-info feedback system-states".split()
CORE = "--core" in sys.argv
if CORE:
    sys.argv.remove("--core")
    STATES = [
        "foundation--typography",
        "foundation--semantic-colors",
        "foundation--layout-tokens",
        "controls--button",
        "controls--icon-button",
        "controls--input",
        "controls--select",
        "controls--checkbox",
        "controls--radio",
        "controls--switch",
        "data-display--cards",
        "data-display--badges",
        "data-display--progress-variants",
        "data-display--mobile-records",
        "data-display--pagination-states",
        "data-display--table-states",
        "data-display--filters",
        "data-display--cells-and-rows",
    ]
    shard = os.environ.get("BC_CORE_SHARD")
    if shard is not None:
        if not re.fullmatch("[0-5]", shard):
            raise ValueError("Invalid shard")
        start = int(shard) * 3
        STATES = STATES[start:start+3]
PREFIX = "BC_CORE" if CORE else "BC_VISUAL"
EXPECTED = {f"{s}-{lang}-{theme}-{width}.png": (s, lang, theme, width)
            for s in STATES for lang in ("ru", "ky")
            for theme in ("light", "dark") for width in (390, 1440)}
FILES = set(EXPECTED) | {"manifest.json"}
LIMIT = 32 * 1024 * 1024


def digest(data):
    return hashlib.sha256(data).hexdigest()


def validate(data):
    if len(data) > LIMIT:
        raise ValueError("Oversized archive")
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        if len(z.namelist()) != len(FILES) or set(z.namelist()) != FILES:
            raise ValueError("Unexpected files")
        if sum(e.file_size for e in z.infolist()) > LIMIT * 2:
            raise ValueError("Oversized contents")
        m = json.loads(z.read("manifest.json"))
        if not re.fullmatch("[0-9a-f]{40}", m["sha"]) or not m["browser"]:
            raise ValueError("Missing provenance")
        rows = m["captures"]
        if len(rows) != len(EXPECTED) or {r["name"] for r in rows} != set(EXPECTED):
            raise ValueError("Incomplete matrix")
        for r in rows:
            name = r["name"]
            if CORE and r["story"] != "build-control-" + r["state"]:
                raise ValueError(name)
            if tuple(r[k] for k in ("state", "language", "theme", "width")) != EXPECTED[name]:
                raise ValueError(name)
            png = z.read(name)
            if not png.startswith(b"\x89PNG\r\n\x1a\n") or digest(png) != r["sha256"]:
                raise ValueError(name)
            if struct.unpack(">II", png[16:24]) != (r["width"], r["height"]):
                raise ValueError(name)
        return m


def combine(target, paths):
    if not CORE or shard is not None or len(paths) != 6:
        raise ValueError("Expected six --core archives without BC_CORE_SHARD")
    meta = None
    rows = []
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as out:
        for i, path in enumerate(paths):
            with zipfile.ZipFile(path) as z:
                names = {n for n, case in EXPECTED.items() if case[0] in STATES[3*i:3*i+3]}
                if set(z.namelist()) != names | {"manifest.json"} or len(z.namelist()) != 25:
                    raise ValueError(path)
                if sum(e.file_size for e in z.infolist()) > LIMIT:
                    raise ValueError(path)
                info = json.loads(z.read("manifest.json"))
                batch = info.pop("captures")
                if {r["name"] for r in batch} != names or (meta is not None and meta != info):
                    raise ValueError(path)
                meta = info
                rows.extend(batch)
                for name in sorted(names):
                    out.writestr(name, z.read(name))
        out.writestr("manifest.json", json.dumps(dict(meta, captures=rows), indent=2))
    data = buf.getvalue()
    validate(data)
    with target.open("xb") as f:
        f.write(data)
    print(digest(data), len(rows), "verified PNGs")


def main(command, source, target=None):
    if command == "pack":
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
            for name in sorted(FILES):
                path = source / name
                if path.is_symlink():
                    raise ValueError(name)
                z.writestr(name, path.read_bytes())
        data = buf.getvalue()
    elif command == "emit":
        data = source.read_bytes()
        validate(data)
        print(PREFIX + "_SHA", digest(data))
        for i in range(0, len(data), 2304):
            print(PREFIX + "_DATA", base64.b64encode(data[i:i+2304]).decode())
        return
    elif command == "recover":
        log = source.read_text(encoding="utf-8")
        data = base64.b64decode("".join(re.findall(PREFIX + r"_DATA ([\w+/=]+)", log)), validate=True)
        if re.findall(PREFIX + r"_SHA ([a-f0-9]{64})", log) != [digest(data)]:
            raise ValueError("Log checksum mismatch")
    elif command == "compare":
        a, b = (validate(p.read_bytes()) for p in (source, target))
        if (a["browser"], a["viewportHeight"]) != (b["browser"], b["viewportHeight"]):
            raise ValueError("Incompatible browser or viewport")
        before = {r["name"]: r for r in a["captures"]}
        changed = [r["name"] for r in b["captures"] if r != before[r["name"]]]
        print(json.dumps(dict(reference=a["sha"], candidate=b["sha"], changed=changed,
                              matched=len(EXPECTED)-len(changed))))
        sys.exit(int(bool(changed)))
    else:
        raise ValueError(command)
    m = validate(data)
    with target.open("xb") as out:
        out.write(data)
    print(m["sha"], digest(data), len(EXPECTED), "verified PNGs")


if __name__ == "__main__":
    paths = [Path(p) for p in sys.argv[2:]]
    if sys.argv[1] == "combine":
        combine(paths[0], paths[1:])
    else:
        main(sys.argv[1], *paths)
