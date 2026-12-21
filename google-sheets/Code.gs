// W.E.A.V.E storymap: response collector for Google Sheets.
// Paste into Extensions > Apps Script of a new Google Sheet, run setup() once, then
// Deploy > New deployment > Web app (Execute as: Me, Who has access: Anyone).
// Put the web app URL in the storymap's config.js as responsesEndpoint.

const TEAM_NAME = "the W.E.A.V.E team";
const STORY_TITLE = "W.E.A.V.E storymap";

const SHEETS = {
  answers: ["Received", "Participant ID", "Event", "Section", "Question ID", "Question", "Answer", "Kind", "Role", "Affiliation", "Country", "Guide", "Anonymous"],
  participants: ["Participant ID", "First seen", "Last update", "Name", "Email", "Affiliation", "Role", "Country", "Guide", "Anonymous", "Email copy", "Sections completed", "Sections skipped", "Ratings given", "Finished", "Copy emailed"],
  ratings: ["Received", "Participant ID", "Statement", "Participants' average", "Their rating", "Role", "Country"]
};

function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  sheet_(ss, "Answers", SHEETS.answers);
  sheet_(ss, "Participants", SHEETS.participants);
  sheet_(ss, "Ratings", SHEETS.ratings);
  metrics_(ss);
}

function doGet() {
  return json_({ ok: true, service: STORY_TITLE + " responses" });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const d = JSON.parse(e.postData.contents);
    if (!d || !d.participantId || String(d.participantId).length > 80) return json_({ ok: false });
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const now = new Date();
    const anon = d.mode !== "join";
    const ans = sheet_(ss, "Answers", SHEETS.answers);
    const rows = (d.answers || [])
      .filter(a => d.type === "final" || !d.sectionId || a.section === d.sectionId)
      .map(a => [now, d.participantId, d.type, clip_(a.sectionTitle), clip_(a.qid), clip_(a.question), clip_(a.answer, 5000), clip_(a.kind), clip_(d.roleLabel), clip_(d.affiliation), clip_(d.country), clip_(d.guide), anon]);
    if (d.type === "section" && d.sectionId && !rows.length) {
      const sec = (d.sections || []).find(s => s.id === d.sectionId);
      rows.push([now, d.participantId, sec && sec.status === "skipped" ? "skipped" : "section", clip_(d.sectionTitle), "", "", "", "", clip_(d.roleLabel), clip_(d.affiliation), clip_(d.country), clip_(d.guide), anon]);
    }
    upsertAnswers_(ans, rows);

    if (d.type === "ratings" || d.type === "final") {
      const rt = sheet_(ss, "Ratings", SHEETS.ratings);
      const pid = String(d.participantId);
      if (d.type === "ratings") deleteRows_(rt, 2, pid);
      if (d.type === "ratings" || !hasRows_(rt, 2, pid)) {
        const r = (d.ratings || []).filter(x => x.mine != null).map(x => [now, pid, clip_(x.label + ": " + x.statement), Number(x.participants), Number(x.mine), clip_(d.roleLabel), clip_(d.country)]);
        if (r.length) rt.getRange(rt.getLastRow() + 1, 1, r.length, r[0].length).setValues(r);
      }
    }

    const ps = sheet_(ss, "Participants", SHEETS.participants);
    const secs = d.sections || [];
    const done = secs.filter(s => s.status === "done").map(s => s.title);
    const skipped = secs.filter(s => s.status === "skipped").map(s => s.title);
    const rated = (d.ratings || []).filter(x => x.mine != null).length;
    const row = findRow_(ps, 1, String(d.participantId));
    const prev = row ? ps.getRange(row, 1, 1, SHEETS.participants.length).getValues()[0] : null;
    let emailed = prev ? prev[15] : "";
    const values = [String(d.participantId), prev ? prev[1] : now, now, anon ? "" : clip_(d.name), anon ? "" : clip_(d.email), clip_(d.affiliation), clip_(d.roleLabel), clip_(d.country), clip_(d.guide), anon, !!d.emailCopy, done.join(", "), skipped.join(", "), rated, !!d.finished, emailed];
    if (row) ps.getRange(row, 1, 1, values.length).setValues([values]);
    else ps.appendRow(values);
    return json_({ ok: true });
  } catch (err) {
    return json_({ ok: false });
  } finally {
    lock.releaseLock();
  }
}

