"""Proves that the kit works on its own.

usage:  python prove_kit.py [scratch folder]

It shows four things:
 1. The untouched starter is refused by every check, because its blanks remain.
 2. A copy of the starter can be filled in completely, using the fictional
    business in example-answers.json.
 3. Every check passes on that filled copy.
 4. Each check still reports a fault when one is planted. The faults are planted
    one at a time, in fresh copies.

It needs Python with Pillow (the kit's photo step needs it too) and Node.
Nothing is sent anywhere, and nothing outside the scratch folder is changed.
The filled copy and its sample emails are left in the scratch folder to be
opened and looked at.
"""
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile

try:
    from PIL import Image
except ImportError:
    print("This proof needs Python with Pillow. Install it with: python -m pip install pillow")
    sys.exit(2)

SCRIPTS = os.path.dirname(os.path.abspath(__file__))
KIT = os.path.dirname(SCRIPTS)
STARTER = os.path.join(KIT, "starter")
PY = [sys.executable, "-I"]

scratch = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else tempfile.mkdtemp(prefix="kit-proof-")
os.makedirs(scratch, exist_ok=True)
print("kit:     " + KIT)
print("scratch: " + scratch)
print()


def run(cmd):
    r = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
    return r.returncode, (r.stdout + r.stderr)


def script(name):
    return os.path.join(SCRIPTS, name)


def node(name, site, *more):
    return run(["node", script(name), site, *more])


def fresh(name):
    """A copy of the starter, with nothing filled in."""
    path = os.path.join(scratch, name)
    shutil.rmtree(path, ignore_errors=True)
    shutil.copytree(STARTER, path)
    return path


def filled(name):
    """A copy of the starter filled in with the fictional business, the way a
    real site would be: the sheet filled in, fill_in.py run, the prices typed
    into pricing.js, and every placeholder photo replaced."""
    path = fresh(name)
    with open(script("example-answers.json"), encoding="utf-8") as fh:
        example = json.load(fh)
    with open(os.path.join(path, "FILL-IN.json"), encoding="utf-8") as fh:
        sheet = json.load(fh)
    missing = sorted(k for k in sheet if not k.startswith("_") and k not in example["values"])
    extra = sorted(k for k in example["values"] if k not in sheet)
    if missing or extra:
        raise SystemExit("example-answers.json and the starter's FILL-IN.json disagree.\n  missing: %s\n  extra: %s" % (missing, extra))
    for key in sheet:
        if not key.startswith("_"):
            sheet[key] = example["values"][key]
    with open(os.path.join(path, "FILL-IN.json"), "w", encoding="utf-8") as fh:
        json.dump(sheet, fh, indent=2, ensure_ascii=False)
    code, out = run(PY + [script("fill_in.py"), path])
    if code != 0:
        raise SystemExit("fill_in.py could not fill the copy:\n" + out)

    # The prices, typed into pricing.js.
    price_file = os.path.join(path, "public", "pricing.js")
    with open(price_file, encoding="utf-8") as fh:
        prices = fh.read()
    table = "\n".join("  %s: { %s }," % (size, ", ".join("%s: %d" % kv for kv in rates.items()))
                      for size, rates in example["prices"]["SIZE_PRICES"].items())
    prices, n = re.subn(r"(export const SIZE_PRICES = \{\n).*?(\n\};)", lambda m: m.group(1) + table + m.group(2), prices, count=1, flags=re.S)
    if n != 1:
        raise SystemExit("could not find SIZE_PRICES in the starter's pricing.js")
    flat = example["prices"]["FLAT_RATE"]
    prices, n = re.subn(r"export const FLAT_RATE = \{[^}]*\};", "export const FLAT_RATE = { low: %d, high: %d };" % (flat["low"], flat["high"]), prices, count=1)
    if n != 1:
        raise SystemExit("could not find FLAT_RATE in the starter's pricing.js")
    with open(price_file, "w", encoding="utf-8", newline="") as fh:
        fh.write(prices)

    # Real photos in place of the grey placeholders. Any change to the file will
    # do for the proof: re-saving at another quality makes every one different.
    images = os.path.join(path, "public", "images")
    for name_ in os.listdir(images):
        with Image.open(os.path.join(images, name_)) as im:
            im.load()
            if name_.endswith(".webp"):
                im.save(os.path.join(images, name_), "WEBP", quality=60, method=4)
            else:
                im.save(os.path.join(images, name_), "JPEG", quality=60)
    return path


