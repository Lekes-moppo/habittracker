/* =========================================================
   Ziele
   Goal = { id, title, emoji, kind, year, createdAt, … }
   kind:
   - 'habit'  aus einer Gewohnheit: measure 'count' (wie oft) oder
              'amount' (Mengen zusammenzählen), period 'week'|'month'|'year'
   - 'manual' selbst zählen mit +1, period wie oben
              (Jahr: g.current, Woche/Monat: g.counts[periodenschlüssel])
   - 'value'  einen Wert erreichen (Pace, Gewicht …): fmt 'num'|'time',
              start, target, entries:[{d, v}], optional due (Datum)
   - 'steps'  Etappen abhaken (Klausuren …): steps:[{id, t, due, done}],
              optional due
   - 'pct'    selbst einschätzen (Handstand lernen): start, entries:[{id, d, v, note}],
              der neueste Stand zählt, optional due
   Alle: linkHabit (Gewohnheit, die unter „Dafür getan“ mitzählt), siehe js/goallog.js
   Wochen-/Monatsziele laufen ab g.from immer weiter (mit Serie).
   Jahres-, Wert- und Etappenziele gehören zu g.year.
   ========================================================= */
const goalById = id => (db.goals || []).find(g => g.id === id);
const periodOf = g => (g.kind === 'habit' || g.kind === 'manual') ? (g.period || 'year') : 'year';
const isPeriodic = g => periodOf(g) !== 'year';
const yearGoals = y => (db.goals || []).filter(g => !isPeriodic(g) && +g.year === +y);
const PERIOD_TXT = { week:['pro Woche', 'diese Woche', 'Wochen'], month:['pro Monat', 'diesen Monat', 'Monate'], year:['im Jahr', 'dieses Jahr', 'Jahre'] };
const GOAL_KINDS = [['habit', '🌱', 'Aus Gewohnheit', 'füllt sich beim Abhaken'], ['manual', '✋', 'Selbst zählen', '+1, wenn du weiter bist'],
  ['value', '⏱', 'Wert erreichen', 'z. B. Pace, Gewicht'], ['steps', '✅', 'Etappen', 'z. B. Klausuren bestehen'], ['pct', '📈', 'Selbst einschätzen', 'Stand in %, z. B. Handstand lernen']];
const goalColor = g => { const h = g.kind === 'habit' ? habitById(g.habitId) : null; return h ? h.color : g.kind === 'value' ? '#7cc4ff' : g.kind === 'steps' ? '#73e0bf' : g.kind === 'pct' ? '#c79bff' : '#ffd27a'; };

/* ---------- Zeiträume ---------- */
function periodRange(g, k = todayKey()){
  const p = periodOf(g);
  if (p === 'week') { const a = dKey(monday(parseD(k))); return { a, b:addDaysKey(a, 6), key:wKey(parseD(k)) }; }
  if (p === 'month') { const mk = k.slice(0, 7); return { a:mk + '-01', b:`${mk}-${pad(monthDays(mk))}`, key:mk }; }
  return { a:`${g.year}-01-01`, b:`${g.year}-12-31`, key:String(g.year) };
}
const prevPeriodDay = (g, a) => addDaysKey(a, -1);   // irgendein Tag der Vorperiode

// Wie viel ist im Zeitraum a…b zusammengekommen?
function goalValueIn(g, a, b, key){
  if (g.kind === 'manual') return periodOf(g) === 'year' ? (+g.current || 0) : (+(g.counts || {})[key] || 0);
  const h = habitById(g.habitId); if (!h) return 0;
  if (g.measure === 'amount') {
    let s = 0;
    for (const k in db.log) if (k >= a && k <= b && db.log[k][h.id] != null) s += +db.log[k][h.id] || 0;
    return s;
  }
  return doneCount(h, a, b);
}
function goalValue(g, k){ const r = periodRange(g, k); return goalValueIn(g, r.a, r.b, r.key); }

// Wie viele Wochen/Monate in Folge geschafft (die laufende zählt, sobald sie geschafft ist)
function periodStreak(g){
  if (!isPeriodic(g)) return 0;
  const from = g.from || '2000-01-01', t = +g.target || 1;
  let r = periodRange(g), n = 0;
  if (goalValueIn(g, r.a, r.b, r.key) >= t) n++;
  for (let i = 0; i < 260; i++) {
    r = periodRange(g, prevPeriodDay(g, r.a));
    if (r.b < from) break;
    if (goalValueIn(g, r.a, r.b, r.key) >= t) n++; else break;
  }
  return n;
}

