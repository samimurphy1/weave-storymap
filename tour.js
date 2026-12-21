// First-visit walkthrough (tooltips pointing at the controls, closable by clicking outside, ×, Skip or Escape)
// and a one-time tip beside each video's play control.
(() => {
const KEY_TOUR = "weave-tour", KEY_PLAYTIP = "weave-playtips";
const W = () => window.WEAVE || {};
const get = k => { try { return localStorage.getItem(k); } catch { return null; } };
const set = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
const el = (t, c, html) => { const e = document.createElement(t); if (c) e.className = c; if (html != null) e.innerHTML = html; return e; };
const visible = n => { if (!n) return false; const r = n.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && getComputedStyle(n).visibility !== "hidden"; };

const ICON_SPK = '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path fill="currentColor" d="M4 9v6h4l5 4V5L8 9H4z"/></svg>';
const CURSOR = '<svg class="an-cursor" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M5 3l14 8-6 1.5L10 19z" fill="#fff" stroke="#111" stroke-width="1.4" stroke-linejoin="round"/></svg>';
const ANIM_SCROLL = `<div class="an an-scroll" aria-hidden="true">
  <div class="an-win"><div class="an-page">
    <i class="an-img"></i><i class="an-card"><b></b><b></b><b class="s"></b></i>
    <i class="an-img b"></i><i class="an-card"><b></b><b class="s"></b></i>
    <i class="an-img"></i><i class="an-card"><b></b><b></b><b class="s"></b></i>
  </div></div>
  <svg class="an-mouse" viewBox="0 0 40 60" aria-hidden="true"><rect x="3" y="3" width="34" height="54" rx="17" fill="#fff" stroke="#2a1610" stroke-width="3"/><line x1="20" y1="3" x2="20" y2="22" stroke="#2a1610" stroke-width="2"/><rect class="an-wheel" x="17" y="9" width="6" height="10" rx="3" fill="#2a1610"/></svg>
  <span class="an-arrow">↓</span>
</div>`;
const ANIM_PLAY = `<div class="an an-play" aria-hidden="true">
  <div class="an-video">
    <span class="an-chip"><span class="m">${ICON_SPK}× Tap for sound</span><span class="o">${ICON_SPK} Sound on</span></span>
    <span class="an-btn"><svg viewBox="0 0 24 24" width="18" height="18"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg></span>
    <span class="an-bar"><i></i></span>
    ${CURSOR}
  </div>
  <div class="an-steps"><span class="s1">1. Press Play</span><span class="s2">2. Tap for sound</span></div>
</div>`;
const ANIM_LISTEN = `<div class="an an-listen" aria-hidden="true">
  <span class="an-lbtn">${ICON_SPK} Listen</span><span class="an-waves"><i></i><i></i><i></i><i></i><i></i></span>
  <span class="an-tr">▸ Transcript</span>
</div>`;

const STEPS = [
  { title: "Welcome to W.E.A.V.E", body: "A quick tour of how to get around. Close it any time." },
  { title: "Scroll to read", body: ANIM_SCROLL + "Scroll down to move through the story. The pictures change as you go." },
  { anchor: "#chapters", title: "Jump to a chapter", body: "Click a chapter to go straight there." },
  { title: "Explore the maps", body: '<div class="an an-map" aria-hidden="true"><span class="marker">3</span><span class="an-zoom">+<br>−</span></div>Drag to move. Use + and − to zoom. Click a numbered circle to open its story.' },
  { title: "Watch the videos", body: ANIM_PLAY + "Press <b>Play</b>, then tap the label on the clip to turn the sound on." },
  { title: "Listen or read along", body: ANIM_LISTEN + "Press <b>Listen</b> to hear any section read aloud. Every video has a written transcript." },
  { anchor: "#sound-btn", title: "Sound for every clip", body: "Turn sound on or off for all clips at once." },
  { anchor: "#guide-btn", title: "Reading guides", body: "Choose a guide for things to look for in each chapter. Each one prints as a checklist." },
  { anchor: "#how-to-read h2", title: "Take part (optional)", body: "Answer short polls as you read and get a summary at the end." },
  { title: "You're ready", body: "Replay this tour any time from the <b>Guide</b> menu." }
];

let layer = null, idx = 0, lastFocus = null;
function endTour() {
  if (!layer) return;
  layer.remove(); layer = null;
  set(KEY_TOUR, "done");
  document.removeEventListener("keydown", onKey, true);
  removeEventListener("resize", place);
  removeEventListener("scroll", place);
  if (lastFocus && lastFocus.focus) lastFocus.focus();
}
function onKey(e) {
  if (!layer) return;
  if (e.key === "Escape") { e.preventDefault(); endTour(); }
  else if (e.key === "ArrowRight") { e.preventDefault(); go(idx + 1); }
  else if (e.key === "ArrowLeft") { e.preventDefault(); go(idx - 1); }
}
function place() {
  if (!layer) return;
  const s = STEPS[idx], tip = layer.querySelector(".tt-tip"), ring = layer.querySelector(".tt-ring");
  const a = s.anchor && document.querySelector(s.anchor);
  tip.classList.remove("below", "above", "center");
  if (!a || !visible(a)) {
    ring.hidden = true;
    tip.classList.add("center");
    tip.style.left = tip.style.top = "";
    return;
  }
  const r = a.getBoundingClientRect(), pad = 6;
  ring.hidden = false;
  Object.assign(ring.style, { left: r.left - pad + "px", top: r.top - pad + "px", width: r.width + pad * 2 + "px", height: Math.min(r.height, innerHeight * 0.5) + pad * 2 + "px" });
  const tw = tip.offsetWidth, th = tip.offsetHeight;
  const below = r.bottom + 14 + th < innerHeight;
  const x = Math.max(12, Math.min(innerWidth - tw - 12, r.left + r.width / 2 - tw / 2));
  tip.classList.add(below ? "below" : "above");
  tip.style.left = x + "px";
  tip.style.top = (below ? r.bottom + 14 : Math.max(12, r.top - th - 14)) + "px";
  tip.style.setProperty("--arrow-x", Math.max(18, Math.min(tw - 18, r.left + r.width / 2 - x)) + "px");
}
function go(i) {
  if (i < 0) return;
  if (i >= STEPS.length) return endTour();
  idx = i;
  const s = STEPS[i], tip = layer.querySelector(".tt-tip");
  tip.querySelector(".tt-count").textContent = `${i + 1} of ${STEPS.length}`;
  tip.querySelector(".tt-title").textContent = s.title;
  tip.querySelector(".tt-body").innerHTML = s.body;
  tip.querySelector(".tt-back").hidden = i === 0;
  tip.querySelector(".tt-next").textContent = i === STEPS.length - 1 ? "Start reading" : i === 0 ? "Show me" : "Next";
  tip.querySelector(".tt-skip").hidden = i === STEPS.length - 1;
  const dots = tip.querySelector(".tt-dots");
  dots.replaceChildren(...STEPS.map((_, k) => el("i", k === i ? "on" : null)));
  const a = s.anchor && document.querySelector(s.anchor);
  if (a && !visible(a) && s.anchor.startsWith("#how-to-read")) a.scrollIntoView({ block: "center", behavior: W().reduceMotion ? "auto" : "smooth" });
  place();
  setTimeout(place, 450);
  tip.querySelector(".tt-next").focus();
}
function startTour() {
  if (layer) return;
  lastFocus = document.activeElement;
  layer = el("div", "tt-layer");
  const shade = el("div", "tt-shade");
  shade.addEventListener("click", endTour);
  const ring = el("div", "tt-ring");
  const tip = el("div", "tt-tip");
  tip.setAttribute("role", "dialog");
  tip.setAttribute("aria-labelledby", "tt-title");
  tip.innerHTML = `<button type="button" class="tt-x" aria-label="Close the tour">×</button>
    <p class="tt-count"></p><h2 class="tt-title" id="tt-title"></h2><div class="tt-body"></div>
    <div class="tt-foot"><span class="tt-dots" aria-hidden="true"></span>
    <button type="button" class="tt-skip">Skip tour</button><button type="button" class="tt-back">Back</button><button type="button" class="tt-next">Next</button></div>`;
  tip.querySelector(".tt-x").addEventListener("click", endTour);
  tip.querySelector(".tt-skip").addEventListener("click", endTour);
  tip.querySelector(".tt-back").addEventListener("click", () => go(idx - 1));
  tip.querySelector(".tt-next").addEventListener("click", () => go(idx + 1));
  layer.append(shade, ring, tip);
  document.body.append(layer);
  document.addEventListener("keydown", onKey, true);
  addEventListener("resize", place);
  addEventListener("scroll", place, { passive: true });
  go(0);
}

// Tips beside play controls: shown once per video as it comes into view, closed by × or any click elsewhere.
let openTip = null;
const closePlayTip = () => { if (openTip) { openTip.remove(); openTip = null; } };
document.addEventListener("click", e => { if (openTip && !openTip.contains(e.target)) closePlayTip(); }, true);
document.addEventListener("keydown", e => { if (e.key === "Escape") closePlayTip(); });
function playTip(host, ctl, text) {
  if (get(KEY_PLAYTIP) === "off" || layer || openTip) return false;
  const t = el("div", "pt-tip");
  t.setAttribute("role", "note");
  t.innerHTML = `<span>${text}</span><button type="button" class="pt-x" aria-label="Close tip">×</button><button type="button" class="pt-off">Don't show these tips again</button>`;
  t.querySelector(".pt-x").addEventListener("click", closePlayTip);
  t.querySelector(".pt-off").addEventListener("click", () => { set(KEY_PLAYTIP, "off"); closePlayTip(); });
  ctl.addEventListener("click", closePlayTip, { once: true });
  host.append(t);
  openTip = t;
  return true;
}
function watchVideos() {
  if (!("IntersectionObserver" in window)) return;
  const seen = new WeakSet();
  const io = new IntersectionObserver(entries => {
    for (const en of entries) {
      if (!en.isIntersecting || seen.has(en.target) || get(KEY_TOUR) !== "done") continue;
      const ctl = en.target;
      if (ctl.hidden || getComputedStyle(ctl).display === "none") continue;
      const isChip = ctl.classList.contains("v-sound");
      const text = isChip
        ? (ctl.classList.contains("paused") ? "This clip is paused. Tap <b>Play animation</b> to start it." : "This clip plays <b>silently</b> as you scroll. Tap the label to hear it.")
        : "Press <b>Play</b> to watch. A written <b>Transcript</b> is underneath if you'd rather read.";
      if (playTip(ctl.parentElement, ctl, text)) { seen.add(ctl); io.unobserve(ctl); }
    }
  }, { threshold: 0.9 });
  for (const c of document.querySelectorAll(".v-wrap .v-play, .sc-item .v-sound")) io.observe(c);
}

function addReplay() {
  const foot = document.querySelector("#guide-dlg .g-foot");
  if (!foot || foot.querySelector(".g-tour")) return;
  const b = el("button", "g-tour j-go ghost", "Replay the how-to tour");
  b.type = "button";
  b.addEventListener("click", () => { document.getElementById("guide-dlg").close(); set(KEY_PLAYTIP, ""); scrollTo({ top: 0 }); setTimeout(startTour, 150); });
  foot.append(b);
}

document.addEventListener("weave:rendered", () => {
  addReplay();
  watchVideos();
  if (get(KEY_TOUR) !== "done" && !location.hash) setTimeout(startTour, 700);
});
window.WEAVE_TOUR = startTour;
})();
