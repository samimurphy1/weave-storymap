{
const CFG = window.STORY_CONFIG || {};
const HEADER = 56;
const R = 6378137;
const toLng = x => x / R * 180 / Math.PI;
const toLat = y => (2 * Math.atan(Math.exp(y / R)) - Math.PI / 2) * 180 / Math.PI;
const B = [3700000, -300000, 12300000, 5400000];
const CORNERS = [[toLng(B[0]), toLat(B[3])], [toLng(B[2]), toLat(B[3])], [toLng(B[2]), toLat(B[1])], [toLng(B[0]), toLat(B[1])]];
const REGION = [[59.5, 4.5], [98.5, 38.5]];
const MAX_ZOOM = CFG.tiles ? (CFG.tiles.maxzoom || 16) : 7.2;
const sidePad = () => (innerWidth > 760 ? { top: 60, bottom: 60, left: 480, right: 60 } : { top: 40, bottom: 40, left: 30, right: 30 });
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const decode = s => new DOMParser().parseFromString(s || "", "text/html").body.textContent;

const ALLOWED = new Set(["P","STRONG","EM","B","I","U","A","BR","SPAN","UL","OL","LI","SUP","SUB","BLOCKQUOTE","CODE","S","MARK","H2","H3","H4"]);
function clean(html) {
  const doc = new DOMParser().parseFromString(`<div>${html || ""}</div>`, "text/html");
  const root = doc.body.firstChild;
  const walk = node => {
    for (const c of [...node.childNodes]) {
      if (c.nodeType === 3) continue;
      if (c.nodeType !== 1) { c.remove(); continue; }
      if (!ALLOWED.has(c.tagName)) { walk(c); c.replaceWith(...c.childNodes); continue; }
      for (const a of [...c.attributes]) {
        const localFile = /^data\/[\w.-]+\.csv$/;
        const keep = (a.name === "href" && (/^(https?:|mailto:|#)/i.test(a.value.trim()) || localFile.test(a.value.trim()))) || a.name === "class"
          || (a.name === "download" && localFile.test(c.getAttribute("href") || ""));
        if (!keep) c.removeAttribute(a.name);
      }
      if (c.tagName === "A") {
        const href = c.getAttribute("href") || "";
        if (/^https?:/i.test(href)) { c.target = "_blank"; c.rel = "noopener"; }
      }
      const cls = c.getAttribute("class");
      if (cls) {
        c.removeAttribute("class");
        for (const tok of cls.split(/\s+/)) {
          const m = tok.match(/^sm-text-color-(.+)$/);
          if (!m) continue;
          if (m[1] === "themeColor1") c.classList.add("c-theme1");
          else if (/muted/i.test(m[1])) c.classList.add("c-muted");
          else if (/^[0-9a-f]{6}$/i.test(m[1])) c.style.color = "#" + m[1];
        }
      }
      walk(c);
    }
  };
  walk(root);
  return root.innerHTML;
}
const rich = (tag, cls, html) => { const e = el(tag, cls); e.innerHTML = clean(html); return e; };

const cache = {};
const loadJSON = url => cache[url] || (cache[url] = fetch(url).then(r => { if (!r.ok) throw new Error(url + " " + r.status); return r.json(); }));

const store = {
  get: k => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch {} }
};

const videos = new Set();
let soundOn = store.get("weave-sound") === "on";
function setSound(on) {
  soundOn = on;
  store.set("weave-sound", on ? "on" : "off");
  for (const v of videos) if (v.dataset.bg) v.muted = !on;
  const b = document.getElementById("sound-btn");
  if (b) { b.setAttribute("aria-pressed", String(on)); b.lastChild.textContent = on ? "Sound on" : "Sound off"; }
  if (on) for (const v of videos) if (v.dataset.bg && !v.paused) v.play().catch(() => {});
  for (const c of document.querySelectorAll(".v-sound")) soundChipText(c);
}
const fmtTime = t => isFinite(t) && t > 0 ? Math.floor(t / 60) + ":" + String(Math.round(t % 60)).padStart(2, "0") : "";
const ICON_PLAY = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg>';
function soundChipText(c) {
  const v = c._video, paused = v && v.paused;
  c.classList.toggle("paused", !!paused);
  c.removeAttribute("aria-pressed");
  if (paused) { c.innerHTML = ICON_PLAY + "<span>Play animation</span>"; return; }
  c.setAttribute("aria-pressed", String(soundOn));
  c.innerHTML = (soundOn ? ICON_SPEAKER : ICON_MUTED) + "<span>" + (soundOn ? "Sound on · tap to mute" : "Playing silently · tap for sound") + "</span>";
}
// Background clips play muted as their card scrolls in; this chip says so and is the one-tap way to start or unmute them.
function soundChip(v) {
  const c = el("button", "v-sound");
  c.type = "button";
  c._video = v;
  c.addEventListener("click", e => { e.stopPropagation(); if (v.paused) v.play().catch(() => {}); else setSound(!soundOn); });
  for (const ev of ["play", "pause", "ended"]) v.addEventListener(ev, () => soundChipText(c));
  soundChipText(c);
  return c;
}
// A large, labelled play button over each inline video, so readers can see at a glance that it plays.
function playOverlay(v) {
  const b = el("button", "v-play");
  b.type = "button";
  b.innerHTML = '<span class="v-play-ic"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg></span><span class="v-play-t">Play video<small></small></span>';
  const label = () => { const d = fmtTime(v.duration); b.querySelector("small").textContent = d ? " · " + d : ""; b.setAttribute("aria-label", "Play video" + (d ? ", " + d : "")); };
  v.addEventListener("loadedmetadata", label);
  label();
  const sync = () => { b.hidden = !v.paused || (v.currentTime > 0 && !v.ended); };
  v.addEventListener("play", sync); v.addEventListener("pause", sync); v.addEventListener("ended", () => { b.hidden = false; });
  b.addEventListener("click", () => { v.play().catch(() => {}); });
  return b;
}

const ICON_SPEAKER = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M4 9v6h4l5 4V5L8 9H4z"/><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12"/></svg>';
const ICON_MUTED = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M4 9v6h4l5 4V5L8 9H4z"/><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M16 9l5 6M21 9l-5 6"/></svg>';
const ICON_STOP = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor"/></svg>';
const speech = window.speechSynthesis && window.SpeechSynthesisUtterance ? window.speechSynthesis : null;
const READ_SEL = "h2,h3,h4,p,li,blockquote,figcaption,.longdesc .body,.prompt,img[alt]";
let reading = null;

const FEMALE_SOUTH_ASIAN = /neerja|heera|veena|isha|lekha|kajal|aditi|swara|ananya|sangeeta|raveena|kalpana|priya|female/i;
const MALE = /rishi|ravi|prabhat|hemant|madhur|kunal|aarav|male(?!.*female)|\bman\b/i;
const SOUTH_ASIA_EN = /^en[-_](IN|PK|LK|BD|NP)$/i;
let voice = null;
function pickVoice() {
  if (!speech) return null;
  const all = speech.getVoices();
  if (!all.length) return null;
  const sa = all.filter(v => SOUTH_ASIA_EN.test(v.lang));
  voice =
    sa.find(v => FEMALE_SOUTH_ASIAN.test(v.name) && /natural|online|neural/i.test(v.name)) ||
    sa.find(v => FEMALE_SOUTH_ASIAN.test(v.name)) ||
    sa.find(v => /google/i.test(v.name)) ||
    sa.find(v => !MALE.test(v.name)) ||
    all.find(v => /^hi[-_]IN$/i.test(v.lang) && !MALE.test(v.name) && /swara|kalpana|lekha|google/i.test(v.name)) ||
    all.find(v => /^en/i.test(v.lang) && /zira|samantha|susan|hazel|libby|sonia|natasha|aria|jenny|female/i.test(v.name)) ||
    null;
  return voice;
}
if (speech) { pickVoice(); speech.addEventListener ? speech.addEventListener("voiceschanged", pickVoice) : (speech.onvoiceschanged = pickVoice); }

function readable(root) {
  const parts = [];
  for (const n of root.querySelectorAll(READ_SEL)) {
    if (n.closest(".transcript,.listen,.sc-label,.no-read,.rt-yourrow,.rt-orig")) continue;
    const cg = n.closest(".chapter-guide");
    if (cg && cg !== root) continue;
    const parent = n.parentElement && n.parentElement.closest(READ_SEL);
    if (parent && root.contains(parent) && parent !== n) continue;
    let t = n.tagName === "IMG" ? (n.closest("figure") && n.alt ? "Image: " + n.alt : "") : n.textContent;
    if (n.classList.contains("rt-row")) t = n.dataset.say;
    if (n.classList.contains("prompt")) t = (n.dataset.kind === "ask" ? "Think about it: " : "Try this: ") + n.lastChild.textContent;
    t = (t || "").replace(/[⌕➤▼▶]/g, "").replace(/\s+/g, " ").trim();
    if (t) parts.push(/[.!?:…"”)]$/.test(t) ? t : t + ".");
  }
  return parts.join(" ");
}

function stopReading() {
  if (!reading) return;
  const { btn, target } = reading;
  reading = null;
  speech.cancel();
  btn.classList.remove("on");
  btn.setAttribute("aria-pressed", "false");
  btn.innerHTML = ICON_SPEAKER + "<span>Listen</span>";
  target.classList.remove("reading");
}

function startReading(btn, target) {
  const same = reading && reading.btn === btn;
  stopReading();
  if (same) return;
  const txt = readable(target);
  if (!txt) return;
  for (const v of videos) if (!v.muted && !v.paused) v.pause();
  const chunks = txt.match(/[^.!?]+[.!?]+["”)]?\s*|[^.!?]+$/g) || [txt];
  reading = { btn, target };
  btn.classList.add("on");
  btn.setAttribute("aria-pressed", "true");
  btn.innerHTML = ICON_STOP + "<span>Stop</span>";
  target.classList.add("reading");
  chunks.forEach((c, i) => {
    const u = new SpeechSynthesisUtterance(c.trim());
    const v = voice || pickVoice();
    if (v) { u.voice = v; u.lang = v.lang; } else u.lang = "en-IN";
    u.rate = 0.95;
    if (i === chunks.length - 1) u.onend = () => { if (reading && reading.btn === btn) stopReading(); };
    speech.speak(u);
  });
}

function listenBtn(target, label) {
  if (!speech) return null;
  const b = el("button", "listen");
  b.type = "button";
  b.setAttribute("aria-pressed", "false");
  b.setAttribute("aria-label", "Listen: read " + (label || "this section") + " aloud");
  b.innerHTML = ICON_SPEAKER + "<span>Listen</span>";
  b.addEventListener("click", () => startReading(b, target));
  return b;
}

const NEED_ICONS = {
  "fund": "<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M12 2v20\"/><path d=\"M17 6H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6\"/></svg>",
  "recog": "<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><circle cx=\"12\" cy=\"9\" r=\"6\"/><path d=\"M12 6l1 2 2 .3-1.5 1.4.4 2.1-1.9-1-1.9 1 .4-2.1L9 8.3l2-.3z\"/><path d=\"M8.5 14L7 22l5-3 5 3-1.5-8\"/></svg>",
  "seat": "<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><circle cx=\"5.5\" cy=\"7\" r=\"2\"/><circle cx=\"12\" cy=\"5\" r=\"2\"/><circle cx=\"18.5\" cy=\"7\" r=\"2\"/><path d=\"M3 13.5h18\"/><path d=\"M5 13.5V21M19 13.5V21\"/><path d=\"M3.5 12c0-1.3.9-2 2-2s2 .7 2 2M10 10.5c0-1.3.9-2.5 2-2.5s2 1.2 2 2.5M16.5 12c0-1.3.9-2 2-2s2 .7 2 2\"/></svg>",
  "digital": "<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><rect x=\"6\" y=\"2\" width=\"12\" height=\"20\" rx=\"2\"/><path d=\"M11 18h2\"/><path d=\"M9 8.5a4.5 4.5 0 0 1 6 0\"/><path d=\"M10.6 11a2 2 0 0 1 2.8 0\"/></svg>",
  "protect": "<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M12 2l8 3v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V5z\"/><path d=\"M9 15c0-4 2.5-6.5 6.5-6.5 0 4-2.5 6.5-6.5 6.5z\"/><path d=\"M9 15l3-3\"/></svg>"
};
function needs(b) {
  const wrap = el("div", "needs");
  wrap.id = b.id;
  const doc = new DOMParser().parseFromString("<ul>" + b.html + "</ul>", "text/html");
  [...doc.querySelectorAll("li")].forEach((li, i) => {
    const strong = li.querySelector("strong");
    const title = strong ? strong.textContent.trim() : "";
    if (strong) strong.remove();
    const rich = n => { const out = []; n.childNodes.forEach(c => { if (c.nodeName === "A") { const x = el("a", null, c.textContent); x.href = c.getAttribute("href"); if (!c.getAttribute("href").startsWith("#")) { x.target = "_blank"; x.rel = "noopener"; } out.push(x); } else out.push(document.createTextNode(c.textContent)); }); return out; };
    const pols = [...li.querySelectorAll("em")].map(e => { const t = rich(e); e.remove(); return t; });
    const notes = [...li.querySelectorAll("i")].map(e => { const t = rich(e); e.remove(); return t; });
    const links = [...li.querySelectorAll("a")]; links.forEach(a => a.remove());
    let rest = li.textContent.replace(/^[,\s]+/, "").trim();
    rest = rest.charAt(0).toUpperCase() + rest.slice(1);
    const key = /fund/i.test(title) ? "fund" : /recogn/i.test(title) ? "recog" : /seat|decision/i.test(title) ? "seat" : /digital/i.test(title) ? "digital" : "protect";
    const card = el("div", "need");
    const ic = el("span", "need-icon");
    ic.innerHTML = NEED_ICONS[key];
    const body = el("div");
    body.append(el("h4", null, title.charAt(0).toUpperCase() + title.slice(1))); if (rest) body.append(el("p", null, rest));
    if (pols.length) { const pb = el("div", "need-pol"); pb.append(el("p", "need-pol-k", "What policy can do")); const ul = el("ul"); pols.forEach(t => { const x = el("li"); x.append(...t); ul.append(x); }); pb.append(ul); body.append(pb); }
    notes.forEach(t => { const p = el("p", "need-note"); p.append(...t); body.append(p); });
    if (links.length) { const lm = el("p", "learn-more"); lm.append("Learn more at: "); links.forEach((a, k) => { const x = el("a", null, a.textContent); x.href = a.getAttribute("href"); if (k) lm.append(" · "); lm.append(x); }); body.append(lm); }
    card.append(ic, body);
    wrap.append(card);
  });
  return wrap;
}

const RT_ICONS = {"Participation":"<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><circle cx=\"9\" cy=\"8\" r=\"3\"/><path d=\"M3 20v-1a5 5 0 0 1 10 0v1\"/><circle cx=\"17\" cy=\"9\" r=\"2.5\"/><path d=\"M15 14.5a4 4 0 0 1 6 3.5v1\"/></svg>","Prevention":"<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><circle cx=\"12\" cy=\"12\" r=\"8\"/><circle cx=\"12\" cy=\"12\" r=\"4.5\"/><circle cx=\"12\" cy=\"12\" r=\"1\"/></svg>","Protection":"<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z\"/></svg>","Relief & recovery":"<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M20 11a8 8 0 0 0-14-4.5L4 9\"/><path d=\"M4 4v5h5\"/><path d=\"M4 13a8 8 0 0 0 14 4.5l2-2.5\"/><path d=\"M20 20v-5h-5\"/></svg>","National Action Plans":"<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M6 2h9l4 4v16H6z\"/><path d=\"M14 2v5h5M9 12h7M9 16h7\"/></svg>","Community understanding":"<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M3 11l9-7 9 7\"/><path d=\"M5 10v10h14V10\"/><path d=\"M10 20v-5h4v5\"/></svg>","Confidence with WPS & CEDAW":"<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><circle cx=\"12\" cy=\"12\" r=\"9\"/><path d=\"M8 12l3 3 5-6\"/></svg>","Measuring is difficult":"<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M4 20h16M7 20V10M12 20V5M17 20v-7\"/></svg>","Climate capacity":"<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M5 19c0-8 5-14 14-14 0 9-6 14-14 14z\"/><path d=\"M5 19l7-7\"/></svg>","Digital capacity":"<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><rect x=\"7\" y=\"7\" width=\"10\" height=\"10\" rx=\"1\"/><path d=\"M10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4\"/></svg>","Climate as opportunity":"<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M12 21v-9\"/><path d=\"M12 12c0-4-3-6-7-6 0 4 3 6 7 6zM12 12c0-4 3-6 7-6 0 4-3 6-7 6z\"/></svg>","Digital as opportunity":"<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M3 17l6-6 4 4 8-8\"/><path d=\"M15 7h6v6\"/></svg>"};
function ratings(b) {
  const sec = el("section", "ratings");
  sec.id = b.id;
  const head = el("div", "rt-head");
  const badge = el("span", "rt-badge");
  badge.innerHTML = RT_ICONS["Measuring is difficult"];
  const titles = el("div", "rt-titles");
  titles.append(el("h3", null, b.title), el("p", "rt-sub", b.sub));
  const side = el("div", "rt-side");
  const legend = el("div", "rt-legend no-read");
  legend.innerHTML = '<div class="rt-key" aria-hidden="true"><span><b>1</b>Strongly disagree</span><span><b>2</b>Disagree</span><span><b>3</b>Neutral</span><span><b>4</b>Agree</span><span><b>5</b>Strongly agree</span></div><p><span class="k k-up"></span>Above midpoint (3) <span class="k k-down"></span>Below midpoint <span class="k k-you"></span><span class="you-key">Your rating</span></p>';
  side.append(legend);
  const lb = listenBtn(sec, "this chart"); if (lb) side.append(lb);
  head.append(badge, titles, side);
  sec.append(head);
  const KEY = "weave-my-ratings";
  let mine = {};
  try { mine = JSON.parse(store.get(KEY) || "{}") || {}; } catch { mine = {}; }
  const controls = el("div", "rt-controls");
  const tabs = el("div", "rt-tabs");
  tabs.setAttribute("role", "group");
  tabs.setAttribute("aria-label", "Show a group of statements");
  const names = ["All", ...b.groups.map(g => g.name)];
  const tabBtns = names.map((n, i) => { const t = el("button", "rt-tab", n); t.type = "button"; t.setAttribute("aria-pressed", String(i === 0)); tabs.append(t); return t; });
  const youBtn = el("button", "rt-you", "Add your own ratings");
  youBtn.type = "button";
  youBtn.setAttribute("aria-pressed", "false");
  controls.append(tabs, youBtn);
  sec.append(controls);
  const pct = v => ((v - 1) / 4) * 100;
  const groupsEl = el("div", "rt-groups");
  const rowsAll = [];
  const all = b.groups.flatMap(g => g.rows.map(r => r.value));
  const max = Math.max(...all), min = Math.min(...all);
  const ranked = [...all].sort((a, c) => c - a);
  const word = v => v < 1.5 ? "Strongly disagree" : v < 2.5 ? "Disagree" : v < 3.5 ? "Neutral" : v < 4.5 ? "Agree" : "Strongly agree";
  b.groups.forEach((g, gi) => {
    const ge = el("div", "rt-group");
    ge.dataset.g = String(gi + 1);
    const gname = el("button", "rt-gname rt-toggle"); gname.type = "button";
    gname.setAttribute("aria-expanded", String(gi === 0)); gname.setAttribute("aria-controls", b.id + "-g" + gi);
    const gt = el("span", "rt-gtext"); gt.append(el("h4", null, g.name), el("span", "rt-ask", g.ask));
    const chev = el("span", "rt-chev"); chev.setAttribute("aria-hidden", "true");
    gname.append(gt, el("span", "rt-gcount", g.rows.length + " statements"), chev);
    ge.append(gname);
    const ul = el("ul", "rt-rows");
    for (const r of g.rows) {
      const li = el("li", "rt-row" + (r.value > 3 ? " up" : "") + (r.flag && r.value < 3 ? " flagged" : ""));
      li.dataset.say = r.label + ": " + r.statement + ". Participants' average, " + r.value.toFixed(1).replace(".", " point ") + " out of 5." + (r.flag ? " " + r.flag + "." : "") + (r.note ? " " + r.note : "");
      if (r.value === max) li.classList.add("hi");
      if (r.value === min) li.classList.add("lo");
      const top = el("div", "rt-top");
      const icon = el("span", "rt-icon");
      icon.innerHTML = RT_ICONS[r.label] || "";
      const num = el("span", "rt-num");
      num.append(el("b", null, r.value.toFixed(1)), el("small", null, "/ 5"), el("em", null, word(r.value)));
      num.setAttribute("aria-label", "participants' average " + r.value.toFixed(1) + " out of 5");
      top.append(icon, num);
      const lab = el("div", "rt-label");
      lab.dataset.tip = "Participants' average: " + r.value.toFixed(1) + " out of 5 (" + (r.value > 3 ? "above" : r.value < 3 ? "below" : "at") + " the midpoint)" + (r.note ? ". " + r.note : "");
      lab.tabIndex = 0;
      const name = el("span", "rt-kick", r.label);
      name.append(el("span", "rt-rank", "Ranked " + (ranked.indexOf(r.value) + 1) + " of " + all.length));
      if (r.flag) name.append(el("span", "rt-flag", r.flag));
      lab.append(name, el("strong", "rt-statement", "\u201c" + r.statement + "\u201d"));
      if (r.note) lab.append(el("span", "rt-note", r.note));
      const track = el("div", "rt-track");
      const bar = el("div", "rt-bar");
      bar.style.width = pct(r.value) + "%";
      const youMark = el("span", "rt-youmark");
      youMark.hidden = true;
      track.append(el("span", "rt-mid"), bar, youMark);
      const scale = el("div", "rt-scale no-read");
      scale.setAttribute("aria-hidden", "true");
      for (let i = 1; i <= 5; i++) scale.append(el("span", null, i === 1 ? "1 Strongly disagree" : i === 5 ? "5 Strongly agree" : String(i)));
      const yourRow = el("div", "rt-yourrow");
      yourRow.hidden = true;
      const grp = b.id + "-you-" + r.label.toLowerCase().replace(/[^a-z]+/g, "-");
      const fs = el("fieldset", "rt-pick");
      fs.append(el("legend", null, "Your rating"));
      const pills = el("div", "rt-pills");
      const radios = [];
      for (let v = 1; v <= 5; v++) {
        const lab = el("label", "rt-pill");
        const rb = el("input");
        rb.type = "radio"; rb.name = grp; rb.value = String(v);
        rb.setAttribute("aria-label", v + " out of 5");
        rb.addEventListener("change", () => { mine[r.label] = v; store.set(KEY, JSON.stringify(mine)); update(); summary(); });
        lab.append(rb, el("span", null, String(v)));
        pills.append(lab);
        radios.push(rb);
      }
      const out = el("p", "rt-out");
      fs.append(pills, out);
      yourRow.append(fs);
      const update = () => {
        const v = mine[r.label];
        youMark.hidden = v == null || !sec.classList.contains("you-on");
        radios.forEach(rb => { rb.checked = v != null && Number(rb.value) === v; });
        if (v != null) { youMark.style.left = pct(v) + "%"; out.textContent = (v > r.value ? "Higher than participants" : v < r.value ? "Lower than participants" : "Same as participants") + " (" + r.value.toFixed(1) + ")"; }
        else out.textContent = "1 = strongly disagree, 5 = strongly agree";
      };
      li.append(lab, top, track, scale, yourRow);
      ul.append(li);
      rowsAll.push({ r, update, yourRow });
      update();
    }
    ge.append(ul);
    ul.id = b.id + "-g" + gi;
    const setOpen = o => { gname.setAttribute("aria-expanded", String(o)); ul.hidden = !o; ge.classList.toggle("open", o); };
    setOpen(gi === 0);
    gname.addEventListener("click", () => setOpen(gname.getAttribute("aria-expanded") !== "true"));
    groupsEl.append(ge);
  });
  sec.append(groupsEl);
  const sum = el("p", "rt-summary");
  sum.setAttribute("role", "status");
  const summary = () => {
    const rated = rowsAll.filter(x => mine[x.r.label] != null);
    if (!sec.classList.contains("you-on")) { sum.textContent = ""; return; }
    if (!rated.length) { sum.textContent = "Rate any statement for your own country, then press Submit my ratings."; return; }
    const higher = rated.filter(x => mine[x.r.label] > x.r.value).length;
    const lower = rated.filter(x => mine[x.r.label] < x.r.value).length;
    sum.textContent = "You rated " + rated.length + " of " + rowsAll.length + " statements: " + higher + " higher than participants, " + lower + " lower, " + (rated.length - higher - lower) + " the same.";
  };
  sec.append(sum);
  const submitRow = el("div", "rt-submit");
  submitRow.hidden = true;
  const submit = el("button", "rt-send", "Submit my ratings");
  submit.type = "button";
  const sent = el("p", "rt-sent");
  sent.setAttribute("role", "status");
  submitRow.append(submit, sent);
  sec.append(submitRow);
  submit.addEventListener("click", () => {
    const rated = rowsAll.filter(x => mine[x.r.label] != null);
    if (!rated.length) { sent.textContent = "Choose a rating for at least one statement first."; return; }
    document.dispatchEvent(new CustomEvent("weave:ratings", { detail: rowsAll.map(x => ({ label: x.r.label, statement: x.r.statement, participants: x.r.value, mine: mine[x.r.label] ?? null })) }));
    sent.textContent = "Thank you. Your " + rated.length + " rating" + (rated.length > 1 ? "s were" : " was") + " submitted and added to your summary.";
  });
  youBtn.addEventListener("click", () => {
    const on = !sec.classList.contains("you-on");
    sec.classList.toggle("you-on", on);
    youBtn.setAttribute("aria-pressed", String(on));
    youBtn.textContent = on ? "Hide my ratings" : "Add your own ratings";
    for (const x of rowsAll) { x.yourRow.hidden = !on; x.update(); }
    if (on) groupsEl.querySelectorAll(".rt-toggle[aria-expanded=false]").forEach(t => t.click());
    submitRow.hidden = !on;
    summary();
  });
  tabBtns.forEach((t, i) => t.addEventListener("click", () => {
    tabBtns.forEach((x, k) => x.setAttribute("aria-pressed", String(k === i)));
    for (const ge of groupsEl.children) ge.hidden = i !== 0 && ge.dataset.g !== String(i);
  }));
  sec.append(el("p", "rt-source", b.source));
  return sec;
}

// Grouped open-ended survey answers: each theme is one compact row, its words in a tooltip and on click.
function themes(b) {
  const sec = el("section", "themes");
  sec.id = b.id;
  const head = el("div", "th-head");
  const t = el("div", "th-titles");
  t.append(el("p", "th-kicker", b.kicker), el("h3", null, b.title));
  if (b.sub) t.append(el("p", "th-sub", b.sub));
  head.append(t);
  const lb = listenBtn(sec, "this chart"); if (lb) head.append(lb);
  sec.append(head);
  const grid = el("div", "th-grid");
  for (const side of b.sides) {
    const col = el("div", "th-col th-" + side.key);
    const ch = el("div", "th-colhead");
    const band = el("div", "th-band"); band.append(el("span", "th-band-ic", side.key === "up" ? "\u2713" : "\u2715"), el("h4", null, side.name));
    ch.append(band, el("p", null, side.ask));
    col.append(ch);
    for (const [gi, it] of side.items.entries()) {
      const g = el("div", "th-group");
      const gh = el("h5", "th-gname"); gh.append(el("span", "th-gnum", String(gi + 1)), document.createTextNode(it.name), el("span", "th-gcount", it.terms.length + (it.terms.length === 1 ? " answer" : " answers")));
      g.append(gh);
      const words = el("ul", "th-words");
      for (const w of it.terms) words.append(el("li", null, w));
      g.append(words);
      col.append(g);
      continue;
      const d = el("details", "th-item");
      const s = el("summary");
      s.dataset.tip = it.terms.join(" · ");
      const dots = el("span", "th-dots");
      dots.setAttribute("aria-hidden", "true");
      for (let i = 0; i < it.n; i++) dots.append(el("i"));
      s.append(el("span", "th-name", it.name), dots, el("span", "th-n", it.n + (it.n === 1 ? " mention" : " mentions")));
      const chips = el("ul", "th-chips");
      for (const w of it.terms) chips.append(el("li", null, w));
      d.append(s, chips);
      col.append(d);
    }
    grid.append(col);
  }
  sec.append(grid);
  if (b.how) sec.append(el("p", "th-how", b.how));
  sec.append(el("p", "rt-source", b.source));
  return sec;
}

function text(b) {
  if (b.style === "needs") return needs(b);
  if (b.style === "pbintro") {
    const box = el("div", "pbintro"); box.id = b.id;
    if (b.facts) { const row = el("p", "pbi-facts"); b.facts.forEach(x => row.append(el("span", null, x))); box.append(row); }
    box.append(rich("p", "pbi-p", b.html));
    return box;
  }
  if (b.style === "lead") { const p = rich("p", "lead-in", b.html); p.id = b.id; return p; }
  if (b.style === "reflect") {
    const box = el("div", "reflect");
    box.id = b.id;
    const head = el("div", "reflect-head");
    const ic = el("span", "reflect-icon");
    ic.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>';
    head.append(ic, el("span", null, b.label || "Discuss"));
    box.append(head);
    const qs = el("ol");
    for (const q of b.questions) { const li = el("li"); li.innerHTML = clean(q); qs.append(li); }
    box.append(qs);
    return box;
  }
  if (!b.html || !b.html.replace(/<[^>]+>|&nbsp;|\s/g, "")) return null;
  if (b.kind && b.kind.startsWith("prompt-")) {
    const kind = b.kind.slice(7);
    const p = el("p", "prompt " + kind);
    p.id = b.id;
    p.dataset.kind = kind;
    const g = el("span", "glyph", kind === "ask" ? "?" : "⌕");
    g.setAttribute("aria-hidden", "true");
    const body = el("span");
    body.innerHTML = clean(b.html);
    p.append(g, el("span", "sr", kind === "ask" ? "Think about it: " : "Try this: "), body);
    return p;
  }
  if (b.kind === "cue") { const p = el("p", "cue"); p.id = b.id; const ic = el("span", "cue-ic", "→"); ic.setAttribute("aria-hidden", "true"); const t = el("span"); t.innerHTML = clean(b.html); p.append(ic, t); return p; }
  if (b.kind === "next") { const a = el("a", "next-ch"); a.id = b.id; a.href = b.href; a.append(el("span", "next-k", "Next"), el("span", "next-t", decode(b.html)), el("span", "next-ar", "↓")); return a; }
  const tags = { h2: "h2", h3: "h3", h4: "h4", paragraph: "p", quote: "blockquote", "bullet-list": "ul", "numbered-list": "ol" };
  const tag = tags[b.kind] || "p";
  let html = b.html;
  if ((tag === "ul" || tag === "ol") && !/^\s*<li/i.test(html)) html = `<li>${html}</li>`;
  const e = rich(tag, `t-${b.kind === "quote" ? "quote" : tag}`, html);
  e.id = b.id;
  if (b.size) e.classList.add("sz-" + b.size);
  if (b.align) e.classList.add("al-" + b.align);
  return e;
}

function details(summary, body, cls) {
  const d = el("details", cls);
  d.append(el("summary", null, summary));
  const div = el("div", "body", body);
  d.append(div);
  return d;
}

function creditEl(m) {
  const c = el("span", "credit");
  if (!m.link || !/^https?:/.test(m.link)) { c.textContent = decode(m.attribution); return c; }
  const a = el("a", null, decode(m.attribution)); a.href = m.link;
  c.append(a);
  return c;
}

function caption(m) {
  const cap = m.caption && decode(m.caption).trim();
  if (!cap && !m.attribution) return null;
  const fc = el("figcaption");
  if (cap) fc.append(rich("span", null, m.caption));
  if (m.attribution) fc.append(creditEl(m));
  return fc;
}

function image(m, size) {
  const fig = el("figure", size === "wide" ? "wide" : "std");
  fig.id = m.id;
  const img = el("img");
  img.src = m.src; img.alt = decode(m.alt || ""); img.loading = "lazy";
  if (m.link) { const a = el("a"); a.href = m.link; a.target = "_blank"; a.rel = "noopener"; a.append(img); fig.append(a); }
  else if (m.hotspots) {
    const box = el("div", "hs-box"); box.append(img);
    for (const h of m.hotspots) {
      const a = el("a", "hs"); a.href = h.href; a.setAttribute("aria-label", "Go to " + h.label); a.title = h.label;
      Object.assign(a.style, { left: h.x + "%", top: h.y + "%", width: h.w + "%", height: h.h + "%" });
      a.append(el("span", "hs-go", "Go to chapter ↓"));
      box.append(a);
    }
    fig.append(box);
  } else fig.append(img);
  const fc = caption(m); if (fc) fig.append(fc);
  if (m.longdesc) {
    // Screen readers still get the graphic's full text; sighted readers see only the graphic.
    const d = el("div", "sr-only", m.longdesc.replace(/\*\*/g, ""));
    d.id = m.id + "-desc"; img.setAttribute("aria-describedby", d.id); fig.append(d);
  }
  return fig;
}

function videoEl(m, background) {
  const v = el("video");
  v.src = m.src; v.preload = "metadata"; v.playsInline = true; v.controls = true;
  if (m.poster) v.poster = m.poster;
  if (m.label) v.setAttribute("aria-label", m.label);
  if (background || m.autoplay) { v.dataset.bg = "1"; v.muted = !soundOn; v.loop = true; }
  v.addEventListener("play", () => { if (!v.muted) stopReading(); });
  videos.add(v);
  return v;
}

function video(m) {
  const fig = el("figure", m.watch ? "std watch" : "std");
  fig.id = m.id;
  if (m.watch) {
    const w = m.watch, hd = el("div", "w-head");
    const k = el("p", "w-kicker"); k.append(el("span", "w-play", "▶"), document.createTextNode(" Watch · " + w.kicker + " · " + w.length));
    hd.append(k, el("p", "w-name", w.name), el("p", "w-role", w.role));
    if (w.line && !w.lineBelow) hd.append(el("p", "w-line", w.line));
    if (!w.role) hd.querySelector(".w-role")?.remove();
    fig.append(hd);
  }
  const v = videoEl(m, false);
  if (m.autoplay && !reduceMotion) { v.autoplay = true; }
  const wrap = el("div", "v-wrap");
  wrap.append(v);
  if (m.autoplay) wrap.append(soundChip(v)); else if (reduceMotion) wrap.append(playOverlay(v)); else { autoInView(v); wrap.append(talkChip(v)); }
  fig.append(wrap);
  if (m.watch && m.watch.line && m.watch.lineBelow) fig.append(el("p", "w-below", m.watch.line));
  const fc = caption(m) || (m.label && !m.watch ? el("figcaption", null, m.label) : null);
  if (fc) fig.append(fc);
  if (m.transcript) fig.append(details("Transcript", m.transcript, "transcript"));
  return fig;
}

function audio(m) {
  const fig = el("figure", "std");
  fig.id = m.id;
  const a = el("audio"); a.src = m.src; a.controls = true; a.preload = "metadata";
  a.addEventListener("play", stopReading);
  if (m.label) a.setAttribute("aria-label", m.label);
  fig.append(a);
  const fc = caption(m); if (fc) fig.append(fc);
  if (m.transcript) fig.append(details("Transcript", m.transcript, "transcript"));
  return fig;
}

function embed(m) {
  const yt = /(?:youtu\.be\/|[?&]v=)([\w-]{11})/.exec(m.url || "");
  if (yt && typeof ytCard === "function") return ytCard({ id: yt[1], title: "Watch: " + decode(m.title || m.caption || "the video"), credit: m.credit || "YouTube" });
  const a = el("a", "embed");
  a.href = m.url; a.target = "_blank"; a.rel = "noopener";
  a.append(el("strong", null, "▶ " + decode(m.title || m.caption || "Watch the video")));
  if (m.description) a.append(el("span", null, decode(m.description)));
  a.append(el("span", null, "Opens on YouTube"));
  return a;
}

function carousel(m) {
  const wrap = el("div", "carousel");
  for (const it of m.items) { const n = inline(it); if (n) wrap.append(n); }
  return wrap;
}

function inline(m) {
  if (!m) return null;
  if (m.t === "text") return text(m);
  if (m.t === "image") return image(m, m.size);
  if (m.t === "video") return video(m);
  if (m.t === "audio") return audio(m);
  if (m.t === "embed") return embed(m);
  if (m.t === "carousel") return carousel(m);
  return null;
}

function baseStyle() {
  const sources = { imagery: { type: "image", url: "data/imagery.jpg", coordinates: CORNERS } };
  const layers = [
    { id: "bg", type: "background", paint: { "background-color": "#0d2236" } },
    { id: "imagery", type: "raster", source: "imagery", paint: { "raster-fade-duration": 0 } }
  ];
  if (CFG.tiles) {
    sources.tiles = { type: "raster", tiles: [CFG.tiles.url], tileSize: 256, maxzoom: CFG.tiles.maxzoom || 16, attribution: CFG.tiles.attribution || "" };
    layers.push({ id: "tiles", type: "raster", source: "tiles", minzoom: CFG.tiles.minzoom ?? 0 });
  }
  return { version: 8, sources, layers };
}

function makeMap(container, opts = {}) {
  const map = new maplibregl.Map({
    container, style: baseStyle(), bounds: REGION, fitBoundsOptions: { padding: 20 },
    maxZoom: MAX_ZOOM, minZoom: 2, attributionControl: { compact: true, customAttribution: "Natural Earth · NASA GIBS · RESOLVE · OpenStreetMap contributors" },
    cooperativeGestures: opts.cooperative !== false, dragRotate: false, pitchWithRotate: false
  });
  map.touchZoomRotate.disableRotation();
  // Scrolling over a map, with or without Ctrl, scrolls the story; the + and - buttons zoom.
  map.scrollZoom.disable();
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
  // MapLibre opens the compact attribution on wide maps; keep the credit behind its "i" until clicked.
  const closeAttrib = () => container.querySelectorAll(".maplibregl-ctrl-attrib.maplibregl-compact-show").forEach(n => { n.classList.remove("maplibregl-compact-show"); n.removeAttribute("open"); });
  map.once("load", closeAttrib); map.once("idle", closeAttrib);
  return map;
}

const INFO_LABEL = new Set(["n-ip3Q5o"]);
const VIEWS = {
  "n-7AfBfe": ["c-fill", "c-line"],
  "n-ldwUv7": ["c-fill", "c-line", "c-weave", "r-edge", "r-stitch"],
  "n-wJkPqp": ["eco", "mask"],
  "n-ip3Q5o": ["mask", "rivers", "c-thin"],
  "n-ANV78X": ["heat", "mask", "c-thin"]
};
const ALL_LAYERS = ["heat", "eco", "c-fill", "c-weave", "mask", "rivers", "c-line", "c-thin", "r-edge", "r-stitch"];

async function addThematic(map) {
  const [countries, mask, rivers] = await Promise.all(["data/countries.geojson", "data/mask.geojson", "data/rivers.geojson"].map(loadJSON));
  map.addSource("countries", { type: "geojson", data: countries });
  map.addSource("mask", { type: "geojson", data: mask });
  // Pre-rendered from the RESOLVE polygons (3 MB of GeoJSON) so the chapter map opens quickly.
  map.addSource("eco", { type: "image", url: "data/ecoregions.png", coordinates: CORNERS });
  map.addSource("rivers", { type: "geojson", data: rivers });
  map.addSource("heat", { type: "image", url: "data/heat.png", coordinates: CORNERS });
  const hidden = { visibility: "none" };
  map.addLayer({ id: "heat", type: "raster", source: "heat", layout: hidden, paint: { "raster-opacity": 0.85, "raster-fade-duration": 0 } });
  map.addLayer({ id: "eco", type: "raster", source: "eco", layout: hidden, paint: { "raster-opacity": 0.85, "raster-fade-duration": 0 } });
  map.addLayer({ id: "c-fill", type: "fill", source: "countries", layout: hidden, paint: { "fill-color": "#682218", "fill-opacity": 0.78 } });
  map.addLayer({ id: "mask", type: "fill", source: "mask", layout: hidden, paint: { "fill-color": "#682218", "fill-opacity": 0.78 } });
  map.addLayer({ id: "rivers", type: "line", source: "rivers", layout: { visibility: "none", "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#57b6ff", "line-width": ["interpolate", ["linear"], ["zoom"], 3, 0.6, 7, 1.8] } });
  map.addLayer({ id: "c-line", type: "line", source: "countries", layout: hidden, paint: { "line-color": "#d5b58c", "line-width": 1.6 } });
  map.addLayer({ id: "c-thin", type: "line", source: "countries", layout: hidden, paint: { "line-color": "#f3e3cf", "line-width": 0.8 } });
  if (!map.getSource("region")) map.addSource("region", { type: "geojson", data: "data/region-outline.geojson" });
  if (!map.hasImage("weave")) map.addImage("weave", weavePattern(), { pixelRatio: 2 });
  map.addLayer({ id: "c-weave", type: "fill", source: "countries", layout: hidden, paint: { "fill-pattern": "weave", "fill-opacity": 0, "fill-opacity-transition": { duration: 1400, delay: 500 } } }, "mask");
  map.addLayer({ id: "r-edge", type: "line", source: "region", layout: { visibility: "none", "line-join": "round" }, paint: { "line-color": "#e9c46a", "line-width": 5, "line-opacity": 0, "line-opacity-transition": { duration: 600, delay: 150 } } });
  map.addLayer({ id: "r-stitch", type: "line", source: "region", layout: { visibility: "none", "line-cap": "round" }, paint: { "line-color": "#fbf3ea", "line-width": 1.6, "line-dasharray": [1.2, 2.4], "line-opacity": 0, "line-opacity-transition": { duration: 600, delay: 250 } } });
  map.setPaintProperty("c-line", "line-opacity-transition", { duration: 450, delay: 0 });
}

// A small tile of crossing warp and weft threads, tinted to sit on the red fill.
function weavePattern() {
  // twill: fine threads crossing on the diagonal, each passing over two and under two
  const n = 16, c = document.createElement("canvas"); c.width = c.height = n;
  const g = c.getContext("2d");
  g.lineCap = "round"; g.lineWidth = 1.1;
  for (let k = -n; k < 2 * n; k += 4) {
    g.strokeStyle = "rgba(251,232,205,.38)"; g.beginPath(); g.moveTo(k, 0); g.lineTo(k + n, n); g.stroke();
    g.strokeStyle = "rgba(233,196,106,.30)"; g.beginPath(); g.moveTo(k + n, 0); g.lineTo(k, n); g.stroke();
  }
  return g.getImageData(0, 0, n, n);
}

const BIOMES = [["Deserts & Xeric Shrublands","#CC6767"],["Temperate Grasslands, Savannas & Shrublands","#FEFF73"],["Tropical & Subtropical Moist Broadleaf Forests","#38A700"],["Tropical & Subtropical Dry Broadleaf Forests","#CCCD65"],["Montane Grasslands & Shrublands","#D6C39D"],["Temperate Conifer Forests","#458970"],["Temperate Broadleaf & Mixed Forests","#00734C"],["Tropical & Subtropical Coniferous Forests","#88CE66"],["Mangroves","#FE01C4"],["Flooded Grasslands & Savannas","#BEE7FF"],["Tropical & Subtropical Grasslands, Savannas & Shrublands","#FEAA01"]];
function ecoLegend() {
  const row = el("div", "legend-row");
  for (const [name, color] of BIOMES) { const s = el("span"); const i = el("i"); i.style.background = color; s.append(i, document.createTextNode(name)); row.append(s); }
  return row;
}

function viewMap(item, story) {
  const box = el("div", "map");
  const note = el("div", "media-note");
  item.append(box, note);
  let map = null, ready = null, current = null;
  const start = () => {
    if (ready) return ready;
    map = makeMap(box);
    ready = new Promise(res => map.on("load", async () => {
      await addThematic(map);
      res();
    }));
    return ready;
  };
  return {
    show: async (id, media) => {
      current = id;
      await start();
      if (current !== id) return;
      map.resize();
      const on = VIEWS[id] || ["c-line"];
      for (const l of ALL_LAYERS) map.setLayoutProperty(l, "visibility", on.includes(l) ? "visible" : "none");
      // Borders dissolve into one woven region on the second stop, and come back when the reader returns.
      const united = id === "n-ldwUv7";
      map.setPaintProperty("c-line", "line-opacity", united ? 0 : 1);
      map.setPaintProperty("c-weave", "fill-opacity", 0);
      // adjacent country fills leave faint seams along shared borders when antialiased; the gold edge covers the outer rim
      map.setPaintProperty("c-fill", "fill-antialias", !united);
      map.setPaintProperty("c-weave", "fill-antialias", !united);
      map.setPaintProperty("r-edge", "line-opacity", united ? 1 : 0);
      map.setPaintProperty("r-stitch", "line-opacity", united ? 0.9 : 0);
      note.replaceChildren();
      const sub = story.maps && story.maps[id];
      let label = (sub && sub.label) || media.label;
      const legend = (sub && sub.legend) || media.legend;
      // The rivers view's label lists its data sources; it lives behind the map's "i" with the other credits.
      const inner = box.querySelector(".maplibregl-ctrl-attrib-inner");
      if (inner) { if (INFO_LABEL.has(id) && label) { inner.dataset.label = label; label = ""; } else delete inner.dataset.label; }
      if (label || legend) {
        const d = el("div");
        if (label) d.append(el("strong", null, label));
        if (id === "n-wJkPqp") d.append(ecoLegend());
        else if (id === "n-ANV78X") { d.append(el("div", "heatbar")); if (legend) d.append(el("div", null, legend)); }
        else if (legend) d.append(el("div", null, legend));
        note.append(d);
      }
      map.fitBounds(REGION, { padding: 20, duration: reduceMotion ? 0 : 900 });
    }
  };
}

function pointMap(item, m) {
  const box = el("div", "map");
  item.append(box);
  let map = null;
  return {
    enter: () => {
      if (map) { map.resize(); return; }
      map = makeMap(box);
      map.on("load", () => {
        map.addSource("countries", { type: "geojson", data: "data/countries.geojson" });
        map.addLayer({ id: "c-line", type: "line", source: "countries", paint: { "line-color": "#d5b58c", "line-width": 1.2 } });
        const pts = m.places;
        const bounds = new maplibregl.LngLatBounds();
        for (const p of pts) {
          bounds.extend([p.lng, p.lat]);
          const mk = el("button", "marker", String(p.n));
          mk.type = "button"; mk.setAttribute("aria-label", decode(p.title));
          const pop = el("div");
          pop.append(el("strong", null, decode(p.title)));
          for (const para of decode(p.description).split(/\n\s*\n/)) pop.append(el("p", null, para));
          if (p.media && p.media.t === "image") { const img = el("img"); img.src = p.media.src; img.alt = ""; pop.append(img); }
          new maplibregl.Marker({ element: mk }).setLngLat([p.lng, p.lat]).setPopup(new maplibregl.Popup({ offset: 18, maxWidth: "300px" }).setDOMContent(pop)).addTo(map);
        }
        map.fitBounds(bounds, { padding: sidePad(), maxZoom: 5.5, duration: 0 });
      });
    }
  };
}

function swipe(item, m) {
  const w = el("div", "swipe");
  const l = el("img"); l.src = m.left.src; l.alt = decode(m.left.alt);
  const r = el("img", "right"); r.src = m.right.src; r.alt = decode(m.right.alt);
  const lt = m.leftLabel || "Before", rt = m.rightLabel || "After";
  const range = el("input"); range.type = "range"; range.min = 0; range.max = 100; range.value = 50; range.id = m.id + "-range";
  range.setAttribute("aria-label", "Compare " + lt + " (left) with " + rt + " (right). Use the arrow keys or drag.");
  const line = el("div", "sw-line"); line.setAttribute("aria-hidden", "true");
  const knob = el("div", "sw-knob");
  knob.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l-6 6 6 6M15 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const tip = el("div", "sw-tip", m.tip || "Drag to compare " + lt + " and " + rt);
  line.append(knob, tip);
  const set = v => { r.style.clipPath = `inset(0 0 0 ${v}%)`; line.style.left = v + "%"; };
  range.addEventListener("input", () => { set(range.value); w.classList.add("used"); });
  const capL = el("div", "cap sw-l"); capL.append(el("strong", null, lt), m.leftNote ? el("span", null, m.leftNote) : "");
  const capR = el("div", "cap sw-r"); capR.append(el("strong", null, rt), m.rightNote ? el("span", null, m.rightNote) : "");
  w.append(l, r, line, capL, capR, range);
  set(50);
  // a short nudge the first time the slider scrolls into view, so it reads as something to drag
  if (!reduceMotion) new IntersectionObserver((es, o) => { if (es[0].isIntersecting) { o.disconnect(); setTimeout(() => w.classList.add("nudge"), 400); } }, { threshold: .6 }).observe(w);
  item.append(w);
  if (m.left.attribution || m.right.attribution) { const n = el("div", "media-note"); n.append(el("div", null, "Imagery: " + decode(m.left.attribution || m.right.attribution) + (m.credit ? " · " + m.credit : ""))); item.append(n); }
}

function slideMedia(m, item, story) {
  if (!m) return {};
  if (m.t === "image") {
    const img = el("img"); img.src = m.src; img.alt = decode(m.alt || ""); img.loading = "lazy";
    item.append(img);
    const cap = m.caption && decode(m.caption).trim();
    if (cap || m.attribution) {
      const n = el("div", "media-note"), d = el("div", null, cap || "");
      if (m.attribution) { if (cap) d.append(" · "); d.append("Credit: ", creditEl(m)); }
      n.append(d); item.append(n);
    }
    return {};
  }
  if (m.t === "video") {
    const v = videoEl(m, true);
    if (m.fit === "whole") {
      // Burned-in captions run edge to edge, so the clip is shown whole over a blurred, muted copy of itself.
      const back = el("video", "sc-blur"); back.src = m.src; back.muted = true; back.loop = true; back.playsInline = true; back.setAttribute("aria-hidden", "true"); back.tabIndex = -1;
      item.classList.add("sc-whole"); item.append(back);
      v.addEventListener("play", () => { back.currentTime = v.currentTime; back.play().catch(() => {}); });
      v.addEventListener("pause", () => back.pause());
      v.addEventListener("seeked", () => { back.currentTime = v.currentTime; });
    } else if (m.fit) { v.style.objectFit = m.fit; item.classList.add("sc-fill"); }
    item.append(v, soundChip(v));
    v.addEventListener("pause", () => { if (v._leaving) v._leaving = false; else if (!v.ended) v._userPaused = true; });
    v.addEventListener("play", () => { v._userPaused = false; });
    // Muted, looped and with its own pause control, so it starts on arrival whatever the motion setting.
    return { enter: () => { if (!v._userPaused) v.play().catch(() => {}); }, leave: () => { v._leaving = true; v.pause(); } };
  }
  if (m.t === "swipe") { swipe(item, m); return {}; }
  if (m.t === "pointmap") return pointMap(item, m);
  return {};
}

function scrolly(host, slides, cls, onActivate) {
  const panels = el("div", "sc-panels");
  const cards = slides.map(s => {
    const p = el("div", "sc-panel");
    const c = el("div", "card");
    s.fill(c);
    const lb = listenBtn(c, "this card");
    if (lb) c.prepend(lb);
    p.append(c);
    panels.append(p);
    return c;
  });
  host.append(panels);
  let active = -1;
  let queued = false;
  const pick = () => {
    queued = false;
    const box = host.getBoundingClientRect();
    if (!host.isConnected || !host.getClientRects().length) return;
    if (box.bottom < 0 || box.top > innerHeight) return;
    const mid = innerHeight * 0.55;
    let i = 0;
    cards.forEach((c, j) => { if (c.getBoundingClientRect().top < mid) i = j; });
    if (i !== active) { const prev = active; active = i; onActivate(i, prev); }
  };
  const onScroll = () => { if (!queued) { queued = true; requestAnimationFrame(pick); } };
  addEventListener("scroll", onScroll, { passive: true });
  addEventListener("resize", onScroll);
  requestAnimationFrame(pick);
}

function sidecar(b, story) {
  const sec = el("section", "sidecar");
  sec.id = b.id;
  if (b.label) { sec.setAttribute("aria-label", b.label); sec.append(el("h2", "sc-label", b.label)); }
  const media = el("div", "sc-media");
  sec.append(media);
  let mapItem = null, mapCtl = null;
  const timeMaps = {};
  const items = b.slides.map(s => {
    const m = s.media;
    if (m && m.t === "timemap") {
      if (!timeMaps[m.id]) { const it = el("div", "sc-item"); media.append(it); timeMaps[m.id] = { item: it, ctl: timeMap(it, m) }; }
      const T = timeMaps[m.id];
      return { item: T.item, enter: () => T.ctl.go(m.step) };
    }
    if (m && m.t === "webmap") {
      if (!mapItem) { mapItem = el("div", "sc-item"); media.append(mapItem); mapCtl = viewMap(mapItem, story); }
      return { item: mapItem, enter: () => mapCtl.show(m.map, m) };
    }
    const item = el("div", "sc-item");
    media.append(item);
    return { item, ...slideMedia(m, item, story) };
  });
  const slides = b.slides.map(s => ({
    fill: c => {
      if (s.year) { const y = el("div", "tm-yr"); y.append(el("span", "tm-yr-n", s.year)); if (s.where) y.append(el("span", "tm-yr-w", s.where)); c.append(y); c.classList.add("tm-card"); }
      for (const x of s.panel) { const n = inline(x); if (n) c.append(n); }
      if (s.timeline) c.append(tlList(s.timeline));
      for (const p of c.querySelectorAll(":scope > p.t-p")) { const b = p.querySelector("strong,b"); if (b && b.textContent.trim() === p.textContent.trim()) p.classList.add("t-lead"); }
      const m = s.media;
      if (m && (m.t === "video" || m.t === "audio") && m.transcript) c.append(details("Transcript: " + (m.label || "video"), m.transcript, "transcript"));
      if (m && m.t === "image" && m.longdesc) { const r = el("div", "sl-photonote"); r.append(infoTip(document.createTextNode(m.longdesc.replace(/\*\*/g, "")), "Text in this graphic"), el("span", "sl-pn-l", "Text in this graphic")); c.append(r); }
    }
  }));
  if (items[0]) items[0].item.classList.add("on");
  scrolly(sec, slides, "sc", (i, prev) => {
    const cur = items[i], old = items[prev];
    if (old && old.item !== cur.item && old.leave) old.leave();
    for (const it of items) it.item.classList.toggle("on", it.item === cur.item);
    if (cur.enter) cur.enter();
  });
  return sec;
}

function markers(map, places, onClick) {
  return places.map((p, i) => {
    const mk = el("button", "marker", String(p.n));
    mk.type = "button";
    mk.setAttribute("aria-label", decode(p.title && p.title.html || "Stop " + p.n));
    mk.addEventListener("click", ev => { ev.stopPropagation(); onClick(i); });
    new maplibregl.Marker({ element: mk }).setLngLat([p.lng, p.lat]).addTo(map);
    return mk;
  });
}

function guidedTour(b) {
  const sec = el("section", "sidecar tour");
  sec.id = b.id;
  if (b.label) { sec.setAttribute("aria-label", b.label); sec.append(el("h2", "sc-label", b.label)); }
  const media = el("div", "sc-media");
  const item = el("div", "sc-item on");
  const box = el("div", "map");
  item.append(box); media.append(item); sec.append(media);
  let map = null, mks = [], pending = 0, lastZoom = 5;
  const places = b.places;
  const fly = i => {
    const p = places[i];
    const z = Math.min(p.zoom ?? lastZoom, MAX_ZOOM);
    lastZoom = Math.max(z, 4);
    mks.forEach((m, j) => m.classList.toggle("on", j === i));
    map.flyTo({ center: [p.lng, p.lat], zoom: z, padding: innerWidth > 760 ? { left: 470, top: 0, right: 0, bottom: 0 } : { top: 0, bottom: 0, left: 0, right: 0 }, duration: reduceMotion ? 0 : 1600, essential: true });
  };
  const ensure = () => {
    if (map) return;
    map = makeMap(box);
    map.on("load", () => {
      map.resize();
      map.addSource("countries", { type: "geojson", data: "data/countries.geojson" });
      map.addLayer({ id: "c-line", type: "line", source: "countries", paint: { "line-color": "#d5b58c", "line-width": 1.4 } });
      mks = markers(map, places, i => { const c = sec.querySelectorAll(".sc-panel")[i]; if (c) c.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "center" }); });
      fly(pending);
    });
  };
  const slides = places.map(p => ({
    fill: c => {
      const h = p.title && text(p.title); if (h) c.append(h);
      for (const x of p.blocks || []) { const n = inline(x); if (n) c.append(n); }
      const n = inline(p.media); if (n) c.append(n);
    }
  }));
  scrolly(sec, slides, "tour", i => { pending = i; ensure(); if (map && map.loaded()) fly(i); });
  return sec;
}

function splitTitle(html) {
  const t = decode(html).replace(/\s+/g, " ").trim();
  const i = t.lastIndexOf(" - ");
  return i > 0 ? { what: t.slice(0, i).trim(), where: t.slice(i + 3).trim() } : { what: t, where: "" };
}

const P = d => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const STORY_ICONS = [
  [/salin|cyclone|coast|tide|mangrove/i, "Coast and cyclones", P(`<path d="M2 15c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2"/><path d="M2 20c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2"/><path d="M12 3v6M9 6l3 3 3-3"/>`)],
  [/seed/i, "Seeds and food", P(`<path d="M12 21v-8"/><path d="M12 13C12 8 8 6 4 6c0 4 3 7 8 7z"/><path d="M12 11c0-4 3-6 8-6 0 4-3 6-8 6z"/>`)],
  [/flood|relief|preparedness/i, "Floods and relief", P(`<path d="M4 11l8-6 8 6"/><path d="M6 10v5h12v-5"/><path d="M2 19c2.5 0 2.5-1.5 5-1.5S9.5 19 12 19s2.5-1.5 5-1.5S19.5 19 22 19"/>`)],
  [/irrigation|water|drip/i, "Water", P(`<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/><path d="M9.5 15a2.5 2.5 0 0 0 2.5 2.5"/>`)],
  [/early warning|first response|volunteer|journalist/i, "Early warning", P(`<path d="M4 10v4h3l6 4V6L7 10z"/><path d="M16.5 9a4 4 0 0 1 0 6M19 6.5a7.5 7.5 0 0 1 0 11"/>`)],
  [/waste|recycl/i, "Waste and enterprise", P(`<path d="M7 7l3-4 3 4"/><path d="M10 3v9"/><path d="M4 21h16"/><path d="M6 21l1-8h10l1 8"/>`)],
  [/solar|energy/i, "Solar energy", P(`<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>`)],
  [/coffee|nursery|forest|tree/i, "Trees and nurseries", P(`<path d="M12 22v-6"/><path d="M12 16c-4 0-7-2.5-7-6 0-3 3-7 7-7s7 4 7 7c0 3.5-3 6-7 6z"/>`)],
  [/permaculture|garden|farm|mushroom/i, "Farming", P(`<path d="M3 21h18"/><path d="M12 21V9"/><path d="M12 9c0-3-2-5-5-5 0 3 2 5 5 5zM12 13c0-3 2-5 5-5 0 3-2 5-5 5z"/>`)],
  [/violence|survivor|safety|marry/i, "Safety", P(`<path d="M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z"/>`)],
  [/council|election|govern|decision|leader/i, "Leadership", P(`<circle cx="12" cy="7" r="3"/><path d="M6 21v-2a6 6 0 0 1 12 0v2"/>`)]
];
const storyIcon = text => (STORY_ICONS.find(([re]) => re.test(text)) || [null, "Community action", P(`<circle cx="8" cy="8" r="3"/><circle cx="16" cy="8" r="3"/><path d="M2 20v-1a5 5 0 0 1 10 0v1M12 20v-1a5 5 0 0 1 10 0v1"/>`)]).slice(1);

const PILLARS = { resilience: "Resilience", response: "Response", recovery: "Recovery", "early warning": "Early warning" };
function pillarPills(v) {
  const list = [].concat(v || []).filter(k => PILLARS[k]);
  if (!list.length) return null;
  const box = el("span", "pillars");
  box.setAttribute("aria-label", "WPS pillar: " + list.map(k => PILLARS[k]).join(", "));
  for (const k of list) box.append(el("span", "pillar pl-" + k.replace(/\s+/g, "-"), PILLARS[k]));
  return box;
}

function explorer(b) {
  const sec = el("section", "explorer");
  sec.id = b.id;
  if (b.label) sec.append(el("h2", "t-h3", b.label));
  const mapBox = el("div", "map-box");
  const box = el("div", "map");
  mapBox.append(box);
  const tools = el("div", "ex-tools");
  const all = el("button", "pill", "Open all");
  all.type = "button";
  tools.append(el("span", null, b.places.length + " stories · open a row to read it"), all);
  const wrap = el("div", "ex-wrap");
  const table = el("table", "ex-table");
  table.innerHTML = '<thead><tr><th scope="col">#</th><th scope="col">What women are doing</th><th scope="col">Where</th></tr></thead>';
  const tbody = el("tbody");
  table.append(tbody);
  wrap.append(table);
  const panel = el("div", "ex-panel");
  panel.append(tools, wrap);
  const layout = el("div", "ex-layout");
  layout.append(mapBox, panel);
  sec.append(layout);
  let map = null, mks = [];
  const rows = b.places.map((p, i) => {
    const { what, where } = splitTitle(p.title ? p.title.html : "");
    const tr = el("tr", "ex-row");
    const num = el("td", "num");
    num.append(el("span", "badge", String(p.n)));
    const cell = el("td");
    const btn = el("button", "ex-open");
    btn.type = "button";
    btn.id = b.id + "-row-" + p.n;
    btn.setAttribute("aria-expanded", "false");
    btn.setAttribute("aria-controls", b.id + "-detail-" + p.n);
    const [iconLabel, iconSvg] = storyIcon(what);
    const ic = el("span", "ex-icon");
    ic.innerHTML = iconSvg;
    ic.title = iconLabel;
    const whatBox = el("span", "ex-what", what);
    const pills = pillarPills(p.pillar);
    if (pills) whatBox.append(pills);
    btn.append(ic, whatBox, el("span", "chev", "▸"));
    btn.lastChild.setAttribute("aria-hidden", "true");
    cell.append(btn);
    const whereCell = el("td", "where", where);
    tr.append(num, cell, whereCell);
    const dr = el("tr", "ex-detail");
    dr.id = b.id + "-detail-" + p.n;
    dr.hidden = true;
    const td = el("td");
    td.colSpan = 3;
    const inner = el("div", "ex-body");
    const h = el("h3", "t-h3", what);
    inner.append(h);
    if (where) inner.append(el("p", "ex-where", where));
    const dp = pillarPills(p.pillar); if (dp) inner.append(dp);
    const media = inline(p.media); if (media) inner.append(media);
    for (const x of p.blocks || []) { const n = inline(x); if (n) inner.append(n); }
    const lb = listenBtn(inner, "this story");
    if (lb) inner.prepend(lb);
    td.append(inner);
    dr.append(td);
    tbody.append(tr, dr);
    btn.addEventListener("click", () => toggle(i, !dr.hidden ? false : true, false));
    tr.addEventListener("click", e => { if (e.target === tr || e.target === num || e.target === whereCell || e.target.closest(".badge")) btn.click(); });
    return { tr, dr, btn };
  });
  const toggle = (i, open, fromMap) => {
    const r = rows[i];
    r.dr.hidden = !open;
    r.btn.setAttribute("aria-expanded", String(open));
    r.tr.classList.toggle("open", open);
    mks.forEach((m, j) => m.classList.toggle("on", open ? j === i : m.classList.contains("on") && j !== i));
    if (open && map) {
      const p = b.places[i];
      map.flyTo({ center: [p.lng, p.lat], zoom: Math.min(p.zoom ?? 7, MAX_ZOOM), duration: reduceMotion ? 0 : 1400 });
    }
    if (open && fromMap) {
      if (wrap.scrollHeight > wrap.clientHeight + 4) {
        const head = table.tHead ? table.tHead.offsetHeight : 0;
        wrap.scrollTo({ top: wrap.scrollTop + r.tr.getBoundingClientRect().top - wrap.getBoundingClientRect().top - head, behavior: reduceMotion ? "auto" : "smooth" });
      } else r.tr.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
    }
    all.textContent = rows.every(x => !x.dr.hidden) ? "Close all" : "Open all";
  };
  all.addEventListener("click", () => {
    const open = rows.some(x => x.dr.hidden);
    rows.forEach((r, i) => { r.dr.hidden = !open; r.btn.setAttribute("aria-expanded", String(open)); r.tr.classList.toggle("open", open); });
    all.textContent = open ? "Close all" : "Open all";
  });
  const io = new IntersectionObserver(es => {
    if (!es.some(e => e.isIntersecting) || map) return;
    map = makeMap(box);
    map.on("load", () => {
      map.addSource("countries", { type: "geojson", data: "data/countries.geojson" });
      map.addLayer({ id: "c-line", type: "line", source: "countries", paint: { "line-color": "#d5b58c", "line-width": 1.2 } });
      mks = markers(map, b.places, i => toggle(i, true, true));
    });
  }, { rootMargin: "300px" });
  io.observe(mapBox);
  return sec;
}

function animatedTitle(title) {
  const h = el("h1", "anim-title");
  h.setAttribute("aria-label", title);
  const m = title.match(/^([A-Z](?:\.[A-Z])+)\s*(.*)$/);
  if (!m) { h.textContent = title; return h; }
  let i = 0;
  for (const ch of m[1]) {
    const sp = el("span", ch === "." ? "dot" : "ltr", ch);
    sp.setAttribute("aria-hidden", "true");
    sp.style.setProperty("--i", ch === "." ? i - 0.5 : i++);
    h.append(sp);
  }
  if (m[2]) {
    const tag = el("span", "draft", m[2].replace(/^\[|\]$/g, ""));
    tag.setAttribute("aria-hidden", "true");
    h.append(tag);
  }
  return h;
}

function animatedSummary(text) {
  const p = el("p", "sum");
  p.setAttribute("aria-label", text);
  let i = 0;
  text.split(/\s+/).forEach((word, k, arr) => {
    const cap = /^[A-Z]/.test(word);
    const w = el("span", "w");
    w.setAttribute("aria-hidden", "true");
    w.style.setProperty("--i", cap ? i : i - 0.5);
    if (cap) { w.append(el("span", "ini", word[0]), word.slice(1)); i++; }
    else w.textContent = word;
    p.append(w);
    if (k < arr.length - 1) p.append(" ");
  });
  return p;
}

// The cover video is 1280x960 and drawn with object-fit: cover; the woven map sits in a fixed
// region of that frame, so the overlay copies the same cover box and is masked to the map's traced shape.
function weaveFx(sec, vid) {
  const FW = 1280, FH = 960, X0 = 330, X1 = 920, Y0 = 135, Y1 = 645, S = 0.5;
  const box = el("div", "weave-fx");
  box.setAttribute("aria-hidden", "true");
  const cv = el("canvas");
  cv.width = FW * S; cv.height = FH * S;
  box.append(cv);
  const ctx = cv.getContext("2d");
  if (!ctx) return box;
  const fit = () => {
    const w = sec.clientWidth, h = sec.clientHeight;
    const k = Math.max(w / FW, h / FH);
    box.style.width = FW * k + "px";
    box.style.height = FH * k + "px";
  };
  if (window.ResizeObserver) new ResizeObserver(fit).observe(sec); else window.addEventListener("resize", fit);
  fit();
  const COLORS = [[255, 238, 210], [176, 48, 34], [222, 172, 96], [255, 238, 210], [120, 30, 22]];
  const GAP = 11, DASH = 22;
  const rows = Math.floor((Y1 - Y0) / GAP);
  let visible = true, last = 0, paused = false;
  const SPEED = reduceMotion ? 0.5 : 1;
  // Country anchors in the cover frame's pixel space (the map spans X0..X1, Y0..Y1); threads run between neighbours.
  const P = { AF: [473, 189], PK: [470, 274], IN: [625, 398], NP: [723, 294], BT: [790, 297], BD: [802, 354], LK: [639, 616], MV: [560, 630] };
  const LINKS = [["AF", "PK"], ["PK", "IN"], ["IN", "NP"], ["NP", "BT"], ["BT", "BD"], ["BD", "IN"], ["IN", "LK"], ["LK", "MV"], ["MV", "IN"], ["AF", "IN"], ["PK", "NP"]];
  const btn = el("button", "cover-pause"); btn.type = "button";
  const setP = p => { paused = p; btn.setAttribute("aria-pressed", String(p)); btn.innerHTML = p ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5l11 7-11 7z" fill="currentColor"/></svg><span>Play animation</span>' : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h4v14H7zM13 5h4v14h-4z" fill="currentColor"/></svg><span>Pause animation</span>'; sec.classList.toggle("is-paused", p); if (vid) { if (p) vid.pause(); else vid.play().catch(() => {}); } };
  btn.addEventListener("click", () => setP(!paused));
  setP(false);
  queueMicrotask(() => sec.append(btn));
  if (window.IntersectionObserver) new IntersectionObserver(es => { visible = es[0].isIntersecting; }).observe(sec);
  const frame = now => {
    requestAnimationFrame(frame);
    if (!visible || document.hidden || paused || now - last < 33) return;
    last = now;
    const t = now / 1000 * SPEED;
    const breathe = 0.5 + 0.5 * Math.sin(t * 1.4);
    ctx.setTransform(S, 0, 0, S, 0, 0);
    ctx.clearRect(X0, Y0, X1 - X0, Y1 - Y0);
    ctx.lineCap = "round";
    ctx.lineWidth = 3;
    for (let x = X0, c = 0; x < X1; x += GAP, c++) {
      const off = ((t * 9 * (c % 2 ? 1 : -1)) % (DASH * 2) + DASH * 2) % (DASH * 2);
      const [r, g, b] = COLORS[(c + 2) % COLORS.length];
      ctx.strokeStyle = `rgba(${r},${g},${b},0.28)`;
      ctx.beginPath();
      for (let y = Y0 - DASH * 2 + off; y < Y1; y += DASH * 2) { ctx.moveTo(x, y); ctx.lineTo(x, y + DASH * 0.55); }
      ctx.stroke();
    }
    ctx.lineWidth = 4;
    for (let i = 0; i < rows; i++) {
      const y = Y0 + i * GAP + GAP / 2;
      const dir = i % 2 ? 1 : -1;
      const off = ((t * 16 * dir) % (DASH * 2) + DASH * 2) % (DASH * 2);
      const wave = 0.5 + 0.5 * Math.sin(t * 1.3 + i * 0.45);
      const [r, g, b] = COLORS[i % COLORS.length];
      ctx.strokeStyle = `rgba(${r},${g},${b},${0.2 + 0.32 * wave})`;
      ctx.beginPath();
      for (let x = X0 - DASH * 2 + off; x < X1; x += DASH * 2) {
        const yy = y + Math.sin((x + t * 40) / 60) * 1.6;
        ctx.moveTo(x, yy); ctx.lineTo(x + DASH, yy);
      }
      ctx.stroke();
    }
    const cycle = rows * 0.45;
    const p = (t % cycle) / 0.45;
    const row = Math.floor(p), frac = p - row;
    for (let k = 0; k < 6; k++) {
      const ri = row - k;
      if (ri < 0) continue;
      const y = Y0 + ri * GAP + GAP / 2;
      const ltr = ri % 2 === 0;
      const end = k === 0 ? frac : 1;
      const xa = ltr ? X0 : X1, xb = ltr ? X0 + (X1 - X0) * end : X1 - (X1 - X0) * end;
      ctx.strokeStyle = `rgba(255,246,228,${0.75 * (1 - k / 6)})`;
      ctx.lineWidth = k === 0 ? 4 : 3;
      ctx.beginPath(); ctx.moveTo(xa, y); ctx.lineTo(xb, y); ctx.stroke();
      if (k === 0) {
        const glow = ctx.createRadialGradient(xb, y, 0, xb, y, 26);
        glow.addColorStop(0, "rgba(255,250,235,0.95)");
        glow.addColorStop(1, "rgba(255,250,235,0)");
        ctx.fillStyle = glow;
        ctx.beginPath(); ctx.arc(xb, y, 26, 0, Math.PI * 2); ctx.fill();
      }
    }
    // live fabric: glowing threads run country to country, and each country's knot pulses as a thread arrives
    ctx.lineCap = "round";
    LINKS.forEach(([a1, b1], i) => {
      const [ax, ay] = P[a1], [bx, by] = P[b1];
      const mx = (ax + bx) / 2 + (by - ay) * 0.18, my = (ay + by) / 2 - (bx - ax) * 0.18;
      ctx.strokeStyle = "rgba(255,236,200," + (0.35 + 0.3 * breathe) + ")";
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.quadraticCurveTo(mx, my, bx, by); ctx.stroke();
      const u = ((t * 0.35 + i * 0.37) % 1);
      const q = s => [(1 - s) * (1 - s) * ax + 2 * (1 - s) * s * mx + s * s * bx, (1 - s) * (1 - s) * ay + 2 * (1 - s) * s * my + s * s * by];
      ctx.strokeStyle = "rgba(255,250,238,1)";
      ctx.lineWidth = 9;
      ctx.beginPath();
      for (let s = Math.max(0, u - 0.22); s <= u; s += 0.02) { const [x, y] = q(s); s === Math.max(0, u - 0.22) ? ctx.moveTo(x, y) : ctx.lineTo(x, y); }
      ctx.stroke();
    });
    Object.values(P).forEach(([x, y], i) => {
      const pulse = 0.5 + 0.5 * Math.sin(t * 2.2 + i * 0.9);
      const r = 22 + 26 * pulse;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, "rgba(255,248,230," + (0.75 + 0.25 * pulse) + ")");
      g.addColorStop(1, "rgba(222,172,96,0)");
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    });
    const sx = X0 - 300 + ((t * 70) % (X1 - X0 + 600));
    const sheen = ctx.createLinearGradient(sx - 120, Y0, sx + 120, Y1);
    sheen.addColorStop(0, "rgba(255,245,225,0)");
    sheen.addColorStop(0.5, "rgba(255,245,225,0.22)");
    sheen.addColorStop(1, "rgba(255,245,225,0)");
    ctx.fillStyle = sheen;
    ctx.fillRect(X0, Y0, X1 - X0, Y1 - Y0);
  };
  requestAnimationFrame(frame);
  return box;
}

function cover(b) {
  const sec = el("section", "cover");
  sec.id = "cover";
  const m = b.media;
  if (m && m.t === "video") {
    const v = el("video"); v.src = m.src; v.muted = true; v.loop = true; v.playsInline = true; v.preload = "auto";
    if (m.poster) v.poster = m.poster;
    v.setAttribute("aria-hidden", "true");
    // The woven map is the storymap's signature, so it moves for everyone, gently, with a pause button
    // (and the reduced-motion setting slows it further) rather than being switched off.
    v.autoplay = true;
    // One stage holds the video and the weave overlay so the slow drift moves them together and the threads stay on the map.
    const stage = el("div", "cover-stage");
    stage.append(v);
    sec.append(stage);
    if (/Oaw9gWrIejPykUM3wRrgS/.test(m.src)) stage.append(weaveFx(sec, v));
  } else if (m && m.t === "image") { const i = el("img"); i.src = m.src; i.alt = ""; sec.append(i); }
  const w = el("div", "words");
  w.append(animatedTitle(decode(b.title)), animatedSummary(decode(b.summary)), el("p", "by", decode(b.byline)));
  sec.append(w);
  return sec;
}

function chapters(b) {
  const nav = document.getElementById("chapters");
  for (const l of b.links) { const a = el("a", null, decode(l.label)); a.href = "#" + l.id; a.dataset.id = l.id; nav.append(a); }
}

let JOURNEYS = null;
let journey = store.get("weave-journey");

function list(tag, items, fn) {
  const l = el(tag);
  for (const it of items) { const li = el("li"); fn(li, it); l.append(li); }
  return l;
}
const termItem = (li, it) => { li.append(el("strong", null, it.title || it.term), document.createTextNode(" " + it.text)); };

function guideContent(id) {
  const j = JOURNEYS[id];
  const box = el("div", "guide-body");
  const top = el("div", "g-lead");
  const who = el("div", "g-who"); who.append(el("p", "g-k", "Who it is for"), el("p", "g-for", j.forShort || j.for));
  const time = el("p", "g-time"); time.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 7v5l3 2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>'; time.append((j.readTime || j.time) + " read");
  top.append(who, time);
  const key = el("div", "g-key"); key.append(el("p", "g-k", "Key takeaway"), el("p", null, j.takeaway || j.intro));
  box.append(top, key);
  const fold = (title, node) => { const d = el("details", "g-fold"); d.append(el("summary", null, title), node); box.append(d); };
  const chapterNames = {};
  for (const a of document.querySelectorAll("#chapters a")) chapterNames[a.dataset.id] = a.textContent;
  box.append(el("h3", null, "Questions to keep in mind, chapter by chapter"));
  const chap = el("div", "g-chapters");
  let n = 0;
  for (const [cid, c] of Object.entries(j.chapters)) {
    const d = el("div", "g-chapter");
    const h = el("h4"); const a = el("a", null, chapterNames[cid] || (cid === "n-5cwBxY" ? "Telling the story" : "Chapter")); a.href = "#" + cid;
    a.addEventListener("click", () => document.getElementById("guide-dlg").close());
    h.append(a); d.append(h);
    const ol = el("ol"); ol.start = n + 1;
    for (const q of c.questions) { ol.append(el("li", null, q)); n++; }
    d.append(ol); chap.append(d);
  }
  box.append(chap);
  fold("How to read", list("ol", j.howTo, (li, t) => li.append(t)));
  fold("Things to look out for", list("ul", j.lookFor, termItem));
  if (j.frameworks) fold(j.frameworksTitle, list("ul", j.frameworks, termItem));
  if (j.principles) fold(j.principlesTitle, list("ul", j.principles, termItem));
  if (j.closing) fold(j.closingTitle, list("ul", j.closing, (li, t) => li.append(t)));
  if (j.glossary) fold(j.glossaryTitle, list("ul", j.glossary, (li, g) => { li.append(el("strong", null, g.term), document.createTextNode(": " + g.text)); }));
  return box;
}

function openGuide(id) {
  const dlg = document.getElementById("guide-dlg");
  const tabs = dlg.querySelector(".g-tabs");
  const body = dlg.querySelector(".g-content");
  const show = k => {
    for (const b of tabs.querySelectorAll("button")) b.setAttribute("aria-selected", String(b.dataset.k === k));
    body.replaceChildren(guideContent(k));
    const acts = el("div", "g-actions");
    const lb = listenBtn(body, "this guide");
    if (lb) acts.append(lb);
    const pdf = el("a", "g-pdf");
    pdf.href = "guides/weave-checklist-" + k + ".docx";
    pdf.setAttribute("download", "");
    pdf.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 2h9l5 5v15H6z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M14 2v6h6M9 13l2 2 4-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    pdf.append(document.createTextNode("Download the checklist (Word)"), el("span", "sr", " for " + JOURNEYS[k].name + ", an editable file"));
    acts.append(pdf);
    body.prepend(acts);
    dlg.querySelector(".g-use").dataset.k = k;
    dlg.querySelector(".g-use").textContent = journey === k ? "You are using this guide" : "Use this guide while I read";
    body.scrollTop = 0;
  };
  tabs.replaceChildren(...Object.entries(JOURNEYS).map(([k, j]) => {
    const b = el("button", null, j.name);
    b.type = "button"; b.dataset.k = k; b.setAttribute("role", "tab");
    b.addEventListener("click", () => show(k));
    return b;
  }));
  show(id || journey || "general");
  if (!dlg.open) dlg.showModal();
}

function applyJourney(id) {
  journey = id && JOURNEYS[id] ? id : null;
  store.set("weave-journey", journey);
  document.dispatchEvent(new CustomEvent("weave:guide", { detail: journey }));
  for (const c of document.querySelectorAll(".journey-card")) c.classList.toggle("on", c.dataset.k === journey);
  const status = document.getElementById("journey-status");
  if (status) status.textContent = journey ? "Guide on: " + JOURNEYS[journey].name + ". Look for the guide boxes at the start of each chapter." : "No guide selected. You can turn one on at any time from the Guide button.";
  for (const box of document.querySelectorAll(".chapter-guide")) {
    box.replaceChildren();
    box.hidden = !journey;
    if (!journey) continue;
    const j = JOURNEYS[journey];
    const c = j.chapters[box.dataset.ch];
    if (!c) { box.hidden = true; continue; }
    const head = el("div", "cg-head");
    head.append(el("span", "cg-tag", j.short + " guide"));
    const lb = listenBtn(box, "this guide box"); if (lb) head.append(lb);
    box.append(head);
    if (c.lens) box.append(el("p", "cg-lens", c.lens));
    if (c.focus) box.append(el("p", "cg-lens", c.focus));
    if (c.note) box.append(el("p", null, c.note));
    box.append(el("p", "cg-q", "Questions to keep in mind"), list("ul", c.questions, (li, q) => li.append(q)));
  }
  const end = document.getElementById("journey-end");
  if (end) {
    end.replaceChildren();
    end.hidden = !journey || !JOURNEYS[journey].closing;
    if (!end.hidden) {
      const j = JOURNEYS[journey];
      const head = el("div", "cg-head");
      head.append(el("h2", null, j.closingTitle));
      const lb = listenBtn(end, "these takeaways"); if (lb) head.append(lb);
      end.append(head, list("ol", j.closing, (li, t) => li.append(t)));
    }
  }
}

function journeyBand() {
  const sec = el("section", "band journeys");
  sec.id = "how-to-read";
  sec.append(el("h2", null, "How would you like to read this story?"));
  sec.append(el("p", "j-lead", "Pick a guide for step-by-step help, things to look out for and questions to think about as you go. You can switch or turn it off at any time."));
  const grid = el("div", "j-grid");
  for (const [k, j] of Object.entries(JOURNEYS)) {
    const c = el("div", "journey-card");
    c.dataset.k = k;
    const go = el("button", "j-go", "Start with this guide");
    go.type = "button";
    go.addEventListener("click", () => { applyJourney(k); openGuide(k); });
    c.append(el("span", "j-short", j.short), el("h3", null, j.name), el("p", null, j.for), el("p", "j-time", j.time), go);
    grid.append(c);
  }
  const plain = el("div", "journey-card plain");
  const skip = el("button", "j-go ghost", "Read without a guide");
  skip.type = "button";
  skip.addEventListener("click", () => { applyJourney(null); const t = document.getElementById("n-5cwBxY"); if (t) t.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth" }); });
  plain.append(el("h3", null, "Just read"), el("p", null, "Scroll through at your own pace. Listen and Sound buttons work with or without a guide."), skip);
  grid.append(plain);
  const status = el("p", "j-status");
  status.id = "journey-status";
  status.setAttribute("role", "status");
  sec.append(grid, status);
  return sec;
}

function render(story) {
  document.title = "W.E.A.V.E storymap";
  const main = document.getElementById("story");
  main.replaceChildren();
  let flow = null, mod = null;
  const chapterIds = new Set(JOURNEYS ? Object.keys(JOURNEYS.general.chapters) : []);
  const newModule = () => {
    mod = el("div", "module");
    flow.append(mod);
    const lb = listenBtn(mod, "this section");
    if (lb) mod.append(lb);
  };
  const put = node => {
    if (!node) return;
    if (!flow) { flow = el("div", "flow"); main.append(flow); mod = null; }
    if (!mod || (node.matches && node.matches("h2,h3"))) newModule();
    mod.append(node);
  };
  const block = node => { flow = null; mod = null; main.append(node); };
  for (const b of story.blocks) {
    if (b.t === "cover") { block(cover(b)); const ib = story.blocks.find(x => x.t === "intro"); if (ib) block(introBand(ib)); if (JOURNEYS) block(window.WEAVE_JOIN ? window.WEAVE_JOIN() : journeyBand()); }
    else if (b.t === "nav") chapters(b);
    else if (b.t === "text") put(text(b));
    else if (b.t === "image") {
      if (b.size === "wide") {
        const f = image(b, "wide");
        if (b.longdesc || b.caption) { const lb = listenBtn(f, "this graphic"); if (lb) f.prepend(lb); }
        block(f);
      } else put(image(b, b.size));
    }
    else if (b.t === "accordion") put(accordion(b));
    else if (b.t === "pair") block(pairBand(b));
    else if (b.t === "chapterbreak") block(chapterBreak(b));
    else if (b.t === "ratings") block(ratings(b));
    else if (b.t === "themes") block(themes(b));
    else if (b.t === "video") put(video(b));
    else if (b.t === "audio") put(audio(b));
    else if (b.t === "embed") put(embed(b));
    else if (b.t === "carousel") put(carousel(b));
    else if (b.t === "sep") { const hr = el("hr", "sep"); hr.id = b.id; block(hr); }
    else if (b.t === "sidecar") block(sidecar(b, story));
    else if (b.t === "countrytour") block(countryTour(b, story));
    else if (b.t === "napmap") block(napMap(b));
    else if (b.t === "seclens") block(secLens(b));
    else if (b.t === "briefshelf") block(briefShelf(b));
    else if (b.t === "beyond") block(beyondMap(b));
    else if (b.t === "recs") block(recsTiles(b));
    else if (b.t === "naptimeline") block(napTimeline(b));
    else if (b.t === "compound") block(compoundBox(b));
    else if (b.t === "highlight") block(highlightBox(b));
    else if (b.t === "dsgap") block(dsGap(b));
    else if (b.t === "watchshelf") block(watchShelf(b));
    else if (b.t === "lackpolicy") block(lackPolicy(b));
    else if (b.t === "tour") block(b.subtype && b.subtype.startsWith("explorer") ? explorerGrid(b) : guidedTour(b));
  }
  const end = el("aside", "band journey-end");
  end.id = "journey-end";
  end.hidden = true;
  main.append(end);
  for (const m of document.querySelectorAll(".module")) if (!readable(m)) { const b = m.querySelector(":scope > .listen"); if (b) b.remove(); }
  if (JOURNEYS) applyJourney(journey);
  const links = [...document.querySelectorAll("#chapters a")];
  const heads = links.map(a => document.getElementById(a.dataset.id)).filter(Boolean);
  let navQueued = false;
  const markChapter = () => {
    navQueued = false;
    let id = null;
    for (const h of heads) if (h.getBoundingClientRect().top < innerHeight * 0.4) id = h.id;
    links.forEach(a => a.classList.toggle("on", a.dataset.id === id));
  };
  addEventListener("scroll", () => { if (!navQueued) { navQueued = true; requestAnimationFrame(markChapter); } }, { passive: true });
  markChapter();
  document.dispatchEvent(new CustomEvent("weave:rendered"));
}

function header() {
  const sound = document.getElementById("sound-btn");
  sound.addEventListener("click", () => setSound(!soundOn));
  setSound(soundOn);
  document.getElementById("guide-btn").addEventListener("click", () => openGuide());
  const dlg = document.getElementById("guide-dlg");
  dlg.querySelector(".g-close").addEventListener("click", () => dlg.close());
  dlg.addEventListener("close", stopReading);
  dlg.addEventListener("click", e => { if (e.target === dlg) dlg.close(); });
  dlg.querySelector(".g-use").addEventListener("click", e => {
    applyJourney(e.currentTarget.dataset.k);
    dlg.close();
    const t = document.getElementById("n-5cwBxY");
    if (t) t.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth" });
  });
  dlg.querySelector(".g-off").addEventListener("click", () => { applyJourney(null); dlg.close(); });
}

document.addEventListener("click", e => {
  const a = e.target.closest("a[href^='#']");
  if (!a) return;
  let id = a.getAttribute("href").slice(1);
  if (id.startsWith("ref-")) id = id.slice(4);
  const t = document.getElementById(id);
  if (!t) return;
  e.preventDefault();
  t.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
});

function accordion(b) {
  const box = el("div", "acc");
  box.id = b.id;
  if (b.title) box.append(el("h3", "acc-title", b.title));
  for (const it of b.items) {
    const d = el("details", "acc-item");
    const sm = el("summary");
    const txt = el("span", "acc-txt");
    txt.append(el("span", "acc-h", it.title));
    if (it.teaser) txt.append(el("span", "acc-teaser", it.teaser));
    sm.append(txt, el("span", "acc-ic", "+"));
    d.append(sm);
    const body = el("div", "acc-body");
    for (const x of it.blocks) { const n = inline(x); if (n) body.append(n); }
    d.append(body);
    box.append(d);
  }
  return box;
}

function chapterBreak(b) {
  const sec = el("div", "ch-break");
  sec.id = b.id;
  const a = el("a", "chb-link");
  a.href = b.href;
  a.append(el("span", "chb-t", "Start Chapter " + b.n + ": " + b.title));
  const arrow = el("span", "chb-arrow");
  arrow.setAttribute("aria-hidden", "true");
  arrow.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 4v15M5 12l7 7 7-7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  a.append(arrow);
  sec.append(el("span", "chb-line"), a, el("span", "chb-line"));
  return sec;
}

function pairBand(b) {
  const sec = el("section", "pair-band");
  sec.id = b.id;
  const inner = el("div", "pb-inner");
  // A chapter that opens with a pair carries its heading here so it lines up with the pair's left edge.
  if (b.title) { const h = text(b.title); if (h) { h.classList.add("pb-title"); inner.append(h); } }
  const words = el("div", "pb-words");
  // rich holds formatted copy we write ourselves (lists, steps, a quote); text blocks are the fallback.
  if (b.rich) { words.classList.add("pw"); words.innerHTML = b.rich; }
  else for (const t of b.text) { const n = text(t); if (n) words.append(n); }
  if (b.pillars) words.append(pillarsGraphic(b.pillars));
  const side = el("div", "pb-video");
  const v = video(b.video); if (v) side.append(v);
  for (const t of b.after || []) { const n = text(t); if (n) side.append(n); }
  if (b.sideRich) { const r = el("div", "pw pb-side"); r.innerHTML = b.sideRich; side.append(r); }
  if (b.cta) {
    const c = el("a", "pb-cta"); c.href = b.cta.href;
    c.append(el("span", null, b.cta.text));
    const ic = el("span", "pb-cta-ic"); ic.setAttribute("aria-hidden", "true");
    ic.innerHTML = '<svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    c.append(ic); (b.ctaSide ? side : words).append(c);
  }
  if (b.flip) { sec.classList.add("pb-flip"); if (b.sideRight) inner.append(words, side); else inner.append(side, words); } else inner.append(words, side);
  sec.append(inner);
  return sec;
}

function introBand(b) {
  const sec = el("section", "intro-band");
  sec.id = b.id;
  const inner = el("div", "ib-inner");
  const top = el("div", "ib-top");
  const words = el("div", "ib-words");
  b.text.forEach((t, i) => { const p = rich("p", i ? "ib-p" : "ib-lead", t.html); p.id = t.id; if (t.box) p.classList.add("ib-box"); words.append(p); });
  if (b.more) { const m = accordion({ id: b.id + "-more", items: b.more }); m.classList.add("ib-more"); words.append(m); }
  top.append(words);
  const vid = el("div", "ib-video");
  const v = video(b.video); if (v) vid.append(v);
  if (b.videoHead && v) { const card = v.matches("figure") ? v : v.querySelector("figure") || v; const q = el("p", "ib-vq", b.videoHead); const vw = card.querySelector(".v-wrap") || card.querySelector("video"); if (vw) vw.after(q); else card.append(q); }
  if (b.prompt) { const p = text(b.prompt); if (p) vid.append(p); }
  top.append(vid);
  inner.append(top);
  const row = el("nav", "ib-chapters");
  row.setAttribute("aria-label", "Chapters");
  row.append(el("p", "ib-row-k", "Follow the thread across 5 chapters"));
  const list = el("div", "ib-row");
  for (const c of b.chapters) {
    const a = el("a", "ib-ch"); a.href = c.href;
    const i = el("img"); i.src = c.img; i.alt = ""; i.loading = "lazy";
    const cap = el("span", "ib-ch-t"); cap.append(el("span", "ib-ch-n", String(c.n).padStart(2, "0")), el("span", null, c.title));
    if (c.desc) { a.title = c.desc; a.setAttribute("aria-label", "Chapter " + c.n + ": " + c.title + ". " + c.desc); const d = el("span", "ib-ch-d"); d.append(el("span", "ib-ch-n", String(c.n).padStart(2, "0") + " · " + c.title), el("span", null, c.desc)); a.append(i, cap, d); } else a.append(i, cap);
    list.append(a);
  }
  row.append(list);
  inner.append(row);
  sec.append(inner);
  return sec;
}

// Page width without the scrollbar, so headings can step out of the reading column to the same edge as the wide bands.
const setPageWidth = () => document.documentElement.style.setProperty("--pw", document.documentElement.clientWidth + "px");
setPageWidth();
addEventListener("resize", setPageWidth);

function napMap(b) {
  const NS = "http://www.w3.org/2000/svg";
  const sec = el("section", "napmap"); sec.id = b.id;
  const head = el("div", "nm-head");
  head.append(el("p", "nm-kicker nm-title", "Four of South Asia\u2019s eight countries have adopted a WPS NAP at some point."), el("p", "nm-how", "Choose a country to see where its WPS plan stands, and the climate plans it sits alongside."));
  const legend = el("div", "nm-legend");
  for (const s of b.statuses) { const i = el("span", "nm-key"); const sw = el("i"); sw.style.background = s.color; i.append(sw, document.createTextNode(s.label)); legend.append(i); }
  head.append(legend);
  const body = el("div", "nm-body");
  const mapBox = el("div", "nm-map");
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "0 0 640 640"); svg.setAttribute("class", "nm-svg"); svg.setAttribute("role", "group"); svg.setAttribute("aria-label", "Map of South Asia. Choose a country.");
  const gC = document.createElementNS(NS, "g"), gL = document.createElementNS(NS, "g");
  svg.append(gC, gL);
  mapBox.append(svg);
  const panel = el("div", "nm-panel"); panel.setAttribute("aria-live", "polite");
  const line = document.createElementNS(NS, "svg"); line.setAttribute("class", "nm-line"); line.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(NS, "path"), dot = document.createElementNS(NS, "circle"), end = document.createElementNS(NS, "circle");
  dot.setAttribute("r", "6"); end.setAttribute("r", "4"); line.append(path, dot, end);
  body.append(mapBox, panel, line);
  const pills = el("div", "nm-pills");
  sec.append(head, body);

  const R = 6378137, mx = l => l * Math.PI / 180 * R, my = a => R * Math.log(Math.tan(Math.PI / 4 + a * Math.PI / 360));
  const X0 = mx(59.5), X1 = mx(98.5), Y0 = my(38.8), Y1 = my(-1);
  const K = Math.min(620 / (X1 - X0), 620 / (Y0 - Y1)), OX = (640 - (X1 - X0) * K) / 2, OY = (640 - (Y0 - Y1) * K) / 2;
  const P = (lon, lat) => [OX + (mx(lon) - X0) * K, OY + (Y0 - my(lat)) * K];
  const ANCHOR = { Afghanistan: [66, 33.8], Pakistan: [69.4, 29.6], India: [78.6, 22], Nepal: [84.2, 28.3], Bhutan: [90.4, 27.45], Bangladesh: [90.2, 23.7], "Sri Lanka": [80.7, 7.6], Maldives: [73.4, 3.6] };
  const C = Object.fromEntries(b.countries.map(c => [c.name, c]));
  const ST = Object.fromEntries(b.statuses.map(s => [s.key, s]));
  const shapes = {}, pillBtn = {};
  let cur = null;
  const mk = (tag, at, parent) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); parent.append(e); return e; };
  const pick = name => {
    cur = name;
    for (const [n, els] of Object.entries(shapes)) els.forEach(e => { e.classList.toggle("on", n === name); });
    for (const [n, p] of Object.entries(pillBtn)) p.setAttribute("aria-pressed", String(n === name));
    const c = C[name], s = ST[c.status];
    panel.replaceChildren();
    const chip = el("span", "nm-chip", s.label); chip.style.background = s.color; chip.style.color = s.ink || "#fff";
    panel.append(chip, el("h3", "nm-name", name));
    if (c.when) panel.append(el("p", "nm-when", c.when));
    const p = el("p", "nm-text");
    c.text.split(/(\[\d+\](?:\[\d+\])*)/).forEach(part => {
      const m = part.match(/\d+/g);
      if (!/^\[\d/.test(part) || !m) { p.append(part); return; }
      const sup = el("sup", "nm-cites");
      [...new Set(m)].forEach(n => { const a = el("a", "nm-cite", n); a.href = "#" + b.id + "-" + name.replace(/\W/g, "") + "-" + n; a.addEventListener("click", e => { e.preventDefault(); const sd = panel.querySelector(".nm-srcbox"); if (sd) sd.open = true; const li = panel.querySelector('[data-n="' + n + '"]'); if (li) { li.classList.remove("flash"); void li.offsetWidth; li.classList.add("flash"); } }); sup.append(a); });
      p.append(sup);
    });
    panel.append(p);
    const ol = el("ol", "nm-srcs");
    for (const sObj of c.sources) {
      const li = el("li"); li.dataset.n = sObj.n; li.id = b.id + "-" + name.replace(/\W/g, "") + "-" + sObj.n;
      const t = sObj.url ? el("a", null, sObj.title) : el("span", null, sObj.title);
      if (sObj.url) { t.href = sObj.url; t.target = "_blank"; t.rel = "noopener noreferrer"; }
      li.append(el("b", null, sObj.n + " "), t, document.createTextNode([sObj.publisher, sObj.year].filter(Boolean).map(String).join(", ").replace(/^/, " · ")));
      ol.append(li);
    }
    if (c.climate) {
      const cb = el("details", "nm-clim");
      const ICO = { yes: "\u2713", part: "\u2026", no: "\u2013" }, LBL = { yes: "In place", part: "In preparation", no: "None found" };
      const sm = el("summary", "nm-clim-k");
      sm.append(el("span", "nm-clim-t", "Climate commitments alongside it"));
      const mini = el("span", "nm-clim-mini");
      for (const r of c.climate.rows) { const m = el("span", "nm-mini " + r.state, ICO[r.state] + " " + r.name.replace(/\s*\(.*\)/, "")); m.title = LBL[r.state]; mini.append(m); }
      sm.append(mini); cb.append(sm);
      const ul = el("ul");
      for (const r of c.climate.rows) {
        const li = el("li", "nm-cr " + r.state);
        const ic = el("span", "nm-cr-ic", ICO[r.state]); ic.setAttribute("aria-label", LBL[r.state]);
        const tx = el("span", "nm-cr-tx"); tx.append(el("strong", null, r.name));
        const t = el("span", null, r.text + " "); tx.append(t);
        if (r.url) { const a = el("a", "nm-cr-src", "Source"); a.href = r.url; a.target = "_blank"; a.rel = "noopener noreferrer"; tx.append(a); }
        li.append(ic, tx); ul.append(li);
      }
      cb.append(ul);
      if (c.climate.cps) {
        const k = el("p", "nm-cps"); k.append(el("strong", null, "WPS\u2013climate link: "), document.createTextNode(c.climate.cps.text + " "));
        if (c.climate.cps.url) { const a = el("a", "nm-cr-src", "Source"); a.href = c.climate.cps.url; a.target = "_blank"; a.rel = "noopener noreferrer"; k.append(a); }
        cb.append(k);
      }
      if (c.climate.note) cb.append(el("p", "nm-clim-note", c.climate.note));
      if (b.climateNote) cb.append(el("p", "nm-clim-note", b.climateNote));
      panel.append(cb);
    }
    if (c.sources && c.sources.length) {
      const sd = el("details", "nm-srcbox");
      sd.append(el("summary", null, "Sources (" + c.sources.length + ")"), ol);
      panel.append(sd);
    }
    drawLine();
  };
  // The leader runs from the chosen country to the top-left corner of the panel; it is redrawn whenever the layout changes.
  function drawLine() {
    if (!cur) return;
    const bb = body.getBoundingClientRect();
    line.setAttribute("width", bb.width); line.setAttribute("height", bb.height);
    const [ax, ay] = P(...ANCHOR[cur]);
    const sb = svg.getBoundingClientRect(), k = sb.width / 640;
    const x1 = sb.left - bb.left + ax * k, y1 = sb.top - bb.top + ay * k;
    const pb = panel.getBoundingClientRect();
    const stacked = pb.top >= sb.bottom - 4;
    const x2 = stacked ? Math.min(Math.max(x1, pb.left - bb.left + 24), pb.right - bb.left - 24) : pb.left - bb.left, y2 = stacked ? pb.top - bb.top : pb.top - bb.top + 34;
    const mxp = stacked ? x1 : (x1 + x2) / 2;
    path.setAttribute("d", stacked ? "M" + x1 + "," + y1 + " L" + x2 + "," + y2 : "M" + x1 + "," + y1 + " C" + mxp + "," + y1 + " " + mxp + "," + y2 + " " + x2 + "," + y2);
    dot.setAttribute("cx", x1); dot.setAttribute("cy", y1); end.setAttribute("cx", x2); end.setAttribute("cy", y2);
    const len = path.getTotalLength();
    path.style.transition = "none"; path.style.strokeDasharray = len; path.style.strokeDashoffset = reduceMotion ? 0 : len;
    void path.getBoundingClientRect();
    path.style.transition = "stroke-dashoffset .6s ease"; path.style.strokeDashoffset = 0;
  }
  new ResizeObserver(() => { if (cur) { const len = path.getTotalLength(); drawLine(); } }).observe(body);

  loadJSON("data/countries.geojson").then(g => {
    for (const f of g.features) {
      const name = f.properties.name; if (!C[name]) continue;
      const polys = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
      const d = polys.map(p => p.map(r => r.map((c, i) => (i ? "L" : "M") + P(c[0], c[1]).map(v => v.toFixed(1)).join(",")).join("") + "Z").join("")).join("");
      const s = ST[C[name].status];
      const e = mk("path", { d, class: "nm-c", tabindex: "0", role: "button", "aria-label": name + ": " + s.label, fill: s.color }, gC);
      shapes[name] = [e];
    }
    const [mxx, myy] = P(73.4, 3.6);
    const mv = mk("circle", { cx: mxx, cy: myy, r: 18, class: "nm-c nm-mv", tabindex: "0", role: "button", "aria-label": "Maldives: " + ST[C.Maldives.status].label, fill: ST[C.Maldives.status].color }, gC);
    shapes.Maldives = [mv];
    for (const [name, els] of Object.entries(shapes)) {
      els.forEach(e => { e.addEventListener("click", () => pick(name)); e.addEventListener("keydown", ev => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); pick(name); } }); });
      const [x, y] = P(...ANCHOR[name]);
      const small = ["Bhutan", "Bangladesh", "Sri Lanka", "Maldives", "Nepal"].includes(name);
      const off = { Nepal: [-8, -16], Bhutan: [30, -10], Bangladesh: [34, 22], "Sri Lanka": [34, 6], Maldives: [-30, 34] }[name] || [0, 0];
      const t = mk("text", { x: x + off[0], y: y + off[1], "text-anchor": small ? (off[0] > 0 ? "start" : off[0] < 0 ? "end" : "middle") : "middle", class: "nm-lbl" + (small ? " sm" : "") }, gL);
      t.textContent = name;
    }
    for (const c of (false ? b.countries : [])) {
      const bt = el("button", "nm-pill"); bt.type = "button"; bt.setAttribute("aria-pressed", "false");
      const sw = el("i"); sw.style.background = ST[c.status].color; bt.append(sw, document.createTextNode(c.name));
      bt.addEventListener("click", () => pick(c.name)); pills.append(bt); pillBtn[c.name] = bt;
    }
    pick(b.start || b.countries[0].name);
  });
  sec.weavePick = name => { if (C[name]) pick(name); };
  return sec;
}

function countryTour(b, story) {
  const ex = story.blocks.find(x => x.id === b.explorer);
  const byId = Object.fromEntries((ex ? ex.places : []).map(p => [p.id, p]));
  const C = Object.fromEntries(b.countries.map(c => [c.name, c]));
  const NS = "http://www.w3.org/2000/svg";
  const sec = el("section", "cbc");
  sec.id = b.id;

  const head = el("div", "cbc-head");
  if (b.label) head.append(el("p", "ct-kicker", b.label));
  if (b.intro && b.intro.title) { const h = text(b.intro.title); if (h) { h.classList.add("cbc-sub"); head.append(h); } }

  sec.append(head);
  const ORDER = ["Afghanistan", "Pakistan", "India", "Nepal", "Bhutan", "Bangladesh", "Sri Lanka", "Maldives"];
  const tabs = el("div", "cbc-tabs");
  tabs.setAttribute("role", "tablist");
  tabs.setAttribute("aria-label", "Countries");
  const tabBtn = {};
  for (const n of ORDER.filter(n => C[n]).concat(b.countries.map(c => c.name).filter(n => !ORDER.includes(n)))) {
    const t = el("button", "cbc-tab", n); t.type = "button"; t.setAttribute("role", "tab");
    t.addEventListener("click", () => { select(n); tourPanels.scrollTop = 0; const y = tourWrap.getBoundingClientRect().top; if (y < 0 || y > innerHeight * .5) tabs.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" }); });
    tabs.append(t); tabBtn[n] = t;
  }

  const grid = el("div", "cbc-grid");
  const left = el("div", "cbc-left");
  const mapCard = el("div", "cbc-mapcard");
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "0 0 640 640"); svg.setAttribute("class", "cbc-svg"); svg.setAttribute("role", "img"); svg.setAttribute("aria-label", "Map of South Asia. Choose a country.");
  const gC = document.createElementNS(NS, "g"), gD = document.createElementNS(NS, "g"), gL = document.createElementNS(NS, "g");
  svg.append(gC, gD, gL);
  const legend = el("div", "cbc-legend");
  legend.innerHTML = '<span><i class="lg-stop"></i>Map tour stop</span><span><i class="lg-ls"></i>Living Signals story</span>';
  mapCard.append(svg, legend);
  const summary = el("div", "cbc-summary");
  left.append(mapCard);
  grid.append(left, summary);

  const tourWrap = el("div", "cbc-tourwrap");
  const tourBox = el("div", "cbc-tour");
  const tourMap = el("div", "map");
  const tourPanels = el("div", "cbc-panels");
  const hint = el("div", "cbc-hint");
  hint.setAttribute("aria-hidden", "true");
  hint.innerHTML = '<span class="cbc-hint-mouse"><i></i></span><span>Scroll to follow the tour</span>';
  tourBox.append(tourMap, tourPanels, hint);
  tourWrap.append(tourBox);
  const tiles = el("div", "cbc-tiles");
  sec.append(tabs, tourWrap);
  // The tour map is a fixed backdrop: the wheel advances the tour cards instead of zooming, and hands back to the page at either end.
  tourBox.addEventListener("wheel", e => {
    const p = tourPanels, down = e.deltaY > 0;
    const can = down ? p.scrollTop + p.clientHeight < p.scrollHeight - 2 : p.scrollTop > 0;
    if (can) { e.preventDefault(); p.scrollTop += e.deltaY; }
  }, { passive: false });
  tourPanels.addEventListener("scroll", () => { if (tourPanels.scrollTop > 60) hint.classList.add("gone"); }, { passive: true });
  const padL = () => { const c = tourPanels.querySelector(".cbc-stop"); if (!c) return 0; const r = c.getBoundingClientRect(), p = tourPanels.getBoundingClientRect(); return Math.min(tourPanels.clientWidth * 0.5, (r.width ? r.right - p.left : c.offsetWidth) + 40); };

  const dlg = el("dialog", "cbc-dlg");
  sec.append(dlg);

  const R = 6378137, mx = l => l * Math.PI / 180 * R, my = a => R * Math.log(Math.tan(Math.PI / 4 + a * Math.PI / 360));
  const X0 = mx(59.5), X1 = mx(98.5), Y0 = my(38.8), Y1 = my(-1);
  const K = Math.min(620 / (X1 - X0), 620 / (Y0 - Y1)), OX = (640 - (X1 - X0) * K) / 2, OY = (640 - (Y0 - Y1) * K) / 2;
  const P = (lon, lat) => [OX + (mx(lon) - X0) * K, OY + (Y0 - my(lat)) * K];
  const LBL = { Afghanistan: [66, 33.8], Pakistan: [69.6, 29.4], India: [78.6, 22], Nepal: [84.2, 28.9], Bhutan: [90.4, 27.9], Bangladesh: [90.2, 23.6], "Sri Lanka": [80.7, 6.6], Maldives: [73.5, 2.2] };
  const shapes = {};
  const mkS = (tag, at, parent) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); parent.append(e); return e; };

  loadJSON("data/countries.geojson").then(g => {
    for (const f of g.features) {
      const name = f.properties.name;
      const all = (f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates).flat(2);
      BOUNDS[name] = [[Math.min(...all.map(c => c[0])), Math.min(...all.map(c => c[1]))], [Math.max(...all.map(c => c[0])), Math.max(...all.map(c => c[1]))]];
      const polys = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
      const d = polys.map(p => p.map(r => r.map((c, i) => (i ? "L" : "M") + P(c[0], c[1]).map(v => v.toFixed(1)).join(",")).join("") + "Z").join("")).join("");
      const path = mkS("path", { d, class: "cbc-c", tabindex: "0", role: "button", "aria-label": name }, gC);
      path.addEventListener("click", () => select(name));
      path.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); select(name); } });
      shapes[name] = [path];
      const [x, y] = P(...(LBL[name] || [0, 0]));
      const t = mkS("text", { x, y, "text-anchor": "middle", class: "cbc-lbl" }, gL); t.textContent = name;
    }
    const [x, y] = P(73.4, 3.8);
    const mv = mkS("circle", { cx: x, cy: y, r: 16, class: "cbc-c cbc-mv" }, gC);
    mv.addEventListener("click", () => select("Maldives"));
    (shapes.Maldives = shapes.Maldives || []).push(mv);
    select(ORDER.find(n => C[n]) || b.countries[0].name, true);
  });
  const BOUNDS = { Maldives: [[72.6, -0.8], [73.8, 7.2]] };

  let map = null, mapReady = false, mks = [], stops = [], active = -1, cur = null;
  const ensureMap = () => {
    if (map) return;
    map = makeMap(tourMap, { cooperative: false });
    for (const h of ["scrollZoom", "boxZoom", "doubleClickZoom", "touchZoomRotate", "dragPan", "keyboard"]) map[h].disable();
    map.on("load", () => {
      map.resize();
      map.addSource("countries", { type: "geojson", data: "data/countries.geojson" });
      map.addLayer({ id: "c-line", type: "line", source: "countries", paint: { "line-color": "#d5b58c", "line-width": 1.4 } });
      map.addLayer({ id: "c-on-glow", type: "line", source: "countries", filter: ["==", ["get", "name"], cur ? cur.name : ""], layout: { "line-join": "round" }, paint: { "line-color": "#f3c46b", "line-width": 9, "line-opacity": 0.28, "line-blur": 4 } });
      map.addLayer({ id: "c-on", type: "line", source: "countries", filter: ["==", ["get", "name"], cur ? cur.name : ""], layout: { "line-join": "round" }, paint: { "line-color": "#f3c46b", "line-width": 3 } });
      // The satellite image ends at its own edges; never let the camera show past them.
      map.setMaxBounds([[toLng(B[0]), toLat(B[1])], [toLng(B[2]), toLat(B[3])]]);
      mapReady = true;
      placeLens();
      placeTour();
      requestAnimationFrame(pick);
    });
  };
  const bboxOf = name => {
    const pts = [];
    const p = (shapes[name] || [])[0];
    return p ? p.getBBox() : null;
  };
  const unproject = (x, y) => {
    const lon = ((x - OX) / K + X0) / R * 180 / Math.PI;
    const lat = (2 * Math.atan(Math.exp((Y0 - (y - OY) / K) / R)) - Math.PI / 2) * 180 / Math.PI;
    return [lon, lat];
  };
  // Each move is a flight: the camera lifts out to regional height, glides across and settles on the next place.
  // It runs even when the system asks for reduced motion (as the cover does), with a lower, slower arc.
  const travel = (center, zoom) => {
    const from = map.getCenter(), z0 = map.getZoom();
    const km = from.distanceTo(maplibregl.LngLat.convert(center)) / 1000;
    const peak = Math.max(4.4, zFloor(), Math.min(z0, zoom) - (km > 300 ? 2.6 : km > 60 ? 1.8 : 0.9) * (reduceMotion ? 0.6 : 1));
    map.flyTo({ center, zoom, minZoom: peak, padding: { left: padL(), top: 0, right: 0, bottom: 0 },
      duration: Math.round(Math.min(5200, 2600 + km * 2.2) * (reduceMotion ? 1.25 : 1)), curve: 1.5, essential: true,
      easing: t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2 });
  };
  // Lowest zoom at which the image still covers the whole map box, so a flight never shows its edges.
  const zFloor = () => {
    const w = tourMap.clientWidth || innerWidth, h = tourMap.clientHeight || innerHeight, W = 2 * Math.PI * R;
    return Math.log2(Math.max(w / ((B[2] - B[0]) / W), h / ((B[3] - B[1]) / W)) / 512) + 0.05;
  };
  const fitCountry = () => {
    const bb = BOUNDS[cur.name]; if (!bb || !mapReady) return;
    const cam = map.cameraForBounds(bb, { padding: { top: 60, bottom: 60, left: padL(), right: 60 }, maxZoom: 6.5 });
    if (cam) travel(cam.center, cam.zoom);
  };
  const fly = i => {
    if (!mapReady) return;
    const s = stops[i];
    mks.forEach((m, j) => m.classList.toggle("on", j === i));
    if (!s && lens && cur.video && cur.video.cam) { lensFly(); return; }
    if (!s || s === "seg") return fitCountry();
    travel([s.lng, s.lat], Math.min(s.zoom ?? 7, MAX_ZOOM));
  };
  function placeTour() {
    if (!mapReady || !cur) return;
    mks.forEach(m => m.remove()); mks = [];
    stops.forEach((s, i) => {
      if (!s || s === "seg") { mks.push(el("span")); return; }
      const mk = el("button", "marker", String(stops.slice(1, i + 1).filter(x => x && x !== "seg").length)); mk.type = "button";
      mk.addEventListener("click", ev => { ev.stopPropagation(); const c = tourPanels.querySelectorAll(".cbc-stop")[i]; if (c) tourPanels.scrollTo({ top: c.offsetTop - tourPanels.clientHeight * 0.3, behavior: reduceMotion ? "auto" : "smooth" }); });
      new maplibregl.Marker({ element: mk }).setLngLat([s.lng, s.lat]).addTo(map);
      mks.push(mk);
    });
    active = -1;
    if (stops.length) fly(0); else fitCountry();
  }
  function pick() {
    const cards = [...tourPanels.querySelectorAll(".cbc-stop")];
    if (!cards.length) return;
    const mid = tourPanels.getBoundingClientRect().top + tourPanels.clientHeight * 0.5;
    let i = 0;
    cards.forEach((c, j) => { if (c.getBoundingClientRect().top < mid) i = j; });
    if (i !== active) { active = i; cards.forEach((c, j) => c.classList.toggle("on", j === i)); fly(i); clipSync(); if (lens) lens.classList.toggle("show", i === 0); }
  }
  let q = false;
  tourPanels.addEventListener("scroll", () => { if (!q) { q = true; requestAnimationFrame(() => { q = false; pick(); }); } }, { passive: true });
  const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { ensureMap(); io.disconnect(); } }, { rootMargin: "300px" });
  io.observe(tourBox);

  function dots(c) {
    gD.replaceChildren();
    for (const p of c.places) { const [x, y] = P(p.lng, p.lat); mkS("circle", { cx: x, cy: y, r: 6, class: "cbc-pt-stop" }, gD); }
    for (const id of c.signals) { const p = byId[id]; if (!p) continue; const [x, y] = P(p.lng, p.lat); mkS("circle", { cx: x, cy: y, r: 5, class: "cbc-pt-ls" }, gD); }
  }

  function openStory(p) {
    const { what, where } = splitTitle(p.title.html);
    dlg.replaceChildren();
    const x = el("button", "cbc-x", "×"); x.type = "button"; x.setAttribute("aria-label", "Close"); x.addEventListener("click", () => dlg.close());
    dlg.append(x);
    const img = ((p.media && p.media.items) || [p.media]).find(m => m && m.t === "image");
    if (img) { const f = el("figure", "cbc-dimg"); const i = el("img"); i.src = img.src; i.alt = decode(img.alt || ""); f.append(i); if (img.attribution) f.append(el("figcaption", null, "Photo: " + decode(img.attribution))); dlg.append(f); }
    const body = el("div", "cbc-dbody");
    body.append(el("p", "ls-when", [p.date, (p.place || where).replace(/^National, /, "")].filter(Boolean).join(" \u00b7 ")), el("h3", null, what));
    for (const blk of p.blocks || []) { const n = text(blk); if (n) { if (blk.id.endsWith("-src")) n.classList.add("ct-src"); body.append(n); } }
    const pp = pillarPills(p.pillar); if (pp) body.append(pp);
    dlg.append(body);
    dlg.showModal();
  }
  dlg.addEventListener("click", e => { if (e.target === dlg) dlg.close(); });

  const KIND = { "living-signals": "Living Signals", "library": "Reference library", "web": "Published source" };
  function cited(cls, label, txt, c) {
    const box = el("div", "cbc-prow " + cls);
    box.append(el("p", "cbc-plabel", label));
    const p = el("p", "cbc-ptext");
    const srcs = c.profile.sources;
    txt.split(/(\[\d+\](?:\[\d+\])*)/).forEach(part => {
      const m = part.match(/\d+/g);
      if (!/^\[\d/.test(part) || !m) { p.append(part); return; }
      const sup = el("sup", "cbc-cites");
      m.forEach(n => {
        const s = srcs.find(x => String(x.n) === n);
        const b = el("button", "cbc-cite", n);
        b.type = "button";
        if (s) { b.dataset.tip = (s.publisher ? s.publisher + ": " : "") + s.title + (s.year ? " (" + s.year + ")" : ""); b.setAttribute("aria-label", "Source " + n + ": " + b.dataset.tip); }
        b.addEventListener("click", () => {
          const d = b.closest(".cbc-profile").querySelector(".cbc-srcs"); d.open = true;
          const li = d.querySelector('[data-n="' + n + '"]');
          if (li) { li.classList.remove("flash"); void li.offsetWidth; li.classList.add("flash"); li.scrollIntoView({ block: "nearest", behavior: reduceMotion ? "auto" : "smooth" }); }
        });
        sup.append(b);
      });
      p.append(sup);
    });
    box.append(p);
    return box;
  }
  function profile(c, box = summary) {
    const P = c.profile;
    box.append(cited("is-climate", "Climate challenges", P.overview, c));
    box.append(cited("is-links", "Women, peace and security links", P.links, c));
    if (P.ask) { const q = el("p", "cbc-pask"); q.append(el("span", null, "Consider"), document.createTextNode(P.ask)); box.append(q); }
    const d = el("details", "cbc-srcs");
    const used = new Set(((P.overview || "") + (P.links || "")).match(/\d+(?=\])|(?<=\[)\d+/g) || []);
    const srcs = P.sources.filter(s => used.has(String(s.n)));
    const kinds = [...new Set(srcs.map(s => KIND[s.kind] || s.kind))];
    d.append(el("summary", null, "Sources (" + srcs.length + "): " + kinds.join(", ")));
    const ol = el("ol");
    for (const s of srcs) {
      const li = el("li"); li.dataset.n = s.n;
      li.append(el("span", "cbc-skind k-" + s.kind, KIND[s.kind] || s.kind));
      const t = s.url ? el("a", null, s.title) : el("span", null, s.title);
      if (s.url) { t.href = s.url; t.target = "_blank"; t.rel = "noopener noreferrer"; }
      li.append(t, document.createTextNode([s.publisher, s.year, s.page].filter(Boolean).map(String).join(", ").replace(/^/, " · ")));
      ol.append(li);
    }
    d.append(ol);
    box.append(d);
  }

  function clipPlayer(c) {
    const box = el("div", "clip");
    const v = el("video", "clip-v");
    Object.assign(v, { src: c.video.src, poster: c.video.poster || "", muted: true, playsInline: true, preload: "metadata" });
    v.setAttribute("aria-label", c.video.alt || (c.name + ": an animated overview"));
    const bar = el("div", "clip-bar");
    const pb = el("button", "clip-btn clip-play"); pb.type = "button";
    const rb = el("button", "clip-btn clip-replay"); rb.type = "button"; rb.setAttribute("aria-label", "Back to the start");
    rb.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.6-5.9" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="M3 3v6h6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    const sk = el("input", "clip-seek"); Object.assign(sk, { type: "range", min: 0, max: 1000, step: 1, value: 0 });
    sk.setAttribute("aria-label", "Move through the " + c.name + " overview");
    const tm = el("span", "clip-time", "0:00");
    const fmt = s => Math.floor(s / 60) + ":" + String(Math.floor(s % 60)).padStart(2, "0");
    const ICON = { play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l12.5-7.5z" fill="currentColor"/></svg>', pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 4.5h4v15h-4zM13.5 4.5h4v15h-4z" fill="currentColor"/></svg>' };
    const sync = () => {
      const on = !v.paused && !v.ended;
      pb.innerHTML = on ? ICON.pause : ICON.play;
      pb.setAttribute("aria-label", (on ? "Pause" : "Play") + " the " + c.name + " overview");
      const d = v.duration || 0;
      if (!seeking && d) sk.value = Math.round(v.currentTime / d * 1000);
      sk.style.setProperty("--p", (sk.value / 10) + "%");
      tm.textContent = fmt(v.currentTime) + " / " + fmt(d);
    };
    let seeking = false;
    pb.addEventListener("click", () => { if (v.paused || v.ended) { if (v.ended) v.currentTime = 0; v.play().catch(() => {}); box.dataset.user = "1"; } else { v.pause(); box.dataset.user = "0"; } });
    rb.addEventListener("click", () => { v.currentTime = 0; v.play().catch(() => {}); box.dataset.user = "1"; });
    sk.addEventListener("input", () => { seeking = true; const d = v.duration || 0; if (d) v.currentTime = sk.value / 1000 * d; sync(); });
    sk.addEventListener("change", () => { seeking = false; });
    v.addEventListener("click", () => pb.click());
    ["play", "pause", "ended", "timeupdate", "loadedmetadata", "seeked"].forEach(e => v.addEventListener(e, sync));
    bar.append(pb, rb, sk, tm);
    box.append(v, bar);
    sync();
    return box;
  }
  let tourSeen = false, lens = null;
  // The overview clip uses the same satellite base as the tour map, so on wide screens it sits over the country like a magnifier.
  function placeLens() {
    if (!lens || !cur || !cur.video || !cur.video.cam) return;
    const w = tourBox.clientWidth, h = tourBox.clientHeight, left0 = padL() + 24;
    const size = Math.max(240, Math.min(440, h * 0.62, (w - left0) * 0.72));
    const x = left0 + Math.max(0, (w - left0 - size) / 2), y = Math.max(24, (h - size - 64) / 2);
    const [lx, ly] = lensKeep(size, x, y);
    Object.assign(lens.style, { width: size + "px", left: lx + "px", top: ly + "px" });
    lens.querySelector(".cbc-lens-handle").style.top = (size * 0.86) + "px";
    lensAlign();
  }
  // A country near the satellite image's edge (Afghanistan) cannot be brought under a lens on the right without the
  // map showing past the image, so the lens moves to wherever the map can line up with the clip at every camera key.
  function lensKeep(size, x, y) {
    const k = cur.video.cam, W = 2 * Math.PI * R, mPer = (k.bounds[2] - k.bounds[0]) / k.iw, inner = size - 14, half = k.stage / 2;
    const mw = tourMap.clientWidth, mh = tourMap.clientHeight;
    const tb = tourBox.getBoundingClientRect(), tm = tourMap.getBoundingClientRect();
    const ox = tm.left - tb.left + mw / 2 - size / 2, oy = tm.top - tb.top + mh / 2 - size / 2;
    let x0 = -1e9, x1 = 1e9, y0 = -1e9, y1 = 1e9;
    for (const K of k.keys) {
      const s = K[3], X = k.bounds[0] + (K[1] + (half - k.ox) / s) * mPer, Y = k.bounds[3] - (K[2] + (half - k.oy) / s) * mPer;
      const z = Math.log2(s * inner / k.stage / mPer * W / 512); if (z < zFloor()) continue;
      const ppm = 512 * Math.pow(2, z) / W;
      x1 = Math.min(x1, ox + (X - B[0]) * ppm - mw / 2 - 2); x0 = Math.max(x0, ox + (X - B[2]) * ppm + mw / 2 + 2);
      y1 = Math.min(y1, oy + (B[3] - Y) * ppm - mh / 2 - 2); y0 = Math.max(y0, oy + (B[1] - Y) * ppm + mh / 2 + 2);
    }
    return [x, y];
  }
  // Where the map must sit so that what the clip shows at time t lies exactly under the frame. Before the clip reaches
  // Nepal it is zoomed out wider than the map can go without showing the image's edge, so for those first seconds the
  // frame magnifies the map instead (same centre, closer view).
  function lensCam(t) {
    const k = cur && cur.video && cur.video.cam; if (!k || !lens) return null;
    if (!Number.isFinite(t)) return null;
    const K = k.keys; let i = 0; while (i < K.length - 2 && t > K[i + 1][0]) i++;
    const a = K[i], b2 = K[i + 1], u = Math.max(0, Math.min(1, (t - a[0]) / (b2[0] - a[0]))), e = u < .5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
    const cx = a[1] + (b2[1] - a[1]) * e, cy = a[2] + (b2[2] - a[2]) * e, s = Math.exp(Math.log(a[3]) + (Math.log(b2[3]) - Math.log(a[3])) * e);
    const size = parseFloat(lens.style.width) || 0; if (!size) return null;
    const inner = size - 14, half = k.stage / 2;
    const gx = cx + (half - k.ox) / s, gy = cy + (half - k.oy) / s;
    const X = k.bounds[0] + gx * (k.bounds[2] - k.bounds[0]) / k.iw, Y = k.bounds[3] - gy * (k.bounds[3] - k.bounds[1]) / k.ih;
    const mPerGrid = (k.bounds[2] - k.bounds[0]) / k.iw, W = 2 * Math.PI * R;
    const zRaw = Math.log2(s * inner / k.stage / mPerGrid * W / 512), z = Math.max(zRaw, zFloor() - 1);
    const ppm = 512 * Math.pow(2, z) / W;
    const tb = tourBox.getBoundingClientRect(), tm = tourMap.getBoundingClientRect();
    const dx = tb.left + parseFloat(lens.style.left) + size / 2 - (tm.left + tm.width / 2);
    const dy = tb.top + parseFloat(lens.style.top) + size / 2 - (tm.top + tm.height / 2);
    return { center: [toLng(X - dx / ppm), toLat(Y + dy / ppm)], zoom: z, padding: { left: 0, top: 0, right: 0, bottom: 0 }, mag: Math.pow(2, z - zRaw) };
  }
  let lensFlying = false;
  function lensAlign(at) {
    if (!mapReady || !lens || active !== 0 || lensFlying) return;
    const v = lens.querySelector("video"), c = lensCam(Number.isFinite(at) ? at : v ? v.currentTime : 0);
    if (!c) return;
    if (v) v.style.transform = c.mag > 1.001 ? "scale(" + c.mag.toFixed(4) + ")" : "";
    map.jumpTo({ center: c.center, zoom: c.zoom, padding: c.padding });
  }
  function lensFly() {
    const v = lens.querySelector("video"), c = lensCam(v ? v.currentTime : 0); if (!c) return;
    if (v) v.style.transform = c.mag > 1.001 ? "scale(" + c.mag.toFixed(4) + ")" : "";
    lensFlying = true;
    map.once("moveend", () => { lensFlying = false; lensAlign(); });
    map.flyTo({ center: c.center, zoom: c.zoom, padding: c.padding, duration: reduceMotion ? 1600 : 2600, curve: 1.5, essential: true });
  }
  function lensLoop() { const v = lens && lens.querySelector("video"); if (!v || v.paused) return; lensAlign(); requestAnimationFrame(lensLoop); }
  const pin = el("span", "cbc-lens-pin"); pin.setAttribute("aria-hidden", "true");
  function clipSync() {
    const v = tourBox.querySelector(".clip-v"); if (!v) return;
    const box = v.parentElement, on = active === 0 && tourSeen;
    if (on && box.dataset.user !== "0" && !(reduceMotion && box.dataset.user !== "1") && !v.ended) v.play().catch(() => {});
    if (!on) v.pause();
  }
  new IntersectionObserver(es => { tourSeen = es.some(e => e.intersectionRatio > 0.5); clipSync(); }, { threshold: [0, 0.5, 1] }).observe(tourBox);

  function select(name, first) {
    const c = C[name]; if (!c) return;
    cur = c;
    if (mapReady && map.getLayer("c-on")) for (const id of ["c-on", "c-on-glow"]) map.setFilter(id, ["==", ["get", "name"], name]);
    for (const [n, els] of Object.entries(shapes)) els.forEach(e => { e.classList.toggle("on", n === name); e.classList.toggle("dim", n !== name); });
    dots(c);
    summary.replaceChildren();
    summary.append(el("h3", "ct-name", c.name));
    if (c.profile) profile(c);
    else summary.append(el("p", "ct-nap", c.nap));
    const nLs = c.signals.filter(id => byId[id]).length;
    summary.append(el("p", "cbc-sumcount", c.places.length + (c.places.length === 1 ? " map tour stop" : " map tour stops") + " · " + nLs + (nLs === 1 ? " Living Signals story" : " Living Signals stories")));
    if (c.brief) { const bl = el("p", "cbc-brief"); const a = el("a", null, "Read the " + c.name + " country brief"); a.href = c.brief.html; a.target = "_blank"; a.rel = "noopener"; const pd = el("a", "cbc-brief-pdf", "PDF"); pd.href = c.brief.pdf; pd.setAttribute("download", ""); bl.append(a, " \u00b7 ", pd); summary.append(bl); }
    summary.append(el("p", "cbc-sumhint", "Choose another country on the map to switch."));
    hint.classList.remove("gone");
    for (const [n, t] of Object.entries(tabBtn)) { t.setAttribute("aria-selected", String(n === name)); t.classList.toggle("on", n === name); }

    const firstLs = c.places.findIndex(p => p.ls);
    stops = [null, ...(firstLs > 0 || firstLs === 0 ? [...c.places.slice(0, firstLs), "seg", ...c.places.slice(firstLs)] : c.places)];
    tourPanels.replaceChildren();
    tourPanels.scrollTop = 0;
    const ov = el("div", "card cbc-stop cbc-profile");
    ov.append(el("p", "cbc-ovk", c.name + " at a glance"));
    if (lens) { lens.remove(); lens = null; } pin.remove();
    if (c.video && innerWidth > 760) {
      ov.classList.add("cbc-lenscard");
      lens = el("div", "cbc-lens");
      const fr = el("div", "cbc-lens-frame"); fr.append(clipPlayer(c));
      { const lv0 = fr.querySelector(".clip-v"), wrap = el("div", "clip-vw"); lv0.replaceWith(wrap); wrap.append(lv0); }
      lens.append(fr, el("span", "cbc-lens-handle"));
      tourBox.append(pin, lens);
      ov.append(el("p", "cbc-lens-lead", "Watch the one-minute overview in the magnifier on the map, then scroll to follow the tour."));
      const more = el("details", "cbc-vidmore");
      more.append(el("summary", null, "Read the text and sources"));
      if (c.profile) profile(c, more);
      more.addEventListener("toggle", () => { if (more.open) lens.querySelector("video").pause(); });
      ov.append(more);
      const lv = lens.querySelector("video");
      // Slower than recorded so each caption can be read without pausing; alignment follows the clip's own media time.
      lv.defaultPlaybackRate = lv.playbackRate = 0.7;
      lv.addEventListener("loadedmetadata", () => { lv.playbackRate = 0.7; });
      // Align on each presented clip frame, using that frame's own time, so map and clip never drift a frame apart.
      lv.addEventListener("play", () => {
        if (!lv.requestVideoFrameCallback) { requestAnimationFrame(lensLoop); return; }
        const step = (now, md) => { if (lv.paused) return; lensAlign(md.mediaTime); lv.requestVideoFrameCallback(step); };
        lv.requestVideoFrameCallback(step);
      });
      for (const ev of ["seeked", "timeupdate", "pause", "loadeddata"]) lv.addEventListener(ev, () => { if (lv.paused) lensAlign(); });
      requestAnimationFrame(placeLens);
    } else if (c.video) {
      ov.classList.add("cbc-vidcard");
      ov.append(clipPlayer(c));
      // The clip carries no citations; the same cited text stays one click away.
      const more = el("details", "cbc-vidmore");
      more.append(el("summary", null, "Read the text and sources"));
      if (c.profile) profile(c, more);
      more.addEventListener("toggle", () => { if (more.open) ov.querySelector("video").pause(); });
      ov.append(more);
    } else if (c.profile) profile(c, ov);
    tourPanels.append(ov);
    for (const p of c.places) {
      if (p.ls && p === c.places.find(q => q.ls)) {
        const seg = el("div", "card cbc-stop cbc-seg");
        seg.append(el("p", "cbc-seg-k", c.name), el("p", "cbc-seg-t", "We\u2019ll now look at contemporary developments through Living Signals."));
        tourPanels.append(seg);
      }
      const card = el("div", "card cbc-stop");
      let h;
      if (p.ls) {
        const { what, where } = p.place ? { what: decode(p.title.html), where: "" } : splitTitle(p.title.html);
        card.append(el("p", "ls-when", [p.date, (p.place || where).replace(/^National, /, "")].filter(Boolean).join(" \u00b7 ")));
        h = el("h3", null, what);
      } else h = p.title && text(p.title);
      if (h) card.append(h);
      for (const x of p.blocks || []) {
        if (x.t === "stats") { const ul = el("ul", "cbc-stats"); for (const [n2, t2] of x.items) { const li = el("li"); li.append(el("b", null, n2), el("span", null, t2)); ul.append(li); } card.append(ul); continue; }
        const n = inline(x); if (n) { if (x.id && x.id.endsWith("-src")) n.classList.add("ct-src"); card.append(n); }
      }
      const m = inline(p.media); if (m) card.append(m);
      tourPanels.append(card);
    }
    tourPanels.append(el("div", "cbc-pad"));
    if (lens) new ResizeObserver(placeLens).observe(tourBox);
    active = -1;
    placeTour();
    requestAnimationFrame(pick);

    tiles.replaceChildren();
    const ls = c.signals.map(id => byId[id]).filter(Boolean);
    const th = el("div", "cbc-tiles-h"); th.append(el("p", "cbc-label", "Recent examples from Living Signals"), el("span", "ct-count", ls.length + (ls.length === 1 ? " story" : " stories") + " · open one to read it"));
    tiles.append(th);
    const row = el("div", "cbc-tilegrid");
    for (const p of ls) {
      const { what, where } = splitTitle(p.title.html);
      const t = el("button", "cbc-tile"); t.type = "button";
      const img = ((p.media && p.media.items) || [p.media]).find(m => m && m.t === "image");
      if (img) { const i = el("img"); i.src = img.src; i.alt = ""; i.loading = "lazy"; t.append(i); }
      const cap = el("span", "cbc-tile-t"); cap.append(el("span", "cbc-tile-w", [p.date, (p.place || where).replace(/^National, /, "")].filter(Boolean).join(" \u00b7 ")), el("span", "cbc-tile-h", what));
      t.append(cap);
      t.addEventListener("click", () => openStory(p));
      row.append(t);
    }
    tiles.append(row);
  }
  return sec;
}

window.WEAVE = { el, store, listenBtn, stopReading, applyJourney, openGuide, reduceMotion, journeys: () => JOURNEYS, guide: () => journey };
header();
Promise.all([
  fetch("story.json").then(r => r.json()),
  fetch("journeys.json").then(r => r.ok ? r.json() : null).catch(() => null)
]).then(([story, j]) => { JOURNEYS = j; render(story); }).catch(err => {
  document.getElementById("load-status").textContent = "The story could not load (" + err.message + "). If you opened index.html straight from disk, serve the folder over http instead; see README.md.";
});


function secLens(b) {
  const NS = "http://www.w3.org/2000/svg";
  const sec = el("section", "seclens"); sec.id = b.id;
  const head = el("div", "sl-head");
  if (b.kicker) head.append(el("p", "sl-kicker", b.kicker));
  head.append(el("h3", "sl-title", b.title));
  if (b.lead) head.append(el("p", "sl-lead", b.lead));
  const tl = el("div", "sl-tl"); tl.setAttribute("role", "tablist"); tl.setAttribute("aria-label", "How thinking about security changed");
  const track = el("div", "sl-track"); track.append(el("span", "sl-track-fill"));
  tl.append(track);
  const stepBtns = b.steps.map((s, i) => {
    const bt = el("button", "sl-step"); bt.type = "button"; bt.setAttribute("role", "tab");
    bt.append(el("span", "sl-dot"), el("span", "sl-yr", s.year), el("span", "sl-st", s.title));
    bt.addEventListener("click", () => setStep(i));
    tl.append(bt); return bt;
  });
  const note = el("div", "sl-note"); note.setAttribute("aria-live", "polite");
  const body = el("div", "sl-body");
  const dia = el("div", "sl-dia");
  const ring = document.createElementNS(NS, "svg"); ring.setAttribute("viewBox", "0 0 100 100"); ring.setAttribute("class", "sl-ring"); ring.setAttribute("aria-hidden", "true");
  ring.innerHTML = '<defs><path id="' + b.id + '-arcR" d="M93.3,27 A49 49 0 0 1 93.3,73"/><path id="' + b.id + '-arcL" d="M6.7,73 A49 49 0 0 1 6.7,27"/></defs><circle class="sl-r-glow" cx="50" cy="50" r="49"/><circle class="sl-r-line" cx="50" cy="50" r="49"/><text class="sl-r-lbl" dy="-1.2"><textPath href="#' + b.id + '-arcR" startOffset="50%" text-anchor="middle">CLIMATE CHANGE</textPath></text><text class="sl-r-lbl" dy="-1.2"><textPath href="#' + b.id + '-arcL" startOffset="50%" text-anchor="middle">MULTIPLIES EVERY RISK</textPath></text>';
  const spokes = document.createElementNS(NS, "g"); spokes.setAttribute("class", "sl-spokes"); ring.append(spokes);
  dia.append(ring);
  const centre = el("div", "sl-centre"); centre.append(el("span", null, b.centre)); dia.append(centre);
  const N = b.facets.length, tiles = {};
  b.facets.forEach((fc, i) => {
    const ang = (-90 + i * 360 / N) * Math.PI / 180, x = 50 + 32 * Math.cos(ang), y = 50 + 32 * Math.sin(ang);
    const ln = document.createElementNS(NS, "line"); ln.setAttribute("x1", 50); ln.setAttribute("y1", 50); ln.setAttribute("x2", x); ln.setAttribute("y2", y); spokes.append(ln);
    const t = el("button", "sl-tile"); t.type = "button"; t.style.left = x + "%"; t.style.top = y + "%";
    t.setAttribute("aria-label", fc.label);
    const ph = el("span", "sl-ph"); const im = el("img"); im.src = fc.img; im.alt = ""; im.loading = "lazy"; if (fc.pos) im.style.objectPosition = fc.pos; ph.append(im);
    const badge = el("span", "sl-x", "\u00d7"); badge.setAttribute("aria-hidden", "true");
    t.append(ph, badge, el("span", "sl-lbl", fc.short || fc.label));
    t.addEventListener("click", () => pickFacet(fc.key));
    dia.append(t); tiles[fc.key] = t;
  });
  const panel = el("div", "sl-panel"); panel.setAttribute("aria-live", "polite");
  const tog = el("label", "sl-tog");
  const cb = el("input"); cb.type = "checkbox";
  tog.append(cb, el("span", "sl-sw"), el("span", null, "Show climate change as a force multiplier"));
  cb.addEventListener("change", () => { multi = cb.checked; render(); });
  body.append(dia, panel);
  const take = el("div", "sl-take");
  for (const t of b.takeaways) { const c = el("div", "sl-tk"); c.append(rich("h4", null, t.h), rich("p", null, t.p)); if (t.src) { const s = el("p", "sl-tk-src"); s.append("Source: "); const l = el("a", null, t.src.label); l.href = t.src.url; l.target = "_blank"; l.rel = "noopener"; s.append(l); c.append(s); } take.append(c); }
  const pil = el("div", "sp");
  const pilChips = {};
  if (b.pillars) {
    const ph = el("div", "sp-head"); ph.append(el("p", "sp-k", b.pillars.label), el("p", "sp-intro", b.pillars.intro));
    const row = el("ul", "sp-row");
    for (const p of b.pillars.items) {
      const li = el("li", "sp-chip sp-" + p.k);
      const ic = el("span", "sp-ic"); ic.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + WPS_ICON[p.k] + '</svg>';
      const tx = el("span", "sp-tx"); tx.append(el("strong", null, p.name), el("span", null, p.text));
      li.append(ic, tx); row.append(li); pilChips[p.k] = li;
    }
    pil.append(ph, row);
    const tk3 = take.children[2];
    if (tk3) {
      const more = el("details", "sl-tk-more");
      more.append(el("summary", null, "See the four pillars of WPS"), pil);
      tk3.append(more); tk3.classList.add("sl-tk-x");
    }
  }
  const defs = el("div", "sl-defs");
  const dh = el("div", "sl-defs-h"); dh.append(el("p", "sl-defs-k", b.defsLabel || "How the meaning of security changed"), el("p", "sl-how", b.how));
  defs.append(dh, tl, note);
  const pn = el("div", "sl-photonote"); pn.append(infoTip(document.createTextNode(b.photoNote), "About the photos"), el("span", "sl-pn-l", "About the photos"));
  sec.append(head, take, defs, tog, body, pn);

  let step = b.start ?? b.steps.length - 1, facet = b.facets[0].key, multi = true;
  function setStep(i) {
    step = i; const m = b.steps[i].mode;
    multi = m === "climate" || m === "now"; cb.checked = multi;
    render();
  }
  function pickFacet(k) { facet = k; if (b.steps[step].mode === "state") setStep(1); else render(); }
  function render() {
    const s = b.steps[step], m = s.mode;
    stepBtns.forEach((bt, i) => { bt.setAttribute("aria-selected", String(i === step)); bt.classList.toggle("on", i === step); bt.classList.toggle("past", i < step); });
    track.style.setProperty("--p", (step / (b.steps.length - 1) * 100) + "%");
    note.replaceChildren(el("span", "sl-n-yr", s.year), el("strong", null, s.title), document.createTextNode(" " + s.text));
    if (s.src) { const a = el("a", "sl-src", s.src.t); a.href = s.src.u; a.target = "_blank"; a.rel = "noopener noreferrer"; note.append(" ", a); }
    sec.dataset.mode = m; sec.classList.toggle("multi", multi);
    cb.disabled = m === "state";
    for (const [k, t] of Object.entries(tiles)) { t.classList.toggle("on", k === facet && m !== "state"); t.setAttribute("aria-pressed", String(k === facet && m !== "state")); }
    panel.replaceChildren();
    const early = m === "state" || m === "human";
    pil.classList.toggle("sp-off", early);
    if (b.pillars) pil.querySelector(".sp-intro").textContent = early ? b.pillars.before : b.pillars.intro;
    const fk = b.facets.find(x => x.key === facet), lit = early || !fk ? [] : (fk.pillars || []).map(x => x.k);
    for (const [k, li] of Object.entries(pilChips)) li.classList.toggle("on", lit.includes(k));
    if (m === "state") {
      panel.append(el("p", "sl-p-k", "Then"), el("h4", "sl-p-h", "Only armed conflict counted"), el("p", "sl-p-means", "In this view, security meant defending borders. The everyday risks around the circle, to water, land, work, homes and a voice in decisions, were left out of the picture."), el("p", "sl-p-cta", "Step forward in the timeline, or choose a photo, to see what changed."));
      return;
    }
    const fc = b.facets.find(x => x.key === facet);
    const fig = el("figure", "sl-p-fig"); const im = el("img"); im.src = fc.img; im.alt = fc.caption; fig.append(im);
    const cap = el("span"); cap.append(fc.caption + " Photo: " + fc.credit + ". ");
    const src = el("a", null, "View on Flickr"); src.href = fc.link; src.target = "_blank"; src.rel = "noopener noreferrer";
    const lic = el("a", null, fc.lic.name); lic.href = fc.lic.url; lic.target = "_blank"; lic.rel = "noopener noreferrer";
    cap.append(src, " \u00b7 ", lic); fig.append(infoTip(cap, "Photo credit"));
    panel.append(el("p", "sl-p-k", "Security means\u2026"), el("h4", "sl-p-h", fc.label), el("p", "sl-p-means", fc.means));
    if (multi) { const c = el("p", "sl-p-climate"); c.append(el("span", "sl-p-cx", "\u00d7 Climate"), document.createTextNode(fc.climate)); panel.append(c); }
    if (!early && fc.pillars && fc.pillars.length && b.pillars) {
      const wp = el("div", "sl-p-wps");
      wp.append(el("p", "sl-p-wk", "Connects to the WPS pillars"));
      const ul = el("ul");
      for (const x of fc.pillars) {
        const pd = b.pillars.items.find(p => p.k === x.k); if (!pd) continue;
        const li = el("li", "sp-" + x.k);
        const ic = el("span", "sp-ic"); ic.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + WPS_ICON[x.k] + '</svg>';
        const tx = el("span"); tx.append(el("strong", null, pd.name), document.createTextNode(" " + x.how));
        li.append(ic, tx); ul.append(li);
      }
      wp.append(ul); panel.append(wp);
    }
    panel.append(fig);
  }
  setStep(step);
  return sec;
}

const WPS_ICON = {
    participation: '<path d="M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm8 0a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5M13 15.2c.9-.8 1.9-1.2 3-1.2 2.7 0 4.9 1.8 5.5 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
    prevention: '<path d="M12 3a6 6 0 0 0-3.5 10.9V17h7v-3.1A6 6 0 0 0 12 3zM9.5 20h5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
    protection: '<path d="M12 3l7.5 3v5.5c0 4.6-3.2 8.3-7.5 9.5-4.3-1.2-7.5-4.9-7.5-9.5V6z M8.8 12l2.3 2.3 4.3-4.6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
    relief: '<path d="M4 12l8-7 8 7M6.5 10v9.5h11V10M10 19.5v-5h4v5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>'
};
function pillarsGraphic(d) {
  const ICON = WPS_ICON;
  const box = el("div", "pillars"); box.id = d.id;
  box.append(el("p", "pl-k", d.label));
  const row = el("ol", "pl-row");
  d.pillars.forEach((p, i) => {
    const li = el("li", "pl-box pl-" + p.k);
    const ic = el("span", "pl-ic"); ic.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + ICON[p.k] + '</svg>';
    li.append(ic, el("strong", "pl-name", p.name), el("span", "pl-txt", p.text));
    const l = d.links.find(x => x.from === p.k);
    if (l) li.title = l.text;
    row.append(li);
    if (i < d.pillars.length - 1) { const ar = el("li", "pl-arrow", "\u2192"); ar.setAttribute("aria-hidden", "true"); row.append(ar); }
  });
  box.append(row, el("p", "pl-loop", "\u21BB Relief and recovery that includes women feeds back into their participation."));
  return box;
}

function napTimeline(b) {
  const sec = el("section", "naptl"); sec.id = b.id;
  sec.append(el("p", "nt-k", b.title), el("p", "nt-how", b.how));
  const chart = el("div", "nt-chart");
  const axis = el("div", "nt-axis");
  const span = b.to - b.from, at = y => ((y - b.from) / span * 100) + "%";
  for (let y = b.from; y <= b.to; y += 5) { const t = el("span", "nt-tick", String(y)); t.style.left = at(y); axis.append(t); }
  const lanes = {};
  for (const l of b.lanes) { const row = el("div", "nt-lane nt-" + l.k); row.append(el("span", "nt-lane-l", l.label), el("span", "nt-rail")); chart.append(row); lanes[l.k] = row; }
  chart.append(axis);
  const card = el("div", "nt-card"); card.setAttribute("aria-live", "polite");
  const btns = [];
  const last = {};
  b.events.forEach((e, i) => {
    const L = last[e.lane]; const up = L && e.y - L.y < 2 && !L.up; last[e.lane] = { y: e.y, up };
    const bt = el("button", "nt-ev"); bt.type = "button"; bt.style.left = at(e.y); if (up) bt.classList.add("up");
    bt.setAttribute("aria-label", e.y + ": " + e.h);
    bt.append(el("span", "nt-yr", String(e.y)));
    bt.addEventListener("click", () => pick(i));
    lanes[e.lane].append(bt); btns.push(bt);
  });
  const nav = el("div", "nt-nav");
  const prev = el("button", "nt-arrow", "\u2190 Earlier"), next = el("button", "nt-arrow", "Later \u2192");
  prev.type = next.type = "button";
  let cur = 0;
  prev.addEventListener("click", () => pick(Math.max(0, cur - 1)));
  next.addEventListener("click", () => pick(Math.min(b.events.length - 1, cur + 1)));
  nav.append(prev, next);
  sec.append(chart, card, nav, el("p", "nt-src", b.sources));
  function pick(i, quiet) {
    cur = i; const e = b.events[i];
    btns.forEach((bt, j) => bt.setAttribute("aria-pressed", String(j === i)));
    const lane = b.lanes.find(l => l.k === e.lane);
    card.replaceChildren(el("span", "nt-c-yr", String(e.y)), el("span", "nt-c-lane", lane.label));
    card.append(el("h4", null, e.h), el("p", null, e.p));
    card.dataset.lane = e.lane;
    prev.disabled = i === 0; next.disabled = i === b.events.length - 1;
    if (e.country && !quiet) { const m = document.querySelector(".napmap"); if (m && m.weavePick) m.weavePick(e.country); }
  }
  pick(b.start || 0, true);
  return sec;
}



function recsTiles(b) {
  const sec = el("section", "recs"); sec.id = b.id;
  sec.append(el("h3", "rc-k", b.kicker)); if (b.how) sec.append(el("p", "rc-how", b.how));
  const grid = el("div", "rc-grid");
  const tiles = [];
  b.items.forEach(it => {
    const t = el("button", "rc-tile"); t.type = "button"; t.setAttribute("aria-expanded", "false");
    const ic = el("span", "rc-ic" + (it.fit === "contain" ? " rc-ic-fit" : ""));
    if (it.icon === "map") ic.append(regionIcon()); else { const im = el("img"); im.src = it.icon; im.alt = ""; im.loading = "lazy"; ic.append(im); }
    const body = el("span", "rc-body");
    body.append(el("span", "rc-title", it.title), el("span", "rc-text", it.text));
    t.append(el("span", "rc-n", String(it.n)), ic, body, el("span", "rc-more", "Read more"));
    t.addEventListener("click", () => { const open = t.getAttribute("aria-expanded") !== "true"; t.setAttribute("aria-expanded", String(open)); t.querySelector(".rc-more").textContent = open ? "Show less" : "Read more"; });
    grid.append(t); tiles.push(t);
  });
  sec.append(grid);
  return sec;
}

// South Asia drawn from the same boundary file as the NAP map, with the dashed regional link of the original icon.
function regionIcon() {
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg"); svg.setAttribute("viewBox", "0 0 200 200"); svg.setAttribute("class", "rc-map"); svg.setAttribute("aria-hidden", "true");
  const R = 6378137, mx = l => l * Math.PI / 180 * R, my = a => R * Math.log(Math.tan(Math.PI / 4 + a * Math.PI / 360));
  const X0 = mx(60), X1 = mx(97.5), Y0 = my(38.5), Y1 = my(5);
  const K = Math.min(150 / (X1 - X0), 150 / (Y0 - Y1)), OX = (200 - (X1 - X0) * K) / 2, OY = (200 - (Y0 - Y1) * K) / 2;
  const P = (lon, lat) => [OX + (mx(lon) - X0) * K, OY + (Y0 - my(lat)) * K];
  svg.innerHTML = '<circle cx="100" cy="100" r="96" fill="#ecd3b5"/>';
  loadJSON("data/countries.geojson").then(g => {
    const SA = ["Afghanistan", "Pakistan", "India", "Nepal", "Bhutan", "Bangladesh", "Sri Lanka", "Maldives"];
    let paths = "";
    for (const ft of g.features) {
      if (!SA.includes(ft.properties.name)) continue;
      const polys = ft.geometry.type === "Polygon" ? [ft.geometry.coordinates] : ft.geometry.coordinates;
      const d = polys.map(p => p.map(r => r.map((c, i) => (i ? "L" : "M") + P(c[0], c[1]).map(v => v.toFixed(1)).join(",")).join("") + "Z").join("")).join("");
      paths += '<path d="' + d + '" fill="#c4733f" stroke="#fbeee0" stroke-width=".8" stroke-linejoin="round"/>';
    }
    const pin = (lon, lat, c) => { const [x, y] = P(lon, lat); return '<g transform="translate(' + x.toFixed(1) + ',' + y.toFixed(1) + ')"><path d="M0,0 C-6,-8 -8,-11 -8,-15 A8,8 0 1 1 8,-15 C8,-11 6,-8 0,0Z" fill="' + c + '" stroke="#fff" stroke-width="1.5"/><circle cy="-15" r="3" fill="#fff"/></g>'; };
    const [ax, ay] = P(69.2, 34.5), [bx, by] = P(90.4, 23.8), [cx2, cy2] = P(79.9, 7);
    const arc = '<path d="M' + ax + ',' + (ay - 15) + ' Q' + ((ax + bx) / 2) + ',' + (Math.min(ay, by) - 45) + ' ' + bx + ',' + (by - 15) + '" fill="none" stroke="#3a1d14" stroke-width="2" stroke-dasharray="4 4"/>';
    svg.insertAdjacentHTML("beforeend", paths + arc + pin(69.2, 34.5, "#8f3a21") + pin(90.4, 23.8, "#8f3a21") + pin(79.9, 7, "#3a1d14"));
  });
  return svg;
}



// One map for a run of timeline slides: the overview shows every place, each step flies down to its village.
function timeMap(item, m) {
  const box = el("div", "map");
  const rail = el("div", "tm-rail"); rail.setAttribute("aria-hidden", "true");
  const marks = m.steps.map(s => { const d = el("span", "tm-r"); d.append(el("i"), el("b", null, s.year)); rail.append(d); return d; });
  const credit = el("p", "tm-credit", m.credit);
  const back = el("button", "tm-back", "\u2190 Back to the whole timeline"); back.type = "button";
  back.addEventListener("click", () => { go(-1); for (const r of document.querySelectorAll('.tl-row[data-map="' + m.id + '"]')) r.classList.remove("on"); });
  item.append(box, rail, credit, back);
  let map = null, ready = false, want = -1, mks = [], heads = [], pop = null;
  const rows = () => [...document.querySelectorAll('.tl-row[data-map="' + m.id + '"]')];
  // The same picture and text as the card's row, opened beside the point once the map arrives.
  const showPop = k => {
    if (pop) { pop.remove(); pop = null; }
    const r = rows()[k], bd = r && r.querySelector(".tl-bd"); if (!bd || want !== k) return;
    const box = el("div", "tm-pop-in"); box.append(el("p", "tm-pop-yr", m.steps[k].year + " \u00b7 " + m.steps[k].place), ...[...bd.children].map(n => n.cloneNode(true)));
    pop = new maplibregl.Popup({ offset: 22, maxWidth: "300px", className: "tm-pop", anchor: "left", closeButton: true, focusAfterOpen: false })
      .setLngLat([m.steps[k].lng, m.steps[k].lat]).setDOMContent(box).addTo(map);
  };
  const openStep = i => { const was = want === i; rows().forEach((r, j) => r.classList.toggle("on", !was && j === i)); go(was ? -1 : i); };
  TM_CTL[m.id] = { go: k => go(k) };
  const go = k => {
    want = k;
    marks.forEach((d, i) => { d.classList.toggle("on", i === k); d.classList.toggle("past", i < k); });
    item.classList.toggle("tm-close", k >= 0);
    item.classList.toggle("tm-zoomed", k >= 0);
    if (!map) return start();
    if (!ready) return;
    mks.forEach((mk, i) => mk.classList.toggle("on", i === k));
    const pad = innerWidth > 760 ? { left: 470, top: 70, right: 40, bottom: 40 } : { top: 60, bottom: 30, left: 20, right: 20 };
    if (pop) { pop.remove(); pop = null; }
    if (k >= 0) map.once("moveend", () => showPop(k));
    if (k < 0) {
      const bb = new maplibregl.LngLatBounds(); m.steps.forEach(s => bb.extend([s.lng, s.lat]));
      map.fitBounds(bb, { padding: pad, maxZoom: 6.2, duration: reduceMotion ? 0 : 2200 });
    } else {
      const s = m.steps[k];
      map.flyTo({ center: [s.lng, s.lat], zoom: s.zoom, padding: pad, duration: reduceMotion ? 0 : 3400, curve: 1.6, essential: true });
    }
  };
  function start() {
    map = makeMap(box);
    map.setMaxZoom(13);
    map.on("load", () => {
      map.addSource("s2", { type: "raster", tiles: ["https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2020_3857/default/g/{z}/{y}/{x}.jpg"], tileSize: 256, maxzoom: 14, attribution: "Sentinel-2 cloudless 2020 by EOX (CC BY-NC-SA 4.0)" });
      map.addLayer({ id: "s2", type: "raster", source: "s2", minzoom: 7, paint: { "raster-opacity": ["interpolate", ["linear"], ["zoom"], 7, 0, 8.5, 1], "raster-fade-duration": 200 } });
      map.addSource("countries", { type: "geojson", data: "data/countries.geojson" });
      map.addLayer({ id: "c-line", type: "line", source: "countries", paint: { "line-color": "#d5b58c", "line-width": 1.2 } });
      if (m.arrow) {
        const ctrl = i => { const a = m.steps[i], b = m.steps[i + 1], dx = b.lng - a.lng, dy = b.lat - a.lat; return [(a.lng + b.lng) / 2 - dy * 0.22, (a.lat + b.lat) / 2 + dx * 0.22]; };
        const coords = [];
        for (let i = 0; i < m.steps.length - 1; i++) { const a = m.steps[i], b = m.steps[i + 1], c = ctrl(i); for (let t = 0; t <= 1.0001; t += 0.04) coords.push([(1 - t) * (1 - t) * a.lng + 2 * (1 - t) * t * c[0] + t * t * b.lng, (1 - t) * (1 - t) * a.lat + 2 * (1 - t) * t * c[1] + t * t * b.lat]); }
        const line = { type: "Feature", geometry: { type: "LineString", coordinates: coords } };
        map.addSource("tl-line", { type: "geojson", data: line });
        map.addLayer({ id: "tl-glow", type: "line", source: "tl-line", paint: { "line-color": "#1a0d09", "line-width": 6, "line-opacity": 0.35 } });
        map.addLayer({ id: "tl-dash", type: "line", source: "tl-line", layout: { "line-cap": "round" }, paint: { "line-color": "#f3d27a", "line-width": 3, "line-dasharray": [0.1, 2.2] } });
        heads = m.steps.slice(1).map((s2, i) => {
          const a = m.steps[i], h = el("span", "tl-head");
          const c = ctrl(i); new maplibregl.Marker({ element: h }).setLngLat([0.25 * a.lng + 0.5 * c[0] + 0.25 * s2.lng, 0.25 * a.lat + 0.5 * c[1] + 0.25 * s2.lat]).addTo(map);
          return h;
        });
        const aim = () => heads.forEach((h, i) => {
          const a = map.project([m.steps[i].lng, m.steps[i].lat]), b = map.project([m.steps[i + 1].lng, m.steps[i + 1].lat]);
          h.style.setProperty("--r", Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI + "deg");
        });
        map.on("move", aim); aim();
      }
      mks = m.steps.map((s, i) => {
        const mk = el("button", "marker tm-mk", s.year); mk.type = "button";
        mk.setAttribute("aria-label", s.year + ", " + s.place + ": show on the map");
        mk.addEventListener("click", e => { e.stopPropagation(); openStep(i); });
        new maplibregl.Marker({ element: mk, offset: s.off || [0, 0] }).setLngLat([s.lng, s.lat]).addTo(map);
        return mk;
      });
      ready = true; go(want);
    });
  }
  return { go };
}



// Muted autoplay for talking-head videos: plays while at least half on screen, pauses when scrolled away, and never
// restarts one the reader paused. Sound is per video; turning it on the first time restarts from the beginning.
let autoIO = null;
function autoInView(v) {
  v.muted = true;
  if (!autoIO) autoIO = new IntersectionObserver(es => {
    for (const e of es) {
      const x = e.target;
      if (e.intersectionRatio >= 0.5 && !x._userPaused && x.paused && !x.ended) { x.play().catch(() => {}); }
      else if (e.intersectionRatio < 0.5 && !x.paused) { x._autoPause = true; x.pause(); }
    }
  }, { threshold: [0, 0.5] });
  v.addEventListener("pause", () => { if (v._autoPause) v._autoPause = false; else if (!v.ended) v._userPaused = true; });
  v.addEventListener("play", () => { v._userPaused = false; });
  autoIO.observe(v);
}
function talkChip(v) {
  const c = el("button", "v-sound v-talk");
  c.type = "button";
  const draw = () => {
    c.classList.toggle("paused", v.paused);
    if (v.paused) { c.innerHTML = ICON_PLAY + "<span>Play video</span>"; return; }
    c.innerHTML = (v.muted ? ICON_MUTED : ICON_SPEAKER) + "<span>" + (v.muted ? "Playing silently · tap for sound" : "Sound on · tap to mute") + "</span>";
  };
  c.addEventListener("click", e => {
    e.stopPropagation();
    if (v.paused) { v.play().catch(() => {}); return; }
    if (v.muted && !v._heard) { v._heard = true; v.currentTime = 0; }
    v.muted = !v.muted;
    if (!v.muted) for (const o of document.querySelectorAll("video")) if (o !== v && !o.muted) o.muted = true;
    draw();
  });
  for (const ev of ["play", "pause", "ended", "volumechange"]) v.addEventListener(ev, draw);
  draw();
  return c;
}



// A shelf of country briefs. Each book carries the country's outline (drawn from the same boundary file as the maps);
// choosing one shows its summary and the read and download links underneath.
function briefShelf(b) {
  const sec = el("section", "bshelf"); sec.id = b.id;
  const head = el("div", "bs-head");
  head.append(el("p", "bs-kicker", b.kicker), el("h3", "bs-title", b.title), el("p", "bs-how", b.how));
  const stage = el("div", "bs-stage");
  const row = el("div", "bs-row"); row.setAttribute("role", "tablist"); row.setAttribute("aria-label", "Country briefs");
  const ledge = el("div", "bs-ledge"); ledge.setAttribute("aria-hidden", "true");
  stage.append(row, ledge);
  const card = el("div", "bs-card"); card.setAttribute("aria-live", "polite");
  const btns = {};
  b.books.forEach((bk, i) => {
    const bt = el("button", "bs-book"); bt.type = "button"; bt.setAttribute("role", "tab");
    bt.style.setProperty("--c", bk.color); bt.style.setProperty("--k", bk.ink); bt.style.setProperty("--i", i);
    const cover = el("span", "bs-cover");
    const shape = el("span", "bs-shape"); shape.dataset.country = bk.name;
    cover.append(el("span", "bs-ck", "CPS brief"), shape, el("span", "bs-cn", bk.name), el("span", "bs-cf", "W.E.A.V.E \u00b7 Country brief \u00b7 2026"));
    bt.append(el("span", "bs-spine"), cover);
    bt.setAttribute("aria-label", bk.name + " country brief");
    bt.addEventListener("click", () => pick(bk.name));
    row.append(bt); btns[bk.name] = bt;
  });
  function pick(name) {
    const bk = b.books.find(x => x.name === name);
    for (const [n, bt] of Object.entries(btns)) { bt.classList.toggle("on", n === name); bt.setAttribute("aria-selected", String(n === name)); }
    card.replaceChildren();
    card.style.setProperty("--c", bk.color);
    const l = el("div", "bs-c-l");
    l.append(el("p", "bs-c-k", "Country brief"), el("h4", "bs-c-h", bk.name), el("p", null, bk.climate), el("p", null, bk.women));
    const r = el("div", "bs-c-r");
    const read = el("a", "bs-btn", "Read the brief"); read.href = bk.html; read.target = "_blank"; read.rel = "noopener";
    read.addEventListener("click", e => { if (e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); briefReader(bk, read); });
    const dl = el("a", "bs-btn ghost", "Download PDF"); dl.href = bk.pdf; dl.setAttribute("download", "");
    r.append(read, dl, el("p", "bs-c-note", "About four pages: climate stress, security risks, how it affects women, what women are doing, and why it matters for WPS. Sources at the end."));
    card.append(l, r);
  }
  // country outlines on the covers
  loadJSON("data/countries.geojson").then(g => {
    for (const sh of sec.querySelectorAll(".bs-shape")) {
      const ft = g.features.find(x => x.properties.name === sh.dataset.country); if (!ft) continue;
      const polys = ft.geometry.type === "Polygon" ? [ft.geometry.coordinates] : ft.geometry.coordinates;
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      const lat0 = polys[0][0].reduce((a, p) => a + p[1], 0) / polys[0][0].length, kx = Math.cos(lat0 * Math.PI / 180);
      const P = p => [p[0] * kx, -p[1]];
      for (const poly of polys) for (const p of poly[0]) { const q = P(p); x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]); }
      const s = 80 / Math.max(x1 - x0, y1 - y0), ox = (100 - (x1 - x0) * s) / 2, oy = (100 - (y1 - y0) * s) / 2;
      // tiny island groups vanish at this size, so give them a visible minimum
      const big = polys.map(poly => poly[0]).filter(r => r.length > 3);
      const d = big.map(r => "M" + r.map(p => { const q = P(p); return ((q[0] - x0) * s + ox).toFixed(1) + "," + ((q[1] - y0) * s + oy).toFixed(1); }).join("L") + "Z").join("");
      sh.innerHTML = '<svg viewBox="0 0 100 100" aria-hidden="true"><path d="' + d + '" fill="currentColor" stroke="currentColor" stroke-width="' + (sh.dataset.country === "Maldives" ? 3 : 0.6) + '" stroke-linejoin="round"/></svg>';
    }
  }).catch(() => {});
  sec.append(head, stage, card);
  pick(b.books[0].name);

  const c = b.cta;
  if (c) {
    const cta = el("div", "bs-cta");
    const s1 = el("div", "bs-cta-c series");
    s1.append(el("p", "bs-cta-k", c.series.k), el("h4", null, c.series.h), el("p", null, c.series.p));
    if (c.series.endpoint) {
      const fm = el("form", "bs-form"); fm.method = "post"; fm.action = c.series.endpoint;
      const lb = el("label", "bs-sr", "Email address"); const inp = el("input"); inp.type = "email"; inp.name = "email"; inp.required = true; inp.placeholder = "you@organisation.org"; inp.autocomplete = "email"; inp.id = b.id + "-email"; lb.htmlFor = inp.id;
      const sb = el("button", "bs-btn", "Sign up"); sb.type = "submit";
      fm.append(lb, inp, sb); s1.append(fm);
    } else {
      const a = el("a", "bs-btn", c.series.fallback.label); a.href = c.series.fallback.url; a.target = "_blank"; a.rel = "noopener"; s1.append(a);
    }
    if (c.series.endpoint) s1.append(el("p", "bs-cta-fine", c.series.privacy));
    const s2 = el("div", "bs-cta-c monitor");
    s2.append(el("p", "bs-cta-k", c.monitor.k), el("h4", null, c.monitor.h), el("p", null, c.monitor.p), el("p", null, c.monitor.p2));
    const act = el("div", "bs-cta-act");
    const a1 = el("a", "bs-btn", c.monitor.button.label); a1.href = c.monitor.button.url; a1.target = "_blank"; a1.rel = "noopener";
    
    act.append(a1); s2.append(act);
    cta.append(s1, s2);
    sec.append(cta);
  }
  return sec;
}



