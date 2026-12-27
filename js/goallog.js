/* =========================================================
   Ziele: Einträge und „Dafür getan“
   - Einträge eines Ziels ansehen, ändern, löschen (mit „Rückgängig“):
       habit  → Tageswerte der Gewohnheit (db.log)
       manual → g.hist:[{ id, d, n }] (Summe steckt zusätzlich in current/counts)
       value  → g.entries:[{ id, d, v }]
       pct    → g.entries:[{ id, d, v, note }]  (v = geschätzter Stand 0–100)
   - Dafür getan: erledigte Aufgaben/Termine mit goalId und die
     verknüpfte Gewohnheit (g.linkHabit)
   ========================================================= */

/* ---------- Ändern mit „Rückgängig“ ---------- */
function goalCommit(fn, msg){
  const snap = JSON.stringify({ goals:db.goals, log:db.log, mini:db.mini }), before = goalsReached();
  fn(); save(); clearCache(); needRenderSoon();
  const stamp = db.savedAt;
  if (msg) toast(msg, () => {
    if (db.savedAt !== stamp) return toast('Inzwischen wurde schon etwas anderes geändert');
    Object.assign(db, JSON.parse(snap)); save(); clearCache(); needRenderSoon(); toast('Rückgängig gemacht');
  });
  celebrateGoals(before);
}
function needRenderSoon(){ if (modalOpen === 'goalView') goalViewRefresh(gvId); if (modalOpen) needRender = true; else render(); }
function goalBack(id){ const g = goalById(id); if (!g) return closeModal(); gvId = id; clearCache(); needRender = true; openModal('goalView', goalViewHTML(g), 'sheet'); }
actions['goal-back'] = el => goalBack(el.dataset.id);

/* ---------- Selbst gezählt ---------- */
const manualKey = (g, d) => periodOf(g) === 'year' ? '' : periodRange(g, d).key;
function manualAdd(g, d, n){
  const k = manualKey(g, d);
  if (!k) g.current = Math.max(0, (+g.current || 0) + n);
  else { g.counts = g.counts || {}; g.counts[k] = Math.max(0, (+g.counts[k] || 0) + n); }
}
function manualLog(g, d, n){ manualAdd(g, d, n); g.hist = [...(g.hist || []), { id:uid(), d, n }]; }
// Was im laufenden Zeitraum ohne einzelnen Eintrag gezählt wurde (von früher)
function manualRest(g){
  const k = manualKey(g, todayKey());
  return Math.round((goalValue(g) - (g.hist || []).filter(x => manualKey(g, x.d) === k).reduce((s, x) => s + x.n, 0)) * 100) / 100;
}