/* ---------- Werte (Pace, Gewicht …) ---------- */
const parseGoalVal = (s, fmt) => fmt === 'time' ? parseTime(s) : parseNum(s);
const fmtGoalVal = (v, fmt) => fmt === 'time' ? fmtTime(v) : fmtNum(v);
function valueInfo(g){
  const es = [...(g.entries || [])].sort((x, y) => x.d < y.d ? -1 : x.d > y.d ? 1 : 0), down = +g.target < +g.start;
  const cur = es.length ? es[es.length - 1].v : +g.start;
  const best = es.reduce((b, e) => down ? Math.min(b, e.v) : Math.max(b, e.v), +g.start);
  const span = Math.abs(+g.start - +g.target) || 1;
  const p = clamp(down ? (+g.start - best) / span : (best - +g.start) / span);
  return { es, down, cur, best, p, reached: down ? best <= +g.target : best >= +g.target };
}
function relDays(k){
  const n = daysBetween(todayKey(), k);
  return n === 0 ? 'heute' : n === 1 ? 'morgen' : n === -1 ? 'gestern' : n > 1 ? `in ${n} Tagen` : `vor ${-n} Tagen`;
}

/* ---------- Status für Karten ---------- */
function goalStatus(g){
  const tk = todayKey();
  if (g.kind === 'value') {
    const i = valueInfo(g), f = x => fmtGoalVal(x, g.fmt) + (g.unit ? ' ' + g.unit : '');
    const due = g.due && !i.reached ? ` · noch ${Math.max(0, daysBetween(tk, g.due))} Tage` : '';
    return { v:i.best, t:+g.target, p:i.p, exp:null, left:`${fmtGoalVal(i.best, g.fmt)} → ${fmtGoalVal(+g.target, g.fmt)}${g.unit ? ' ' + esc(g.unit) : ''}`,
      txt: i.reached ? '🏆 Geschafft!' : `noch ${f(Math.abs(i.best - +g.target))} ${i.down ? 'runter' : 'rauf'}${due}`, cls: i.reached ? 'win' : '', reached:i.reached };
  }
  if (g.kind === 'steps') {
    const st = g.steps || [], done = st.filter(s => s.done).length, open = st.filter(s => !s.done).sort((x, y) => (x.due || '9') < (y.due || '9') ? -1 : 1);
    const nx = open[0], reached = st.length > 0 && !open.length, late = nx && nx.due && nx.due < tk;
    return { v:done, t:st.length, p: st.length ? done / st.length : 0, exp:null, left:`${done} / ${st.length}`, reached,
      txt: reached ? '🏆 Alles geschafft!' : nx ? `Als Nächstes: ${esc(nx.t)}${nx.due ? ' · ' + relDays(nx.due) : ''}` : 'Noch keine Etappen', cls: reached ? 'win' : late ? 'behind' : '' };
  }
  if (g.kind === 'pct') {
    const v = pctNow(g), l = pctSorted(g), last = l[l.length - 1], reached = v >= 100;
    return { v, t:100, p:v / 100, exp:null, left:`${v} %`, reached, cls: reached ? 'win' : g.due && g.due < tk ? 'behind' : '',
      txt: reached ? '🏆 Geschafft!' : (last ? `zuletzt eingeschätzt ${relDays(last.d)}` : 'Schätz ein, wo du gerade stehst') + (g.due ? ` · Ziel ${relDays(g.due)}` : '') };
  }
  const v = goalValue(g), t = +g.target || 1, p = Math.min(1, v / t), unit = g.unit ? ' ' + esc(g.unit) : '';
  const left = `${fmtNum(v)} / ${fmtNum(t)}${unit}`;
  if (isPeriodic(g)) {
    const r = periodRange(g), len = daysBetween(r.a, r.b) + 1, el = daysBetween(r.a, tk), daysLeft = len - el;
    if (g.from && g.from > tk) return { v:0, t, p:0, exp:null, left, txt:`startet ${relDays(g.from)}`, cls:'', reached:false };
    const exp = el / len;
    if (v >= t) return { v, t, p, exp, left, txt:`🏆 Geschafft – ${PERIOD_TXT[periodOf(g)][1]}!`, cls:'win', reached:true };
    const rem = t - v, per = Math.ceil(rem / Math.max(1, daysLeft));
    const txt = daysLeft <= 1 ? `noch ${fmtNum(rem)} – heute ist der letzte Tag` : `noch ${fmtNum(rem)} · ≈ ${fmtNum(per)} pro Tag`;
    return { v, t, p, exp, left, txt, cls: v >= t * exp - .5 ? 'ok' : 'behind', reached:false };
  }
  const y = +g.year, a = `${y}-01-01`, frac = tk < a ? 0 : tk > `${y}-12-31` ? 1 : dayOfYear(tk) / daysInYear(y);
  const exp = t * frac;
  let txt, cls;
  if (v >= t) { txt = '🏆 Geschafft!'; cls = 'win'; }
  else if (tk < a) { txt = `startet am 1. Januar`; cls = ''; }
  else if (v >= exp * 1.1 && v - exp >= 1) { txt = `🚀 ${fmtNum(Math.floor(v - exp))} voraus`; cls = 'ok'; }
  else if (v >= exp - .5) { txt = '✓ auf Kurs'; cls = 'ok'; }
  else { txt = `noch ${fmtNum(Math.ceil(exp - v))} bis zum Plan`; cls = 'behind'; }
  return { v, t, p, exp: Math.min(1, frac), left, txt, cls, reached: v >= t };
}