const TM_CTL = {};
function tlList(t) {
  const ol = el("ol", "tl-list");
  t.steps.forEach((s, i) => {
    const li = el("li", "tl-row"); li.dataset.map = t.map;
    const bt = el("button", "tl-hd"); bt.type = "button";
    bt.append(el("span", "tl-yr", s.year), el("span", "tl-wh", s.where));
    const body = el("div", "tl-bd");
    body.append(rich("p", "tl-lead", s.lead));
    if (s.more) body.append(rich("p", "tl-more", s.more));
    const fig = s.img && inline(s.img); if (fig) { fig.classList.add("tl-fig"); body.append(fig); }
    bt.addEventListener("click", () => {
      const was = li.classList.contains("on");
      for (const r of ol.children) r.classList.remove("on");
      if (!was) li.classList.add("on");
      const c = TM_CTL[t.map]; if (c) c.go(was ? -1 : i);
    });
    li.append(bt, body); ol.append(li);
  });
  const box = el("div", "tl-wrap"); box.append(ol);
  if (t.src) { const n = inline(t.src); if (n) box.append(n); }
  return box;
}



function beyondMap(b) {
  const sec = el("section", "beyond"); sec.id = b.id;
  const head = el("div", "by-head");
  head.append(el("p", "by-kicker", b.kicker), el("h3", "by-title", b.title), el("p", "by-lead", b.lead));
  sec.append(head);
  const plain = !!b.noEvidence;
  const step = (i, s) => {
    const st = el("div", "by-step" + (plain ? " by-plain" : "")); if (!plain) st.dataset.n = i + 1;
    const sh = el("div", "by-sh"); if (!plain) sh.append(el("span", "by-n", String(i + 1))); sh.append(el("h4", null, s.h));
    st.append(sh);
    const body = el("div", "by-body"); st.append(body);
    sec.append(st);
    return body;
  };
  // 1: the briefs and the download (hidden on the live site until the custom reports are ready)
  if (!plain) {
  const s1 = step(0, b.steps[0]);
  s1.append(el("p", "by-p", b.steps[0].p));
  const sh = briefShelf({ ...b, cta: null });
  sh.querySelector(".bs-head")?.remove();
  s1.append(sh);
  const dl = el("div", "by-dl");
  const a = el("a", "bs-btn ghost", b.steps[0].csv.label); a.href = b.steps[0].csv.href; a.setAttribute("download", "weave-stories.csv");
  dl.append(a, el("p", null, b.steps[0].csv.note));
  s1.append(dl);
  }
  // 2: what Living Signals does beyond this sample
  const s2b = b.steps[1], s2 = step(1, s2b);
  const cols = el("div", "by-cols");
  const words = el("div", "by-words");
  words.append(el("p", "by-p", s2b.p));
  const ul = el("ul", "by-list");
  for (const [k, t] of s2b.list) { const li = el("li"); li.append(el("strong", null, k + " "), document.createTextNode(t)); ul.append(li); }
  words.append(ul);
  if (s2b.ask) for (const x of s2b.ask) { const n = inline(x) || text(x); if (n) words.append(n); }
  cols.append(words);
  if (s2b.video) cols.append(video(s2b.video));
  s2.append(cols);
  // 3: pilot first, series as the lighter option
  const c = b.cta, s3 = plain ? s2 : step(2, b.steps[2]);
  const row = el("div", "by-pilot");
  const pm = el("div", "bs-cta-c monitor");
  pm.append(el("p", "bs-cta-k", c.monitor.k), el("h4", null, c.monitor.h), el("p", null, c.monitor.p2));
  const act = el("div", "bs-cta-act");
  const a1 = el("a", "bs-btn", c.monitor.button.label); a1.href = c.monitor.button.url; a1.target = "_blank"; a1.rel = "noopener";
  
  act.append(a1); pm.append(act);
  const ps = el("div", "bs-cta-c series");
  ps.append(el("p", "bs-cta-k", c.series.k), el("h4", null, c.series.h), el("p", null, c.series.p));
  const sa = el("a", "bs-btn ghost", c.series.fallback.label); sa.href = c.series.fallback.url; sa.target = "_blank"; sa.rel = "noopener";
  ps.append(sa);
  row.append(pm, ps);
  s3.append(row);
  return sec;
}