/* ---------- Einträge ---------- */
function goalEntries(g){
  const sort = l => l.map((x, i) => ({ ...x, i })).sort((a, b) => a.d < b.d ? 1 : a.d > b.d ? -1 : b.i - a.i);
  if (g.kind === 'habit') {
    const h = habitById(g.habitId), out = []; if (!h) return out;
    for (const k of Object.keys(db.log).sort().reverse()) {
      const v = db.log[k][h.id]; if (!v || (g.from && isPeriodic(g) && k < g.from)) continue;
      if (g.measure === 'amount' || creditOn(h, k) >= .999) out.push({ id:k, d:k, v, amount:g.measure === 'amount' });
    }
    return out;
  }
  const src = g.kind === 'manual' ? g.hist : g.entries;
  (src || []).forEach(x => { x.id = x.id || uid(); });
  return sort((src || []).map(x => ({ ...x, v:g.kind === 'manual' ? x.n : x.v })));
}
const entryTxt = (g, e) => g.kind === 'pct' ? `${e.v} %` : g.kind === 'value' ? fmtGoalVal(e.v, g.fmt) : g.kind === 'habit' && !e.amount ? '✓' : `+${fmtNum(e.v)}`;
let geAll = false;
function entriesHTML(g){
  const all = goalEntries(g), rest = g.kind === 'manual' ? manualRest(g) : 0; if (!all.length && !rest) return '';
  const best = g.kind === 'value' ? valueInfo(g).best : null, list = geAll ? all : all.slice(0, 6);
  return `<div><div class="slot-h">Einträge</div><div class="gv-list">${list.map(e => `<div class="gv-row"><span>${shortDate(e.d)}${e.note ? ` · ${esc(e.note)}` : ''}</span><b class="${e.v === best ? 'best' : ''}">${entryTxt(g, e)}${e.v === best ? ' 🏅' : ''}</b>
      ${g.kind === 'habit' && !e.amount ? '' : `<button class="icon-btn sm" data-action="ge-edit" data-id="${g.id}" data-e="${e.id}" aria-label="Eintrag ändern">✎</button>`}
      <button class="icon-btn sm" data-action="ge-del" data-id="${g.id}" data-e="${e.id}" aria-label="Eintrag löschen">✕</button></div>`).join('')}
    ${rest ? `<div class="gv-row"><span>Früher gezählt</span><b>${fmtNum(rest)}</b><button class="icon-btn sm" data-action="ge-edit" data-id="${g.id}" data-e="rest" aria-label="Ändern">✎</button></div>` : ''}</div>
    ${all.length > 6 ? `<button class="link" data-action="ge-all" data-id="${g.id}">${geAll ? 'Weniger zeigen' : `Alle ${all.length} zeigen`}</button>` : ''}</div>`;
}
actions['ge-all'] = el => { geAll = !geAll; goalViewRefresh(el.dataset.id); };
function removeEntry(g, id){
  if (g.kind === 'habit') setVal(id, g.habitId, 0, false);
  else if (g.kind === 'manual') { const x = (g.hist || []).find(h => h.id === id); if (x) { manualAdd(g, x.d, -x.n); g.hist = g.hist.filter(h => h !== x); } }
  else g.entries = (g.entries || []).filter(x => x.id !== id);
}
actions['ge-del'] = el => {
  const g = goalById(el.dataset.id), e = g && goalEntries(g).find(x => x.id === el.dataset.e); if (!e) return;
  goalCommit(() => removeEntry(g, e.id), `Gelöscht: ${entryTxt(g, e)} am ${shortDate(e.d)}`);
};
actions['ge-edit'] = el => {
  const g = goalById(el.dataset.id), rest = el.dataset.e === 'rest', e = !g ? null : rest ? { id:'rest', v:manualRest(g) } : goalEntries(g).find(x => x.id === el.dataset.e); if (!e) return;
  const lbl = g.kind === 'pct' ? 'Stand in %' : g.unit || (g.kind === 'value' ? 'Wert' : 'Menge');
  openModal('goalEntry', `<form data-form="ge" data-id="${g.id}" data-e="${e.id}" autocomplete="off"><header><div><h2>Eintrag ändern</h2><small>${esc(g.title)}</small></div><button type="button" class="icon-btn" data-action="goal-back" data-id="${g.id}" aria-label="Zurück">✕</button></header>
    <div class="mbody"><div class="two"><label class="field"><span>${esc(lbl)}</span><input name="v" inputmode="decimal" value="${g.kind === 'value' ? fmtGoalVal(e.v, g.fmt) : fmtNum(e.v)}"></label>
      ${rest ? '' : `<label class="field"><span>Tag</span><input type="date" name="d" value="${e.d}" max="${todayKey()}" ${g.kind === 'habit' ? 'disabled' : ''}></label>`}</div>
      ${g.kind === 'pct' ? `<label class="field"><span>Notiz <em>optional</em></span><input name="note" value="${esc(e.note || '')}" maxlength="120"></label>` : ''}</div>
    <footer><span class="grow"></span><button type="button" class="btn" data-action="goal-back" data-id="${g.id}">Abbrechen</button><button class="btn primary">Speichern</button></footer></form>`, 'small');
};
forms['ge'] = f => {
  const g = goalById(f.dataset.id), id = f.dataset.e; if (!g) return closeModal();
  const v = g.kind === 'value' ? parseGoalVal(f.elements.v.value, g.fmt) : parseNum(f.elements.v.value), d = f.elements.d ? f.elements.d.value : '';
  if (!isFinite(v) || v < 0 || (g.kind === 'pct' && v > 100) || (g.kind === 'value' && !v)) return toast(g.kind === 'pct' ? 'Bitte 0 bis 100 eingeben' : 'Bitte eine gültige Zahl eingeben');
  if (f.elements.d && (!d || d > todayKey())) return toast('Bitte einen Tag bis heute wählen');
  const n = Math.round(v * 100) / 100;
  goalCommit(() => {
    if (id === 'rest') return manualAdd(g, todayKey(), n - manualRest(g));
    if (g.kind === 'habit') return setVal(id, g.habitId, n, false);
    if (g.kind === 'manual') { removeEntry(g, id); if (n) manualLog(g, d, n); return; }
    const x = g.entries.find(y => y.id === id); if (x) { x.v = g.kind === 'pct' ? Math.round(v) : v; x.d = d; if (g.kind === 'pct') x.note = f.elements.note.value.trim(); }
  }, 'Geändert ✓');
  goalBack(g.id);
};
// Menge direkt am Ziel eintragen
const canLog = g => g.kind === 'manual' || (g.kind === 'habit' && g.measure === 'amount' && !!habitById(g.habitId));
const logForm = g => !canLog(g) ? '' : `<form class="gv-add" data-form="ge-add" data-id="${g.id}" autocomplete="off"><input name="n" inputmode="decimal" placeholder="Wie viel? z. B. ${g.kind === 'habit' ? 20 : 1}" aria-label="Menge"><input type="date" name="d" value="${todayKey()}" max="${todayKey()}" aria-label="Tag"><button class="btn primary">Eintragen</button></form>`;
forms['ge-add'] = f => {
  const g = goalById(f.dataset.id), n = parseNum(f.elements.n.value), d = f.elements.d.value || todayKey(); if (!g) return;
  if (!isFinite(n) || n <= 0) { toast('Bitte eine Zahl eingeben'); return f.elements.n.focus(); }
  if (d > todayKey()) return toast('Das geht erst an dem Tag 😉');
  const was = goalStatus(g).reached;
  goalCommit(() => { if (g.kind === 'manual') manualLog(g, d, n); else setVal(d, g.habitId, (+logVal(d, g.habitId) || 0) + n, false); }, `+${fmtNum(n)} eingetragen`);
  haptic();
  if (g.kind === 'manual' && !was && goalStatus(g).reached) celebrate();
};

