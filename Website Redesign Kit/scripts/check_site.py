"""Static checks for a site built from this kit.

usage:  python check_site.py <site folder>

<site folder> is the repository root for the Worker layout (site files in
public/), or the folder that holds index.html for a flat layout.

It needs only standard Python and checks nothing live: it reads the files.
A site started from the kit's starter fails until every blank is filled in and
every grey placeholder photo is replaced.
"""
import hashlib
import json
import os
import re
import sys
from html.parser import HTMLParser

root = os.path.abspath(sys.argv[1])
if os.path.isfile(os.path.join(root, "public", "index.html")):
    site = os.path.join(root, "public")
    worker_layout = True
else:
    site = root
    worker_layout = False

problems = []


def read(path):
    with open(path, encoding="utf-8") as fh:
        return fh.read()


html = read(os.path.join(site, "index.html"))
css = "".join(read(os.path.join(site, f)) for f in sorted(os.listdir(site)) if f.endswith(".css"))
page_js = "".join(read(os.path.join(site, f)) for f in sorted(os.listdir(site)) if f.endswith(".js"))
everything = html + "\n" + css + "\n" + page_js


def strip_comments(text):
    """Remove comments, so a file named only in a comment is not mistaken for a real reference."""
    text = re.sub(r"/\*.*?\*/", " ", text, flags=re.S)   # block comments (CSS and JS)
    text = re.sub(r"<!--.*?-->", " ", text, flags=re.S)  # HTML comments
    return re.sub(r"(?m)^\s*//.*$", " ", text)           # JS line comments that start a line


scan = strip_comments(everything)

VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link",
        "meta", "source", "track", "wbr"}


class Page(HTMLParser):
    def __init__(self):
        super().__init__()
        self.stack, self.ids, self.h1 = [], [], 0
        self.anchors, self.images, self.controls, self.labelled = [], [], [], set()
        self.module_scripts = set()
        self.plain_scripts = set()

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if a.get("id"):
            self.ids.append(a["id"])
        if tag == "h1":
            self.h1 += 1
        if tag == "a" and a.get("href", "").startswith("#"):
            self.anchors.append(a["href"][1:])
        if tag == "img":
            self.images.append("alt" in a)
        if tag == "label" and a.get("for"):
            self.labelled.add(a["for"])
        hidden_control = a.get("type") == "hidden" or a.get("aria-hidden") == "true"
        if tag in ("input", "select", "textarea") and not hidden_control:
            self.controls.append(a.get("id") or "?")
        if tag == "script" and a.get("src"):
            (self.module_scripts if "module" in a.get("type", "") else self.plain_scripts).add(a["src"])
        if tag not in VOID:
            self.stack.append(tag)

    def handle_endtag(self, tag):
        if tag in VOID:
            return
        if tag in self.stack:
            while self.stack and self.stack[-1] != tag:
                problems.append("unclosed <%s> before </%s>" % (self.stack.pop(), tag))
            self.stack.pop()
        else:
            problems.append("</%s> with no opening tag" % tag)


page = Page()
page.feed(html)
problems += ["unclosed <%s>" % t for t in page.stack]
duplicates = sorted({i for i in page.ids if page.ids.count(i) > 1})
if duplicates:
    problems.append("duplicate ids: " + ", ".join(duplicates))
dangling = [a for a in page.anchors if a and a not in page.ids]
if dangling:
    problems.append("in-page links with no target: " + ", ".join("#" + a for a in dangling))
if page.h1 != 1:
    problems.append("%d h1 elements; want exactly 1" % page.h1)
if page.images.count(False):
    problems.append("%d images without an alt attribute" % page.images.count(False))
unlabelled = [c for c in page.controls if c not in page.labelled]
if unlabelled:
    problems.append("form controls without a label: " + ", ".join(unlabelled))

# A script that uses import/export only runs if the page loads it as a module.
for src in page.plain_scripts:
    path = os.path.join(site, src)
    if os.path.isfile(path) and re.search(r"^\s*(import|export)\s", read(path), re.M):
        problems.append("%s uses import/export but the page does not load it with type=\"module\"" % src)