// A small "i" that shows its note on hover or keyboard focus, and pins it open on click or tap.
function infoTip(content, label) {
  const w = el("span", "itip");
  const bt = el("button", "itip-b", "i"); bt.type = "button"; bt.setAttribute("aria-label", label); bt.setAttribute("aria-expanded", "false");
  const box = el("span", "itip-box"); box.setAttribute("role", "note"); box.append(content);
  bt.addEventListener("click", e => { e.stopPropagation(); const on = !w.classList.contains("open"); document.querySelectorAll(".itip.open").forEach(x => { x.classList.remove("open"); x.querySelector(".itip-b").setAttribute("aria-expanded", "false"); }); w.classList.toggle("open", on); bt.setAttribute("aria-expanded", String(on)); });
  if (!infoTip.bound) { infoTip.bound = true; document.addEventListener("click", e => { if (!e.target.closest(".itip")) document.querySelectorAll(".itip.open").forEach(x => { x.classList.remove("open"); x.querySelector(".itip-b").setAttribute("aria-expanded", "false"); }); }); document.addEventListener("keydown", e => { if (e.key === "Escape") document.querySelectorAll(".itip.open").forEach(x => x.classList.remove("open")); }); }
  w.append(bt, box);
  return w;
}



const EXG_GROUPS = [
  { k: "resilience", name: "Resilience building" },
  { k: "recovery", name: "Relief & recovery" },
  { k: "response", name: "First response" },
  { k: "early warning", name: "Early warning" },
];
function explorerGrid(b) {
  const sec = el("section", "explorer ex-grid"); sec.id = b.id;
  if (b.label) sec.append(el("h2", "t-h3", b.label));
  const mapBox = el("div", "map-box exg-map"), box = el("div", "map"); mapBox.append(box);
  const list = el("div", "exg-groups");
  const side = el("div", "exg-side");
  const sideHead = el("div", "exg-side-k");
  const reset = el("button", "exg-reset", "Show all"); reset.type = "button"; reset.hidden = true;
  sideHead.append(el("span", null, b.places.length + " stories by type of action"), reset);
  side.append(sideHead, list);
  const lay = el("div", "exg-lay"); lay.append(mapBox, side);
  sec.append(lay);
  let map = null, mks = [], pop = null, want = -1, active = null;
  const firstImg = p => ((p.media && p.media.items) || [p.media]).find(m => m && m.t === "image");
  const pillarsOf = p => [].concat(p.pillar || []);
  const story = p => {
    const { what, where } = splitTitle(p.title ? p.title.html : "");
    const box = el("div", "exg-pop-in");
    const im = firstImg(p);
    if (im) { const fig = el("figure", "exg-pop-fig"); const img = el("img"); img.src = im.src; img.alt = decode(im.alt || ""); fig.append(img);
      if (im.attribution || im.caption) fig.append(el("figcaption", null, decode((im.caption ? im.caption + " " : "") + (im.attribution ? "Photo: " + im.attribution : "")).replace(/<[^>]+>/g, "").trim()));
      box.append(fig); }
    const hd = el("div", "exg-pop-hd"); hd.append(el("span", "badge", String(p.n)), el("h3", null, what)); box.append(hd);
    if (where) box.append(el("p", "exg-pop-where", where));
    const pills = pillarPills(p.pillar); if (pills) box.append(pills);
    for (const x of p.blocks || []) { const n = inline(x); if (n) box.append(n); }
    return box;
  };
  const rows = b.places.map(() => []);
  const heads = {};
  const highlight = k => {
    active = active === k ? null : k;
    for (const [g, h] of Object.entries(heads)) { h.setAttribute("aria-pressed", String(g === active)); h.closest(".exg-group").classList.toggle("on", g === active); }
    reset.hidden = !active;
    if (active) { const g = heads[active].closest(".exg-group"); list.scrollTo({ top: g.offsetTop - list.offsetTop - 6, behavior: reduceMotion ? "auto" : "smooth" }); }
    mks.forEach((m, i) => { const inG = active && pillarsOf(b.places[i]).includes(active); m.classList.toggle("hl", !!inG); m.classList.toggle("dim", !!active && !inG); });
    if (active && map) {
      if (pop) { pop.remove(); pop = null; }
      const pts = b.places.filter(p => pillarsOf(p).includes(active));
      const bb = pts.reduce((a, p) => [Math.min(a[0], p.lng), Math.min(a[1], p.lat), Math.max(a[2], p.lng), Math.max(a[3], p.lat)], [180, 90, -180, -90]);
      map.fitBounds([[bb[0], bb[1]], [bb[2], bb[3]]], { padding: 70, maxZoom: 6, duration: reduceMotion ? 0 : 1000 });
    }
  };
  reset.addEventListener("click", () => highlight(active));
  const open = (i, fromList) => {
    want = i;
    rows.forEach((rs, j) => rs.forEach(r => { r.classList.toggle("on", j === i); r.querySelector("button").setAttribute("aria-pressed", String(j === i)); }));
    mks.forEach((m, j) => m.classList.toggle("on", j === i));
    if (fromList) { const r = mapBox.getBoundingClientRect(); if (r.top < 0 || r.bottom > innerHeight) mapBox.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "center" }); }
    else { const r = rows[i].find(x => active && x.dataset.g === active) || rows[i][0]; list.scrollTo({ top: r.offsetTop - list.offsetTop - 50, behavior: reduceMotion ? "auto" : "smooth" }); }
    if (!map) return;
    if (pop) { pop.remove(); pop = null; }
    const p = b.places[i];
    map.once("moveend", () => {
      if (want !== i) return;
      pop = new maplibregl.Popup({ offset: 20, maxWidth: "520px", className: "exg-pop", anchor: "bottom", focusAfterOpen: false }).setLngLat([p.lng, p.lat]).setDOMContent(story(p)).addTo(map);
      // Source links inside the popup get the same citation style and Living Signals tips as the rest of the story.
      document.dispatchEvent(new CustomEvent("weave:cite", { detail: pop.getElement() }));
      const pe = pop.getElement();
      const snap = () => {
        const w = Math.round(pe.offsetWidth / 2), h = Math.round(pe.offsetHeight);
        const t = pe.style.transform.replace(/translate\(-50%,\s*-100%\)/, "translate(" + -w + "px, " + -h + "px)").replace(/translate\((-?[\d.]+)px,\s*(-?[\d.]+)px\)/g, (m, x, y) => "translate(" + Math.round(+x) + "px, " + Math.round(+y) + "px)");
        if (t !== pe.style.transform) pe.style.transform = t;
      };
      map.on("render", snap); const ro = new ResizeObserver(snap); ro.observe(pe); snap();
      pop.on("close", () => { map.off("render", snap); ro.disconnect(); });
      pop.on("close", () => { if (want === i) { want = -1; rows[i].forEach(r => r.classList.remove("on")); mks.forEach(m => m.classList.remove("on")); } });
    });
    map.flyTo({ center: [p.lng, p.lat], zoom: Math.min(p.zoom ?? 6, 6), offset: [0, Math.round(box.clientHeight * 0.4)], duration: reduceMotion ? 0 : 1400, essential: true });
  };
  for (const g of EXG_GROUPS) {
    const idx = b.places.map((p, i) => i).filter(i => pillarsOf(b.places[i]).includes(g.k));
    if (!idx.length) continue;
    const gEl = el("section", "exg-group");
    const h = el("button", "exg-ghead"); h.type = "button"; h.setAttribute("aria-pressed", "false");
    h.append(el("span", "exg-gdot pl-" + g.k.replace(/\s+/g, "-")), el("span", "exg-gname", g.name), el("span", "exg-gcount", idx.length + (idx.length === 1 ? " story" : " stories")), el("span", "exg-gmap", "Show on map"));
    h.addEventListener("click", () => highlight(g.k));
    heads[g.k] = h;
    const ol = el("ol", "exg-rows");
    for (const i of idx) {
      const p = b.places[i];
      const { what, where } = splitTitle(p.title ? p.title.html : "");
      const li = el("li", "exg-row"); li.dataset.g = g.k;
      const bt = el("button", "exg-btn"); bt.type = "button"; bt.setAttribute("aria-pressed", "false");
      const im = firstImg(p), ph = el("span", "exg-ph");
      if (im) { const img = el("img"); img.src = im.src; img.alt = ""; img.loading = "lazy"; ph.append(img); }
      ph.append(el("span", "badge", String(p.n)));
      const tx = el("span", "exg-tx"); tx.append(el("span", "exg-what", what), el("span", "exg-where", where));
      bt.append(ph, tx); bt.addEventListener("click", () => open(i, true));
      li.append(bt); ol.append(li); rows[i].push(li);
    }
    gEl.append(h, ol); list.append(gEl);
  }
  const io = new IntersectionObserver(es => {
    if (!es.some(e => e.isIntersecting) || map) return;
    map = makeMap(box);
    map.on("load", () => {
      map.addSource("countries", { type: "geojson", data: "data/countries.geojson" });
      map.addLayer({ id: "c-line", type: "line", source: "countries", paint: { "line-color": "#d5b58c", "line-width": 1.2 } });
      mks = markers(map, b.places, i => open(i, false));
      if (active) { const k = active; active = null; highlight(k); }
      if (want >= 0) open(want, false);
    });
  }, { rootMargin: "300px" });
  io.observe(mapBox);
  return sec;
}



