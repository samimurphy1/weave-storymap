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
    let rest = li.textContent.replace(/^[,\s]+/, "").trim();
    rest = rest.charAt(0).toUpperCase() + rest.slice(1);
    const key = /fund/i.test(title) ? "fund" : /recogn/i.test(title) ? "recog" : /seat|decision/i.test(title) ? "seat" : "protect";
    const card = el("div", "need");
    const ic = el("span", "need-icon");
    ic.innerHTML = NEED_ICONS[key];
    const body = el("div");
    body.append(el("h4", null, title.charAt(0).toUpperCase() + title.slice(1)), el("p", null, rest));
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
  legend.innerHTML = '<p>Average agreement · 1 = strongly disagree · 5 = strongly agree</p><p><span class="k k-up"></span>Above midpoint (3) <span class="k k-down"></span>Below midpoint <span class="k k-you"></span><span class="you-key">Your rating</span></p>';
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
  const youBtn = el("button", "rt-you", "Submit your own responses");
  youBtn.type = "button";
  youBtn.setAttribute("aria-pressed", "false");
  controls.append(tabs, youBtn);
  sec.append(controls);
  const pct = v => ((v - 1) / 4) * 100;
  const groupsEl = el("div", "rt-groups");
  const rowsAll = [];
  const all = b.groups.flatMap(g => g.rows.map(r => r.value));
  const max = Math.max(...all), min = Math.min(...all);
  b.groups.forEach((g, gi) => {
    const ge = el("div", "rt-group");
    ge.dataset.g = String(gi + 1);
    const gname = el("div", "rt-gname");
    gname.append(el("h4", null, g.name), el("p", "rt-ask", g.ask));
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
      const num = el("span", "rt-num", r.value.toFixed(1));
      num.setAttribute("aria-label", "participants' average " + r.value.toFixed(1) + " out of 5");
      top.append(icon, num);
      const lab = el("div", "rt-label");
      const name = el("strong", null, r.label);
      if (r.flag) name.append(" ", el("span", "rt-flag", r.flag));
      lab.append(name, el("span", "rt-statement", r.statement));
      if (r.note) lab.append(el("span", "rt-note", r.note));
      const track = el("div", "rt-track");
      const bar = el("div", "rt-bar");
      bar.style.width = pct(r.value) + "%";
      const youMark = el("span", "rt-youmark");
      youMark.hidden = true;
      track.append(el("span", "rt-mid"), bar, youMark);
      const scale = el("div", "rt-scale no-read");
      scale.setAttribute("aria-hidden", "true");
      for (let i = 1; i <= 5; i++) scale.append(el("span", null, String(i)));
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
      li.append(top, lab, track, yourRow);
      ul.append(li);
      rowsAll.push({ r, update, yourRow });
      update();
    }
    ge.append(ul);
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
    youBtn.textContent = on ? "Hide my responses" : "Submit your own responses";
    for (const x of rowsAll) { x.yourRow.hidden = !on; x.update(); }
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

function text(b) {
  if (b.style === "needs") return needs(b);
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
  if (m.link) { const a = el("a"); a.href = m.link; a.target = "_blank"; a.rel = "noopener"; a.append(img); fig.append(a); } else fig.append(img);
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
  const fig = el("figure", "std");
  fig.id = m.id;
  const v = videoEl(m, false);
  if (m.autoplay && !reduceMotion) { v.autoplay = true; }
  const wrap = el("div", "v-wrap");
  wrap.append(v);
  if (m.autoplay) wrap.append(soundChip(v)); else wrap.append(playOverlay(v));
  fig.append(wrap);
  const fc = caption(m) || (m.label ? el("figcaption", null, m.label) : null);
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
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
  return map;
}

const VIEWS = {
  "n-7AfBfe": ["c-line"],
  "n-ldwUv7": ["c-fill", "c-line"],
  "n-wJkPqp": ["eco", "mask", "c-thin"],
  "n-ip3Q5o": ["mask", "rivers", "c-thin"],
  "n-ANV78X": ["heat", "mask", "c-thin"]
};
const ALL_LAYERS = ["heat", "eco", "c-fill", "mask", "rivers", "c-line", "c-thin"];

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
  map.addLayer({ id: "mask", type: "fill", source: "mask", layout: hidden, paint: { "fill-color": "#682218", "fill-opacity": 0.93 } });
  map.addLayer({ id: "rivers", type: "line", source: "rivers", layout: { visibility: "none", "line-cap": "round", "line-join": "round" }, paint: { "line-color": "#57b6ff", "line-width": ["interpolate", ["linear"], ["zoom"], 3, 0.6, 7, 1.8] } });
  map.addLayer({ id: "c-line", type: "line", source: "countries", layout: hidden, paint: { "line-color": "#d5b58c", "line-width": 1.6 } });
  map.addLayer({ id: "c-thin", type: "line", source: "countries", layout: hidden, paint: { "line-color": "#f3e3cf", "line-width": 0.8 } });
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
      note.replaceChildren();
      const sub = story.maps && story.maps[id];
      const label = (sub && sub.label) || media.label;
      const legend = (sub && sub.legend) || media.legend;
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
  const range = el("input"); range.type = "range"; range.min = 0; range.max = 100; range.value = 50; range.id = m.id + "-range";
  range.setAttribute("aria-label", "Drag to compare the two images");
  range.addEventListener("input", () => { r.style.clipPath = `inset(0 0 0 ${range.value}%)`; });
  const capL = el("div", "cap", "Before: " + decode(m.left.alt).replace(/^Satellite map showing /, "")); capL.style.left = "12px";
  const capR = el("div", "cap", "After"); capR.style.right = "12px";
  w.append(l, r, range, capL, capR);
  item.append(w);
  if (m.left.attribution || m.right.attribution) { const n = el("div", "media-note"); n.append(el("div", null, "Imagery: " + decode(m.left.attribution || m.right.attribution))); item.append(n); }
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
    item.append(v, soundChip(v));
    return { enter: () => { if (!reduceMotion) v.play().catch(() => {}); }, leave: () => v.pause() };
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
  const items = b.slides.map(s => {
    const m = s.media;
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
      for (const x of s.panel) { const n = inline(x); if (n) c.append(n); }
      const m = s.media;
      if (m && (m.t === "video" || m.t === "audio") && m.transcript) c.append(details("Transcript: " + (m.label || "video"), m.transcript, "transcript"));
      if (m && m.t === "image" && m.longdesc) c.append(details("Text in this graphic", m.longdesc.replace(/\*\*/g, ""), "longdesc"));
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
function weaveFx(sec) {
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
  let visible = true, last = 0;
  if (window.IntersectionObserver) new IntersectionObserver(es => { visible = es[0].isIntersecting; }).observe(sec);
  const frame = now => {
    requestAnimationFrame(frame);
    if (!visible || document.hidden || now - last < 33) return;
    last = now;
    const t = now / 1000;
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
    if (!reduceMotion) v.autoplay = true;
    sec.append(v);
    if (!reduceMotion && /Oaw9gWrIejPykUM3wRrgS/.test(m.src)) sec.append(weaveFx(sec));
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
  box.append(el("p", "g-for", j.for), el("p", "g-time", j.time), el("p", "g-intro", j.intro));
  const sec = (title, node) => { box.append(el("h3", null, title), node); };
  sec("How to read", list("ol", j.howTo, (li, t) => li.append(t)));
  sec("Things to look out for", list("ul", j.lookFor, termItem));
  if (j.frameworks) sec(j.frameworksTitle, list("ul", j.frameworks, termItem));
  if (j.principles) sec(j.principlesTitle, list("ul", j.principles, termItem));
  const chapterNames = {};
  for (const a of document.querySelectorAll("#chapters a")) chapterNames[a.dataset.id] = a.textContent;
  const chap = el("div", "g-chapters");
  for (const [cid, c] of Object.entries(j.chapters)) {
    const d = el("div", "g-chapter");
    const h = el("h4");
    const a = el("a", null, chapterNames[cid] || "Chapter");
    a.href = "#" + cid;
    a.addEventListener("click", () => document.getElementById("guide-dlg").close());
    h.append(a);
    d.append(h, el("p", null, c.focus || c.lens));
    if (c.note) d.append(el("p", "g-note", c.note));
    d.append(list("ul", c.questions, (li, q) => li.append(q)));
    chap.append(d);
  }
  sec("Chapter by chapter: guiding questions", chap);
  sec(j.closingTitle, list("ul", j.closing, (li, t) => li.append(t)));
  if (j.glossary) sec(j.glossaryTitle, list("ul", j.glossary, (li, g) => { li.append(el("strong", null, g.term), document.createTextNode(": " + g.text)); }));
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
    pdf.href = "guides/weave-guide-" + k + ".pdf";
    pdf.target = "_blank";
    pdf.rel = "noopener";
    pdf.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 2h9l5 5v15H6z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M14 2v6h6M9 13l2 2 4-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    pdf.append(document.createTextNode("Open the checklist (PDF)"), el("span", "sr", " for " + JOURNEYS[k].name + ", opens in a new tab"));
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
    end.hidden = !journey;
    if (journey) {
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
    if (b.t === "cover") { block(cover(b)); if (JOURNEYS) block(window.WEAVE_JOIN ? window.WEAVE_JOIN() : journeyBand()); }
    else if (b.t === "nav") chapters(b);
    else if (b.t === "text") put(text(b));
    else if (b.t === "image") {
      if (b.size === "wide") {
        const f = image(b, "wide");
        if (b.longdesc || b.caption) { const lb = listenBtn(f, "this graphic"); if (lb) f.prepend(lb); }
        block(f);
      } else put(image(b, b.size));
    }
    else if (b.t === "ratings") block(ratings(b));
    else if (b.t === "video") put(video(b));
    else if (b.t === "audio") put(audio(b));
    else if (b.t === "embed") put(embed(b));
    else if (b.t === "carousel") put(carousel(b));
    else if (b.t === "sep") { const hr = el("hr", "sep"); hr.id = b.id; block(hr); }
    else if (b.t === "sidecar") block(sidecar(b, story));
    else if (b.t === "tour") block(b.subtype && b.subtype.startsWith("explorer") ? explorer(b) : guidedTour(b));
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

window.WEAVE = { el, store, listenBtn, stopReading, applyJourney, openGuide, reduceMotion, journeys: () => JOURNEYS, guide: () => journey };
header();
Promise.all([
  fetch("story.json").then(r => r.json()),
  fetch("journeys.json").then(r => r.ok ? r.json() : null).catch(() => null)
]).then(([story, j]) => { JOURNEYS = j; render(story); }).catch(err => {
  document.getElementById("load-status").textContent = "The story could not load (" + err.message + "). If you opened index.html straight from disk, serve the folder over http instead; see README.md.";
});
}
