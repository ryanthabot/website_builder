"""Fills the marked blanks in a site built from the kit's starter.

usage:  python fill_in.py <site folder>

It reads FILL-IN.json in that folder and replaces every {{blank}} in the site's
text files with its value. It changes nothing else. Prices are set by hand in
public/pricing.js. The sheet repeats the eight prices the page prints without
JavaScript, and the kit's checks confirm that the two agree.

Run it once, when the sheet is complete. Afterwards, edit the site's files
directly. It exits with 1 if anything is still unfilled, so it can also be run
as a check. It needs only standard Python.
"""
import json
import os
import re
import sys

root = os.path.abspath(sys.argv[1])
sheet_path = os.path.join(root, "FILL-IN.json")
TEXT_FILES = (".html", ".css", ".js", ".txt", ".xml", ".jsonc", ".md", ".webmanifest")
SKIP_FOLDERS = ("images", "fonts", ".git", ".wrangler", "node_modules")
BLANK = re.compile(r"\{\{([a-z0-9_]+)\}\}")

if not os.path.isfile(sheet_path):
    print("No FILL-IN.json in %s. Copy the kit's starter folder, and fill in its sheet." % root)
    sys.exit(1)
try:
    with open(sheet_path, encoding="utf-8") as fh:
        sheet = json.load(fh)
except ValueError as e:
    print("FILL-IN.json is not valid JSON: %s" % e)
    sys.exit(1)
if not isinstance(sheet, dict):
    print("FILL-IN.json must hold one object: a name and a value for each blank.")
    sys.exit(1)

# Lines whose name starts with an underscore are hints.
values = {k: v for k, v in sheet.items() if not k.startswith("_")}

# Every text file in the site, and the blanks in each.
files = []
for folder, subfolders, names in os.walk(root):
    subfolders[:] = [s for s in subfolders if s not in SKIP_FOLDERS]
    for name in sorted(names):
        path = os.path.join(folder, name)
        if path == sheet_path or not name.endswith(TEXT_FILES):
            continue
        with open(path, encoding="utf-8", newline="") as fh:
            files.append((path, fh.read()))

needed = {}   # blank -> how many places it is used
for _, text in files:
    for m in BLANK.finditer(text):
        needed[m.group(1)] = needed.get(m.group(1), 0) + 1

if not needed:
    print("OK: no blanks remain in %s" % root)
    sys.exit(0)

problems = []
unknown = sorted(b for b in needed if b not in values)
if unknown:
    problems.append("blanks in the site that the sheet does not list: " + ", ".join(unknown))
empty = sorted(b for b in needed if b in values and str(values[b]).strip() == "")
if empty:
    problems.append("not filled in yet: " + ", ".join("%s (%d place%s)" % (b, needed[b], "" if needed[b] == 1 else "s") for b in empty))
self_referring = sorted(b for b in needed if b in values and "{{" in str(values[b]))
if self_referring:
    problems.append("values that still contain a blank: " + ", ".join(self_referring))
not_numbers = sorted(b for b in needed if b in values and isinstance(values[b], (list, dict)))
if not_numbers:
    problems.append("values must be a single piece of text, not a list or an object: " + ", ".join(not_numbers))

if problems:
    print("NOT FILLED IN (%d blanks in %d places):" % (len(needed), sum(needed.values())))
    for p in problems:
        print("  - " + p)
    sys.exit(1)

changed = 0
for path, text in files:
    filled = BLANK.sub(lambda m: str(values[m.group(1)]), text)
    if filled != text:
        with open(path, "w", encoding="utf-8", newline="") as fh:
            fh.write(filled)
        changed += 1
        print("  filled  %s" % os.path.relpath(path, root))

unused = sorted(k for k in values if k not in needed)
orphan_hints = sorted(k[1:] for k in sheet if k.startswith("_") and k[1:] not in values)
print("Filled %d blanks in %d places, in %d files." % (len(needed), sum(needed.values()), changed))
if unused:
    print("Note: in the sheet but not used anywhere in the site: " + ", ".join(unused))
if orphan_hints:
    print("Note: hints with nothing to describe: " + ", ".join("_" + k for k in orphan_hints))