function compoundBox(b) {
  const sec = el("section", "dxbox"); sec.id = b.id;
  const hd = el("div", "dx-head");
  const words = el("div", "dx-words");
  words.append(el("p", "dx-k", b.kicker), el("h3", "dx-h", b.title), el("p", "dx-lead", b.lead));
  if (b.close) words.append(el("p", "dx-close dx-close-up", b.close));
  hd.append(words);
  if (b.img) { const fig = el("figure", "dx-fig"); const im = el("img"); im.src = b.img.src; im.alt = b.img.alt; im.loading = "lazy"; const cap = el("figcaption", null, b.img.caption + " "); const a = el("a", "credit", "Photo: " + b.img.credit); a.href = b.img.url; cap.append(a); fig.append(im, cap); hd.append(fig); }
  const row = el("ol", "dx-layers");
  b.layers.forEach((l, i) => {
    const li = el("li", "dx-layer"); li.style.setProperty("--i", i);
    const top = el("div", "dx-top"); top.append(el("span", "dx-n", String(i + 1)), el("h4", null, l.h)); li.append(top);
    for (const it of l.items) {
      const item = el("div", "dx-item"); if (it.where) item.append(el("p", "dx-where", it.where)); item.append(el("p", "dx-t", it.text)); li.append(item);
      const src = el("p", "dx-src"); const a = el("a", null, new URL(it.url).hostname.replace(/^www\./, "")); a.href = it.url; src.append(a); item.append(src);
    }
    row.append(li);
  });
  sec.append(hd, row);
  const lb = listenBtn(sec, "this box"); if (lb) hd.prepend(lb);
  return sec;
}