// Welche Ziele zeigt „Heute“? Laufende Wochen-/Monatsziele + Ziele dieses und des Profil-Jahres
function currentGoals(){
  const ys = [today().getFullYear(), +db.profile.year || 2027];
  const order = g => isPeriodic(g) ? (periodOf(g) === 'week' ? 0 : 1) : 2;
  return (db.goals || []).filter(g => isPeriodic(g) || ys.includes(+g.year)).sort((a, b) => order(a) - order(b));
}
// Gewohnheit füttert ein Wochen-/Monatsziel? (für die Kachel auf „Heute“)
const habitGoal = h => (db.goals || []).find(g => g.kind === 'habit' && g.habitId === h.id && isPeriodic(g));

function goalRow(g){
  const s = goalStatus(g);
  return `<div class="goal ${s.cls}" style="--c:${goalColor(g)}">
    <button class="goal-main" data-action="goal-open" data-id="${g.id}">
      <span class="goal-emo">${esc(g.emoji || '🎯')}</span>
      <span class="goal-body"><span class="goal-top"><b>${esc(g.title)}</b><span>${s.left}</span></span>
        <span class="goal-bar"><i style="width:${s.p * 100}%"></i>${s.exp > 0 && s.exp < 1 && !s.reached ? `<em style="left:${s.exp * 100}%"></em>` : ''}</span>
        <small>${s.txt}</small></span></button>
    ${g.kind === 'manual' && !s.reached ? `<button class="goal-plus" data-action="goal-plus" data-id="${g.id}" aria-label="plus eins">+1</button>` : ''}
  </div>`;
}
// Kompakte Karte für „Heute“
function goalsCard(){
  const list = currentGoals().slice(0, 5), more = currentGoals().length - list.length;
  return `<section class="card goals" id="goalsCard">
    <div class="card-h"><div><h2>Ziele</h2><div class="sub">${list.length ? 'Der Strich zeigt, wo du heute sein müsstest' : 'Was willst du 2027 schaffen?'}</div></div>
      <span class="grow"></span>${list.length ? `<button class="link" data-action="go" data-v="goals">Alle${more > 0 ? ` (+${more})` : ''} →</button>` : ''}</div>
    ${list.length ? list.map(goalRow).join('') : `<button class="goal-empty" data-action="go" data-v="goals">🎯 <span>Setz dir Ziele wie <b>300 Liegestütze pro Woche</b>, <b>5 km in 25 Minuten</b> oder <b>alle Klausuren bestehen</b>.</span></button>`}
  </section>`;
}
function refreshGoals(){
  const card = $('#goalsCard'); if (card) card.outerHTML = goalsCard();
  if (ui.view === 'goals' && !modalOpen) render(); else if (ui.view === 'goals') needRender = true;
}
actions['goal-plus'] = (el, e) => {
  const g = goalById(el.dataset.id); if (!g) return;
  haptic(); burst(...centerOf(el), '#ffd27a', 12);
  goalCommit(() => manualLog(g, todayKey(), 1), goalStatus(g).v + 1 >= +g.target ? `🏆 Ziel erreicht: ${g.title}!` : `+1 · ${g.title}`);
  if (goalStatus(g).reached) celebrate();
};