# Every relative file the page, the stylesheet or the page's scripts mention must exist.
# (?![\w-]) stops "script.js" from matching inside a longer name such as "res.json()".
PATTERN = (r"(?<![\w:/.-])(?:\.\./|\.\/)?(?:[\w-]+/)*[\w.-]+"
           r"\.(?:css|js|webp|jpe?g|png|svg|woff2|txt|xml)(?![\w-])")
referenced = set(m.lstrip("./") for m in re.findall(PATTERN, scan))
absent = sorted(r for r in referenced if not os.path.exists(os.path.join(site, r)))
if absent:
    problems.append("files referenced but missing: " + ", ".join(absent))

# Every image, font and page script should be used, so nothing is uploaded for nothing.
unused = []
for folder in ("images", "fonts"):
    path = os.path.join(site, folder)
    if not os.path.isdir(path):
        continue
    for name in os.listdir(path):
        if name.lower().endswith((".webp", ".jpg", ".jpeg", ".png", ".woff2")) and folder + "/" + name not in scan:
            unused.append(folder + "/" + name)
for name in sorted(os.listdir(site)):
    # A script other than the main one (such as pricing.js) must be mentioned by one of the page's files.
    if name.endswith(".js") and name != "script.js" and name not in scan:
        unused.append(name)
if unused:
    problems.append("files present but never used: " + ", ".join(sorted(unused)))

if re.search(r"fonts\.googleapis\.com|fonts\.gstatic\.com", scan):
    problems.append("fonts are still loaded from Google instead of hosted on the site")

for block in re.findall(r'<script type="application/ld\+json">(.*?)</script>', html, re.S):
    try:
        json.loads(block)
    except ValueError as e:
        problems.append("structured data is not valid JSON: %s" % e)

# Notes meant for the client: search the visible text only, not comments or attributes.
visible = re.sub(r"<!--.*?-->", "", html, flags=re.S)
visible = re.sub(r"<[^>]+>", " ", visible)
notes = re.findall(r"lorem ipsum|\bTODO\b|\bFIXME\b|placeholder|replace th\w+|coming soon", visible, re.I)
if notes:
    problems.append("notes left in visible text: " + ", ".join(sorted(set(notes))))

# ---- Blanks from the kit's starter ----
# The starter marks every piece of the business's wording as a blank in double
# braces. None may remain when the site is finished.
BLANK = re.compile(r"\{\{([a-z0-9_]+)\}\}")
TEXT_FILES = (".html", ".css", ".js", ".txt", ".xml", ".jsonc", ".md", ".webmanifest")
SKIP_FOLDERS = ("images", "fonts", ".git", ".wrangler", "node_modules")
blank_places = {}
for folder, subfolders, names in os.walk(root):
    subfolders[:] = [s for s in subfolders if s not in SKIP_FOLDERS]
    for name in sorted(names):
        if name == "FILL-IN.json" or not name.endswith(TEXT_FILES):
            continue
        with open(os.path.join(folder, name), encoding="utf-8") as fh:
            for m in BLANK.finditer(fh.read()):
                blank_places[m.group(1)] = blank_places.get(m.group(1), 0) + 1
if blank_places:
    problems.append("%d blanks still to fill in, in %d places. Fill in FILL-IN.json and run scripts/fill_in.py. Blanks: %s" % (
        len(blank_places), sum(blank_places.values()),
        ", ".join("%s (%d)" % kv for kv in sorted(blank_places.items()))))