function ytCard(v) {
  const fig = el("figure", "yt");
  const btn = el("button", "yt-play"); btn.type = "button"; btn.setAttribute("aria-label", "Play video: " + v.title);
  const im = el("img"); im.src = "https://i.ytimg.com/vi/" + v.id + "/hqdefault.jpg"; im.alt = ""; im.loading = "lazy";
  const ic = el("span", "yt-ic"); ic.innerHTML = "<svg viewBox='0 0 24 24' aria-hidden='true'><path d='M8 5v14l11-7z' fill='currentColor'/></svg>";
  btn.append(im, ic);
  btn.addEventListener("click", () => {
    const fr = el("iframe"); fr.src = "https://www.youtube-nocookie.com/embed/" + v.id + "?autoplay=1&rel=0"; fr.title = v.title;
    fr.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen"; fr.allowFullscreen = true; fr.referrerPolicy = "strict-origin-when-cross-origin";
    btn.replaceWith(fr);
  });
  const cap = el("figcaption"); cap.append(el("b", null, v.title)); if (v.credit) cap.append(el("span", null, " · " + v.credit));
  fig.append(btn, cap);
  return fig;
}
function dsGap(b) {
  const sec = el("section", "dsg"); sec.id = b.id;
  const hd = el("div", "dsg-head"); hd.append(el("p", "dsg-k", b.kicker), el("h3", "dsg-h", b.title), el("p", "dsg-lead", b.lead));
  const lb = listenBtn(sec, "this panel"); if (lb) hd.prepend(lb);
  const paper = el("div", "dsg-col"); paper.append(el("p", "dsg-sub", "On paper"));
  const ul = el("ul", "dsg-paper"); for (const [n, t] of b.paper) { const li = el("li"); li.append(el("b", null, n), el("span", null, t)); ul.append(li); } paper.append(ul);
  const money = el("div", "dsg-col"); money.append(el("p", "dsg-sub", "In the budget"));
  const pct = Math.round(b.money.have / b.money.need * 100);
  const bar = el("div", "dsg-bar"); bar.setAttribute("role", "img"); bar.setAttribute("aria-label", pct + "% of the yearly need is funded");
  const fill = el("span", "dsg-fill"); fill.style.width = pct + "%"; fill.append(el("em", null, pct + "% funded")); bar.append(fill);
  money.append(bar, el("p", "dsg-ml", b.money.label), el("p", "dsg-note", b.money.note));
  const grid = el("div", "dsg-grid"); grid.append(paper, money);
  const asks = el("div", "dsg-asks"); asks.append(el("p", "dsg-sub", b.asksTitle));
  const ol = el("ol"); for (const a of b.asks) ol.append(el("li", null, a)); asks.append(ol);
  const main = el("div", "dsg-main"); main.append(hd, grid, asks);
  const side = el("div", "dsg-side"); side.append(ytCard(b.video));
  const src = el("p", "learn-more dsg-src"); src.append("Source: "); const a = el("a", null, b.src.label); a.href = b.src.url; a.target = "_blank"; a.rel = "noopener"; src.append(a, ". ");
  const m = el("a", null, b.more.label + " \u2197"); m.href = b.more.url; m.target = "_blank"; m.rel = "noopener"; src.append(m);
  sec.append(main, side, src);
  return sec;
}
function watchShelf(b) {
  const sec = el("section", "wsh"); sec.id = b.id;
  sec.append(el("p", "dsg-k", b.kicker), el("h3", "wsh-h", b.title), el("p", "wsh-lead", b.lead));
  const row = el("div", "wsh-row"); for (const v of b.videos) row.append(ytCard(v)); sec.append(row);
  const src = el("p", "learn-more"); src.append(b.credit + ". "); const m = el("a", null, b.more.label + " \u2197"); m.href = b.more.url; m.target = "_blank"; m.rel = "noopener"; src.append(m); sec.append(src);
  return sec;
}
function highlightBox(b) {
  const sec = el("section", "hlbox"); sec.id = b.id;
  const fig = el("figure", "hl-fig"); const im = el("img"); im.src = b.img.src; im.alt = b.img.alt; im.loading = "lazy";
  fig.append(im, el("figcaption", null, b.img.caption + " Photo: " + b.img.credit));
  const hd = el("div", "hl-head"); const meta = el("div", "hl-meta");
  const pinEl = el("span", "hl-place"); pinEl.innerHTML = "<svg viewBox='0 0 24 24' aria-hidden='true' fill='currentColor'><path d='M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z'/></svg>"; pinEl.append(b.place);
  const dt = el("span", "hl-date"); dt.innerHTML = "<svg viewBox='0 0 24 24' aria-hidden='true' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round'><rect x='3' y='5' width='18' height='16' rx='2'/><path d='M3 10h18M8 3v4M16 3v4'/></svg>"; dt.append("Reported " + b.date);
  meta.append(el("span", "hl-k", b.kicker), pinEl, dt);
  hd.append(meta, el("h3", "hl-h", b.title), el("p", "hl-lead", b.lead));
  const lb = listenBtn(sec, "this highlight"); if (lb) hd.prepend(lb);
  const st = el("ul", "hl-stats");
  for (const [n, t] of b.stats) { const li = el("li"); li.append(el("b", null, n), el("span", null, t)); st.append(li); }
  const pts = el("div", "hl-points");
  b.points.forEach(([h, t], i) => { const d = el("div", "hl-pt"); d.append(el("span", "hl-pn", String(i + 1)), el("h4", null, h), el("p", null, t)); pts.append(d); });
  const q = el("blockquote", "hl-q"); q.append(el("p", null, "\u201c" + b.quote[0] + "\u201d"), el("cite", null, b.quote[1]));
  const gap = el("p", "hl-gap", b.gap);
  const src = el("p", "learn-more"); src.append("Learn more at: "); const a = el("a", null, b.source.label); a.href = b.source.url; src.append(a);
  const body = el("div", "hl-body"); body.append(hd, st, pts);
  const side = el("div", "hl-foot"); side.append(q, gap, src);
  sec.append(fig, body, side);
  if (!b.segue) return sec;
  const wrap = el("div", "hl-wrap"); const go = el("p", "hl-go", b.segue); go.id = b.id + "-go";
  wrap.append(go, sec);
  return wrap;
}

