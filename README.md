# Humberto Ladislao Machado

Encyclopedia-style tribute site for Humberto Ladislao Machado (pen name Ladislao Machado), Cuban writer, painter, and civic leader, who lived in exile in Miami.

**Live site:** [https://cuztomizer.github.io/humberto-machado/](https://cuztomizer.github.io/humberto-machado/)

On a first visit, the site follows the browser’s language if it is Spanish, English, Portuguese, French, Italian, or German; otherwise it uses Spanish. A control in the header switches among those six languages. An explicit choice is remembered in the browser (`localStorage` key `hlm-lang`) and then always wins. The auto-detected language is not saved.

The site is static HTML, CSS, and one small script. There is no server and no build step. Pages are edited by hand; keep all six languages in step.

## Pages

| File | Page |
|---|---|
| `index.html` | Home |
| `biografia.html` | Biography |
| `obras.html` | Bibliography, with *Protocolo genealógico* featured |
| `fuentes.html` | Sources, archives, and photograph credits |
| `404.html` | Missing page |

## How to edit

1. Open the HTML file for that page and edit it by hand.
2. Each sentence readers see exists in six versions: `<span class="l-es">…</span>`, `l-en`, `l-pt`, `l-fr`, `l-it`, and `l-de`. Edit all six.
3. Book titles stay in the original Spanish. Historical quotations stay in the original language, with a translation where the English text already has one.
4. Do not invent a date, a battle, a name, or a quotation. If a birth or death date is documented, add it in the lead and the infobox in the usual biographical style. If it is not documented, omit it.
5. To replace a cover placeholder (the dashed card that says “Sin imagen de cubierta”) with a scan, put the image in `images/` and use an `<img>` inside the book card, with alt text in all six languages (`data-alt-es` and the rest). Only use a scan the family may publish.
6. A portrait, a preface, a gallery, or a shop page can be added when there is real content for it. Until then those sections stay out of the navigation.

Historical photographs of Cuba on the site are public-domain images from Wikimedia Commons. Credits are on the Sources page. Do not generate portraits of Machado or substitute invented historical photographs.

## Check the six languages

After editing, run the checker in `tools/check_langs.py` from this folder. It needs only Python 3, reads the pages without changing them, and writes its report to the folder named first (here `/tmp/hlm-langs`):

```bash
python3 -I tools/check_langs.py /tmp/hlm-langs index.html biografia.html obras.html fuentes.html 404.html
```

It prints the number of findings per page and per kind, and writes:

- `report.txt`, every finding with its page, line and text;
- `issues.json`, the same findings for other scripts;
- `blocks-<page>.txt`, each sentence with its six versions one under the other, for proofreading.

These kinds mean something is broken and should stay at zero: `parse`, `missing-lang`, `empty-span`, `nested-lang-span`, `attr-missing`, `attr-empty`, `attr-default-differs`, `img-no-localized-alt` and `title-differs`.

The other kinds are hints to check by eye. Names, book titles and quotations that stay in Spanish are often flagged on purpose. The hints cover:

- a translation identical to the Spanish (`identical-to-es`);
- numbers, links or italic titles that differ from the Spanish (`number-mismatch`, `href-mismatch`, `italic-mismatch`);
- Spanish words left in another language (`spanish-words-in-xx`);
- text outside any language span (`outside-lang-span`).

The `tools/` folder is not published with the site.

## Preview on your computer

From this folder:

```bash
python3 -m http.server 8000
```

Open [http://localhost:8000/](http://localhost:8000/). Switching languages needs JavaScript. Without it, the site stays in Spanish.

GitHub Pages shows `404.html` for any missing address, however deep, so its links and its stylesheet and script start with `/humberto-machado/`. To preview that page, serve the parent folder instead and open [http://localhost:8000/humberto-machado/404.html](http://localhost:8000/humberto-machado/404.html):

```bash
cd .. && python3 -m http.server 8000
```

## Publishing

GitHub Actions publishes the site on every push to `main`. The workflow is `.github/workflows/pages.yml`. It copies the HTML, CSS, JavaScript, images, favicon, `robots.txt`, and `sitemap.xml` to GitHub Pages. This README and `CONTENT.md` stay in the repository; they are not part of the published site.

The public address is:

https://cuztomizer.github.io/humberto-machado/

## Copyright

Texts © the Estate of Humberto L. Machado.

This site does not reproduce his books.
