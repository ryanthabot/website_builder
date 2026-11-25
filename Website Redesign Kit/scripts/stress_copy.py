"""Makes a copy of a site with deliberately long content, for the layout sweep.

usage:  python stress_copy.py <site folder> <new folder>

The layout holds with the wording a site was built for. It has to hold with
the wording the next business brings, and nobody knows how long that will be.
This copy makes longer whatever the site already says, in the places where
length caused trouble on the cleaning site:

  - the business name, everywhere it appears on the page
  - the line that names the service area
  - every button label
  - the names of the services, on their cards
  - every step in the quote form's menu
  - the hours
  - every price printed in the pricing section, taken into the thousands

Then run the layout sweep from 04-qa-checklist.md, section C, on the copy.
Sideways overflow must still be 0 at every width. Then look at where the text
wraps, because a page can stop overflowing and still look wrong.

The copy is for looking at the layout only. Its wording no longer agrees with
its price file, so the kit's other checks are expected to fail on it.
It needs only standard Python.
"""
import os
import re
import shutil
import stat
import sys

src, dst = os.path.abspath(sys.argv[1]), os.path.abspath(sys.argv[2])
page_in = os.path.join(src, "public", "index.html")
if not os.path.isfile(page_in):
    print("No public/index.html in " + src)
    sys.exit(1)


def make_writable_then_retry(func, path, _error):
    """Windows keeps files from a repository read-only. Clear that and try again."""
    os.chmod(path, stat.S_IWRITE)
    func(path)


if os.path.exists(dst):
    try:
        shutil.rmtree(dst, onerror=make_writable_then_retry)
    except OSError as e:
        print("The folder %s exists and could not be removed: %s" % (dst, e))
        print("Remove it yourself, or choose another folder for the copy.")
        sys.exit(1)
shutil.copytree(src, dst, ignore=shutil.ignore_patterns(".git", ".wrangler", "node_modules"))

with open(page_in, encoding="utf-8", newline="") as fh:
    html = fh.read()
notes = []


def lengthen(extra, group):
    """A replacement that adds `extra` to the matched text, before any final
    full stop or question mark. The text is group number `group` of the match."""
    def replace(match):
        text = match.group(group).rstrip()
        end = ""
        if text.endswith((".", "?", "!")):
            text, end = text[:-1], text[-1]
        # Positions are counted from the start of the match, not of the page.
        before = match.group(0)[:match.start(group) - match.start()]
        after = match.group(0)[match.end(group) - match.start():]
        return before + text + extra + end + after
    return replace


def report(what, count):
    notes.append("%s: %s" % (what, ("%d lengthened" % count) if count else "none found, left as it is"))


# 1. The business name, everywhere on the page.
m = re.search(r'<span class="logo-text">([^<{]+)</span>', html)
if m:
    name, longer = m.group(1).strip(), None
    longer = name + " & Associated Services"
    html = html.replace(name, longer)
    notes.append("business name: " + longer)
else:
    notes.append("business name: none found, left as it is")

# 2. The line that names the service area.
html, n = re.subn(r'(<p class="areas-title">(?:<svg.*?</svg>)?)([^<{]+)',
                  lengthen(", and every community in between", 2), html, count=1, flags=re.S)
report("service-area line", n)

# 3. Every button label. A button may carry an icon before its words.
html, n = re.subn(r'(<a\b[^>]*\bclass="[^"]*\bbtn\b[^"]*"[^>]*>(?:<svg.*?</svg>)?)([^<{]+)',
                  lengthen(", with no obligation", 2), html, flags=re.S)
report("button labels", n)

# 4. The names of the services, on their cards.
html, n = re.subn(r'(<article class="(?:service|quote)-card[^"]*"[^>]*>.*?<h3>)([^<{]+)',
                  lengthen(" and tidy-up", 2), html, flags=re.S)
report("service names", n)

# 5. Every step in the quote form's menu.
start = html.find('id="home_size"')
if start >= 0:
    stop = html.find("</select>", start)
    menu, n = re.subn(r'(<option value="[^"]+">)([^<{]+)', lengthen(" of about the average size", 2), html[start:stop])
    html = html[:start] + menu + html[stop:]
    report("steps in the menu", n)
else:
    report("steps in the menu", 0)

# 6. The hours: the third of the three facts on the first screen.
html, n = re.subn(r'(<ul class="hero-facts">.*?<li><strong>[^<{]*</strong>.*?<li><strong>[^<{]*</strong>.*?<li><strong>)([^<{]+)',
                  lengthen(", Monday to Saturday", 2), html, count=1, flags=re.S)
report("hours", n)

# 7. Every price printed in the pricing section, taken into the thousands.
start, stop = html.find('id="pricing"'), html.find('id="fit"')
if 0 <= start < stop:
    def into_the_thousands(match):
        return "$" + "{:,}".format(int(match.group(1).replace(",", "")) * 10)
    section, n = re.subn(r"\$(\d[\d,]*)", into_the_thousands, html[start:stop])
    html = html[:start] + section + html[stop:]
    notes.append("prices in the pricing section: %d taken into the thousands" % n)
else:
    notes.append("prices: pricing section not found")

with open(os.path.join(dst, "public", "index.html"), "w", encoding="utf-8", newline="") as fh:
    fh.write(html)

print("written: " + dst)
for note in notes:
    print("  " + note)
print("Run the layout sweep on the copy, then look at where text wraps.")
