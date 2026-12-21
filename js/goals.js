/* =========================================================
   Ziele fürs Jahr (bewusst leicht gehalten)
   Goal = { id, title, emoji, year, kind:'habit'|'manual', habitId,
            measure:'count'|'amount', target, unit, current, createdAt }
   - 'habit' + 'count':  wie oft die Gewohnheit im Jahr geschafft wurde
   - 'habit' + 'amount': Summe der Mengen (z. B. Seiten, km)
   - 'manual':           selbst zählen mit +1 (z. B. Bücher, Konzerte)
   „Auf Kurs“ = so viel, wie bei gleichmäßigem Tempo bis heute nötig wäre.
   ========================================================= */
const goalById = id => (db.goals || []).find(g => g.id === id);
const yearGoals = y => (db.goals || []).filter(g => +g.year === +y);

function goalValue(g){
  if (g.kind !== 'habit') return +g.current || 0;
  const h = habitById(g.habitId); if (!h) return 0;
  const a = `${g.year}-01-01`, b = `${g.year}-12-31`;
  if (g.measure === 'amount') {
    let s = 0;
    for (const k in db.log) if (k >= a && k <= b && db.log[k][h.id] != null) s += +db.log[k][h.id] || 0;
    return s;
  }
  return doneCount(h, a, b);
}
function goalStatus(g){
  const v = goalValue(g), t = +g.target || 1, tk = todayKey(), y = +g.year;
  const a = `${y}-01-01`, frac = tk < a ? 0 : tk > `${y}-12-31` ? 1 : dayOfYear(tk) / daysInYear(y);
  const exp = t * frac, p = Math.min(1, v / t);
  let txt, cls;
  if (v >= t) { txt = '🏆 Geschafft!'; cls = 'win'; }
  else if (tk < a) { txt = `startet am 1. Januar`; cls = ''; }
  else if (v >= exp * 1.1 && v - exp >= 1) { txt = `🚀 ${fmtNum(Math.floor(v - exp))} voraus`; cls = 'ok'; }
  else if (v >= exp - .5) { txt = '✓ auf Kurs'; cls = 'ok'; }
  else { txt = `noch ${fmtNum(Math.ceil(exp - v))} bis zum Plan`; cls = 'behind'; }
  return { v, t, p, exp: Math.min(1, frac), txt, cls };
}

function goalsCard(y = +db.profile.year || 2027){
  const list = yearGoals(y);
  return `<section class="card goals" id="goalsCard">
    <div class="card-h"><div><h2>Ziele ${y}</h2><div class="sub">${list.length ? 'Der Strich zeigt, wo du heute sein müsstest' : 'Was willst du dieses Jahr schaffen?'}</div></div>
      <span class="grow"></span><button class="icon-btn" data-action="goal-new" data-y="${y}" aria-label="Neues Ziel">＋</button></div>
    ${list.length ? list.map(g => {
      const s = goalStatus(g), h = g.kind === 'habit' ? habitById(g.habitId) : null, c = h ? h.color : '#ffd27a';
      return `<div class="goal ${s.cls}" style="--c:${c}">
        <button class="goal-main" data-action="goal-edit" data-id="${g.id}">
          <span class="goal-emo">${esc(g.emoji || '🎯')}</span>
          <span class="goal-body"><span class="goal-top"><b>${esc(g.title)}</b><span>${fmtNum(s.v)} / ${fmtNum(s.t)}${g.unit ? ' ' + esc(g.unit) : ''}</span></span>
            <span class="goal-bar"><i style="width:${s.p * 100}%"></i>${s.exp > 0 && s.exp < 1 ? `<em style="left:${s.exp * 100}%"></em>` : ''}</span>
            <small>${s.txt}</small></span></button>
        ${g.kind === 'manual' && s.v < s.t ? `<button class="goal-plus" data-action="goal-plus" data-id="${g.id}" aria-label="plus eins">+1</button>` : ''}
      </div>`;
    }).join('') : `<button class="goal-empty" data-action="goal-new" data-y="${y}">🎯 <span>Setz dir 3–5 große Ziele, z. B. <b>24 Bücher lesen</b> oder <b>100 Trainings</b>. Sie füllen sich von selbst aus deinen Gewohnheiten.</span></button>`}
  </section>`;
}
actions['goal-plus'] = (el, e) => {
  const g = goalById(el.dataset.id); if (!g) return;
  g.current = (+g.current || 0) + 1; save();
  const s = goalStatus(g);
  const card = $('#goalsCard'); if (card) card.outerHTML = goalsCard(+g.year);
  haptic(); burst(...centerOf(el), '#ffd27a', 12);
  if (s.v >= s.t) { celebrate(); toast(`🏆 Ziel erreicht: ${g.title}!`); }
};