def read(path):
    with open(path, encoding="utf-8", newline="") as fh:
        return fh.read()


def write(path, text):
    with open(path, "w", encoding="utf-8", newline="") as fh:
        fh.write(text)


def edit(site, rel, old, new, count=1):
    path = os.path.join(site, rel)
    text = read(path)
    if text.count(old) < count:
        raise SystemExit("planted fault not applied: %s (%s)" % (rel, old[:50]))
    write(path, text.replace(old, new, count))


def lines_starting(out, prefix):
    return [l.strip()[len(prefix):].strip() for l in out.splitlines() if l.strip().startswith(prefix)]


results = []


def record(ok, name, detail):
    results.append((ok, name, detail))
    print(("PASS  " if ok else "FAIL  ") + name)
    print("        " + detail[:500].replace("\n", " | "))


# ------------------------------------------------------------------ 1. the untouched starter
code, out = run(PY + [script("fill_in.py"), STARTER])
record(code == 1 and "not filled in yet" in out, "fill_in.py refuses the untouched starter", out.splitlines()[0] if out else "")
code, out = run(PY + [script("check_site.py"), STARTER])
found = lines_starting(out, "- ")
record(code == 1 and len(found) == 2 and any("blanks still to fill in" in f for f in found) and any("grey placeholders" in f for f in found),
       "check_site.py refuses the untouched starter for blanks and placeholder photos, and for nothing else", "%d problem(s): %s" % (len(found), "; ".join(f[:60] for f in found)))
code, out = node("list_estimates.mjs", STARTER)
record(code == 1 and "blanks to fill in" in out, "list_estimates.mjs refuses the untouched starter", out.splitlines()[0] if out else "")
code, out = node("worker_test.mjs", STARTER)
record(code == 1 and "blanks to fill in" in out, "worker_test.mjs refuses the untouched starter", out.splitlines()[0] if out else "")

# ------------------------------------------------------------- 2 and 3. a copy, filled in completely
try:
    site = filled(os.path.join("filled", "site"))
except SystemExit as e:
    record(False, "the starter can be filled in completely", str(e))
    site = None
if site:
    code, out = run(PY + [script("fill_in.py"), site])
    record(code == 0 and "no blanks remain" in out, "the starter can be filled in completely: no blank remains", out.strip().splitlines()[-1] if out.strip() else "")
    code, out = run(PY + [script("check_site.py"), site])
    record(code == 0 and out.strip().endswith("Worker config and imports"), "check_site.py passes the filled copy", out.strip().splitlines()[-1])
    code, out = node("list_estimates.mjs", site)
    record(code == 0 and "Every range runs lowest to highest" in out, "list_estimates.mjs passes the filled copy", out.strip().splitlines()[-1])
    emails = os.path.join(scratch, "filled", "emails")
    code, out = node("worker_test.mjs", site, emails)
    summary = [l for l in out.splitlines() if "passed," in l]
    record(code == 0 and summary and summary[-1].strip().endswith("0 failed"), "worker_test.mjs passes the filled copy", summary[-1].strip() if summary else out[-300:])
    print("        the filled site and its sample emails are in " + os.path.join(scratch, "filled"))

# --------------------------------------------------------------- 4. each check reports a planted fault

# ---- check_site.py
bad = filled(os.path.join("faults", "blank-left"))
write(os.path.join(bad, "public", "index.html"), read(os.path.join(bad, "public", "index.html")).replace("Greenstripe Lawn Care", "{{business_name}}", 1))
code, out = run(PY + [script("check_site.py"), bad]
                )
record(code == 1 and "blanks still to fill in" in out, "check_site.py reports a blank left behind", "; ".join(f[:70] for f in lines_starting(out, "- ")))