# ---- The starter's placeholder photos ----
# The starter ships with grey placeholders at the right sizes. Every one must be
# replaced with a real photo, so a file that is still byte for byte a placeholder
# is a problem.
PLACEHOLDER_PHOTOS = {
    "hero-640.webp": "cf912ffe1159d430e47253411fdbd762f2f1ba77",
    "hero-960.webp": "58e30f071ecac67801dab0bd1db67b898b33a893",
    "hero-1280.webp": "7a4b0b589ff14429ee3069e8c60a2f2a45069f78",
    "hero-m-640.webp": "b02d55cc518038d5139ef2bc29cf0cf660c7f28e",
    "hero-m-750.webp": "e3fd717871bbd11be0aed3378f7f40e91c99a8bb",
    "hero-m-960.webp": "cce58d5a817983897f18e0f1dba6aadb50163e4e",
    "service-1-480.webp": "dbfca06f07c5206e233ceb9f42769b6c50fac09c",
    "service-1-720.webp": "55e4d24c008f7777dac640461958e04e9747dd3a",
    "service-2-480.webp": "b5c60b746b7ab8a36bbb394fb04d503eacae38f8",
    "service-2-720.webp": "9ae10fe9bd2ecdb0d6fed29068a138c0ffe3ccea",
    "service-3-480.webp": "59823868a886e78f7720804582aab21877749927",
    "service-3-720.webp": "eb35e019b3140be999218f09451d296447027c95",
    "owner-480.webp": "ca4ae1c368c3572b25fc82be7aebd6f29c2ac45c",
    "owner-800.webp": "9ed7b01bc9903c0e34a59cccc765224ea32d18eb",
    "owner-avatar.webp": "fe4239f1d351653cda6a0ba7a77172bd95c9f1d8",
    "og.jpg": "02a57ced2e798e77f8a7c347a011b19002eb6329",
}


def sha1_of(path):
    with open(path, "rb") as fh:
        return hashlib.sha1(fh.read()).hexdigest()


still_placeholders = sorted(
    name for name, digest in PLACEHOLDER_PHOTOS.items()
    if os.path.isfile(os.path.join(site, "images", name)) and sha1_of(os.path.join(site, "images", name)) == digest
)
if still_placeholders:
    problems.append("photos still the starter's grey placeholders: " + ", ".join(still_placeholders))

if worker_layout:
    # ---- The Cloudflare Worker side ----
    config_path = os.path.join(root, "wrangler.jsonc")
    if not os.path.isfile(config_path):
        problems.append("Worker layout: wrangler.jsonc is missing from the repository root")
    else:
        text = re.sub(r"/\*.*?\*/", "", read(config_path), flags=re.S)      # block comments
        text = re.sub(r"(?m)^\s*//.*$", "", text)                          # line comments
        text = re.sub(r",\s*([}\]])", r"\1", text)                         # trailing commas
        try:
            config = json.loads(text)
        except ValueError as e:
            problems.append("wrangler.jsonc is not valid JSON once comments are removed: %s" % e)
            config = {}
        for key in ("name", "main"):
            if not config.get(key):
                problems.append("wrangler.jsonc: '%s' is missing" % key)
        if config.get("main") and not os.path.isfile(os.path.join(root, config["main"])):
            problems.append("wrangler.jsonc: main points at a file that does not exist: %s" % config["main"])
        assets = (config.get("assets") or {}).get("directory")
        if not assets:
            problems.append("wrangler.jsonc: assets.directory is missing")
        elif not os.path.isfile(os.path.join(root, assets, "index.html")):
            problems.append("wrangler.jsonc: assets.directory has no index.html: %s" % assets)

    if os.path.isdir(os.path.join(root, "functions")):
        problems.append("a Pages 'functions' folder is still present; Cloudflare's Worker build refuses to deploy it")

    # Every relative file the Worker's code imports must exist.
    src_dir = os.path.join(root, "src")
    if os.path.isdir(src_dir):
        for name in sorted(os.listdir(src_dir)):
            if not name.endswith(".js"):
                continue
            for target in re.findall(r"from\s+[\"'](\.[^\"']+)[\"']", read(os.path.join(src_dir, name))):
                if not os.path.isfile(os.path.normpath(os.path.join(src_dir, target))):
                    problems.append("src/%s imports a file that does not exist: %s" % (name, target))

print("site:", site, "(site files in public/)" if worker_layout else "(flat layout)")
print("headings: %d h1 | in-page links: %d | images: %d | form controls: %d" %
      (page.h1, len(page.anchors), len(page.images), len(page.controls)))
print("files referenced: %d" % len(referenced))
if problems:
    print("\nPROBLEMS (%d):" % len(problems))
    for p in problems:
        print("  -", p)
    sys.exit(1)
print("\nOK: tags, ids, links, labels, files, fonts, structured data, leftover notes, no blanks left, no placeholder photos" +
      (", Worker config and imports" if worker_layout else ""))
