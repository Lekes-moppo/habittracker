/* =========================================================
   Termine & Aufgaben: Daten, Zeilen zum Abhaken, Fenster
   Termin  = { id, title, color, date, to (letzter Tag, nur ganztägig), start, end ('' = ganztägig),
               rep:''|'day'|'week'|'week2'|'month'|'year', until, ex:[ausgelassene Tage],
               done:{ Tag: 1 }, goalId, notes, createdAt }
             Liegt end vor start, geht der Termin über Mitternacht.
   Aufgabe = { id, title, color, date ('' = TD-Liste), time, dur (Minuten), due (fällig bis),
               pct 0–100, closed:''|'moved'|'drop', doneAt, restOf, share, goalId, notes, createdAt }
             closed: teilweise geschafft und abgeschlossen – der Rest ist eine neue
             Aufgabe (restOf = id der alten) bzw. wurde fallen gelassen.
   Etappen mit Termin aus „Ziele“ (Klausuren) erscheinen automatisch mit.
   ========================================================= */
const evById = id => db.events.find(e => e.id === id);
const taskById = id => db.tasks.find(t => t.id === id);
const t2m = s => { if (!s) return null; const [h, m] = s.split(':').map(Number); return h * 60 + (m || 0); };
const m2t = n => { n = ((n % 1440) + 1440) % 1440; return `${pad(Math.floor(n / 60))}:${pad(n % 60)}`; };
const evDur = e => { if (!e.start) return 0; if (!e.end) return 60; const d = t2m(e.end) - t2m(e.start); return d > 0 ? d : d + 1440; };
const REPS = [['', 'Nie'], ['day', 'Täglich'], ['week', 'Wöchentlich'], ['week2', 'Alle 2 Wochen'], ['month', 'Monatlich'], ['year', 'Jährlich']];
const fmtDur = m => !m ? '' : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`;
const taskDone = t => t.pct >= 100;
const taskOpen = t => !taskDone(t) && !t.closed;
const restOfTask = t => db.tasks.find(x => x.restOf === t.id);

/* ---------- Was steht an einem Tag an? ---------- */
function occursOn(e, k){
  if (!e.rep) return k >= e.date && k <= (e.to || e.date);
  if (k < e.date || (e.until && k > e.until) || (e.ex || []).includes(k)) return false;
  const n = daysBetween(e.date, k);
  if (e.rep === 'day') return true;
  if (e.rep === 'week') return n % 7 === 0;
  if (e.rep === 'week2') return n % 14 === 0;
  const sameDay = Math.min(+e.date.slice(8), monthDays(k.slice(0, 7))) === +k.slice(8);     // 31. → letzter Tag im Monat
  return sameDay && (e.rep === 'month' || e.date.slice(5, 7) === k.slice(5, 7));
}
function evItem(e, k){
  const d = e.rep ? k : e.date, span = !e.rep && !!e.to && e.to > e.date;
  return { type:'ev', id:e.id, goalId:e.goalId, d, title:e.title, color:e.color, start:e.start || '', end:e.end || '', dur:evDur(e), done:!!(e.done && e.done[d]), rep:!!e.rep, span, date:e.date, to:e.to || e.date };
}
function taskItem(t){
  return { type:'task', id:t.id, goalId:t.goalId, d:t.date || t.due || '', title:t.title, color:t.color, start:t.date ? t.time || '' : '', dur:t.dur || 0, done:taskDone(t), pct:t.pct || 0, closed:t.closed || '', due:t.due || '', dueOnly:!t.date, t };
}
function dayItems(k){
  return cached('i' + k, () => {
    const out = [];
    for (const e of db.events) if (occursOn(e, k)) out.push(evItem(e, k));
    for (const g of db.goals) if (g.kind === 'steps') for (const s of g.steps || []) if (s.due === k) out.push({ type:'step', id:s.id, g:g.id, d:k, title:s.t, color:goalColor(g), start:'', done:!!s.done, sub:g.title, emoji:g.emoji });
    for (const t of db.tasks) if (t.date === k || (!t.date && t.due === k && taskOpen(t))) out.push(taskItem(t));
    // ganztägig → nach Uhrzeit → Aufgaben ohne Uhrzeit
    const rank = i => i.start ? 1 : i.type === 'task' ? 2 : 0;
    return out.sort((a, b) => rank(a) - rank(b) || (b.span - a.span) || (a.start < b.start ? -1 : a.start > b.start ? 1 : 0));
  });
}
// Offene Aufgaben von früher (oder überfällig und nie eingeplant)
const overdueTasks = () => { const tk = todayKey(); return db.tasks.filter(t => taskOpen(t) && (t.date ? t.date < tk : t.due && t.due < tk)).sort((a, b) => (a.date || a.due) < (b.date || b.due) ? -1 : 1); };

/* ---------- Ändern mit „Rückgängig“ ---------- */
function planCommit(fn, msg){
  const snap = JSON.stringify({ events:db.events, tasks:db.tasks, goals:db.goals });
  fn(); save(); clearCache();
  const stamp = db.savedAt;
  if (msg) toast(msg, () => {
    if (db.savedAt !== stamp) return toast('Inzwischen wurde schon etwas anderes geändert');
    Object.assign(db, JSON.parse(snap)); save(); planPaint(); toast('Rückgängig gemacht');
  });
}
// Nur das Nötige neu zeichnen
function planPaint(){
  clearCache();
  if (modalOpen === 'day') return dmRefresh(dayOpen);
  if (modalOpen) { needRender = true; return; }
  const card = ui.view === 'today' && $('#agCard');
  if (card) { card.outerHTML = agendaCard(ui.day); refreshGoals(); } else render();
}
// Fenster fertig: zurück zum Tagesfenster, falls man von dort kam
let planBack = null;
function planFrom(){ if (modalOpen === 'day') planBack = dayOpen; else if (modalOpen === 'goalView') planBack = 'g:' + gvId; else if (!modalOpen) planBack = null; }
function planFinish(){
  needRender = true;
  if (planBack) { const k = planBack; planBack = null; k.startsWith('g:') ? goalBack(k.slice(2)) : openDayModal(k); } else closeModal();
}

/* ---------- Serien: „nur dieser“ oder „dieser und alle folgenden“ ---------- */
const askScope = verb => choose(`Serie ${verb}`, 'Dieser Termin wiederholt sich. Was möchtest du ändern?', [['one', 'Nur diesen'], ['all', 'Diesen und alle folgenden']]);
const keepKeys = (o, f) => Object.fromEntries(Object.entries(o || {}).filter(([k]) => f(k)));
// Serie ab Tag d abtrennen; liefert den Termin, der ab d gilt
function splitSeries(e, d){
  if (d <= e.date) return e;
  const n = { ...JSON.parse(JSON.stringify(e)), id:uid(), date:d, ex:(e.ex || []).filter(k => k >= d), done:keepKeys(e.done, k => k >= d) };
  e.until = addDaysKey(d, -1); e.ex = (e.ex || []).filter(k => k < d); e.done = keepKeys(e.done, k => k < d);
  db.events.push(n);
  return n;
}
function shiftKeys(e, delta){
  if (!delta) return;
  e.ex = (e.ex || []).map(k => addDaysKey(k, delta));
  e.done = Object.fromEntries(Object.entries(e.done || {}).map(([k, v]) => [addDaysKey(k, delta), v]));
}
// Einen Termin ändern. fields.date = neuer Tag dieses Termins (d = bisheriger Tag)
function changeEvent(e, d, fields, scope){
  if (!e.rep) { shiftKeys(e, daysBetween(e.date, fields.date || e.date)); Object.assign(e, fields); return; }
  if (scope === 'one') {
    const was = e.done && e.done[d], date = fields.date || d;
    e.ex = [...(e.ex || []), d]; if (was) delete e.done[d];
    db.events.push({ ...JSON.parse(JSON.stringify(e)), id:uid(), ...fields, date, rep:'', until:'', ex:[], done: was ? { [date]:1 } : {}, createdAt:Date.now() });
    return;
  }
  const n = splitSeries(e, d), delta = daysBetween(d, fields.date || d);
  shiftKeys(n, delta);
  Object.assign(n, fields, { date:addDaysKey(d, delta) });
  if (n.until && !('until' in fields)) n.until = addDaysKey(n.until, delta);
  if (n.until && n.until < n.date) n.until = n.date;
}
function deleteEvent(e, d, scope){
  if (e.rep && scope === 'one') { e.ex = [...(e.ex || []), d]; return; }
  if (e.rep && d > e.date) { e.until = addDaysKey(d, -1); return; }
  db.events = db.events.filter(x => x !== e);
}

/* ---------- Fortschritt einer Aufgabe ---------- */
// Setzt den Stand. true = es ist ein Rest übrig, nach dem gefragt werden soll
function setPct(t, p){
  p = clamp(Math.round(p), 0, 100);
  const rest = restOfTask(t), fresh = rest && taskOpen(rest) && !rest.pct;
  t.pct = p; t.doneAt = p >= 100 ? todayKey() : '';
  if ((p >= 100 || p === 0) && fresh) db.tasks = db.tasks.filter(x => x !== rest);       // Rest hat sich erledigt
  if (p >= 100 || p === 0) t.closed = '';
  else if (t.closed && fresh) { rest.share = restShare(t); if (t.dur) rest.dur = restDur(t); t.doneAt = todayKey(); }
  else if (t.closed === 'moved' && rest) t.doneAt = todayKey();                           // am Rest wird schon gearbeitet
  else t.closed = '';
  return p > 0 && p < 100 && !t.closed;
}
const restShare = t => Math.max(1, Math.round((t.share || 100) * (100 - t.pct) / 100));
const restDur = t => Math.max(15, Math.round(t.dur * (100 - t.pct) / 100 / 5) * 5);
function makeRest(t, date, time){
  t.closed = 'moved'; t.doneAt = todayKey();
  db.tasks.push({ id:uid(), title:t.title, color:t.color, date:date || '', time:date ? time || '' : '', dur:t.dur ? restDur(t) : 0, due:t.due || '', pct:0, closed:'', doneAt:'', restOf:t.id, share:restShare(t), goalId:t.goalId || '', notes:t.notes || '', createdAt:Date.now() });
}

/* ---------- Zeile zum Abhaken (Heute, Tagesfenster, Kalender, TD) ---------- */
const CHECK_SVG = '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
const itAttrs = i => `data-t="${i.type}" data-id="${i.id}" data-d="${i.d}"${i.g ? ` data-g="${i.g}"` : ''}`;
function itemMeta(i){
  const m = [];
  if (i.type === 'ev') {
    m.push(i.start ? `${i.start}${i.end ? ' – ' + i.end : ''}` : i.span ? `${shortDate(i.date)} – ${shortDate(i.to)}` : 'Ganztägig');
    if (i.rep) m.push('↻');
  } else if (i.type === 'step') m.push(`${esc(i.emoji || '🎯')} ${esc(i.sub)}`);
  else {
    if (i.start) m.push(i.start); if (i.dur) m.push(fmtDur(i.dur));
    if (i.closed === 'moved') { const r = restOfTask(i.t); m.push(!r ? 'Rest eingeplant' : r.date ? `Rest am ${shortDate(r.date)}` : 'Rest auf der TD-Liste'); }
    else if (i.closed) m.push('Rest gelassen');
    else if (i.t.restOf) m.push(`Rest (${i.t.share} %)`);
    if (i.due && !i.done && !i.closed) m.push(`<span class="${i.due <= todayKey() ? 'late' : ''}">fällig ${relDays(i.due)}</span>`);
  }
  const g = i.goalId && goalById(i.goalId); if (g) m.push(`${esc(g.emoji || '🎯')} ${esc(g.title)}`);
  return m.join(' · ');
}
function itemRow(i, { plan = false, date = false, drag = false } = {}){
  const part = i.type === 'task' && !i.done && i.pct > 0, a = itAttrs(i), extra = date && i.t && i.t.date ? shortDate(i.t.date) : '';
  const meta = [extra, itemMeta(i)].filter(Boolean).join(' · ');
  return `<div class="ag-row ${i.type} ${i.done ? 'done' : ''} ${part ? 'part' : ''} ${i.closed ? 'closed' : ''}" style="--c:${i.color};--p:${i.pct || 0}%" ${a} data-action="pl-open" tabindex="0" role="button" ${drag ? 'data-drag' : ''}>
    <button class="check" data-action="pl-check" ${a} aria-pressed="${i.done}" aria-label="${esc(i.title)} abhaken">${CHECK_SVG}</button>
    <div class="ag-t"><b>${esc(i.title)}</b>${meta ? `<small>${meta}</small>` : ''}</div>
    ${i.type === 'task' && !i.done ? `<button class="ag-p" data-action="pl-prog" data-id="${i.id}" aria-label="Fortschritt eintragen">${i.pct} %</button>` : ''}
    ${plan && !i.done && !i.closed ? `<button class="icon-btn sm" data-action="pl-plan" data-id="${i.id}" aria-label="Einplanen" title="Einplanen">📅</button>` : ''}
  </div>`;
}

/* ---------- Karte auf „Heute“ ---------- */
function agendaCard(k){
  const list = dayItems(k), late = k === todayKey() ? overdueTasks() : [], n = list.filter(i => i.done || i.closed).length;
  return `<section class="card agenda" id="agCard">
    <div class="card-h"><div><h2>Termine & Aufgaben</h2><div class="sub">${list.length ? `${n} von ${list.length} erledigt` : 'Nichts eingeplant'}</div></div>
      <span class="grow"></span><button class="icon-btn" data-action="pl-new" data-d="${k}" aria-label="Termin oder Aufgabe anlegen">＋</button></div>
    ${list.length ? `<div class="ag-list">${list.map(i => itemRow(i)).join('')}</div>` : ''}
    ${late.length ? `<div class="slot-h">⏳ Liegen geblieben</div><div class="ag-list">${late.slice(0, 5).map(t => itemRow(taskItem(t), { plan:true, date:true })).join('')}</div>
      ${late.length > 5 ? `<button class="link" data-action="go" data-v="calendar">Alle ${late.length} ansehen →</button>` : ''}` : ''}
  </section>`;
}

/* ---------- Abhaken ---------- */
actions['pl-check'] = el => {
  const { t:type, id, d, g } = el.dataset, at = centerOf(el);
  if (type === 'step') { actions['gs-toggle']({ dataset:{ id:g, s:id } }); planPaint(); return; }
  if (type === 'ev') {
    const e = evById(id); if (!e) return;
    const on = !(e.done && e.done[d]); e.done = e.done || {};
    if (on) e.done[d] = 1; else delete e.done[d];
    save(); planPaint(); if (on) { haptic(); burst(...at, e.color); }
    return;
  }
  const t = taskById(id); if (!t) return;
  if (t.closed) return openProg(t);
  if (taskDone(t)) { setPct(t, 0); save(); planPaint(); return; }
  const tg = t.goalId && goalById(t.goalId);
  planCommit(() => setPct(t, 100), `✓ ${t.title}${tg ? ` · zählt für ${tg.emoji || '🎯'} ${tg.title}` : ''}`);
  planPaint(); haptic(); burst(...at, t.color);
};

/* ---------- Fortschritt-Fenster ---------- */
actions['pl-prog'] = el => { const t = taskById(el.dataset.id); if (t) openProg(t); };
function openProg(t){
  planFrom();
  openModal('prog', `<form data-form="pl-prog" data-id="${t.id}" style="--c:${t.color}"><header><div><h2>Wie weit bist du?</h2><small>${esc(t.title)}</small></div><button type="button" class="icon-btn" data-action="close" aria-label="Schließen">✕</button></header>
    <div class="mbody"><div class="pg-big"><output>${t.pct || 0}</output><span>%</span></div>
      <input type="range" name="p" min="0" max="100" step="5" value="${t.pct || 0}" style="--p:${t.pct || 0}%" aria-label="Fortschritt in Prozent">
      <div class="qty-chips">${[0, 25, 50, 75, 100].map(n => `<button type="button" class="chip-btn" data-action="pg-set" data-n="${n}">${n} %</button>`).join('')}</div></div>
    <footer><span class="grow"></span><button class="btn primary">Speichern</button></footer></form>`, 'small');
}
function pgShow(v){ const r = $('#modalRoot [name=p]'); r.value = v; r.style.setProperty('--p', v + '%'); $('#modalRoot output').textContent = v; }
actions['pg-set'] = el => { pgShow(el.dataset.n); haptic(6); };
document.addEventListener('input', e => { if (e.target.name === 'p' && e.target.type === 'range') pgShow(e.target.value); });
forms['pl-prog'] = f => {
  const t = taskById(f.dataset.id), p = +f.elements.p.value; if (!t) return closeModal();
  const was = taskDone(t), askRest = setPct(t, p);
  save(); clearCache(); needRender = true;
  if (askRest) return openRest(t);
  planFinish();
  if (p >= 100 && !was) { haptic(); celebrate(); toast(`🎉 ${t.title} geschafft!`); } else toast('Gespeichert ✓');
};

/* ---------- „Rest neu einplanen?“ und „Wann?“ ---------- */
function nextMonday(){ const tk = todayKey(); let k = addDaysKey(tk, 7 - wdIdx(today())); return daysBetween(tk, k) < 3 ? addDaysKey(k, 7) : k; }
function planChoices(t, rest){
  const tk = todayKey(), b = (d, e, l, s) => `<button type="button" class="pick" data-action="pl-put" data-id="${t.id}" data-r="${rest ? 1 : ''}" data-d="${d}"><span>${e}</span><b>${l}</b><small>${s}</small></button>`;
  const tm = addDaysKey(tk, 1), n2 = addDaysKey(tk, 2), nm = nextMonday(), td = rest || t.date;
  return `<div class="picks">${rest ? '' : b(tk, '☀️', 'Heute', shortDate(tk))}${b(tm, '🌅', 'Morgen', shortDate(tm))}${rest || !td ? b(n2, '🌤️', 'Übermorgen', shortDate(n2)) : ''}${b(nm, '📆', nm > addDaysKey(tk, 7) ? 'Montag drauf' : 'Nächsten Montag', shortDate(nm))}${td ? b('', '📥', 'TD-Liste', 'ohne Datum') : ''}</div>
    <div class="field"><span>Oder an einem anderen Tag</span><div class="put-row"><input type="date" name="d" value="${rest ? '' : t.date || ''}" aria-label="Tag"><input type="time" name="h" value="${rest ? '' : t.time || ''}" aria-label="Uhrzeit, optional"><button class="btn">Einplanen</button></div></div>`;
}
function openRest(t){
  openModal('rest', `<form data-form="pl-put" data-id="${t.id}" data-r="1"><header><div><h2>Rest neu einplanen?</h2><small>${t.pct} % von „${esc(t.title)}“ geschafft 💪${t.dur ? ` · Rest etwa ${fmtDur(restDur(t))}` : ''}</small></div><button type="button" class="icon-btn" data-action="pl-keep" aria-label="Schließen">✕</button></header>
    <div class="mbody">${planChoices(t, true)}
      <button type="button" class="pick wide" data-action="pl-drop" data-id="${t.id}"><span>✋</span><b>Nein, nicht einplanen</b><small>bleibt mit ${t.pct} % stehen</small></button></div>
    <footer><button type="button" class="link" data-action="pl-keep">Aufgabe offen lassen, ich mache gleich weiter</button></footer></form>`, 'sheet');
}
actions['pl-plan'] = el => {
  const t = taskById(el.dataset.id); if (!t) return;
  planFrom();
  openModal('put', `<form data-form="pl-put" data-id="${t.id}"><header><div><h2>Wann?</h2><small>${esc(t.title)}</small></div><button type="button" class="icon-btn" data-action="close" aria-label="Schließen">✕</button></header>
    <div class="mbody">${planChoices(t, false)}</div><footer></footer></form>`, 'sheet');
};
function putTask(id, rest, date, time){
  const t = taskById(id); if (!t) return closeModal();
  const where = date ? `${relDays(date) === 'heute' ? 'heute' : shortDate(date)}${time ? ', ' + time : ''}` : 'TD-Liste';
  planCommit(() => {
    if (rest) makeRest(t, date, time);
    else { t.date = date; t.time = date ? time || '' : ''; }
  }, `${rest ? 'Rest' : 'Eingeplant'}: ${where}`);
  planFinish();
}
actions['pl-put'] = el => putTask(el.dataset.id, !!el.dataset.r, el.dataset.d, '');
forms['pl-put'] = f => { const d = f.elements.d.value; if (!d) { toast('Bitte einen Tag wählen'); return f.elements.d.focus(); } putTask(f.dataset.id, !!f.dataset.r, d, f.elements.h.value); };
actions['pl-drop'] = el => { const t = taskById(el.dataset.id); planCommit(() => { t.closed = 'drop'; t.doneAt = todayKey(); }, `${t.pct} % geschafft – passt so`); planFinish(); };
actions['pl-keep'] = () => planFinish();

/* ---------- Termin / Aufgabe anlegen und bearbeiten ---------- */
let pe = null;
actions['pl-new'] = el => openItemNew({ type:el.dataset.k || 'ev', date:el.dataset.d || '', start:el.dataset.h || '' });
function openItemNew({ type, date, start, allday = false, goalId = '' }){
  planFrom();
  const now = Math.min(1380, Math.ceil((today().getHours() * 60 + today().getMinutes()) / 60) * 60), st = start || (date === todayKey() ? m2t(now) : '10:00');
  pe = { isNew:true, type, goalId, title:'', color: type === 'ev' ? '#7cc4ff' : '#9d8cff', notes:'', date: date || todayKey(), allday, start:st, end:m2t(t2m(st) + 60), to:'', rep:'', until:'', sched:!!date, time:start || '', dur:0, due:'' };
  openEditItem();
}
actions['pl-open'] = el => {
  const { t:type, id, d, g } = el.dataset;
  if (type === 'step') return actions['goal-open']({ dataset:{ id:g } });
  const x = type === 'ev' ? evById(id) : taskById(id); if (!x) return;
  planFrom();
  const goalId = x.goalId || '';
  pe = type === 'ev' ? { goalId, type, id, d, title:x.title, color:x.color, notes:x.notes || '', date: x.rep ? d : x.date, allday:!x.start, start:x.start || '10:00', end:x.end || (x.start ? m2t(t2m(x.start) + 60) : '11:00'), to: x.to || '', rep:x.rep || '', until:x.until || '' }
    : { goalId, type, id, title:x.title, color:x.color, notes:x.notes || '', date:x.date || todayKey(), sched:!!x.date, time:x.time || '', dur:x.dur || 0, due:x.due || '' };
  openEditItem();
};
function openEditItem(){
  openModal('item', `<form data-form="pl-item" autocomplete="off">${itemFormHTML()}</form>`, 'sheet');
  if (pe.isNew) setTimeout(() => $('#modalRoot [name=title]')?.focus(), 80);
}
function peRead(){
  const f = $('#modalRoot form[data-form=pl-item]'); if (!f || !pe) return;
  for (const k of ['title', 'notes', 'date', 'start', 'end', 'to', 'until', 'time', 'due', 'goalId']) if (f.elements[k]) pe[k] = f.elements[k].value;
  if (f.elements.dur) pe.dur = +f.elements.dur.value || 0;
}
const peDraw = () => { const f = $('#modalRoot form[data-form=pl-item]'); if (f) f.innerHTML = itemFormHTML(); };
const peSeg = (name, cur, opts) => `<div class="seg">${opts.map(([v, l]) => `<button type="button" class="${cur === v ? 'on' : ''}" data-action="pe-set" data-k="${name}" data-v="${v}">${l}</button>`).join('')}</div>`;
function itemFormHTML(){
  const p = pe, ev = p.type === 'ev', t = !ev && !p.isNew ? taskById(p.id) : null;
  const durs = [...new Set([0, 15, 30, 45, 60, 90, 120, 180, 240, p.dur || 0])].sort((a, b) => a - b);
  return `<header><div><h2>${p.isNew ? 'Neuer Eintrag' : ev ? 'Termin' : 'Aufgabe'}</h2></div><button type="button" class="icon-btn" data-action="close" aria-label="Schließen">✕</button></header>
  <div class="mbody">
    ${p.isNew ? peSeg('type', p.type, [['ev', '📅 Termin'], ['task', '☑️ Aufgabe']]) : ''}
    <input class="pe-title" name="title" value="${esc(p.title)}" placeholder="${ev ? 'z. B. Vorlesung, Zahnarzt …' : 'z. B. Zusammenfassung schreiben'}" maxlength="80" aria-label="Titel">
    <div class="colors">${COLORS.map(c => `<button type="button" class="${c === p.color ? 'on' : ''}" style="--c:${c}" data-action="pe-set" data-k="color" data-v="${c}" aria-label="Farbe"></button>`).join('')}</div>
    ${p.isNew ? '' : peDoneBtn(p)}
    ${t && !taskDone(t) ? `<button type="button" class="pe-prog" data-action="pl-prog" data-id="${t.id}" style="--c:${t.color};--p:${t.pct || 0}%"><i></i><b>${t.pct || 0} % geschafft</b><span>Fortschritt eintragen</span></button>` : ''}
    ${ev ? `<label class="switch"><input type="checkbox" data-action="pe-allday" ${p.allday ? 'checked' : ''}><i></i>Ganztägig</label>
      ${p.allday ? `<div class="two"><label class="field"><span>Tag</span><input type="date" name="date" value="${p.date}"></label>
          ${p.rep ? '' : `<label class="field"><span>Bis <em>optional</em></span><input type="date" name="to" value="${p.to}"></label>`}</div>`
        : `<label class="field"><span>Tag</span><input type="date" name="date" value="${p.date}"></label>
          <div class="two"><label class="field"><span>Von</span><input type="time" name="start" value="${p.start}"></label><label class="field"><span>Bis</span><input type="time" name="end" value="${p.end}"></label></div>`}
      <div class="field"><span>Wiederholen</span>${peSeg('rep', p.rep, REPS)}</div>
      ${p.rep ? `<label class="field"><span>Letzter Termin spätestens am <em>optional, z. B. Semesterende</em></span><input type="date" name="until" value="${p.until}"></label>` : ''}`
    : `<div class="field"><span>Wann?</span>${peSeg('sched', p.sched ? '1' : '', [['', '📥 TD-Liste'], ['1', '📅 An einem Tag']])}</div>
      ${p.sched ? `<div class="two"><label class="field"><span>Tag</span><input type="date" name="date" value="${p.date}"></label><label class="field"><span>Uhrzeit <em>optional</em></span><input type="time" name="time" value="${p.time}"></label></div>` : ''}
      <div class="two"><label class="field"><span>Dauer</span><select name="dur">${durs.map(m => `<option value="${m}" ${m === (p.dur || 0) ? 'selected' : ''}>${m ? fmtDur(m) : 'offen'}</option>`).join('')}</select></label>
        <label class="field"><span>Fällig bis <em>optional</em></span><input type="date" name="due" value="${p.due}"></label></div>`}
    ${db.goals.length ? `<label class="field"><span>Zählt für Ziel <em>optional</em></span><select name="goalId"><option value="">Kein Ziel</option>${db.goals.map(g => `<option value="${g.id}" ${g.id === p.goalId ? 'selected' : ''}>${esc((g.emoji || '🎯') + ' ' + g.title)}</option>`).join('')}</select></label>` : ''}
    <label class="field"><span>Notiz <em>optional</em></span><textarea name="notes" rows="2" maxlength="1000">${esc(p.notes)}</textarea></label>
  </div>
  <footer>${p.isNew ? '' : `<button type="button" class="btn ghost danger-text" data-action="pe-del">Löschen</button>`}<span class="grow"></span>
    <button type="button" class="btn" data-action="close">Abbrechen</button><button class="btn primary">${p.isNew ? 'Anlegen' : 'Speichern'}</button></footer>`;
}
// Abhaken direkt im Fenster (praktisch in der engen Wochenansicht am Handy)
function peDoneBtn(p){
  const x = p.type === 'ev' ? evById(p.id) : taskById(p.id); if (!x || x.closed) return '';
  const on = p.type === 'ev' ? !!(x.done && x.done[p.d]) : taskDone(x);
  return `<button type="button" class="pe-done ${on ? 'on' : ''}" data-action="pe-done" style="--c:${x.color}"><span class="check">${CHECK_SVG}</span>${on ? 'Erledigt' : 'Als erledigt abhaken'}</button>`;
}
actions['pe-done'] = el => {
  const p = pe, x = p.type === 'ev' ? evById(p.id) : taskById(p.id); if (!x) return closeModal();
  const at = centerOf(el);
  let on;
  if (p.type === 'ev') { x.done = x.done || {}; on = !x.done[p.d]; if (on) x.done[p.d] = 1; else delete x.done[p.d]; save(); }
  else { on = !taskDone(x); setPct(x, on ? 100 : 0); save(); }
  clearCache(); planFinish();
  if (on) { haptic(); burst(...at, x.color); toast(`✓ ${x.title}`); }
};
actions['pe-set'] = el => {
  peRead(); const { k, v } = el.dataset;
  pe[k] = k === 'sched' ? !!v : v;
  if (k === 'type') pe.color = v === 'ev' ? '#7cc4ff' : '#9d8cff';
  if (k === 'type' && v === 'task') pe.sched = true;
  peDraw();
};
actions['pe-allday'] = el => { peRead(); pe.allday = el.checked; peDraw(); };
// Beginn verschoben → Ende wandert mit
document.addEventListener('change', e => {
  if (e.target.name !== 'start' || !pe || !e.target.closest('form[data-form=pl-item]') || !e.target.value) return;
  const f = e.target.form, dur = evDur({ start:pe.start, end:pe.end });
  f.elements.end.value = m2t(t2m(e.target.value) + dur); peRead();
});
forms['pl-item'] = async () => {
  peRead();
  const p = pe, title = p.title.trim();
  if (!title) { toast('Wie heißt der Eintrag?'); return $('#modalRoot [name=title]')?.focus(); }
  if ((p.type === 'ev' || p.sched) && !p.date) return toast('Bitte einen Tag wählen');
  if (p.type === 'task') {
    const F = { goalId:p.goalId || '', title, color:p.color, notes:p.notes.trim(), date:p.sched ? p.date : '', time:p.sched ? p.time : '', dur:p.dur, due:p.due };
    planCommit(() => {
      if (p.isNew) db.tasks.push({ id:uid(), pct:0, closed:'', doneAt:'', createdAt:Date.now(), ...F });
      else { const t = taskById(p.id); if (t) Object.assign(t, F); }
    }, p.isNew ? (F.date ? `Aufgabe am ${shortDate(F.date)}` : '📥 Auf der TD-Liste') : 'Gespeichert ✓');
    return planFinish();
  }
  if (!p.allday && (!p.start || !p.end)) return toast('Bitte Beginn und Ende angeben');
  if (!p.allday && p.start === p.end) return toast('Beginn und Ende sind gleich');
  const to = p.allday && !p.rep && p.to && p.to !== p.date ? p.to : '';
  if (to && to < p.date) return toast('Das Ende liegt vor dem Beginn');
  if (p.rep && p.until && p.until < p.date) return toast('Der letzte Termin liegt vor dem ersten');
  const F = { goalId:p.goalId || '', title, color:p.color, notes:p.notes.trim(), date:p.date, to, start:p.allday ? '' : p.start, end:p.allday ? '' : p.end, rep:p.rep, until:p.rep ? p.until : '' };
  if (p.isNew) planCommit(() => db.events.push({ id:uid(), ex:[], done:{}, createdAt:Date.now(), ...F }), `📅 ${shortDate(F.date)}${F.start ? ', ' + F.start : ''}`);
  else {
    const e = evById(p.id); if (!e) return closeModal();
    const scope = e.rep ? await askScope('ändern') : 'all'; if (!scope) return;
    planCommit(() => changeEvent(e, p.d, F, scope), 'Gespeichert ✓');
  }
  planFinish();
};
actions['pe-del'] = async () => {
  const p = pe;
  if (p.type === 'task') planCommit(() => { db.tasks = db.tasks.filter(t => t.id !== p.id); }, 'Aufgabe gelöscht');
  else {
    const e = evById(p.id); if (!e) return closeModal();
    const scope = e.rep ? await askScope('löschen') : 'all'; if (!scope) return;
    planCommit(() => deleteEvent(e, p.d, scope), 'Termin gelöscht');
  }
  planFinish();
};

/* ---------- TD-Liste ---------- */
const tdTasks = () => db.tasks.filter(t => !t.date && taskOpen(t)).sort((a, b) => (a.due || '9') < (b.due || '9') ? -1 : (a.due || '9') > (b.due || '9') ? 1 : (b.createdAt || 0) - (a.createdAt || 0));
const tdAddForm = () => `<form class="td-add" data-form="td-add" autocomplete="off"><input id="tdInput" name="t" placeholder="Was steht an?" maxlength="80" aria-label="Neue Aufgabe" enterkeyhint="done"><button class="btn primary" aria-label="Hinzufügen">＋</button></form>`;
forms['td-add'] = f => {
  const title = f.elements.t.value.trim(); if (!title) return f.elements.t.focus();
  f.elements.t.value = '';
  mutate(() => db.tasks.push({ id:uid(), title, color:'#9d8cff', date:'', time:'', dur:0, due:'', pct:0, closed:'', doneAt:'', notes:'', createdAt:Date.now() }));
  $('#tdInput')?.focus();
};
// Inhalt der TD-Box im Kalender: Liegengebliebenes, ohne Datum, Erledigtes (eingeklappt)
function tdBoxHTML(){
  const late = overdueTasks(), lateIds = new Set(late.map(t => t.id)), td = tdTasks().filter(t => !lateIds.has(t.id));
  const done = db.tasks.filter(t => !taskOpen(t)).sort((a, b) => (a.doneAt || '') < (b.doneAt || '') ? 1 : -1);
  const rows = (l, o) => `<div class="ag-list">${l.map(t => itemRow(taskItem(t), o)).join('')}</div>`;
  return `<section class="card cp-td" id="tdBox"><div class="card-h"><div><h2>TD</h2><div class="sub">Aufgaben ohne Datum</div></div></div>
    ${tdAddForm()}
    ${late.length ? `<div class="slot-h">⏳ Liegen geblieben</div>${rows(late, { plan:true, date:true, drag:true })}${td.length ? '<div class="slot-h">📥 Ohne Datum</div>' : ''}` : ''}
    ${td.length ? rows(td, { plan:true, drag:true }) : late.length ? '' : '<p class="hint">Alles frei 🍃 Schreib auf, was dir einfällt, und plane es später ein.</p>'}
    ${done.length ? `<details class="td-fold" data-fold="done" ${ui.fold && ui.fold.done ? 'open' : ''}><summary><b>Erledigt</b><span>${done.length}</span></summary>${rows(done.slice(0, 60), { date:true })}</details>` : ''}</section>`;
}
document.addEventListener('toggle', e => { const id = e.target.dataset && e.target.dataset.fold; if (id) (ui.fold = ui.fold || {})[id] = e.target.open; }, true);