bad = filled(os.path.join("faults", "placeholder-left"))
shutil.copy2(os.path.join(STARTER, "public", "images", "og.jpg"), os.path.join(bad, "public", "images", "og.jpg"))
code, out = run(PY + [script("check_site.py"), bad])
record(code == 1 and "grey placeholders" in out and "og.jpg" in out, "check_site.py reports a placeholder photo left in place", "; ".join(f[:70] for f in lines_starting(out, "- ")))

bad = filled(os.path.join("faults", "broken-page"))
edit(bad, "public/index.html", '<a href="#services">Services</a>', '<a href="#servcies">Services</a>')            # dangling link
edit(bad, "public/index.html", "images/service-1-720.webp", "images/service-1-999.webp")                          # missing file
edit(bad, "public/index.html", '<p class="hero-chip hero-chip--price">', '<p class="hero-chip hero-chip--price"><span>')  # unclosed
edit(bad, "public/index.html", '<h1 class="hero-title"', '<h1 class="a"><h1 class="hero-title"')                  # two h1
edit(bad, "public/index.html", '<img src="images/owner-avatar.webp" width="160" height="160" alt=""', '<img src="images/owner-avatar.webp" width="160" height="160"')  # no alt
edit(bad, "public/index.html", '<label for="email">Email</label>', '<span>Email</span>')                          # no label
edit(bad, "public/index.html", '<script type="module" src="script.js">', '<script src="script.js">')            # import without module
os.remove(os.path.join(bad, "public", "images", "service-2-480.webp"))                                           # referenced file removed
write(os.path.join(bad, "public", "images", "unused-photo.webp"), "x")                                           # unused file
os.makedirs(os.path.join(bad, "functions", "api"))                                                               # Pages folder left behind
write(os.path.join(bad, "functions", "api", "old.js"), "export function onRequest() {}")
os.remove(os.path.join(bad, "wrangler.jsonc"))                                                                   # config missing
code, out = run(PY + [script("check_site.py"), bad])
found = lines_starting(out, "- ")
expected = ("#servcies", "service-1-999.webp", "unclosed", "2 h1", "without an alt", "without a label",
            'type="module"', "service-2-480.webp", "unused-photo.webp", "functions", "wrangler.jsonc is missing")
record(code == 1 and len(found) == 11 and all(any(k in f for f in found) for k in expected),
       "check_site.py reports all 11 planted page faults, and nothing else", "%d problem(s)" % len(found))

bad = filled(os.path.join("faults", "broken-worker"))
edit(bad, "src/emails.js", 'from "../public/pricing.js"', 'from "../public/nope.js"')                            # broken import
edit(bad, "wrangler.jsonc", '"main": "src/index.js"', '"main": "src/missing.js"')                                # main missing
with open(os.path.join(bad, "wrangler.jsonc"), "a", encoding="utf-8") as fh:                                     # still valid
    fh.write("\n// a trailing comment\n")
code, out = run(PY + [script("check_site.py"), bad]
                )
found = lines_starting(out, "- ")
record(code == 1 and len(found) == 2 and any("nope.js" in f for f in found) and any("missing.js" in f for f in found),
       "check_site.py reports a broken Worker setup (2 problems)", "; ".join(found))

# ---- list_estimates.mjs
bad = filled(os.path.join("faults", "price-still-zero"))
edit(bad, "public/pricing.js", "once: 60,", "once: 0,")
code, out = node("list_estimates.mjs", bad)
record(code == 1 and "still 0" in out, "list_estimates.mjs reports a price left at 0", out.splitlines()[0].strip() if out else "")

bad = filled(os.path.join("faults", "range-reversed"))
edit(bad, "public/pricing.js", "const range = `${money(low)} to ${money(high)}`;", "const range = `${money(high)} or ${money(low)}`;")
code, out = node("list_estimates.mjs", bad)
record(code == 1 and "PROBLEM" in out, "list_estimates.mjs reports a range written high to low with 'or'", out.strip().splitlines()[-1])

