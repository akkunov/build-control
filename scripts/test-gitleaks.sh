#!/usr/bin/env bash
set -euo pipefail

scanner="$1"
ignore_file="$PWD/.gitleaksignore"
test_dir="$(mktemp -d)"
trap 'rm -rf -- "$test_dir"' EXIT

fixture="design/figma/raw/auth/components.json"
synthetic="$(printf '%s' 'Build Control Gitleaks test fixture' | sha1sum | cut -d ' ' -f 1)"
mkdir -p "$test_dir/design/figma/raw/auth"
printf '{\n  "key": "%s"\n}\n' "$synthetic" > "$test_dir/$fixture"

git -C "$test_dir" init -q
git -C "$test_dir" add "$fixture"
git -C "$test_dir" -c user.name=Gitleaks -c user.email=gitleaks@example.invalid \
  -c commit.gpgsign=false commit -qm 'Add synthetic scanner fixture'

status=0
"$scanner" git --redact=100 --exit-code=42 --log-opts=--all \
  --gitleaks-ignore-path="$ignore_file" --report-format=json \
  --report-path="$test_dir/report.json" "$test_dir" || status=$?
test "$status" -eq 42
node - "$test_dir/report.json" "$fixture" <<'JS'
const { readFileSync } = require("node:fs");
const [, , reportPath, fixture] = process.argv;
const findings = JSON.parse(readFileSync(reportPath, "utf8"));
const detected = findings.some(
  ({ RuleID, File, StartLine }) =>
    RuleID === "generic-api-key" && File === fixture && StartLine === 2,
);
if (!detected) process.exitCode = 1;
JS
