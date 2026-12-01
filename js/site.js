(function () {
  "use strict";

  var KEY = "hlm-lang";
  var LANGS = {
    es: { status: "Español", code: "ES" },
    en: { status: "English", code: "EN" },
    pt: { status: "Português", code: "PT" },
    fr: { status: "Français", code: "FR" },
    it: { status: "Italiano", code: "IT" },
    de: { status: "Deutsch", code: "DE" }
  };
  var root = document.documentElement;
  var each = function (list, fn) { Array.prototype.forEach.call(list, fn); };

  function normalize(lang) {
    return LANGS[lang] ? lang : "es";
  }

  function primary(tag) {
    return String(tag || "").toLowerCase().replace(/_/g, "-").split("-")[0];
  }

  function fromBrowser() {
    var list = [];
    try {
      if (navigator.languages) {
        for (var i = 0; i < navigator.languages.length; i++) list.push(navigator.languages[i]);
      }
    } catch (e) {}
    try {
      if (navigator.language) list.push(navigator.language);
    } catch (e) {}
    for (var j = 0; j < list.length; j++) {
      var code = primary(list[j]);
      if (LANGS[code]) return code;
    }
    return "es";
  }

  function currentLang() {
    return normalize(root.lang);
  }

  // ——— Language ———
  // Every translatable string is a set of sibling spans (.l-es … .l-de); the
  // stylesheet shows the one that matches <html lang>. This keeps the page
  // title, the meta description, aria-labels and alt texts in step.
  function apply(lang, announce, persist) {
    lang = normalize(lang);
    root.lang = lang;
    if (persist) {
      try { localStorage.setItem(KEY, lang); } catch (e) {}
    }

    var title = root.getAttribute("data-title-" + lang);
    if (title) document.title = title;

    var meta = document.querySelector('meta[name="description"]');
    if (meta) {
      var description = meta.getAttribute("data-" + lang);
      if (description) meta.setAttribute("content", description);
    }

    each(document.querySelectorAll("[data-label-es]"), function (el) {
      var label = el.getAttribute("data-label-" + lang);
      if (label) el.setAttribute("aria-label", label);
    });

    each(document.querySelectorAll("[data-set-lang]"), function (btn) {
      btn.setAttribute("aria-pressed", btn.getAttribute("data-set-lang") === lang ? "true" : "false");
    });

    each(document.querySelectorAll("[data-alt-es]"), function (el) {
      var alt = el.getAttribute("data-alt-" + lang);
      if (alt) el.setAttribute("alt", alt);
    });

    // Footnote back links: the Spanish reference is #refN, and each other
    // language has its own visible copy, #refN-en and so on.
    each(document.querySelectorAll("a.back"), function (link) {
      var base = (link.getAttribute("href") || "").replace(/^#/, "").replace(/-[a-z]{2}$/, "");
      if (!base) return;
      var own = base + "-" + lang;
      link.setAttribute("href", "#" + (lang !== "es" && document.getElementById(own) ? own : base));
    });

    if (announce) {
      var status = document.getElementById("lang-status");
      if (status) status.textContent = LANGS[lang].status;
    }
  }

  document.addEventListener("click", function (event) {
    var opt = event.target.closest("[data-set-lang]");
    if (!opt) return;
    apply(opt.getAttribute("data-set-lang"), true, true);
  });

  var initial = "es";
  try {
    var stored = localStorage.getItem(KEY);
    initial = LANGS[stored] ? stored : fromBrowser();
  } catch (e) {
    initial = fromBrowser();
  }
  apply(initial, false, false);

  // A small line icon built with DOM methods (no markup strings).
  function icon(d, size) {
    var NS = "http://www.w3.org/2000/svg";
    var svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("width", String(size));
    svg.setAttribute("height", String(size));
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");
    var path = document.createElementNS(NS, "path");
    path.setAttribute("d", d);
    path.setAttribute("fill", "none");
    path.setAttribute("stroke", "currentColor");
    path.setAttribute("stroke-width", "1.6");
    path.setAttribute("stroke-linecap", "round");
    path.setAttribute("stroke-linejoin", "round");
    svg.appendChild(path);
    return svg;
  }

  // ——— Menu (narrow screens) ———
  function wireMenu() {
    var header = document.querySelector(".site-header");
    var btn = header && header.querySelector(".menu-toggle");
    var menu = btn && document.getElementById(btn.getAttribute("aria-controls"));
    if (!menu) return;

    function isOpen() {
      return header.classList.contains("menu-open");
    }

    function setOpen(open, focusBack) {
      header.classList.toggle("menu-open", open);
      btn.setAttribute("aria-expanded", open ? "true" : "false");
      if (open) {
        var first = menu.querySelector("a[href], button");
        if (first) first.focus();
      } else if (focusBack) {
        btn.focus();
      }
      header.dispatchEvent(new CustomEvent("menuchange"));
    }

    btn.addEventListener("click", function () {
      setOpen(!isOpen(), false);
    });
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && isOpen()) {
        event.preventDefault();
        setOpen(false, true);
      }
    });
    document.addEventListener("click", function (event) {
      if (isOpen() && !header.contains(event.target)) setOpen(false, false);
    });
    menu.addEventListener("click", function (event) {
      if (event.target.closest("a[href]")) setOpen(false, false);
    });
    header.addEventListener("focusout", function (event) {
      if (isOpen() && event.relatedTarget && !header.contains(event.relatedTarget)) setOpen(false, false);
    });
    if (window.matchMedia) {
      var wide = window.matchMedia("(min-width: 70rem)");
      var onWide = function () { if (wide.matches && isOpen()) setOpen(false, false); };
      if (wide.addEventListener) wide.addEventListener("change", onWide);
      else if (wide.addListener) wide.addListener(onWide);
    }
  }

  // ——— Header height ———
  // The header stays on screen, so links have to land below it. Its height
  // changes with the width and the text size; --header-offset follows it.
  function wireHeaderOffset() {
    var header = document.querySelector(".site-header");
    if (!header) return;
    var last = -1;
    function update() {
      var h = Math.round(header.getBoundingClientRect().height);
      if (h === last) return;
      last = h;
      root.style.setProperty("--header-offset", h + "px");
    }
    if (typeof ResizeObserver === "function") new ResizeObserver(update).observe(header);
    window.addEventListener("resize", update);
    update();
  }

  // ——— Header over the home hero: clear at the very top, solid once the page moves ———
  function wireHeader() {
    var header = document.querySelector(".page-home .site-header");
    if (!header) return;
    var ticking = false;
    function update() {
      ticking = false;
      header.classList.toggle("is-solid", window.scrollY > 24 || header.classList.contains("menu-open"));
    }
    function request() {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(update);
      }
    }
    window.addEventListener("scroll", request, { passive: true });
    header.addEventListener("menuchange", update);
    update();
  }

  // ——— Book shelf ———
  function wireShelf(block) {
    var scroller = block.querySelector(".shelf");
    var frame = block.querySelector(".shelf-frame");
    var prev = block.querySelector(".shelf-prev");
    var next = block.querySelector(".shelf-next");
    if (!scroller) return;
    function step() {
      return Math.max(scroller.clientWidth * 0.7, 200);
    }
    function usable(btn) {
      return btn && btn.getAttribute("aria-disabled") !== "true";
    }
    function go(dir) {
      var smooth = !(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
      scroller.scrollBy({ left: dir * step(), behavior: smooth ? "smooth" : "auto" });
    }
    // Hide both arrows when every cover fits, and mark the arrow that points
    // past either end as unavailable (aria-disabled keeps it focusable).
    var SLACK = 8;
    function sync() {
      var max = scroller.scrollWidth - scroller.clientWidth;
      var scrolls = max > 1;
      if (frame) frame.classList.toggle("is-static", !scrolls);
      if (prev) prev.setAttribute("aria-disabled", !scrolls || scroller.scrollLeft <= SLACK ? "true" : "false");
      if (next) next.setAttribute("aria-disabled", !scrolls || scroller.scrollLeft >= max - SLACK ? "true" : "false");
    }
    if (prev) prev.addEventListener("click", function () { if (usable(prev)) go(-1); });
    if (next) next.addEventListener("click", function () { if (usable(next)) go(1); });
    scroller.addEventListener("scroll", sync, { passive: true });
    window.addEventListener("resize", sync);
    if (typeof ResizeObserver === "function") new ResizeObserver(sync).observe(scroller);
    each(scroller.querySelectorAll("img"), function (img) {
      if (!img.complete) img.addEventListener("load", sync);
    });
    sync();
  }

  // ——— Image viewer ———
  // A link with the class gallery-link or viewer-link opens its image in a
  // modal viewer. The caption is a copy of the figure's own figcaption, so it
  // keeps its italics and its six language versions; the stylesheet shows the
  // current language as everywhere else. The arrows step through every
  // picture on the page. Without JavaScript the link simply opens the image.
  function wireViewer() {
    var links = Array.prototype.slice.call(document.querySelectorAll(".gallery-link, .viewer-link"));
    if (!links.length) return;

    var CLOSE = { es: "Cerrar", en: "Close", pt: "Fechar", fr: "Fermer", it: "Chiudi", de: "Schließen" };
    var PREV = { es: "Imagen anterior", en: "Previous image", pt: "Imagem anterior", fr: "Image précédente", it: "Immagine precedente", de: "Vorheriges Bild" };
    var NEXT = { es: "Imagen siguiente", en: "Next image", pt: "Imagem seguinte", fr: "Image suivante", it: "Immagine successiva", de: "Nächstes Bild" };
    var useDialog =
      typeof HTMLDialogElement === "function" &&
      typeof HTMLDialogElement.prototype.showModal === "function";

    function button(cls, labels, glyph) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = cls;
      Object.keys(labels).forEach(function (code) {
        b.setAttribute("data-label-" + code, labels[code]);
      });
      b.setAttribute("aria-label", labels[currentLang()]);
      b.appendChild(glyph);
      return b;
    }

    var box = document.createElement(useDialog ? "dialog" : "div");
    box.className = "lightbox";
    if (!useDialog) {
      box.setAttribute("role", "dialog");
      box.setAttribute("aria-modal", "true");
    }
    box.setAttribute("aria-labelledby", "lightbox-caption");

    var bar = document.createElement("div");
    bar.className = "lightbox-bar";
    var count = document.createElement("p");
    count.className = "lightbox-count";
    count.setAttribute("aria-hidden", "true");
    var closeBtn = button("lightbox-close", CLOSE, icon("M6 6l12 12M18 6 6 18", 22));
    bar.appendChild(count);
    bar.appendChild(closeBtn);

    var stage = document.createElement("div");
    stage.className = "lightbox-stage";
    var prevBtn = button("lightbox-nav lightbox-prev", PREV, icon("M14.5 5.5 8 12l6.5 6.5", 24));
    var nextBtn = button("lightbox-nav lightbox-next", NEXT, icon("M9.5 5.5 16 12l-6.5 6.5", 24));
    var img = document.createElement("img");
    img.alt = "";
    img.className = "lightbox-img";
    stage.appendChild(prevBtn);
    stage.appendChild(img);
    stage.appendChild(nextBtn);

    var cap = document.createElement("p");
    cap.className = "lightbox-caption";
    cap.id = "lightbox-caption";

    box.appendChild(bar);
    box.appendChild(stage);
    box.appendChild(cap);
    document.body.appendChild(box);

    if (links.length < 2) {
      prevBtn.hidden = true;
      nextBtn.hidden = true;
    }

    var lastFocus = null;
    var index = 0;

    function isOpen() {
      return box.hasAttribute("open");
    }

    function copyInto(target, source) {
      each(source.childNodes, function (node) {
        var copy = node.cloneNode(true);
        if (copy.nodeType === 1) {
          copy.removeAttribute("id");
          each(copy.querySelectorAll("[id]"), function (el) { el.removeAttribute("id"); });
        }
        target.appendChild(copy);
      });
    }

    function fill(link) {
      var thumb = link.querySelector("img");
      // Copy the localized alternatives too, so apply() keeps the alt in step.
      Object.keys(CLOSE).forEach(function (code) {
        var alt = thumb && thumb.getAttribute("data-alt-" + code);
        if (alt) img.setAttribute("data-alt-" + code, alt);
        else img.removeAttribute("data-alt-" + code);
      });
      img.alt = thumb ? thumb.alt : "";
      img.classList.remove("is-loaded");
      img.onload = function () { img.classList.add("is-loaded"); };
      img.src = link.getAttribute("href");
      if (img.complete) img.classList.add("is-loaded");

      while (cap.firstChild) cap.removeChild(cap.firstChild);
      // On the works page the caption starts with the title of the book or
      // pamphlet the picture belongs to.
      var card = link.closest(".doc-item, .book");
      var title = card && card.querySelector("h3");
      if (title) {
        var line = document.createElement("span");
        line.className = "lightbox-title";
        if (title.lang) line.lang = title.lang;
        copyInto(line, title);
        cap.appendChild(line);
      }
      var figure = link.closest("figure");
      var caption = figure && figure.querySelector("figcaption");
      if (caption) {
        var text = document.createElement("span");
        copyInto(text, caption);
        cap.appendChild(text);
      }
      count.textContent = links.length > 1 ? (index + 1) + " / " + links.length : "";
    }

    function show(i) {
      index = (i + links.length) % links.length;
      fill(links[index]);
    }

    function focusables() {
      return Array.prototype.filter.call(box.querySelectorAll("a[href], button"), function (el) {
        return !el.hidden && el.getClientRects().length > 0;
      });
    }

    function open(link) {
      lastFocus = link;
      show(links.indexOf(link));
      if (useDialog) box.showModal();
      else box.setAttribute("open", "");
      root.classList.add("has-lightbox");
      closeBtn.focus();
    }

    // Runs once the viewer has closed, whichever way it was closed.
    function finish() {
      img.removeAttribute("src");
      root.classList.remove("has-lightbox");
      if (lastFocus && document.contains(lastFocus)) lastFocus.focus();
      lastFocus = null;
    }

    function close() {
      if (!isOpen()) return;
      if (useDialog) {
        box.close(); // fires "close", which runs finish()
      } else {
        box.removeAttribute("open");
        finish();
      }
    }

    if (useDialog) box.addEventListener("close", finish);

    links.forEach(function (link) {
      link.addEventListener("click", function (event) {
        // Let a modified or middle click open the image in a new tab.
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        open(link);
      });
    });

    closeBtn.addEventListener("click", close);
    prevBtn.addEventListener("click", function () { show(index - 1); });
    nextBtn.addEventListener("click", function () { show(index + 1); });
    box.addEventListener("click", function (event) {
      if (event.target === box || event.target === stage) close();
    });

    document.addEventListener("keydown", function (event) {
      if (!isOpen()) return;
      if (event.key === "Escape") {
        event.preventDefault();
        close();
        return;
      }
      if (links.length > 1 && (event.key === "ArrowLeft" || event.key === "ArrowRight")) {
        event.preventDefault();
        show(index + (event.key === "ArrowLeft" ? -1 : 1));
        return;
      }
      if (event.key !== "Tab") return;
      // Keep keyboard focus inside the viewer.
      var items = focusables();
      if (!items.length) return;
      var first = items[0];
      var last = items[items.length - 1];
      var here = document.activeElement;
      var inside = box.contains(here);
      if (event.shiftKey && (here === first || !inside)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (here === last || !inside)) {
        event.preventDefault();
        first.focus();
      }
    });
  }

  // ——— Chapter rail and reading progress (biography) ———
  function wireChapters() {
    var bar = document.querySelector(".progress-bar");
    var rail = document.querySelector(".rail");
    if (!bar && !rail) return;

    var links = rail ? Array.prototype.slice.call(rail.querySelectorAll('a[href^="#"]')) : [];
    var targets = [];
    links.forEach(function (a) {
      var el = document.getElementById(a.getAttribute("href").slice(1));
      if (el) targets.push({ el: el, link: a });
    });
    var current = null;
    var ticking = false;

    function update() {
      ticking = false;
      if (bar) {
        var max = document.documentElement.scrollHeight - window.innerHeight;
        var p = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
        bar.style.transform = "scaleX(" + p.toFixed(4) + ")";
      }
      if (!targets.length) return;
      var line = window.innerHeight * 0.3;
      var active = null;
      targets.forEach(function (t) {
        if (t.el.getBoundingClientRect().top <= line) active = t;
      });
      // At the very bottom the last section is the one being read.
      if (window.scrollY > 0 && window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) {
        active = targets[targets.length - 1];
      }
      if (active === current) return;
      if (current) current.link.removeAttribute("aria-current");
      current = active;
      if (current) {
        current.link.setAttribute("aria-current", "true");
        keepInView(current.link);
      }
    }

    // On narrower screens the list is a row that scrolls sideways; bring the
    // current chapter into view without moving the page itself.
    function keepInView(link) {
      if (!rail || rail.scrollWidth <= rail.clientWidth + 1) return;
      var left = link.offsetLeft - (rail.clientWidth - link.offsetWidth) / 2;
      var smooth = !(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
      if (rail.scrollTo) rail.scrollTo({ left: Math.max(0, left), behavior: smooth ? "smooth" : "auto" });
      else rail.scrollLeft = Math.max(0, left);
    }

    function request() {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(update);
      }
    }
    window.addEventListener("scroll", request, { passive: true });
    window.addEventListener("resize", request);
    update();
  }

  // ——— Gentle reveals ———
  // The inline script in <head> adds the class "motion" only when the reader
  // has not asked for reduced motion; without it everything is simply shown.
  function wireReveal() {
    if (!root.classList.contains("motion")) return;
    var items = document.querySelectorAll(".rv");
    var showAll = function () { each(items, function (el) { el.classList.add("is-in"); }); };
    if (!("IntersectionObserver" in window)) {
      showAll();
      root.classList.add("rv-ready");
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-in");
          io.unobserve(entry.target);
        }
      });
    }, { rootMargin: "0px 0px -6% 0px", threshold: 0 });
    each(items, function (el) { io.observe(el); });
    root.classList.add("rv-ready");
    // Printing shows everything at once.
    window.addEventListener("beforeprint", showAll);
  }

  // Pictures further down the page load only when reached; a printout needs
  // them all.
  window.addEventListener("beforeprint", function () {
    each(document.querySelectorAll('img[loading="lazy"]'), function (img) { img.loading = "eager"; });
  });

  wireMenu();
  wireHeaderOffset();
  wireHeader();
  each(document.querySelectorAll(".shelf-block"), wireShelf);
  wireViewer();
  wireChapters();
  wireReveal();
})();