# ---- worker_test.mjs, one fault per copy
FAULTS = [
    ("customer email never sent", "src/inquiry.js",
     "const copySent = await sendEmail(env, email, customerEmail(details), { replyTo: INBOX });",
     "const copySent = false;  // customer confirmation removed",
     ("exactly two calls", "the visitor is emailed second", "reports that the visitor's copy was sent")),
    ("typed name put into the business email unescaped", "src/emails.js",
     '["Name", esc(name)],', '["Name", name],',
     ("plain text in the business's email", "no live tag from the form reaches the business's email")),
    ("step always lost, so the price is always 'From'", "src/inquiry.js",
     'homeSizeId: (homeSize(ID(body.home_size)) || {}).id || "",', 'homeSizeId: "made-up",',
     ("both emails show",)),
    ("reply-to dropped on the business email", "src/inquiry.js",
     "await sendEmail(env, INBOX, businessEmail(details), { replyTo: email });",
     'await sendEmail(env, INBOX, businessEmail(details), { replyTo: "" });',
     ("replying to the business email reaches the visitor",)),
    ("range written high to low with 'or'", "public/pricing.js",
     "const range = `${money(low)} to ${money(high)}`;", "const range = `${money(high)} or ${money(low)}`;",
     ("no email shows 'A or B'", "a range, lowest first")),
    ("server stops reporting whether the copy was sent", "src/inquiry.js",
     "return json({ ok: true, copySent });", "return json({ ok: true });",
     ("reports that the visitor's copy was sent", "says the copy was not sent")),
    ("page always promises a copy", "public/script.js",
     "showReceived(data.email, json.copySent !== false);", "showReceived(data.email, true);",
     ("only promises a copy when the server sent one",)),
    ("phone number wrong in one place on the page", "public/index.html",
     "(555) 010-2233", "(555) 010-2299",
     ("every phone number printed on the page",)),
    ("a tap-to-call link dials the wrong number", "public/index.html",
     'href="tel:+15550102233"', 'href="tel:+15550102299"',
     ("every phone number printed on the page",)),
    ("email address wrong in one place on the page", "public/index.html",
     "hello@greenstripe.example", "hello@greenstripe.example.ca",
     ("every email address on the page",)),
    ("a price printed on the page differs from the price file", "public/index.html",
     'id="price-once">45<', 'id="price-once">50<',
     ("page's picker shows the first step's prices",)),
]
for n, (label, rel, old, new, caught) in enumerate(FAULTS):
    bad = filled(os.path.join("faults", "worker-%d" % n))
    edit(bad, rel, old, new)
    code, out = node("worker_test.mjs", bad)
    fails = [l.strip() for l in out.splitlines() if l.strip().startswith("FAIL")]
    missed = [k for k in caught if not any(k in f for f in fails)]
    finished = "passed," in out  # the script reached its summary instead of crashing
    record(code == 1 and finished and not missed, "worker_test.mjs reports: %s" % label,
           "%d failure(s), script %s; " % (len(fails), "finished" if finished else "CRASHED") +
           ("caught by: " + "; ".join(caught) if not missed else "NOT caught: " + "; ".join(missed)))

bad = filled(os.path.join("faults", "worker-price-zero"))
edit(bad, "public/pricing.js", "once: 60,", "once: 0,")
code, out = node("worker_test.mjs", bad)
record(code == 1 and "still 0" in out, "worker_test.mjs reports a price left at 0", out.splitlines()[0].strip() if out else "")

print()
for ok, name, detail in results:
    if not ok:
        print(("PASS  " if ok else "FAIL  ") + name)
        print("        " + detail[:400].replace("\n", " | "))
print()
print("ALL GOOD: %d checks, %d passed" % (len(results), sum(1 for r in results if r[0])) if all(r[0] for r in results)
      else "SOMETHING IS WRONG WITH THE KIT OR WITH THIS PROOF: %d of %d failed" % (sum(1 for r in results if not r[0]), len(results)))
sys.exit(0 if all(r[0] for r in results) else 1)