function briefReader(bk, opener) {
  let dlg = document.getElementById("brief-reader");
  if (!dlg) {
    dlg = el("dialog", "br-dlg"); dlg.id = "brief-reader"; dlg.setAttribute("aria-labelledby", "br-title");
    const bar = el("div", "br-bar");
    const t = el("h2", "br-title"); t.id = "br-title";
    const acts = el("div", "br-acts");
    const tab = el("a", "br-link", "Open in new tab"); tab.target = "_blank"; tab.rel = "noopener";
    const dl = el("a", "br-link", "Download PDF"); dl.setAttribute("download", "");
    const x = el("button", "br-x"); x.type = "button"; x.setAttribute("aria-label", "Close the brief"); x.innerHTML = "&times;";
    acts.append(tab, dl, x); bar.append(t, acts);
    const fr = el("iframe", "br-frame"); fr.title = "Country brief";
    dlg.append(bar, fr);
    document.body.append(dlg);
    x.addEventListener("click", () => dlg.close());
    dlg.addEventListener("click", e => { if (e.target === dlg) dlg.close(); });
    dlg.addEventListener("close", () => { document.documentElement.classList.remove("br-open"); fr.src = "about:blank"; dlg._opener && dlg._opener.focus(); });
  }
  const pdfOk = !matchMedia("(pointer: coarse)").matches && navigator.pdfViewerEnabled !== false;
  dlg.querySelector(".br-title").textContent = bk.name + " country brief";
  dlg.querySelector(".br-link").href = pdfOk ? bk.pdf : bk.html;
  dlg.querySelectorAll(".br-link")[1].href = bk.pdf;
  const fr = dlg.querySelector(".br-frame");
  fr.title = bk.name + " country brief";
  fr.src = pdfOk ? bk.pdf + "#view=FitH&pagemode=none" : bk.html;
  dlg._opener = opener;
  document.documentElement.classList.add("br-open");
  dlg.showModal();
  dlg.querySelector(".br-x").focus();
}