// Vorher/nachher vergleichen, um erreichte Ziele zu feiern (nach dem Abhaken)
function goalsReached(){ const o = {}; for (const g of db.goals || []) if (g.kind === 'habit') o[g.id] = goalStatus(g).reached; return o; }
function celebrateGoals(before){
  clearCache();
  for (const g of db.goals || []) if (g.kind === 'habit' && !before[g.id] && goalStatus(g).reached) {
    setTimeout(() => { celebrate(); toast(`🎯 Ziel geschafft: ${g.title}!`); }, 500);
    break;
  }
}

/* ---------- Ziel anlegen / bearbeiten ---------- */
let gd = null;
const GOAL_IDEAS = [
  { kind:'habit', emoji:'💪', title:'300 Liegestütze pro Woche', period:'week', measure:'amount', target:300, unit:'Liegestütze' },
  { kind:'value', emoji:'🏃', title:'5 km Pace unter 5:00', fmt:'time', unit:'min/km', start:'5:45', target:'4:59' },
  { kind:'steps', emoji:'🎓', title:'Alle Klausuren bestehen', stepsText:'' },
  { kind:'pct', emoji:'🤸', title:'Handstand lernen' },
  { kind:'manual', emoji:'📚', title:'24 Bücher lesen', period:'year', target:24, unit:'Bücher' },
];
function newGoalDraft(o = {}){
  const h = o.kind === 'habit' || !o.kind ? (o.measure === 'amount' ? activeHabits().find(isQtyHabit) : null) || activeHabits()[0] : null;
  return { id:null, title:'', emoji:'🎯', year: +db.profile.year || 2027, kind:'habit', habitId: h ? h.id : '', measure:'count', period:'week', target:100, unit:'',
    current:0, fmt:'num', start:'', target2:'', due:'', stepsText:'', from: todayKey(), ...o, step:o.kind ? 2 : 1,
    ...(o.kind === 'value' ? { target2:o.target, target:0 } : {}) };
}
actions['goal-new'] = el => {
  const idea = el.dataset.idea != null ? GOAL_IDEAS[+el.dataset.idea] : null;
  gd = newGoalDraft(idea ? { ...idea } : {});
  if (gd.kind === 'habit' && gd.measure === 'amount') { const h = habitById(gd.habitId); if (!h || !isQtyHabit(h)) gd.measure = 'count'; }
  openGoalForm();
};
actions['goal-edit'] = el => {
  const g = goalById(el.dataset.id); if (!g) return;
  gd = { ...g, period:periodOf(g), step:2, target2: g.kind === 'value' ? fmtGoalVal(+g.target, g.fmt) : '', start: g.kind === 'value' ? fmtGoalVal(+g.start, g.fmt) : g.kind === 'pct' ? String(g.start || 0) : '', stepsText:'', due:g.due || '', from:g.from || todayKey() };
  openGoalForm();
};
function openGoalForm(){ openModal('goal', `<form data-form="goal" autocomplete="off">${goalFormHTML()}</form>`, 'sheet'); if (gd.step === 2 && !gd.title) setTimeout(() => $('#modalRoot [name=title]')?.focus(), 80); }
function gdRead(){
  const f = $('#modalRoot form[data-form=goal]'); if (!f || !gd) return;
  const E = f.elements;
  for (const k of ['title', 'unit', 'habitId', 'start', 'target2', 'due', 'stepsText', 'from', 'linkHabit']) if (E[k]) gd[k] = E[k].value;
  for (const k of ['target', 'current']) if (E[k]) gd[k] = parseNum(E[k].value);
}
const seg2 = (name, cur, opts, act) => `<div class="seg">${opts.map(([v, l]) => `<button type="button" class="${cur === v ? 'on' : ''}" data-action="${act}" data-k="${name}" data-v="${v}">${l}</button>`).join('')}</div>`;
function goalFormHTML(){
  const g = gd;
  const head = `<header><div><h2>${g.id ? 'Ziel bearbeiten' : 'Neues Ziel'}</h2>${g.step === 2 ? `<small>${GOAL_KINDS.find(k => k[0] === g.kind)[1]} ${GOAL_KINDS.find(k => k[0] === g.kind)[2]}</small>` : ''}</div><button type="button" class="icon-btn" data-action="close">✕</button></header>`;
  if (g.step === 1) return `${head}<div class="mbody"><div class="field"><span>Was für ein Ziel?</span>
    <div class="kind-pick">${GOAL_KINDS.map(([k, e, l, d]) => `<button type="button" data-action="gd-kind" data-v="${k}"><span class="kp-e">${e}</span><b>${l}</b><small>${d}</small></button>`).join('')}</div></div>
    <div class="field"><span>Oder nimm eine Idee</span><div class="chips left">${GOAL_IDEAS.map((x, i) => `<button type="button" class="chip-btn" data-action="goal-new" data-idea="${i}">${x.emoji} ${esc(x.title)}</button>`).join('')}</div></div></div>`;

  const hs = activeHabits(), h = habitById(g.habitId), canAmt = h && isQtyHabit(h);
  if (g.kind === 'habit' && g.measure === 'amount' && !canAmt) g.measure = 'count';
  const ph = { habit: g.measure === 'amount' ? '300 Liegestütze pro Woche' : '3× Training pro Woche', manual:'24 Bücher lesen', value:'5 km Pace unter 5:00', steps:'Alle Klausuren bestehen', pct:'Handstand lernen' }[g.kind];
  const unitPh = g.kind === 'habit' ? (g.measure === 'amount' ? (h && h.unit) || 'Einheit' : 'mal') : g.kind === 'value' ? (g.fmt === 'time' ? 'z. B. min/km' : 'z. B. kg') : 'z. B. Bücher';
  if (!g.unit && g.kind === 'habit' && g.measure === 'amount' && h && h.unit) g.unit = h.unit;
  let body = '';
  if (g.kind === 'habit') body = hs.length ? `<div class="field"><span>Gewohnheit</span>
      <select name="habitId">${hs.map(x => `<option value="${x.id}" ${x.id === g.habitId ? 'selected' : ''}>${esc(x.emoji + ' ' + x.name)}</option>`).join('')}</select>
      ${canAmt ? seg2('measure', g.measure, [['amount', `Menge zusammenzählen (${esc(h.unit || 'Menge')})`], ['count', 'Wie oft gemacht']], 'gd-set')
        : `<p class="hint">Zählt, wie oft du sie machst. Für Mengen wie Liegestütze schalte bei der Gewohnheit „Menge erfassen“ ein.</p>`}</div>`
    : `<p class="hint">Leg zuerst eine Gewohnheit an – oder wähle „Selbst zählen“.</p>`;
  if (g.kind === 'habit' || g.kind === 'manual') body += `
    <div class="field"><span>Zeitraum</span>${seg2('period', g.period, [['week', 'Pro Woche'], ['month', 'Pro Monat'], ['year', `Im Jahr ${g.year}`]], 'gd-set')}</div>
    <div class="field"><span>Ziel ${PERIOD_TXT[g.period][0]}</span>
      <div class="inline">${stepper('target', g.target, 1, 1000000)}<input name="unit" value="${esc(g.unit)}" placeholder="${esc(unitPh)}" style="max-width:190px"></div></div>
    ${g.period !== 'year' ? `<div class="field"><span>Gilt ab</span><input type="date" name="from" value="${g.from}"></div>` : ''}
    ${g.kind === 'manual' && g.id && g.period === 'year' ? `<div class="field"><span>Bisher geschafft</span>${stepper('current', g.current || 0, 0, 1000000)}</div>` : ''}`;
  if (g.kind === 'value') body = `
    <div class="field"><span>Art des Werts</span>${seg2('fmt', g.fmt, [['time', '⏱ Zeit / Pace (5:30)'], ['num', '🔢 Zahl (z. B. 78,5)']], 'gd-set')}</div>
    <div class="field"><span>Einheit</span><input name="unit" value="${esc(g.unit)}" placeholder="${unitPh}" maxlength="20"></div>
    <div class="two"><label class="field"><span>Jetzt</span><input name="start" value="${esc(g.start)}" inputmode="decimal" placeholder="${g.fmt === 'time' ? '5:45' : '82'}"></label>
      <label class="field"><span>Ziel</span><input name="target2" value="${esc(g.target2)}" inputmode="decimal" placeholder="${g.fmt === 'time' ? '4:59' : '78'}"></label></div>
    <div class="field"><span>Bis wann? <em>optional</em></span><input type="date" name="due" value="${g.due}"></div>
    <p class="hint">Neue Werte trägst du in der Ziel-Ansicht ein – der beste zählt.</p>`;
  if (g.kind === 'steps') body = `
    ${g.id ? `<p class="hint">Etappen hinzufügen, abhaken und bearbeiten kannst du direkt in der Ziel-Ansicht.</p>` :
      `<div class="field"><span>Etappen <em>eine pro Zeile, Datum optional</em></span><textarea name="stepsText" rows="5" placeholder="Mathe 12.02.\nStatistik 19.02.\nBWL 03.03.">${esc(g.stepsText)}</textarea></div>`}
    <div class="field"><span>Bis wann? <em>optional</em></span><input type="date" name="due" value="${g.due}"></div>`;
  if (g.kind === 'pct') body = `
    <p class="hint">Für alles, was sich schlecht zählen lässt: Du schätzt immer mal wieder, wie weit du bist, und siehst, wie es wächst.</p>
    <div class="two"><label class="field"><span>Wo stehst du jetzt? (in %)</span><input name="start" value="${esc(g.start || '0')}" inputmode="numeric"></label>
      <label class="field"><span>Bis wann? <em>optional</em></span><input type="date" name="due" value="${g.due}"></label></div>`;
  if (['pct', 'steps', 'value'].includes(g.kind) && hs.length) body += `
    <label class="field"><span>Gewohnheit, die dafür zählt <em>optional, z. B. Lernen oder Üben</em></span><select name="linkHabit"><option value="">Keine</option>${db.habits.filter(x => !x.end || x.id === g.linkHabit).map(x => `<option value="${x.id}" ${x.id === g.linkHabit ? 'selected' : ''}>${esc(x.emoji + ' ' + x.name)}</option>`).join('')}</select></label>`;
  return `${head}<div class="mbody">
    <div class="ed-name" style="--c:${goalColor(g)}">
      <button type="button" class="ed-emo" data-action="gd-pick" aria-label="Symbol wählen">${esc(g.emoji)}</button>
      <input name="title" value="${esc(g.title)}" placeholder="z. B. ${ph}" maxlength="50"></div>
    ${g.pick ? `<div class="emoji-grid">${['🎯', '🏆', '📚', '🏃', '💪', '🎓', '🧘', '✈️', '💰', '🎸', '🌍', '❤️', '⭐', ...EMOJIS].filter((x, i, a) => a.indexOf(x) === i).map(x => `<button type="button" data-action="gd-emoji" data-e="${x}">${x}</button>`).join('')}</div>` : ''}
    ${body}
  </div>
  <footer>${g.id ? `<button type="button" class="btn ghost danger-text" data-action="goal-del">Löschen</button>` : `<button type="button" class="btn ghost" data-action="gd-back">← Andere Art</button>`}<span class="grow"></span>
    <button type="button" class="btn" data-action="close">Abbrechen</button><button class="btn primary">${g.id ? 'Speichern' : 'Ziel setzen'}</button></footer>`;
}
function renderGoalForm(){ const f = $('#modalRoot form[data-form=goal]'); if (f) f.innerHTML = goalFormHTML(); }
actions['gd-kind'] = el => { gd.kind = el.dataset.v; gd.step = 2; if (gd.kind === 'manual') gd.period = 'year'; if (gd.kind === 'value') gd.fmt = 'time'; renderGoalForm(); setTimeout(() => $('#modalRoot [name=title]')?.focus(), 50); };
actions['gd-back'] = () => { gdRead(); gd.step = 1; renderGoalForm(); };
actions['gd-set'] = el => { gdRead(); gd[el.dataset.k] = el.dataset.v; if (el.dataset.k === 'measure' && el.dataset.v === 'count') gd.unit = ''; renderGoalForm(); };
actions['gd-pick'] = () => { gdRead(); gd.pick = !gd.pick; renderGoalForm(); };
actions['gd-emoji'] = el => { gdRead(); gd.emoji = el.dataset.e; gd.pick = false; renderGoalForm(); };
document.addEventListener('change', e => { if (e.target.name === 'habitId' && e.target.closest('form[data-form=goal]')) { gdRead(); gd.unit = ''; renderGoalForm(); } });

