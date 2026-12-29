(() => {
const W = window.WEAVE;
if (!W) return;
const { el, store } = W;
const CFG = window.STORY_CONFIG || {};
const KEY = "weave-participant";
const WIDE = matchMedia("(min-width: 1180px)");
const SIDE = matchMedia("(min-width: 760px)");
const uid = () => (window.crypto && crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
const fresh = () => ({ id: uid(), mode: null, profile: {}, guide: null, emailCopy: false, answers: {}, sections: {}, ratings: null, finished: false, startedAt: null });

let S = (() => { try { const v = JSON.parse(store.get(KEY) || "null"); if (v && v.id) return { ...fresh(), ...v }; } catch {} return fresh(); })();
const save = () => store.set(KEY, JSON.stringify(S));
const joined = () => S.mode === "join" || S.mode === "anon";

let MOD = null;
const modReady = fetch("module.json").then(r => r.json()).then(m => { MOD = m; return m; }).catch(() => null);

// Inside Claude the page can also keep one record per signed-in viewer in the artifact database
// (responses/<viewer id>, readable only by the owner and editors). On a self-hosted copy there is
// no window.claude and only the Google Sheets endpoint is used.
let dbP = null;
const db = () => {
  if (!dbP) {
    const c = window.claude;
    dbP = c && typeof c.use === "function"
      ? Promise.all([c.use("db"), c.use("user")]).then(async ([d, u]) => (d && u ? { d, uid: await u.id() } : null)).catch(() => null)
      : Promise.resolve(null);
  }
  return Promise.race([dbP, new Promise(r => setTimeout(() => r(null), 5000))]);
};
const answerText = a => Array.isArray(a) ? a.join("; ") : a == null ? "" : String(a);
const answerList = () => Object.entries(S.answers).filter(([, v]) => answerText(v.a).trim()).map(([qid, v]) => ({ section: v.section, sectionTitle: sectionTitle(v.section), qid, question: v.q, kind: v.kind, answer: answerText(v.a) }));
const record = () => ({
  participantId: S.id,
  mode: S.mode,
  name: S.mode === "join" ? S.profile.name || "" : "",
  email: S.mode === "join" ? S.profile.email || "" : "",
  affiliation: S.profile.affiliation || "",
  role: S.profile.role || "",
  roleLabel: roleLabel(S.profile.role),
  country: S.profile.country || "",
  guide: S.guide || "",
  emailCopy: S.mode === "join" && !!S.emailCopy,
  sections: (MOD ? MOD.sections : []).map(s => ({ id: s.id, title: s.title, status: S.sections[s.id] || "" })),
  answers: answerList(),
  ratings: S.ratings || [],
  finished: S.finished,
  startedAt: S.startedAt,
  updatedAt: new Date().toISOString()
});
async function send(type, extra = {}) {
  if (!joined()) return "off";
  const payload = { type, ...record(), ...extra };
  let ok = false;
  if (CFG.responsesEndpoint) {
    try {
      await fetch(CFG.responsesEndpoint, { method: "POST", mode: "no-cors", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(payload) });
      ok = true;
    } catch {}
  }
  const d = await db();
  if (d) {
    try { await d.d.doc("responses/" + d.uid).set(JSON.parse(JSON.stringify(payload))); ok = true; } catch {}
  }
  return ok ? "sent" : "local";
}

const roleLabel = v => { const r = MOD && MOD.roles.find(x => x.value === v); return r ? r.label : ""; };
const sectionTitle = id => { const s = MOD && MOD.sections.find(x => x.id === id); return s ? s.title : ""; };
const guideName = () => { const J = W.journeys(); return J && S.guide && J[S.guide] ? J[S.guide].name : ""; };

const ICON = {
  check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  skip: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h12M13 7l5 5-5 5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  user: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4" fill="none" stroke="currentColor" stroke-width="2"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  map: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4l6 2 5-2v15l-5 2-6-2-5 2V6z M9 4v15M15 6v15" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
  medal: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="9" r="6" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8.5 14L7 22l5-3 5 3-1.5-8" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
  notes: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3h10l4 4v14H5z M14 3v5h5M8 12h8M8 16h6" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>'
};
const iconSpan = (k, cls) => { const s = el("span", cls || "ic"); s.innerHTML = ICON[k]; return s; };

/* ---------- Welcome: take part ---------- */
let joinSec = null;
window.WEAVE_JOIN = () => {
  joinSec = el("section", "band join");
  joinSec.id = "how-to-read";
  joinSec.append(el("p", "join-loading", "Loading…"));
  modReady.then(() => buildJoin());
  return joinSec;
};

function field(label, input, hint) {
  const wrap = el("label", "jf");
  const l = el("span", "jf-l", label);
  if (hint === "Optional") l.append(el("span", "jf-opt", " (optional)"));
  wrap.append(l, input);
  if (hint && hint !== "Optional") wrap.append(el("span", "jf-h", hint));
  return wrap;
}
function inputEl(type, name, value, auto) {
  const i = el("input");
  i.type = type; i.name = name; i.value = value || ""; if (auto) i.autocomplete = auto;
  return i;
}

function buildJoin(editing) {
  if (!joinSec || !MOD) return;
  joinSec.replaceChildren();
  const inner = el("div", "join-inner");
  joinSec.append(inner);
  if (joined() && !editing) {
    const done = MOD.sections.filter(s => S.sections[s.id] === "done").length;
    inner.append(el("p", "join-kicker", "You're taking part"));
    inner.append(el("h2", null, S.mode === "join" && S.profile.name ? "Welcome back, " + S.profile.name.split(" ")[0] : "Welcome back"));
    inner.append(el("p", "join-lead", (S.mode === "join" ? "Taking part with your details" : "Taking part anonymously") + (guideName() ? " · Guide: " + guideName() : "") + " · " + done + " of " + MOD.sections.length + " sections completed."));
    const acts = el("div", "join-actions");
    const go = el("button", "j-btn", "Continue reading"); go.type = "button";
    go.addEventListener("click", () => { openPanel(true); jump(MOD.sections[0].id); });
    const edit = el("button", "j-btn ghost", "Change my details"); edit.type = "button";
    edit.addEventListener("click", () => buildJoin(true));
    const reset = el("button", "j-btn link", "Start again"); reset.type = "button";
    reset.addEventListener("click", () => {
      if (!confirm("Clear your answers on this device and start again? Answers you already sent stay with the team.")) return;
      S = fresh(); save(); buildJoin(); renderPanel(); renderSummary(); setPanelVisible();
    });
    acts.append(go, edit, reset);
    inner.append(acts);
    return;
  }

  inner.append(el("p", "join-kicker", "Optional · about 2 minutes"));
  inner.append(el("h2", null, "Take part as you read"));
  const forWho = el("div", "join-for");
  for (const [h, t] of [
    ["For policymakers", "W.E.A.V.E brings into view work that has mostly gone unseen in policy. It can help ministries and institutions spot gaps, make the case for action, and bring women into the conversation, as partners in designing solutions together and not only as people affected."],
    ["For everyone", "Anyone can use W.E.A.V.E to explore how South Asia is woven together by shared rivers, mountains and climate risks, and by women's resilience, solutions and leadership."]
  ]) { const c = el("div", "jfor"); c.append(el("h3", "jfor-h", h), el("p", null, t)); forWho.append(c); }
  inner.append(forWho);
  inner.append(el("p", "join-lead", "Short polls for each chapter appear in a side panel as you scroll. Answer as many as you like."));

  const form = el("form", "join-form");
  form.noValidate = true;
  const part = (n, ic, title) => { const h = el("h3", "jp-h"); h.append(iconSpan(ic, "js-ic"), el("span", null, n + ". " + title)); return h; };
  const p = S.profile || {};
  const name = inputEl("text", "name", p.name, "name");
  const email = inputEl("email", "email", p.email, "email");
  const aff = inputEl("text", "affiliation", p.affiliation, "organization");
  const country = inputEl("text", "country", p.country, "country-name");
  const role = el("select");
  role.name = "role";
  const opt = (label, value) => { const o = el("option", null, label); o.value = value; o.selected = p.role === value && !!value; return o; };
  role.append(opt("Choose one", ""));
  for (const r of MOD.roles) role.append(opt(r.label, r.value));
  const grid = el("div", "jf-grid");
  grid.append(
    field("Your name", name, "Optional"),
    field("Email", email, "Optional"),
    field("Organisation or affiliation", aff, "Optional"),
    field("Which best describes you?", role),
    field("Country", country, "Optional")
  );
  const anon = el("button", "j-btn ghost jp-anon", "Read anonymously"); anon.type = "button";
  const orAnon = el("p", "jp-or");
  orAnon.append(document.createTextNode("Or skip the details: "), anon);
  form.append(part(1, "user", "Tell us who you are"), grid, orAnon);

  const J = W.journeys() || {};
  const gWrap = el("fieldset", "jf-guide");
  gWrap.append(el("legend", "jp-h", ""));
  gWrap.firstChild.append(iconSpan("map", "js-ic"), el("span", null, "2. Choose your guide"));
  const gOpts = el("div", "jg-opts");
  const pick = S.guide || W.guide() || "general";
  const GUIDE_TEXT = { general: ["For all audiences", "Follow the story and learn as you go."], policy: ["For policymakers and practitioners", "Read this through the lens of policy frameworks and practical takeaways."] };
  for (const [k, j] of Object.entries(J)) {
    const lab = el("label", "jg");
    const rb = el("input");
    rb.type = "radio"; rb.name = "guide"; rb.value = k; rb.checked = k === pick;
    const body = el("span", "jg-b");
    const [gt, gd] = GUIDE_TEXT[k] || [j.name, j.for];
    body.append(el("strong", null, gt), el("span", null, gd));
    lab.append(rb, body);
    gOpts.append(lab);
  }
  gWrap.append(gOpts);
  form.append(gWrap);
  role.addEventListener("change", () => {
    const r = MOD.roles.find(x => x.value === role.value);
    if (!r) return;
    const rb = gOpts.querySelector(`input[value="${r.guide}"]`);
    if (rb) rb.checked = true;
  });

  form.append(part(3, "medal", "Get your summary"), el("p", "jp-d", "At the end, see what you completed and download your answers if you'd like a copy."));
  const note = el("p", "jf-note", "Your answers go to the W.E.A.V.E team, to learn from readers and for internal reporting. Name and email are optional, and you can skip any question.");
  form.append(note);

  const err = el("p", "jf-err");
  err.setAttribute("role", "alert");
  const acts = el("div", "join-actions");
  const start = el("button", "j-btn", "Start");
  start.type = "submit";
  const read = el("button", "j-btn link", "Just read, no polls"); read.type = "button";
  acts.append(start, read);
  form.append(err, acts);
  inner.append(form);
  // Keep the band short: the form opens only when the reader chooses to take part.
  const head = el("div", "join-head");
  const hl = el("div", "join-hl");
  const pre = el("div", "join-actions join-pre");
  const open = el("button", "j-btn", "Take part"); open.type = "button";
  const skip = el("button", "j-btn link", "Just read, no polls"); skip.type = "button";
  pre.append(open, skip);
  hl.append(...[".join-kicker", "h2", ".join-lead"].map(s => inner.querySelector(s)).filter(Boolean), pre);
  head.append(hl);
  const fw = inner.querySelector(".join-for"); if (fw) head.append(fw);
  form.hidden = !editing;
  pre.hidden = !!editing;
  inner.replaceChildren(head, form);
  // "Take part" is the band's only open/close control: it drops the form down and closes it again.
  const chev = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  open.classList.add("join-cta");
  form.id = form.id || "join-form";
  open.setAttribute("aria-controls", form.id);
  pre.hidden = false;
  const setOpen = o => {
    form.hidden = !o;
    open.setAttribute("aria-expanded", String(o));
    open.innerHTML = (o ? "Close" : "Take part") + " " + chev;
    open.classList.toggle("is-open", o);
  };
  setOpen(!!editing);
  open.addEventListener("click", () => { const o = form.hidden; setOpen(o); if (o) name.focus(); });
  read.remove();
  skip.addEventListener("click", () => read.click());
  const label = () => { start.textContent = name.value.trim() || email.value.trim() ? "Start with my details" : "Start"; };
  name.addEventListener("input", label); email.addEventListener("input", label); label();

  const begin = anonymous => {
    const em = email.value.trim();
    if (!anonymous && em && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) { err.textContent = "Check your email address, or leave it blank."; email.focus(); return; }
    const g = (gOpts.querySelector("input:checked") || {}).value || "general";
    S.profile = { name: anonymous ? "" : name.value.trim(), email: anonymous ? "" : em, affiliation: aff.value.trim(), role: role.value, country: country.value.trim() };
    S.mode = !anonymous && (S.profile.name || S.profile.email) ? "join" : "anon";
    S.emailCopy = false;
    S.guide = g;
    if (!S.startedAt) S.startedAt = new Date().toISOString();
    save();
    W.applyJourney(g);
    send("start");
    buildJoin();
    renderPanel(); renderSummary(); setPanelVisible(); openPanel(true);
    jump(MOD.sections[0].id);
  };
  form.addEventListener("submit", e => { e.preventDefault(); begin(false); });
  anon.addEventListener("click", () => begin(true));
  read.addEventListener("click", () => {
    if (!joined()) { S.mode = "read"; save(); }
    setPanelVisible(); openPanel(false);
    jump(MOD.sections[0].id);
  });
}

function jump(id) {
  const t = document.getElementById(id);
  if (t) t.scrollIntoView({ behavior: W.reduceMotion ? "auto" : "smooth", block: "start" });
}

/* ---------- Questions per section ---------- */
let QS = {};
function collectStoryQuestions() {
  if (!MOD) return;
  const heads = MOD.sections.map(s => document.getElementById(s.id)).filter(Boolean);
  const owner = node => {
    let id = MOD.sections[0].id;
    for (const h of heads) if (h.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING) id = h.id;
    return id;
  };
  QS = {};
  for (const s of MOD.sections) QS[s.id] = [];
  document.querySelectorAll(".prompt.ask").forEach((p, i) => {
    const t = (p.lastChild && p.lastChild.textContent || p.textContent).replace(/^\s*[?⌕]\s*/, "").trim();
    if (!t) return;
    p.classList.add("in-panel");
    QS[owner(p)].push({ id: "ask-" + (p.id || i), q: t, kind: "reflect" });
  });
  document.querySelectorAll(".reflect").forEach((box, b) => {
    const sid = owner(box);
    box.querySelectorAll("li").forEach((li, i) => QS[sid].push({ id: "reflect-" + b + "-" + i, q: li.textContent.trim(), kind: "reflect" }));
    if (!box.querySelector(".reflect-go")) {
      const go = el("button", "reflect-go", "Answer in your panel");
      go.type = "button";
      go.addEventListener("click", () => { showSection(sid, true); openPanel(true); });
      box.append(go);
    }
  });
}
function guideQuestions(sid) {
  const J = W.journeys();
  const g = S.guide || W.guide() || "general";
  const c = J && J[g] && J[g].chapters[sid];
  return c ? c.questions.map((q, i) => ({ id: "guide-" + g + "-" + sid + "-" + i, q, kind: "guide" })) : [];
}
function guideNotes(sid) {
  const J = W.journeys();
  const g = S.guide || W.guide() || "general";
  const c = J && J[g] && J[g].chapters[sid];
  if (!c) return null;
  return { lens: c.lens, focus: c.focus, note: c.note, label: J[g].short };
}

/* ---------- Side panel ---------- */
let panel, body, toggle, current = null, pending = null;
function buildPanel() {
  panel = el("aside", "companion");
  panel.id = "companion";
  panel.setAttribute("aria-label", "Your notes and polls");
  toggle = el("button", "cp-toggle");
  toggle.type = "button";
  toggle.setAttribute("aria-controls", "companion");
  toggle.addEventListener("click", () => openPanel(!document.body.classList.contains("cp-open")));
  document.body.append(panel, toggle);
  panel.addEventListener("focusout", () => setTimeout(() => { if (pending && !panel.contains(document.activeElement)) { const p = pending; pending = null; showSection(p); } }, 0));
  document.addEventListener("keydown", e => { if (e.key === "Escape" && !SIDE.matches && document.body.classList.contains("cp-open")) openPanel(false); });
}
function setPanelVisible() {
  document.body.classList.toggle("has-companion", !!S.mode);
  updateToggle();
}
function openPanel(open) {
  if (!panel) return;
  document.body.classList.toggle("cp-open", !!open);
  panel.setAttribute("aria-hidden", open ? "false" : "true");
  if (open) panel.removeAttribute("inert"); else panel.setAttribute("inert", "");
  updateToggle();
  setTimeout(() => dispatchEvent(new Event("resize")), 320);
}
function updateToggle() {
  if (!toggle) return;
  const open = document.body.classList.contains("cp-open");
  toggle.setAttribute("aria-expanded", String(open));
  toggle.replaceChildren(iconSpan("notes"), el("span", null, open ? "Hide notes & polls" : "Notes & polls"));
  if (MOD && !open) {
    const n = MOD.sections.filter(s => S.sections[s.id] === "done").length;
    if (n) toggle.append(el("span", "cp-badge", n + "/" + MOD.sections.length));
  }
}

function statusChip(sid) {
  const st = S.sections[sid];
  const c = el("span", "cp-chip " + (st || "open"));
  if (st === "done") { c.append(iconSpan("check"), document.createTextNode(" Completed")); }
  else if (st === "skipped") { c.append(iconSpan("skip"), document.createTextNode(" Skipped")); }
  else c.textContent = Object.values(S.answers).some(a => a.section === sid) ? "In progress" : "Not started";
  return c;
}

function setAnswer(sid, q, a) {
  if (answerText(a).trim() === "") delete S.answers[q.id];
  else S.answers[q.id] = { section: sid, q: q.q, kind: q.kind, a };
  if (S.sections[sid] === "skipped") delete S.sections[sid];
  save();
  renderSummary();
  const chip = body && body.querySelector(".cp-card .cp-chip");
  if (chip) chip.replaceWith(statusChip(sid));
}

function itemOffset(sid) {
  let n = 0;
  for (const x of MOD.sections) { if (x.id === sid) break; n += x.polls.length + guideQuestions(x.id).length + (QS[x.id] || []).length; }
  return n;
}
const numbered = (n, text) => { const s = el("span", "cp-n", n + "."); return [s, document.createTextNode(" " + text)]; };
function pollEl(sid, p, n) {
  const q = { id: p.id, q: p.q, kind: "poll" };
  const val = (S.answers[p.id] || {}).a;
  const fs = el("fieldset", "cp-poll");
  const lg = el("legend"); if (n) lg.append(...numbered(n, p.q)); else lg.append(p.q); fs.append(lg);
  const name = "cp-" + p.id;
  if (p.type === "single" || p.type === "multi") {
    const opts = el("div", "cp-opts");
    for (const o of p.options) {
      const lab = el("label", "cp-opt");
      const i = el("input");
      i.type = p.type === "single" ? "radio" : "checkbox";
      i.name = name; i.value = o;
      i.checked = Array.isArray(val) ? val.includes(o) : val === o;
      i.addEventListener("change", () => {
        if (p.type === "single") setAnswer(sid, q, o);
        else setAnswer(sid, q, [...opts.querySelectorAll("input:checked")].map(x => x.value));
      });
      lab.append(i, el("span", null, o));
      opts.append(lab);
    }
    fs.append(opts);
  } else if (p.type === "scale") {
    const row = el("div", "cp-scale");
    for (let v = 1; v <= 5; v++) {
      const lab = el("label", "cp-num");
      const i = el("input");
      i.type = "radio"; i.name = name; i.value = String(v); i.checked = Number(val) === v;
      i.setAttribute("aria-label", v + (v === 1 ? " (" + p.low + ")" : v === 5 ? " (" + p.high + ")" : ""));
      i.addEventListener("change", () => setAnswer(sid, q, v));
      lab.append(i, el("span", null, String(v)));
      row.append(lab);
    }
    const ends = el("div", "cp-ends");
    ends.append(el("span", null, "1 · " + p.low), el("span", null, "5 · " + p.high));
    fs.append(row, ends);
  } else {
    fs.append(textArea(sid, q, val, "Type your answer"));
  }
  return fs;
}
function textArea(sid, q, val, ph) {
  const t = el("textarea");
  t.rows = 2; t.placeholder = ph || "Your answer (optional)"; t.value = val || "";
  t.setAttribute("aria-label", q.q);
  let timer = null;
  t.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(() => setAnswer(sid, q, t.value), 300); });
  t.addEventListener("change", () => setAnswer(sid, q, t.value));
  return t;
}

function renderPanel() {
  if (!panel || !MOD) return;
  panel.replaceChildren();
  const head = el("div", "cp-head");
  const top = el("div", "cp-top");
  top.append(el("p", "cp-kicker", "Your learning journey"));
  const close = el("button", "cp-close", "×");
  close.type = "button"; close.setAttribute("aria-label", "Close notes and polls");
  close.addEventListener("click", () => openPanel(false));
  top.append(close);
  head.append(top);
  const n = MOD.sections.length;
  const done = MOD.sections.filter(s => S.sections[s.id] === "done").length;
  const prog = el("div", "cp-progress");
  const bar = el("span", "cp-bar");
  const fill = el("i");
  fill.style.width = Math.round(done / n * 100) + "%";
  bar.append(fill);
  prog.append(bar, el("span", "cp-count", done + " of " + n + " sections completed"));
  head.append(prog);
  const steps = el("ol", "cp-steps");
  MOD.sections.forEach((s, i) => {
    const li = el("li");
    const b = el("button", "cp-step " + (S.sections[s.id] || ""));
    b.type = "button";
    b.setAttribute("aria-label", s.title + (S.sections[s.id] === "done" ? ", completed" : S.sections[s.id] === "skipped" ? ", skipped" : ""));
    if (s.id === current) b.setAttribute("aria-current", "step");
    if (S.sections[s.id] === "done") b.innerHTML = ICON.check; else b.textContent = i === 0 ? "i" : String(i);
    b.addEventListener("click", () => { showSection(s.id, true); jump(s.id); });
    li.append(b);
    steps.append(li);
  });
  head.append(steps);
  body = el("div", "cp-body");
  const foot = el("div", "cp-foot");
  const fin = el("a", "cp-finish", "Finish and see my summary");
  fin.href = "#my-summary";
  foot.append(fin);
  panel.append(head, body, foot);
  fillSection(current || MOD.sections[0].id);
}

function fillSection(sid) {
  if (!body || !MOD) return;
  const s = MOD.sections.find(x => x.id === sid) || MOD.sections[0];
  body.replaceChildren();
  body.scrollTop = 0;
  const card = el("div", "cp-card");
  const h = el("div", "cp-h");
  h.append(el("h2", null, s.title), statusChip(s.id));
  card.append(h);
  if (!joined()) {
    const inv = el("div", "cp-invite");
    inv.append(el("p", null, S.mode === "read" ? "You're reading without polls. Want to take part? It's optional and you can stay anonymous." : "Answer these as you read. Join in first so your answers can be collected."));
    const j = el("button", "cp-mini", "Join in"); j.type = "button";
    j.addEventListener("click", () => { if (!SIDE.matches) openPanel(false); jump("how-to-read"); });
    inv.append(j);
    card.append(inv);
  }
  const g = guideNotes(s.id);
  if (g) {
    const box = el("div", "cp-think");
    box.append(el("p", "cp-label", "Things to think about"));
    if (g.lens) { const p = el("p"); p.append(el("strong", null, "Lens: "), document.createTextNode(g.lens)); box.append(p); }
    if (g.focus) box.append(el("p", null, g.focus));
    if (g.note) box.append(el("p", "cp-note", g.note));
    card.append(box);
  }
  if (s.ratings) {
    const r = el("div", "cp-rate");
    const n = (S.ratings || []).filter(x => x.mine != null).length;
    r.append(el("p", "cp-label", "Rate WPS in your country"), el("p", null, n ? "Submitted: you rated " + n + " of 12 statements." : "Compare your view with the 2026 survey: rate 12 statements in the chart in this chapter."));
    const go = el("button", "cp-mini", n ? "Review my ratings" : "Go to the ratings chart"); go.type = "button";
    go.addEventListener("click", () => {
      const c = document.getElementById(s.ratings);
      if (!c) return;
      const you = c.querySelector(".rt-you");
      if (you && you.getAttribute("aria-pressed") !== "true") you.click();
      if (!SIDE.matches) openPanel(false);
      c.scrollIntoView({ behavior: W.reduceMotion ? "auto" : "smooth", block: "start" });
    });
    r.append(go);
    card.append(r);
  }
  let num = itemOffset(s.id);
  if (s.polls.length) {
    card.append(el("p", "cp-label", s.polls.length > 1 ? "Quick polls" : "Quick poll"));
    for (const p of s.polls) card.append(pollEl(s.id, p, ++num));
  }
  const reflect = [...guideQuestions(s.id), ...(QS[s.id] || [])];
  if (reflect.length) {
    card.append(el("p", "cp-label", "Questions to reflect on"));
    const list = el("div", "cp-reflect");
    for (const q of reflect) {
      const item = el("div", "cp-q");
      const qp = el("p"); qp.append(...numbered(++num, q.q)); item.append(qp, textArea(s.id, q, (S.answers[q.id] || {}).a));
      list.append(item);
    }
    card.append(list);
  }
  const acts = el("div", "cp-acts");
  const saveB = el("button", "cp-save", joined() ? "Save my answers" : "Join in to save");
  saveB.type = "button";
  const skip = el("button", "cp-skip", "Skip this section");
  skip.type = "button";
  const msg = el("p", "cp-msg");
  msg.setAttribute("role", "status");
  saveB.addEventListener("click", async () => {
    if (!joined()) { if (!SIDE.matches) openPanel(false); jump("how-to-read"); return; }
    const any = hasAnswers(s);
    if (!any) { msg.textContent = "Answer at least one question, or choose Skip this section."; return; }
    S.sections[s.id] = "done"; save();
    saveB.disabled = true; msg.textContent = "Saving…";
    const r = await send("section", { sectionId: s.id, sectionTitle: s.title });
    saveB.disabled = false;
    renderPanel(); renderSummary(); updateToggle();
    const m = body.querySelector(".cp-msg");
    if (m) m.textContent = r === "sent" ? "Saved and sent. Well done!" : "Saved on this device. It will be included when you finish.";
    const next = MOD.sections[MOD.sections.indexOf(s) + 1];
    if (next && m) { const nb = el("button", "cp-next", "Next: " + next.title); nb.type = "button"; nb.addEventListener("click", () => { showSection(next.id, true); jump(next.id); }); m.after(nb); }
  });
  skip.addEventListener("click", () => {
    S.sections[s.id] = "skipped"; save();
    if (joined()) send("section", { sectionId: s.id, sectionTitle: s.title });
    renderPanel(); renderSummary(); updateToggle();
    const m = body.querySelector(".cp-msg");
    if (m) m.textContent = "Skipped. You can come back to it at any time.";
  });
  acts.append(saveB, skip);
  card.append(acts, msg);
  const lb = W.listenBtn(card, "this panel");
  if (lb) h.append(lb);
  body.append(card);
}

function showSection(sid, force) {
  if (!panel) return;
  if (!force && sid === current) return;
  if (!force && panel.contains(document.activeElement) && document.activeElement !== document.body) { pending = sid; return; }
  current = sid;
  panel.querySelectorAll(".cp-step").forEach((b, i) => { if (MOD.sections[i].id === sid) b.setAttribute("aria-current", "step"); else b.removeAttribute("aria-current"); });
  fillSection(sid);
}

function trackChapter() {
  if (!MOD) return;
  const heads = MOD.sections.map(s => document.getElementById(s.id)).filter(Boolean);
  let queued = false;
  const pick = () => {
    queued = false;
    let id = MOD.sections[0].id;
    for (const h of heads) if (h.getBoundingClientRect().top < innerHeight * 0.5) id = h.id;
    showSection(id);
  };
  addEventListener("scroll", () => { if (!queued) { queued = true; requestAnimationFrame(pick); } }, { passive: true });
  pick();
}

const hasAnswers = s => Object.values(S.answers).some(a => a.section === s.id) || (!!s.ratings && (S.ratings || []).some(x => x.mine != null));

/* ---------- Summary ---------- */
let sumSec = null;
function renderSummary() {
  if (!sumSec || !MOD) return;
  sumSec.replaceChildren();
  const inner = el("div", "sum-inner");
  sumSec.append(inner);
  inner.append(el("p", "join-kicker", "Your learning record"));
  inner.append(el("h2", null, S.finished ? "Thank you for taking part" : "Your summary"));
  if (!joined()) {
    inner.append(el("p", "sum-lead", "You read the story without the polls. You can still take part: scroll to the top, join in, and your answers will appear here."));
    const b = el("button", "j-btn", "Join in"); b.type = "button";
    b.addEventListener("click", () => jump("how-to-read"));
    inner.append(b);
    return;
  }
  const who = S.mode === "join" ? [S.profile.name, S.profile.affiliation].filter(Boolean).join(", ") || S.profile.email : "Anonymous";
  inner.append(el("p", "sum-lead", "Taking part as " + who + (roleLabel(S.profile.role) ? " · " + roleLabel(S.profile.role) : "") + (guideName() ? " · Guide: " + guideName() : "")));
  const done = MOD.sections.filter(s => S.sections[s.id] === "done").length;
  const badges = el("div", "sum-badges");
  MOD.sections.forEach((s, i) => {
    const st = S.sections[s.id];
    const b = el("div", "sum-badge " + (st || "open"));
    b.append(st === "done" ? iconSpan("check", "sb-ic") : st === "skipped" ? iconSpan("skip", "sb-ic") : el("span", "sb-ic", i === 0 ? "i" : String(i)));
    b.append(el("span", "sb-t", s.title), el("span", "sb-s", st === "done" ? "Completed" : st === "skipped" ? "Skipped" : "Not yet"));
    badges.append(b);
  });
  inner.append(el("p", "sum-score", done + " of " + MOD.sections.length + " sections completed"), badges);

  const list = el("div", "sum-list");
  for (const s of MOD.sections) {
    const items = Object.entries(S.answers).filter(([, v]) => v.section === s.id);
    const ratings = s.ratings ? (S.ratings || []).filter(x => x.mine != null) : [];
    const box = el("details", "sum-sec");
    if (items.length || ratings.length) box.open = true;
    const st = S.sections[s.id];
    const summ = el("summary");
    summ.append(el("span", "ss-t", s.title), el("span", "ss-s " + (st || "open"), st === "done" ? "✓ Completed" : st === "skipped" ? "Skipped" : items.length || ratings.length ? "Answered, not saved yet" : "No answers"));
    box.append(summ);
    if (!items.length && !ratings.length) box.append(el("p", "ss-none", "No answers in this section."));
    const dl = el("dl");
    for (const [, v] of items) dl.append(el("dt", null, v.q), el("dd", null, answerText(v.a)));
    if (items.length) box.append(dl);
    if (ratings.length) {
      const t = el("table", "ss-rt");
      const tr = el("tr");
      ["Statement", "Participants", "You"].forEach(x => tr.append(el("th", null, x)));
      t.append(tr);
      for (const r of ratings) { const row = el("tr"); row.append(el("td", null, r.label + ": " + r.statement), el("td", null, r.participants.toFixed(1)), el("td", null, String(r.mine))); t.append(row); }
      box.append(el("p", "ss-sub", "Your WPS ratings"), t);
    }
    list.append(box);
  }
  inner.append(list);

  const acts = el("div", "join-actions");
  const fin = el("button", "j-btn", S.finished ? "Send my latest answers" : "Submit and finish"); fin.type = "button";
  const dl = el("button", "j-btn ghost", "Download a copy"); dl.type = "button";
  const pr = el("button", "j-btn ghost", "Print or save as PDF"); pr.type = "button";
  acts.append(fin, dl, pr);
  const msg = el("p", "sum-msg");
  msg.setAttribute("role", "status");
  inner.append(acts, msg);
  fin.addEventListener("click", async () => {
    for (const s of MOD.sections) if (!S.sections[s.id]) S.sections[s.id] = hasAnswers(s) ? "done" : "skipped";
    S.finished = true; save();
    fin.disabled = true; msg.textContent = "Sending…";
    const r = await send("final");
    renderSummary(); renderPanel(); updateToggle();
    const m = sumSec.querySelector(".sum-msg");
    if (!m) return;
    if (r === "sent") m.textContent = "Thank you! Your answers have been sent to the W.E.A.V.E team." + " Use Download a copy to keep your own.";
    else m.textContent = "Your answers are saved on this device, but they could not be sent right now. Use Download a copy to keep them.";
  });
  dl.addEventListener("click", downloadCopy);
  pr.addEventListener("click", () => { document.body.classList.add("print-summary"); setTimeout(() => { print(); document.body.classList.remove("print-summary"); }, 50); });
}

const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
function downloadCopy() {
  const rec = record();
  let h = '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>My W.E.A.V.E learning record</title><style>body{font:16px/1.55 system-ui,sans-serif;color:#23140f;max-width:760px;margin:32px auto;padding:0 16px}h1{color:#682218}h2{color:#682218;font-size:19px;border-bottom:1px solid #e3d5c2;padding-bottom:4px;margin-top:28px}dt{font-weight:700;margin-top:10px}dd{margin:2px 0 0}.st{font-size:14px;color:#6b5a52}table{border-collapse:collapse;width:100%;font-size:14px}td,th{border:1px solid #e3d5c2;padding:6px;text-align:left}</style></head><body>';
  h += "<h1>My W.E.A.V.E learning record</h1>";
  h += "<p>" + esc(rec.mode === "join" ? [rec.name, rec.affiliation].filter(Boolean).join(", ") : "Anonymous") + (rec.roleLabel ? " · " + esc(rec.roleLabel) : "") + (guideName() ? " · Guide: " + esc(guideName()) : "") + "<br>Saved " + esc(new Date().toLocaleString()) + "</p>";
  for (const s of rec.sections) {
    h += "<h2>" + esc(s.title) + ' <span class="st">' + (s.status === "done" ? "✓ Completed" : s.status === "skipped" ? "Skipped" : "Not answered") + "</span></h2><dl>";
    for (const a of rec.answers.filter(x => x.section === s.id)) h += "<dt>" + esc(a.question) + "</dt><dd>" + esc(a.answer) + "</dd>";
    h += "</dl>";
    const sec = MOD.sections.find(x => x.id === s.id);
    const rt = sec && sec.ratings ? rec.ratings.filter(x => x.mine != null) : [];
    if (rt.length) { h += "<table><tr><th>Statement</th><th>Participants</th><th>You</th></tr>" + rt.map(r => "<tr><td>" + esc(r.label + ": " + r.statement) + "</td><td>" + r.participants.toFixed(1) + "</td><td>" + esc(r.mine) + "</td></tr>").join("") + "</table>"; }
  }
  h += "</body></html>";
  const a = el("a");
  a.href = URL.createObjectURL(new Blob([h], { type: "text/html" }));
  a.download = "weave-learning-record.html";
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

/* ---------- Wiring ---------- */
document.addEventListener("weave:guide", e => {
  if (e.detail && e.detail !== S.guide) { S.guide = e.detail; save(); }
  if (panel) { fillSection(current || (MOD && MOD.sections[0].id)); renderSummary(); }
});
document.addEventListener("weave:ratings", e => {
  S.ratings = e.detail;
  const rs = MOD && MOD.sections.find(s => s.ratings);
  if (rs && S.sections[rs.id] !== "done" && e.detail.some(r => r.mine != null)) S.sections[rs.id] = "done";
  save();
  renderPanel(); updateToggle();
  if (joined()) send("ratings");
  renderSummary();
  if (current && MOD && MOD.sections.find(s => s.id === current && s.ratings)) fillSection(current);
});
document.addEventListener("weave:rendered", async () => {
  await modReady;
  if (!MOD) return;
  document.body.classList.add("has-module");
  collectStoryQuestions();
  const main = document.getElementById("story");
  sumSec = el("section", "band my-summary");
  sumSec.id = "my-summary";
  main.append(sumSec);
  buildPanel();
  renderPanel();
  renderSummary();
  setPanelVisible();
  openPanel(joined() && WIDE.matches);
  trackChapter();
  WIDE.addEventListener("change", () => openPanel(joined() && WIDE.matches));
});
})();