function lackPolicy(b) {
  const sec = el("section", "lp"); sec.id = b.id;
  const head = el("div", "lp-row lp-head");
  head.append(el("p", "lp-hl", b.lackLabel), el("p", "lp-hp", b.policyLabel));
  sec.append(head);
  b.items.forEach((it, i) => {
    const row = el("div", "lp-row");
    const lack = el("div", "lp-lack");
    const ic = el("span", "lp-ic"); ic.innerHTML = NEED_ICONS[it.icon] || "";
    lack.append(el("span", "lp-n", String(i + 1).padStart(2, "0")), el("h4", null, it.lack), ic);
    const det = el("details", "lp-pol");
    const sum = el("summary"); sum.append(el("span", "lp-sum", it.policy), el("span", "lp-more", "Details"));
    const ul = el("ul");
    for (const p of it.points) {
      const li = el("li"); li.append(el("span", null, p.t));
      if (p.src) { const s = el("span", "lp-src"); s.append("Source: "); const a = el("a", null, p.src.label); a.href = p.src.url; a.target = "_blank"; a.rel = "noopener"; s.append(a); li.append(s); }
      ul.append(li);
    }
    det.append(sum, ul);
    if (it.note) { const n = el("p", "lp-note"); const a = el("a", null, it.note.link); a.href = it.note.href; n.append(it.note.pre, a, it.note.post); det.append(n); }
    row.append(lack, det);
    sec.append(row);
  });
  return sec;
}
}
