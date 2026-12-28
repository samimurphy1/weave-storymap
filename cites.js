// Source links: a small, consistent citation style, and an information tip on every source
// that is in the Living Signals database (sources.json, keyed by article URL).
(() => {
const norm = u => { try { const x = new URL(u); return (x.hostname.replace(/^www\./, "") + x.pathname).replace(/\/+$/, "").toLowerCase(); } catch { return u; } };
const SKIP = "#top-bar, .embed, .companion, #how-to-read, #my-summary, .g-foot, #guide-dlg";
const ICON_EXT = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const ICON_INFO = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 11v6M12 7.5v.5" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>';
const el = (t, c, txt) => { const e = document.createElement(t); if (c) e.className = c; if (txt != null) e.textContent = txt; return e; };

let tipOpen = null;
const closeTip = () => { if (tipOpen) { tipOpen.hidden = true; tipOpen.previousElementSibling.setAttribute("aria-expanded", "false"); tipOpen = null; } };
document.addEventListener("click", e => { if (tipOpen && !e.target.closest(".ls-wrap")) closeTip(); });
document.addEventListener("keydown", e => { if (e.key === "Escape") closeTip(); });

function lsTip(info, link) {
  const wrap = el("span", "ls-wrap");
  const b = el("button", "ls-flag");
  b.type = "button";
  b.innerHTML = ICON_INFO + "<span>Living Signals</span>";
  b.setAttribute("aria-expanded", "false");
  const tip = el("span", "ls-tip");
  tip.hidden = true;
  tip.setAttribute("role", "note");
  tip.append(el("strong", null, info.match === "article" ? "This report is in the Living Signals database" : "This outlet is monitored by Living Signals"));
  const dl = el("span", "ls-rows");
  const row = (k, v) => { if (!v) return; const r = el("span", "ls-row"); r.append(el("b", null, k), el("span", null, v)); dl.append(r); };
  if (link) { const r = el("span", "ls-row"); r.append(el("b", null, "Outlet"), link); dl.append(r); } else row("Outlet", info.outlet);
  row("Based in", info.based);
  row("First published in", info.firstLang);
  row("Outlet languages", info.language);
  row("Owner", info.owner);
  row("Published", info.published);
  row("How we found it", info.gathered);
  tip.append(dl);
  if (info.note) tip.append(el("span", "ls-note", info.note));
  const show = () => { if (tipOpen && tipOpen !== tip) closeTip(); tip.hidden = false; b.setAttribute("aria-expanded", "true"); tipOpen = tip; };
  b.addEventListener("click", e => { e.stopPropagation(); tip.hidden ? show() : closeTip(); });
  wrap.addEventListener("mouseenter", show);
  wrap.addEventListener("mouseleave", () => { if (tipOpen === tip) closeTip(); });
  b.addEventListener("focus", show);
  b.addEventListener("blur", () => setTimeout(() => { if (!wrap.contains(document.activeElement) && tipOpen === tip) closeTip(); }, 0));
  wrap.append(b, tip);
  return wrap;
}

function decorate(sources, root) {
  const byUrl = new Map(Object.entries(sources || {}).map(([u, v]) => [norm(u), v]));
  const story = root || document.getElementById("story");
  if (!story) return;
  for (const a of story.querySelectorAll("a[href^='http']")) {
    if (a.closest(SKIP) || a.classList.contains("cite") || a.querySelector("img")) continue;
    a.classList.add("cite");
    a.target = "_blank";
    a.rel = "noopener";
    a.insertAdjacentHTML("beforeend", ICON_EXT);
    a.append(el("span", "sr", " (opens in a new tab)"));
    a.title = "Open the source in a new tab";
    const info = byUrl.get(norm(a.href));
    // One tag per story: on its source line, not on the photo credit that repeats the same link.
    // On a source line the outlet moves into the tip, so the line reads just "Living Signals".
    if (info && !a.closest(".credit")) { const w = lsTip(info, a.cloneNode(true)); a.replaceWith(w); }
  }
  // A paragraph that holds nothing but links is a source line: label it so it reads as a citation, not as story text.
  for (const p of story.querySelectorAll("p, .media-note > div")) {
    if (p.closest(SKIP) || p.classList.contains("src-line")) continue;
    const links = p.querySelectorAll("a.cite");
    if (!links.length) continue;
    const rest = [...p.childNodes].filter(n => !(n.nodeType === 1 && (n.matches("a.cite, .ls-wrap, br")))).map(n => n.textContent).join("").replace(/[\s·,|/–-]/g, "");
    if (rest) continue;
    p.classList.add("src-line");
    p.prepend(el("span", "src-label", links.length > 1 ? "Sources" : "Source"));
  }
}

// Chapter 3's map tour: photo credits read as plain text in the caption, and every link on a slide gathers into one
// "Learn more at:" line at its foot.
function learnMore() {
  for (const card of document.querySelectorAll("#n-fqixZc .card")) {
    if (card.querySelector(".learn-more")) continue;
    const seen = new Set(), items = [];
    const take = n => { const k = n.matches("a") ? n.href : n.querySelector(".ls-flag") ? "ls:" + items.length : n.textContent; if (!seen.has(k)) { seen.add(k); items.push(n); } };
    for (const cr of card.querySelectorAll("figcaption .credit")) {
      for (const a of cr.querySelectorAll("a.cite")) { take(a.cloneNode(true)); a.replaceWith(document.createTextNode(a.childNodes[0] ? a.childNodes[0].textContent : a.textContent)); }
      if (cr.textContent.trim() && !/^Photo/.test(cr.textContent.trim())) cr.prepend("Photo: ");
    }
    for (const p of card.querySelectorAll("p.src-line")) { for (const n of p.querySelectorAll(":scope > a.cite, :scope > .ls-wrap")) take(n); p.remove(); }
    if (!items.length) continue;
    const line = el("p", "learn-more"); line.append(el("span", "lm-k", "Learn more at:"));
    items.forEach((n, i) => { if (i) line.append(el("span", "lm-sep", "\u00b7")); line.append(n); });
    card.append(line);
  }
}

// Content added later (a map popup) asks for the same treatment, scoped to itself.
document.addEventListener("weave:cite", e => {
  fetch("sources.json").then(r => (r.ok ? r.json() : {})).catch(() => ({})).then(s => decorate(s, e.detail));
});
document.addEventListener("weave:rendered", () => {
  fetch("sources.json").then(r => (r.ok ? r.json() : {})).catch(() => ({})).then(s => { decorate(s); learnMore(); });
});
})();
