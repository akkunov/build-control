#!/usr/bin/env python3
"""Print exactly one task contract or live registry entry; read-only, stdlib."""
import argparse
import json
from pathlib import Path
import re

root = Path(__file__).resolve().parents[1]
p = argparse.ArgumentParser()
p.add_argument("task")
p.add_argument("--registry", action="store_true")
a = p.parse_args()
if not re.fullmatch(r"DEV-\d{2}\.\d+[a-z]?", a.task):
    p.error("invalid task id")
registry = json.loads((root / "docs/tasks/registry.json").read_text(encoding="utf-8"))
matches = [t for t in registry["tasks"] if t["id"] == a.task]
if len(matches) != 1:
    p.error("unknown or duplicate task")
if a.registry:
    print(json.dumps(matches[0], ensure_ascii=False, indent=2))
else:
    context = root / "docs/tasks/context" / (a.task + ".md")
    if not context.is_file():
        context = root / "docs/specifications" / (a.task + ".md")
    print(context.read_text(encoding="utf-8"), end="")