/* ---------- Selbst einschätzen (Handstand & Co.) ---------- */
const pctSorted = g => [...(g.entries || [])].sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0);
const pctNow = g => { const l = pctSorted(g); return l.length ? l[l.length - 1].v : +g.start || 0; };
function pctBody(g, s){
  const v = pctNow(g);
  return `<form class="pct-form" data-form="gp-add" data-id="${g.id}" autocomplete="off"><div class="pg-big"><output>${v}</output><span>%</span></div>
      <input type="range" name="p" min="0" max="100" step="5" value="${v}" style="--p:${v}%" aria-label="Geschätzter Stand in Prozent">
      <div class="gv-add"><input name="note" placeholder="Was klappt schon? (optional)" maxlength="120"><input type="date" name="d" value="${todayKey()}" max="${todayKey()}" aria-label="Tag"><button class="btn primary">Stand eintragen</button></div></form>
    <p class="gv-s ${s.cls}">${s.txt}</p>
    ${valueChart({ ...g, start:+g.start || 0, target:100, fmt:'num', unit:'%' })}`;
}
forms['gp-add'] = f => {
  const g = goalById(f.dataset.id), v = +f.elements.p.value, d = f.elements.d.value || todayKey(); if (!g) return;
  if (d > todayKey()) return toast('Bitte einen Tag bis heute wählen');
  const old = pctNow(g), note = f.elements.note.value.trim();
  goalCommit(() => { g.entries = [...(g.entries || []), { id:uid(), d, v, note }]; }, `Stand: ${v} %${v > old ? ` · +${v - old} 💪` : ''}`);
  if (pctNow(g) >= 100 && old < 100) celebrate(); else haptic();
};

/* ---------- Etappe bearbeiten ---------- */
actions['gs-edit'] = el => {
  const g = goalById(el.dataset.id), x = g && (g.steps || []).find(s => s.id === el.dataset.s); if (!x) return;
  openModal('goalStep', `<form data-form="gs-edit" data-id="${g.id}" data-s="${x.id}" autocomplete="off"><header><div><h2>Etappe bearbeiten</h2><small>${esc(g.title)}</small></div><button type="button" class="icon-btn" data-action="goal-back" data-id="${g.id}" aria-label="Zurück">✕</button></header>
    <div class="mbody"><label class="field"><span>Name</span><input name="t" value="${esc(x.t)}" maxlength="60"></label>
      <div class="two"><label class="field"><span>Termin <em>optional</em></span><input type="date" name="due" value="${x.due || ''}"></label>
      ${x.done ? `<label class="field"><span>Geschafft am</span><input type="date" name="done" value="${x.done}" max="${todayKey()}"></label>` : ''}</div></div>
    <footer><button type="button" class="btn ghost danger-text" data-action="gs-del" data-id="${g.id}" data-s="${x.id}">Löschen</button><span class="grow"></span><button type="button" class="btn" data-action="goal-back" data-id="${g.id}">Abbrechen</button><button class="btn primary">Speichern</button></footer></form>`, 'small');
};
forms['gs-edit'] = f => {
  const g = goalById(f.dataset.id), x = g && (g.steps || []).find(s => s.id === f.dataset.s), t = f.elements.t.value.trim(); if (!x) return closeModal();
  if (!t) { toast('Wie heißt die Etappe?'); return f.elements.t.focus(); }
  goalCommit(() => { x.t = t; x.due = f.elements.due.value; if (x.done && f.elements.done && f.elements.done.value) x.done = f.elements.done.value; }, 'Gespeichert ✓');
  goalBack(g.id);
};
actions['gs-del'] = el => {
  const g = goalById(el.dataset.id), x = g && (g.steps || []).find(s => s.id === el.dataset.s); if (!x) return;
  goalCommit(() => { g.steps = g.steps.filter(s => s.id !== x.id); }, `Etappe „${x.t}“ gelöscht`);
  goalBack(g.id);
};

