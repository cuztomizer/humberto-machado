# Editing guide

Spanish is the default. Every sentence that readers see has twins in Spanish, English, Portuguese, French, Italian, and German (`class="l-es"`, `l-en`, `l-pt`, `l-fr`, `l-it`, `l-de`). Edit all six by hand so they stay in step.

Book titles remain in the original Spanish. Quotations remain in their original language, with a translation where the English version already has one.

Do not invent a date, a battle, a name, a quotation, or an image of Machado. If a documented birth or death date is added later, place it in the lead and the infobox in the usual biographical style (born … – died …). If a date is unknown, omit it.

## Images

Historical photographs of Cuba already on the site live in `images/` as JPEG and WebP, with lazy loading on all but the home hero. Credits and licenses are listed on `fuentes.html#creditos`.

Jacket photographs from family copies are used on `obras.html` (front and back) for *Con espíritu de nación*, *Los espejos del tiempo*, *Cuestión de honor*, *Visión de libertad*, *Ídolos rotos*, and *El reto de la historia*, and as selected-work fronts on the home page. Titles still without a scan show a placeholder: a dashed cream card with the title and the note “Sin imagen de cubierta” in the six languages.

To replace a placeholder with a scan the family may publish:

```html
<img src="images/idolos-rotos.jpg" width="600" height="900" alt="Portada de Ídolos rotos" data-alt-es="Portada de Ídolos rotos" data-alt-en="Cover of Ídolos rotos" data-alt-pt="Capa de Ídolos rotos" data-alt-fr="Couverture d’Ídolos rotos" data-alt-it="Copertina di Ídolos rotos" data-alt-de="Umschlag von Ídolos rotos">
```

Write alt text in all six languages. A portrait or a painting can be added the same way when a usable, authorized file exists.

## Language toggle

When `hlm-lang` is not set in `localStorage`, the site walks `navigator.languages` and then `navigator.language`, and uses the first language whose primary subtag is `es`, `en`, `pt`, `fr`, `it`, or `de`. If none match, or if JavaScript is off, it uses Spanish. A saved choice in `hlm-lang` always wins. The auto-detected language is not written to `localStorage`; only an explicit choice in the header control is saved. The header uses a compact language dropdown (flag and short code) with a list of the six languages. The chosen or detected code is written to `<html lang>`.
