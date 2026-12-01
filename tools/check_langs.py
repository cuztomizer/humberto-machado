#!/usr/bin/env python3
"""Read-only six-language consistency checker for the Humberto Machado site.

Usage, from the repository root:

    python3 -I tools/check_langs.py OUTDIR index.html biografia.html obras.html fuentes.html 404.html

Standard library only (html.parser). Builds a small DOM per page, then:
  * groups sibling <span class="l-xx"> elements into translatable blocks;
  * checks each block has all six languages, no duplicates, no empty span;
  * flags non-Spanish spans identical to Spanish;
  * flags digit-sequence mismatches between each language and Spanish;
  * flags href and <i>/<q>/<cite> (title / quotation) mismatches across languages;
  * flags Spanish function words left in non-Spanish spans (partial non-translation);
  * checks localized attribute families (data-alt-*, data-label-*, data-caption-*,
    data-title-*, meta description data-*): presence, emptiness, identical-to-es,
    digit mismatches, and that the default attribute equals the Spanish one;
  * lists visible text that sits outside any language span.
Writes OUTDIR/report.txt, OUTDIR/issues.json and OUTDIR/blocks-<page>.txt.
"""
import json
import os
import re
import sys
from collections import Counter
from html.parser import HTMLParser

LANGS = ["es", "en", "pt", "fr", "it", "de"]
VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link",
        "meta", "param", "source", "track", "wbr"}
ATTR_FAMILIES = ["data-alt-", "data-label-", "data-caption-", "data-title-"]
LANG_CLASS = re.compile(r"(?:^|\s)l-(es|en|pt|fr|it|de)(?:\s|$)")
NUM = re.compile(r"\d+")
# Spanish words that should not normally survive in en/pt/fr/it/de prose.
ES_MARKERS = re.compile(r"(?<![\w’'])(y|los|las|el|del|al|una|unos|unas|fue|en el|en la|de la|por el|para el|con el|sus|también|pero|desde|hasta|según|año|años)(?![\w’'])", re.I)
# Words per language that legitimately coincide with the markers above.
ES_MARKER_OK = {
    "pt": {"una"},  # rare; kept for review
    "it": {"del", "al", "una", "sus"},
    "fr": {"sus"},
    "en": set(), "de": set(),
}


class Node:
    def __init__(self, tag, attrs, parent, line):
        self.tag = tag
        self.attrs = {}
        for k, v in attrs:
            self.attrs[k] = v if v is not None else ""
        self.children = []
        self.parent = parent
        self.line = line

    def cls(self):
        return self.attrs.get("class", "")

    def lang_of_span(self):
        m = LANG_CLASS.search(self.cls())
        return m.group(1) if m else None


class Text:
    def __init__(self, data, parent, line):
        self.data = data
        self.parent = parent
        self.line = line
        self.tag = None


