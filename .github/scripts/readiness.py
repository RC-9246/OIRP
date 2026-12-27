"""Validate per-platform release evidence. The default checks structure only."""
import argparse
from collections import Counter
import os
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[2]
DOCS = ROOT / "docs"
TARGETS = ("macOS arm64", "Windows x64", "Web")
STATES = ("PASS", "AUTO", "PART", "OPEN", "FAIL")
ID = re.compile(r"^\| ([A-Z]\d{2}) \|", re.MULTILINE)


def matrix(reference, table, documents=DOCS):
    refs = ID.findall(reference)
    required = set(refs)
    minimum = {f"{group}{i:02}" for group, count in {
        "E": 3, "L": 2, "R": 1, "W": 1, "G": 1, "Q": 7, "U": 10, "S": 3, "M": 3
    }.items() for i in range(1, count + 1)}
    if not minimum.issubset(required) or len(refs) != len(required):
        raise ValueError("Missing or duplicate official scope ID")
    required.update(f"P{i:02}" for i in range(1, 10))
    rows = {}
    for line in table.splitlines():
        if not ID.match(line):
            continue
        values = [v.strip() for v in line.strip("|").split("|")]
        if len(values) != 6 or not all(values):
            raise ValueError("Every row needs a scope, three platform states and evidence")
        key, _, *states, evidence = values
        if key in rows or any(s not in STATES for s in states):
            raise ValueError(f"Invalid or duplicate platform status for {key}")
        if "PASS" in states and not re.search(r"\]\((?!#)[^)\s]+\)", evidence):
            raise ValueError(f"PASS requires a traceable evidence link for {key}")
        rows[key] = states
    if set(rows) != required:
        raise ValueError("Unexpected or missing IDs " + ", ".join(sorted(set(rows) ^ required)))
    for href in re.findall(r"\]\(([^)]+)\)", table):
        link = href.split("#")[0]
        if not link or link.startswith("https://"):
            continue
        path = (documents / link).resolve()
        if ROOT not in path.parents or not path.is_file():
            raise ValueError("Missing evidence file " + link)
    return rows


def summary(rows):
    lines = ["## OIRP release readiness", ""]
    open_cells = 0
    for i, platform in enumerate(TARGETS):
        counts = Counter(row[i] for row in rows.values())
        open_cells += len(rows) - counts["PASS"]
        lines.append("- " + platform + " — " + ", ".join(f"{counts[k]} {k}" for k in STATES))
    verdict = ("Hold stable release" if open_cells else "Ready for final human review")
    lines.extend(["", f"**{verdict}.** {open_cells} of {len(rows)*3} platform checks still lack complete evidence."])
    return "\n".join(lines), open_cells


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--require-stable", action="store_true")
    args = parser.parse_args()
    rows = matrix((DOCS / "official-matrix.md").read_text(encoding="utf-8"),
                  (DOCS / "release-gate.md").read_text(encoding="utf-8"))
    message, pending = summary(rows)
    print(message)
    if os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as f:
            print(message, file=f)
    if pending and args.require_stable:
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