/* ---------- Ziel anlegen / bearbeiten ---------- */
let gd = null;
actions['goal-new'] = el => {
  const h = activeHabits()[0];
  gd = { id:null, title:'', emoji:'🎯', year:+el.dataset.y || +db.profile.year || 2027, kind: h ? 'habit' : 'manual', habitId: h ? h.id : '', measure:'count', target:100, unit:'', current:0, pick:false };
  openModal('goal', `<form data-form="goal" autocomplete="off">${goalFormHTML()}</form>`, 'sheet');
  setTimeout(() => $('#modalRoot [name=title]')?.focus(), 80);
};
actions['goal-edit'] = el => {
  const g = goalById(el.dataset.id); if (!g) return;
  gd = { ...g, pick:false };
  openModal('goal', `<form data-form="goal" autocomplete="off">${goalFormHTML()}</form>`, 'sheet');
};
function gdRead(){
  const f = $('#modalRoot form[data-form=goal]'); if (!f || !gd) return;
  const E = f.elements;
  for (const k of ['title', 'unit', 'habitId']) if (E[k]) gd[k] = E[k].value;
  for (const k of ['target', 'current']) if (E[k]) gd[k] = parseNum(E[k].value);
}
function goalFormHTML(){
  const g = gd, hs = activeHabits(), h = habitById(g.habitId), canAmt = h && curVersion(h).amount;
  if (g.measure === 'amount' && !canAmt) g.measure = 'count';
  const unitPh = g.kind === 'habit' ? (g.measure === 'amount' ? (h && h.unit) || 'Einheit' : 'mal') : 'z. B. Bücher';
  return `<header><h2>${g.id ? 'Ziel bearbeiten' : 'Neues Ziel'} · ${g.year}</h2><button type="button" class="icon-btn" data-action="close">✕</button></header>
  <div class="mbody">
    <div class="ed-name" style="--c:#ffd27a">
      <button type="button" class="ed-emo" data-action="gd-pick" aria-label="Symbol wählen">${esc(g.emoji)}</button>
      <input name="title" value="${esc(g.title)}" placeholder="z. B. 24 Bücher lesen" maxlength="50"></div>
    ${g.pick ? `<div class="emoji-grid">${['🎯', '🏆', '📚', '🏃', '💪', '🧘', '✈️', '💰', '🎸', '🌍', '❤️', '⭐', ...EMOJIS].filter((x, i, a) => a.indexOf(x) === i).map(x => `<button type="button" data-action="gd-emoji" data-e="${x}">${x}</button>`).join('')}</div>` : ''}
    <div class="field"><span>Wie wird gezählt?</span>
      ${seg2('kind', g.kind, [['habit', '🌱 Aus einer Gewohnheit'], ['manual', '✋ Selbst zählen']], 'gd-set')}</div>
    ${g.kind === 'habit' ? (hs.length ? `<div class="field"><span>Gewohnheit</span>
        <select name="habitId">${hs.map(x => `<option value="${x.id}" ${x.id === g.habitId ? 'selected' : ''}>${esc(x.emoji + ' ' + x.name)}</option>`).join('')}</select>
        ${canAmt ? seg2('measure', g.measure, [['count', 'Wie oft geschafft'], ['amount', `Menge zusammenzählen (${esc(h.unit || 'Menge')})`]], 'gd-set') : ''}</div>`
      : `<p class="hint">Leg zuerst eine Gewohnheit an – oder zähl selbst.</p>`) : ''}
    <div class="field"><span>Ziel fürs Jahr</span>
      <div class="inline">${stepper('target', g.target, 1, 1000000)}<input name="unit" value="${esc(g.unit)}" placeholder="${esc(unitPh)}" style="max-width:190px"></div></div>
    ${g.kind === 'manual' && g.id ? `<div class="field"><span>Bisher geschafft</span>${stepper('current', g.current || 0, 0, 1000000)}</div>` : ''}
    <p class="hint">${g.kind === 'habit' ? 'Füllt sich automatisch, wenn du die Gewohnheit abhakst.' : 'Auf „Heute“ tippst du auf +1, wenn du ein Stück weiter bist.'}</p>
  </div>
  <footer>${g.id ? `<button type="button" class="btn ghost danger-text" data-action="goal-del">Löschen</button>` : ''}<span class="grow"></span>
    <button type="button" class="btn" data-action="close">Abbrechen</button><button class="btn primary">${g.id ? 'Speichern' : 'Ziel setzen'}</button></footer>`;
}
const seg2 = (name, cur, opts, act) => `<div class="seg">${opts.map(([v, l]) => `<button type="button" class="${cur === v ? 'on' : ''}" data-action="${act}" data-k="${name}" data-v="${v}">${l}</button>`).join('')}</div>`;
function renderGoalForm(){ const f = $('#modalRoot form[data-form=goal]'); if (f) f.innerHTML = goalFormHTML(); }
actions['gd-set'] = el => { gdRead(); gd[el.dataset.k] = el.dataset.v; renderGoalForm(); };
actions['gd-pick'] = () => { gdRead(); gd.pick = !gd.pick; renderGoalForm(); };
actions['gd-emoji'] = el => { gdRead(); gd.emoji = el.dataset.e; gd.pick = false; renderGoalForm(); };
document.addEventListener('change', e => { if (e.target.name === 'habitId' && e.target.closest('form[data-form=goal]')) { gdRead(); renderGoalForm(); } });
forms['goal'] = () => {
  gdRead();
  const g = gd;
  g.title = (g.title || '').trim();
  if (!g.title) { toast('Wie heißt dein Ziel?'); return $('#modalRoot [name=title]')?.focus(); }
  if (!(g.target > 0)) return toast('Bitte ein Ziel größer als 0 eingeben');
  if (g.kind === 'habit' && !habitById(g.habitId)) return toast('Wähle eine Gewohnheit');
  const out = { id:g.id || uid(), title:g.title, emoji:g.emoji, year:g.year, kind:g.kind, habitId: g.kind === 'habit' ? g.habitId : null,
    measure: g.kind === 'habit' ? g.measure : 'count', target:g.target, unit:(g.unit || '').trim(), current: g.kind === 'manual' ? (+g.current || 0) : 0, createdAt:g.createdAt || Date.now() };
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