/* ---------- Dafür getan ---------- */
function goalPractice(g){
  return cached('gp' + g.id, () => {
    const out = [];
    for (const t of db.tasks) if (t.goalId === g.id && t.pct > 0 && t.doneAt) out.push({ d:t.doneAt, title:t.title, min:Math.round((t.dur || 0) * t.pct / 100), color:t.color, pct:t.pct, type:'task', id:t.id });
    for (const e of db.events) if (e.goalId === g.id) for (const d in e.done || {}) out.push({ d, title:e.title, min:evDur(e), color:e.color, type:'ev', id:e.id });
    const h = g.linkHabit && habitById(g.linkHabit);
    const since = g.createdAt ? dKey(new Date(g.createdAt)) : '';                 // Gewohnheit zählt erst, seit es das Ziel gibt
    if (h) for (const k in db.log) if (k >= since && db.log[k][h.id] && creditOn(h, k) > 0) out.push({ d:k, title:`${h.emoji} ${h.name}`, min:+h.timer || 0, color:h.color, type:'hab', id:h.id });
    return out.sort((a, b) => a.d < b.d ? 1 : a.d > b.d ? -1 : 0);
  });
}
function practiceShort(g){
  const l = goalPractice(g); if (!l.length) return '';
  const w = dKey(monday(today())), n = l.filter(x => x.d >= w).length;
  return `💪 ${l.length}× dafür getan${n ? ` · ${n}× diese Woche` : ''}`;
}
let gpAll = false;
actions['gp-all'] = el => { gpAll = !gpAll; goalViewRefresh(el.dataset.id); };
function practiceHTML(g){
  const l = goalPractice(g), add = `<button class="btn sm" data-action="gp-task" data-id="${g.id}">＋ Aufgabe</button>`;
  if (!l.length) return `<div class="gp"><div class="gp-h"><b>Dafür getan</b>${add}</div><p class="hint">Hier siehst du, wie oft du dafür geübt hast. Wähle bei Aufgaben und Terminen „Zählt für Ziel“ – sobald du sie abhakst, zählen sie hier.</p></div>`;
  const mon = dKey(monday(today())), min = l.reduce((s, x) => s + x.min, 0);
  const wks = Array.from({ length:8 }, (_, i) => { const a = addDaysKey(mon, (i - 7) * 7), b = addDaysKey(a, 6); return { n:l.filter(x => x.d >= a && x.d <= b).length, l:'KW' + isoWeek(parseD(a)).w }; }), max = Math.max(1, ...wks.map(w => w.n));
  return `<div class="gp"><div class="gp-h"><b>Dafür getan</b>${add}</div>
    <div class="nums"><div><b>${l.length}×</b><small>insgesamt</small></div><div><b>${wks[7].n}×</b><small>diese Woche</small></div>${min ? `<div><b>${min < 60 ? min + ' min' : fmtNum(Math.round(min / 6) / 10) + ' h'}</b><small>Zeit</small></div>` : ''}</div>
    <div class="gv-bars gp-bars">${wks.map((w, i) => `<div class="gvb ${i === 7 ? 'cur' : ''}"><span>${w.n || ''}</span><div><i style="height:${w.n / max * 100}%"></i></div><small>${w.l}</small></div>`).join('')}</div>
    <div class="gv-list">${l.slice(0, gpAll ? 200 : 5).map(x => `<div class="gv-row" ${x.type === 'hab' ? '' : `data-action="pl-open" data-t="${x.type}" data-id="${x.id}" data-d="${x.d}" role="button" tabindex="0"`}><span><i class="gp-dot" style="--c:${x.color}"></i>${esc(x.title)}${x.pct && x.pct < 100 ? ` (${x.pct} %)` : ''}</span><small>${x.min ? fmtDur(x.min) + ' · ' : ''}${shortDate(x.d)}</small></div>`).join('')}</div>
    ${l.length > 5 ? `<button class="link" data-action="gp-all" data-id="${g.id}">${gpAll ? 'Weniger zeigen' : `Alle ${l.length} zeigen`}</button>` : ''}</div>`;
}
actions['gp-task'] = el => openItemNew({ type:'task', date:'', start:'', goalId:el.dataset.id });