class TreeBuilder(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.root = Node("#root", [], None, 0)
        self.cur = self.root
        self.problems = []

    def handle_starttag(self, tag, attrs):
        node = Node(tag, attrs, self.cur, self.getpos()[0])
        self.cur.children.append(node)
        if tag not in VOID:
            self.cur = node

    def handle_startendtag(self, tag, attrs):
        node = Node(tag, attrs, self.cur, self.getpos()[0])
        self.cur.children.append(node)

    def handle_endtag(self, tag):
        if tag in VOID:
            return
        n = self.cur
        while n is not None and n.tag != tag:
            n = n.parent
        if n is None:
            self.problems.append("line %d: stray </%s>" % (self.getpos()[0], tag))
            return
        if n is not self.cur:
            self.problems.append("line %d: </%s> closes unclosed <%s>" % (self.getpos()[0], tag, self.cur.tag))
        self.cur = n.parent

    def handle_data(self, data):
        self.cur.children.append(Text(data, self.cur, self.getpos()[0]))


def norm(s):
    return re.sub(r"\s+", " ", s).strip()


def text_of(node, skip=None):
    """Concatenated text of a node; skip(node)->True drops that subtree."""
    if isinstance(node, Text):
        return node.data
    if skip and skip(node):
        return ""
    if node.tag in ("script", "style"):
        return ""
    return "".join(text_of(c, skip) for c in node.children)


def walk(node):
    yield node
    if isinstance(node, Node):
        for c in node.children:
            yield from walk(c)


def describe(node):
    parts = [node.tag]
    if node.attrs.get("id"):
        parts.append("#" + node.attrs["id"])
    c = node.cls()
    if c:
        parts.append("." + ".".join(c.split()))
    return "".join(parts)


def path_of(node):
    chain = []
    n = node
    while n is not None and n.tag != "#root":
        if n.attrs.get("id") or n.tag in ("section", "article", "figure", "aside", "table", "li", "tr", "p", "h1", "h2", "h3", "dt", "dd", "td", "th", "figcaption", "ol", "ul"):
            chain.append(describe(n))
        n = n.parent
    return " < ".join(chain[:4])


def is_titleish(n):
    return isinstance(n, Node) and (n.tag in ("i", "em", "cite", "q", "blockquote") or "lang" in n.attrs)


def sub_texts(node, tags):
    out = []
    for n in walk(node):
        if isinstance(n, Node) and n is not node and n.tag in tags:
            out.append(norm(text_of(n)))
    return out


def hrefs(node):
    return [n.attrs.get("href") for n in walk(node) if isinstance(n, Node) and n.tag == "a"]


def nums(s):
    return Counter(NUM.findall(s))


def counter_diff(a, b):
    """Items in a not in b, items in b not in a (multiset)."""
    return sorted((a - b).elements()), sorted((b - a).elements())


def analyze(path, outdir):
    raw = open(path, encoding="utf-8").read()
    tb = TreeBuilder()
    tb.feed(raw)
    tb.close()
    page = os.path.basename(path)
    issues = []
    blocks = []

    def issue(kind, line, where, detail):
        issues.append({"page": page, "kind": kind, "line": line, "where": where, "detail": detail})

    for p in tb.problems:
        issue("parse", 0, "", p)

    # ---- 1. group sibling language spans --------------------------------
    nested = []
    for node in walk(tb.root):
        if not isinstance(node, Node):
            continue
        lang = node.lang_of_span()
        if lang:
            a = node.parent
            while a is not None:
                if isinstance(a, Node) and a.lang_of_span():
                    nested.append((node, a))
                    break
                a = a.parent
        groups = []
        cur = None
        for c in node.children:
            if isinstance(c, Text):
                if c.data.strip():
                    cur = None
                continue
            l = c.lang_of_span()
            if not l:
                cur = None
                continue
            if cur is None or l in cur:
                cur = {}
                groups.append(cur)
            cur[l] = c
        for g in groups:
            first = min(g.values(), key=lambda n: n.line)
            blocks.append((first.line, node, g))

    for child, anc in nested:
        issue("nested-lang-span", child.line, path_of(child),
              "l-%s inside l-%s (line %d)" % (child.lang_of_span(), anc.lang_of_span(), anc.line))

    known_titles = set()
    for line, parent, g in blocks:
        for l, n in g.items():
            for t in sub_texts(n, ("i", "cite")):
                if t:
                    known_titles.add(t)
    for n in walk(tb.root):
        if isinstance(n, Node) and n.attrs.get("lang") == "es":
            t = norm(text_of(n))
            if t:
                known_titles.add(t)

    dump = []
    for line, parent, g in sorted(blocks, key=lambda b: b[0]):
        where = path_of(parent) or describe(parent)
        missing = [l for l in LANGS if l not in g]
        if missing:
            issue("missing-lang", line, where, "missing %s; present %s" % (",".join(missing), ",".join(sorted(g))))
        texts = {l: norm(text_of(n)) for l, n in g.items()}
        # text without titles / quotes, for heuristics
        bare = {l: norm(text_of(n, skip=lambda x: is_titleish(x) and x is not n)) for l, n in g.items()}
        for l, t in texts.items():
            if not t:
                issue("empty-span", g[l].line, where, "l-%s is empty" % l)
        es = texts.get("es")
        for l in LANGS[1:]:
            if l in texts and es is not None and texts[l] == es and es:
                issue("identical-to-es", g[l].line, where, "l-%s == l-es: %r" % (l, es[:160]))
        # numbers
        if es is not None:
            nes = nums(es)
            for l in LANGS[1:]:
                if l in texts:
                    extra, lost = counter_diff(nums(texts[l]), nes)
                    if extra or lost:
                        issue("number-mismatch", g[l].line, where,
                              "l-%s vs es: only-in-%s=%s only-in-es=%s | es=%r | %s=%r" % (
                                  l, l, extra, lost, es[:200], l, texts[l][:200]))
            # hrefs
            hes = Counter(hrefs(g["es"])) if "es" in g else Counter()
            for l in LANGS[1:]:
                if l in g:
                    extra, lost = counter_diff(Counter(hrefs(g[l])), hes)
                    if extra or lost:
                        issue("href-mismatch", g[l].line, where,
                              "l-%s vs es: only-in-%s=%s only-in-es=%s" % (l, l, extra, lost))
            # italic / cite / q contents (titles and quotations should match)
            ies = Counter(sub_texts(g["es"], ("i", "cite"))) if "es" in g else Counter()
            for l in LANGS[1:]:
                if l in g:
                    extra, lost = counter_diff(Counter(sub_texts(g[l], ("i", "cite"))), ies)
                    if extra or lost:
                        issue("italic-mismatch", g[l].line, where,
                              "l-%s vs es: only-in-%s=%s only-in-es=%s" % (l, l, extra, lost))
            qes = Counter(sub_texts(g["es"], ("q", "blockquote"))) if "es" in g else Counter()
            for l in LANGS[1:]:
                if l in g:
                    extra, lost = counter_diff(Counter(sub_texts(g[l], ("q", "blockquote"))), qes)
                    if extra or lost:
                        issue("quote-mismatch", g[l].line, where,
                              "l-%s vs es: only-in-%s=%s only-in-es=%s" % (l, l, extra, lost))
        # Spanish words left in other languages (outside titles/quotes)
        for l in LANGS[1:]:
            if l not in bare:
                continue
            t = bare[l]
            for kt in sorted(known_titles, key=len, reverse=True):
                t = t.replace(kt, " ")
            hits = [m.group(1).lower() for m in ES_MARKERS.finditer(t)]
            hits = [h for h in hits if h not in ES_MARKER_OK.get(l, set())]
            if hits:
                issue("spanish-words-in-" + l, g[l].line, where,
                      "%s: %r in %r" % (l, sorted(set(hits)), t[:220]))
        dump.append("=== line %d  %s\n" % (line, where) + "\n".join(
            "  [%s] %s" % (l, texts.get(l, "<<MISSING>>")) for l in LANGS))

    # ---- 2. localized attributes ------------------------------------------
    for n in walk(tb.root):
        if not isinstance(n, Node):
            continue
        fams = []
        for fam in ATTR_FAMILIES:
            if any(k.startswith(fam) for k in n.attrs):
                fams.append((fam, {l: n.attrs.get(fam + l) for l in LANGS}))
        if n.tag == "meta" and n.attrs.get("name") == "description":
            fams.append(("meta-description data-", {l: n.attrs.get("data-" + l) for l in LANGS}))
        where = path_of(n) or describe(n)
        for fam, vals in fams:
            for l in LANGS:
                if vals[l] is None:
                    issue("attr-missing", n.line, where, "%s%s missing on <%s>" % (fam, l, n.tag))
                elif not vals[l].strip():
                    issue("attr-empty", n.line, where, "%s%s empty on <%s>" % (fam, l, n.tag))
            es = vals["es"]
            if es:
                for l in LANGS[1:]:
                    if vals[l] and norm(vals[l]) == norm(es):
                        issue("attr-identical-to-es", n.line, where, "%s%s == es: %r" % (fam, l, es[:140]))
                    if vals[l]:
                        extra, lost = counter_diff(nums(vals[l]), nums(es))
                        if extra or lost:
                            issue("attr-number-mismatch", n.line, where,
                                  "%s%s: only-in-%s=%s only-in-es=%s | es=%r | %s=%r" % (
                                      fam, l, l, extra, lost, es[:160], l, vals[l][:160]))
                        t = vals[l]
                        for kt in sorted(known_titles, key=len, reverse=True):
                            t = t.replace(kt, " ")
                        hits = [m.group(1).lower() for m in ES_MARKERS.finditer(t)]
                        hits = [h for h in hits if h not in ES_MARKER_OK.get(l, set())]
                        if hits:
                            issue("attr-spanish-words-in-" + l, n.line, where,
                                  "%s%s: %r in %r" % (fam, l, sorted(set(hits)), t[:200]))
            # default attribute should equal the Spanish value
            default_attr = {"data-alt-": "alt", "data-label-": "aria-label",
                            "meta-description data-": "content"}.get(fam)
            if default_attr and es is not None:
                cur = n.attrs.get(default_attr)
                if n.tag == "button" and "lang-trigger" in n.cls():
                    pass  # aria-label is "Idioma: Español" by design
                elif cur is None:
                    issue("attr-default-missing", n.line, where, "%s absent (expected Spanish %r)" % (default_attr, es[:80]))
                elif norm(cur) != norm(es):
                    issue("attr-default-differs", n.line, where, "%s=%r but %ses=%r" % (default_attr, cur[:100], fam, es[:100]))
            dump.append("=== attr line %d  <%s> %s %s\n" % (n.line, n.tag, where, fam) + "\n".join(
                "  [%s] %s" % (l, vals[l]) for l in LANGS))
        if n.tag == "img":
            if "data-alt-es" not in n.attrs:
                issue("img-no-localized-alt", n.line, where, "src=%s alt=%r" % (n.attrs.get("src"), n.attrs.get("alt")))
        if n.tag == "html":
            pass

    # title vs data-title-es
    html = next((n for n in walk(tb.root) if isinstance(n, Node) and n.tag == "html"), None)
    title = next((n for n in walk(tb.root) if isinstance(n, Node) and n.tag == "title"), None)
    if html is not None and title is not None:
        t = norm(text_of(title))
        if html.attrs.get("data-title-es") is None:
            issue("title-not-localized", title.line, "title", "no data-title-* on <html>")
        elif norm(html.attrs.get("data-title-es")) != t:
            issue("title-differs", title.line, "title", "<title>=%r data-title-es=%r" % (t, html.attrs.get("data-title-es")))
    for n in walk(tb.root):
        if isinstance(n, Node) and n.tag == "meta" and n.attrs.get("property", "").startswith("og:"):
            dump.append("=== og line %d %s = %s" % (n.line, n.attrs.get("property"), n.attrs.get("content")))
        if isinstance(n, Node) and n.tag == "script" and n.attrs.get("type", "") == "application/ld+json":
            dump.append("=== JSON-LD line %d: %s" % (n.line, norm(text_of_raw(n))))

    # ---- 3. visible text outside language spans ---------------------------
    def in_lang_span(n):
        a = n.parent
        while a is not None:
            if isinstance(a, Node) and (a.lang_of_span() or a.tag in ("script", "style", "svg", "head", "title")):
                return True
            a = a.parent
        return False

    def lang_ctx(n):
        a = n.parent
        while a is not None:
            if isinstance(a, Node) and "lang" in a.attrs and a.tag != "html":
                return a.attrs["lang"]
            a = a.parent
        return None

    for n in walk(tb.root):
        if isinstance(n, Text) and n.data.strip() and not in_lang_span(n):
            ctx = lang_ctx(n)
            issue("outside-lang-span" + ("" if ctx is None else "(lang=%s)" % ctx), n.line,
                  path_of(n.parent) or describe(n.parent), repr(norm(n.data)[:160]))

    with open(os.path.join(outdir, "blocks-%s.txt" % page.replace(".html", "")), "w", encoding="utf-8") as f:
        f.write("\n".join(dump) + "\n")
    return issues, len(blocks)


def text_of_raw(node):
    return "".join(c.data if isinstance(c, Text) else text_of_raw(c) for c in node.children)


def main():
    outdir = sys.argv[1]
    os.makedirs(outdir, exist_ok=True)
    all_issues = []
    summary = []
    for p in sys.argv[2:]:
        iss, nblocks = analyze(p, outdir)
        all_issues.extend(iss)
        summary.append("%s: %d translatable blocks, %d findings" % (os.path.basename(p), nblocks, len(iss)))
    with open(os.path.join(outdir, "issues.json"), "w", encoding="utf-8") as f:
        json.dump(all_issues, f, ensure_ascii=False, indent=1)
    by_kind = Counter(i["kind"] for i in all_issues)
    lines = summary + ["", "Findings by kind:"] + ["  %-34s %d" % (k, v) for k, v in sorted(by_kind.items())] + [""]
    for i in all_issues:
        lines.append("[%s] %s:%d  %s\n    %s" % (i["kind"], i["page"], i["line"], i["where"], i["detail"]))
    with open(os.path.join(outdir, "report.txt"), "w", encoding="utf-8") as f:
        f.write("\n".join(lines) + "\n")
    print("\n".join(summary))
    print()
    print("\n".join(lines[len(summary) + 1: len(summary) + 2 + len(by_kind)]))


if __name__ == "__main__":
    main()