// „Mathe 12.02.“ → { t:'Mathe', due:'2027-02-12' }
function parseStepLine(line, year){
  const m = line.match(/^(.*?)[\s,–-]*(\d{1,2})\.(\d{1,2})\.?(\d{2,4})?\s*$/);
  if (!m || !m[1].trim()) return { t:line.trim(), due:'' };
  let y = m[4] ? +m[4] : year; if (y < 100) y += 2000;
  const d = new Date(y, +m[3] - 1, +m[2]);
  return isNaN(d) ? { t:line.trim(), due:'' } : { t:m[1].trim(), due:dKey(d) };
}
forms['goal'] = () => {
  gdRead();
  const g = gd;
  g.title = (g.title || '').trim();
  if (!g.title) { toast('Wie heißt dein Ziel?'); return $('#modalRoot [name=title]')?.focus(); }
  const old = g.id ? goalById(g.id) : null;
  const out = { ...(old || {}), linkHabit:g.linkHabit || '', id:g.id || uid(), title:g.title, emoji:g.emoji, year:+g.year, kind:g.kind, createdAt:g.createdAt || Date.now() };
  if (g.kind === 'habit' || g.kind === 'manual') {
    if (!(g.target > 0)) return toast('Bitte ein Ziel größer als 0 eingeben');
    if (g.kind === 'habit' && !habitById(g.habitId)) return toast('Wähle eine Gewohnheit');
    Object.assign(out, { period:g.period, target:g.target, unit:(g.unit || '').trim() });
    if (g.period !== 'year') out.from = g.from || todayKey();
    if (g.kind === 'habit') Object.assign(out, { habitId:g.habitId, measure:g.measure });
    else Object.assign(out, { current: isFinite(+g.current) ? +g.current : (old && old.current) || 0, counts:(old && old.counts) || {} });
  } else if (g.kind === 'value') {
    const s = parseGoalVal(g.start, g.fmt), t = parseGoalVal(g.target2, g.fmt);
    if (!isFinite(s) || !isFinite(t)) return toast(g.fmt === 'time' ? 'Bitte Zeiten wie 5:30 eingeben' : 'Bitte Zahlen eingeben');
    if (s === t) return toast('Ziel und aktueller Wert sind gleich');
    Object.assign(out, { fmt:g.fmt, unit:(g.unit || '').trim(), start:s, target:t, due:g.due || '', entries:(old && old.entries) || [] });
  } else if (g.kind === 'pct') {
    const s = parseNum(g.start || '0');
    if (!(s >= 0 && s < 100)) return toast('Bitte einen Stand von 0 bis 99 eingeben');
    Object.assign(out, { start:Math.round(s), due:g.due || '', entries:(old && old.entries) || [] });
  } else {
    const steps = old ? old.steps || [] : (g.stepsText || '').split('\n').map(x => x.trim()).filter(Boolean).map(x => ({ id:uid(), ...parseStepLine(x, +g.year), done:'' }));
    Object.assign(out, { steps, due:g.due || '' });
  }
  closeModal();
  mutate(() => {
    db.goals = db.goals || [];
    const i = db.goals.findIndex(x => x.id === out.id);
    if (i >= 0) db.goals[i] = out; else db.goals.push(out);
  }, g.id ? 'Gespeichert ✓' : `🎯 Ziel gesetzt: ${out.title}`);
};
actions['goal-del'] = async () => {
  if (!await ask(`Ziel „${gd.title}“ löschen?`, { ok:'Löschen', danger:true })) return;
  const id = gd.id; closeModal();
  mutate(() => { db.goals = db.goals.filter(x => x.id !== id); }, 'Gelöscht');
};