function metrics_(ss) {
  const m = ss.getSheetByName("Metrics") || ss.insertSheet("Metrics", 0);
  m.clear();
  const rows = [
    ["W.E.A.V.E storymap: response metrics", ""],
    ["", ""],
    ["Participants", '=COUNTA(Participants!A2:A)'],
    ["With name or email", '=COUNTIF(Participants!J2:J,FALSE)'],
    ["Anonymous", '=COUNTIF(Participants!J2:J,TRUE)'],
    ["Finished the story", '=COUNTIF(Participants!O2:O,TRUE)'],
    ["Completion rate", '=IFERROR(B6/B3,0)'],
    ["Answers received", '=COUNTA(Answers!A2:A)'],
    ["People who rated WPS", '=COUNTIF(Participants!N2:N,">0")'],
    ["", ""],
    ["Participants by role", ""],
    ['=IFERROR(QUERY(Participants!G2:G,"select G, count(G) where G <> \'\' group by G order by count(G) desc label count(G) \'\'",0),"No data yet")', ""]
  ];
  m.getRange(1, 1, rows.length, 2).setValues(rows);
  m.getRange("D12").setValue("Participants by guide");
  m.getRange("D13").setValue('=IFERROR(QUERY(Participants!I2:I,"select I, count(I) where I <> \'\' group by I label count(I) \'\'",0),"No data yet")');
  m.getRange("G12").setValue("Average WPS rating by statement");
  m.getRange("G13").setValue('=IFERROR(QUERY(Ratings!C2:E,"select C, avg(E), avg(D), count(E) where C <> \'\' group by C label avg(E) \'Respondents\', avg(D) \'2026 session\', count(E) \'Ratings\'",0),"No data yet")');
  m.getRange("A30").setValue("Poll answers (single and multiple choice)");
  m.getRange("A31").setValue('=IFERROR(QUERY(Answers!D2:H,"select D, E, G, count(G) where H = \'poll\' group by D, E, G order by D, E, count(G) desc label count(G) \'Count\'",0),"No data yet")');
  m.getRange("A1").setFontSize(16).setFontWeight("bold");
  m.getRange("A12:G12").setFontWeight("bold");
  m.getRange("A30").setFontWeight("bold");
  m.getRange("B7").setNumberFormat("0%");
  m.setColumnWidth(1, 260);
}

// Text answers: one row per participant and question, replaced on a later save.
// Poll answers: one row per chosen option (a multiple-choice answer becomes several rows),
// and a later save replaces them all, so Metrics counts each option once per person.
function upsertAnswers_(sh, rows) {
  if (!rows.length) return;
  const polls = rows.filter(r => r[7] === "poll" && r[4]);
  const texts = rows.filter(r => !(r[7] === "poll" && r[4]));
  if (polls.length) {
    const drop = {};
    polls.forEach(r => { drop[r[1] + "|" + r[4]] = true; });
    const n = sh.getLastRow();
    if (n >= 2) {
      const vals = sh.getRange(2, 2, n - 1, 7).getValues();
      for (let k = vals.length - 1; k >= 0; k--) if (vals[k][6] === "poll" && drop[vals[k][0] + "|" + vals[k][3]]) sh.deleteRow(k + 2);
    }
    const out = [];
    polls.forEach(r => String(r[6]).split("; ").filter(Boolean).forEach(opt => { const c = r.slice(); c[6] = opt; out.push(c); }));
    if (out.length) sh.getRange(sh.getLastRow() + 1, 1, out.length, out[0].length).setValues(out);
  }
  if (!texts.length) return;
  const n = sh.getLastRow();
  const keys = {};
  if (n >= 2) sh.getRange(2, 2, n - 1, 4).getValues().forEach((r, k) => { keys[r[0] + "|" + r[3] + "|" + (r[3] ? "" : r[2])] = k + 2; });
  const fresh = [];
  for (const r of texts) {
    const key = r[1] + "|" + r[4] + "|" + (r[4] ? "" : r[3]);
    if (keys[key] > 0) sh.getRange(keys[key], 1, 1, r.length).setValues([r]);
    else { fresh.push(r); keys[key] = -1; }
  }
  if (fresh.length) sh.getRange(sh.getLastRow() + 1, 1, fresh.length, fresh[0].length).setValues(fresh);
}

function sheet_(ss, name, headers) {
  const sh = ss.getSheetByName(name) || ss.insertSheet(name);
  if (sh.getLastRow() === 0) {
    sh.appendRow(headers);
    sh.getRange(1, 1, 1, headers.length).setFontWeight("bold");
    sh.setFrozenRows(1);
  }
  return sh;
}
function findRow_(sh, col, value) {
  const n = sh.getLastRow();
  if (n < 2) return 0;
  const vals = sh.getRange(2, col, n - 1, 1).getValues();
  for (let i = 0; i < vals.length; i++) if (String(vals[i][0]) === value) return i + 2;
  return 0;
}
function hasRows_(sh, col, value) { return findRow_(sh, col, value) > 0; }
function deleteRows_(sh, col, value) {
  const n = sh.getLastRow();
  if (n < 2) return;
  const vals = sh.getRange(2, col, n - 1, 1).getValues();
  for (let i = vals.length - 1; i >= 0; i--) if (String(vals[i][0]) === value) sh.deleteRow(i + 2);
}
function clip_(v, max) {
  const s = v == null ? "" : String(v);
  const t = s.slice(0, max || 500);
  return /^[=+\-@]/.test(t) ? "'" + t : t;
}
function valid_(email) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || "")); }
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
