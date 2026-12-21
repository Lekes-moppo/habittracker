/* =========================================================
   Gewohnheit anlegen / bearbeiten
   Entwurf in `ed`; vor jedem Neuzeichnen werden die Eingabefelder
   in den Entwurf übernommen (edRead), damit nichts verloren geht.
   ========================================================= */
let ed = null;

function edFromHabit(h){
  const v = curVersion(h);
  return { id:h.id, name:h.name, emoji:h.emoji, color:h.color, slot:h.slot || 'any', unit:h.unit || '', mini:h.mini || '', plan:h.plan || '',
    programId:h.programId || '', timerOn:!!h.timer, timer:h.timer || 10, kind: v.kind === 'interval' && v.every === 1 ? 'daily' : v.kind === 'days' && v.days.length === 7 ? 'daily' : v.kind,
    days:[...(v.days || ALL_DAYS)], every:v.every || 2, perWeek:v.perWeek || 3, amountOn:isQtyHabit(h), daily:!!v.amount, amount:v.amount || 10, step:qtyStep(h, v), start:h.start, pick:false };
}
function edNew(tpl){
  const t = tpl || {}, n = db.habits.length;
  return { id:null, name:t.name || '', emoji:t.emoji || '🌱', color:t.color || COLORS[n % COLORS.length], slot:t.slot || 'any', unit:t.unit || '',
    mini:t.mini || '', plan:t.plan || '', programId:'', timerOn:!!t.timer, timer:t.timer || 10, kind: t.kind === 'days' && (t.days || ALL_DAYS).length === 7 ? 'daily' : t.kind || 'daily',
    days:[...(t.days || ALL_DAYS)], every:t.every || 2, perWeek:t.perWeek || 3, amountOn:!!(t.amount || t.count), daily:!!t.amount, amount:t.amount || 10, step:t.step || (t.amount ? 0 : 10), start:todayKey(), pick:false };
}
actions['h-new'] = el => { ed = edNew(el.dataset.tpl != null ? TEMPLATES[+el.dataset.tpl] : null); openEditor(); };
actions['h-edit'] = el => { const h = habitById(el.dataset.id); if (!h) return; ed = edFromHabit(h); openEditor(); };

function openEditor(){ openModal('editor', `<form data-form="editor" autocomplete="off">${editorHTML()}</form>`, 'sheet wide'); if (!ed.id && !ed.name) setTimeout(() => $('#modalRoot [name=name]')?.focus(), 80); }
function renderEditor(){ const f = $('#modalRoot form[data-form=editor]'); if (f) f.innerHTML = editorHTML(); }
function edRead(){
  const f = $('#modalRoot form[data-form=editor]'); if (!f || !ed) return;
  const E = f.elements;
  for (const k of ['name', 'unit', 'mini', 'plan', 'programId', 'start']) if (E[k]) ed[k] = E[k].value;
  for (const k of ['every', 'perWeek', 'amount', 'timer', 'step']) if (E[k]) ed[k] = parseNum(E[k].value);
}
const seg = (name, cur, opts) => `<div class="seg">${opts.map(([v, l]) => `<button type="button" class="${cur === v ? 'on' : ''}" data-action="ed-set" data-k="${name}" data-v="${v}">${l}</button>`).join('')}</div>`;

function editorHTML(){
  const e = ed, progs = db.programs || [];
  const rhythm = e.kind === 'days' ? `<div class="wd-pick">${WDS.map((d, i) => `<button type="button" class="${e.days.includes(i) ? 'on' : ''}" data-action="ed-day" data-i="${i}">${d}</button>`).join('')}</div>`
    : e.kind === 'weekly' ? `<div class="inline">${stepper('perWeek', e.perWeek, 1, 7)}<span>mal pro Woche, an beliebigen Tagen</span></div>`
    : e.kind === 'interval' ? `<div class="inline"><span>Alle</span>${stepper('every', e.every, 2, 30)}<span>Tage</span></div>` : '';
  return `<header><h2>${e.id ? 'Gewohnheit bearbeiten' : 'Neue Gewohnheit'}</h2><button type="button" class="icon-btn" data-action="close">✕</button></header>
  <div class="mbody">
    <div class="ed-name" style="--c:${e.color}">
      <button type="button" class="ed-emo" data-action="ed-pick" aria-label="Symbol wählen">${esc(e.emoji)}</button>
      <input name="name" value="${esc(e.name)}" placeholder="z. B. Lesen, Meditieren …" maxlength="40">
    </div>
    ${e.pick ? `<div class="emoji-grid">${EMOJIS.map(x => `<button type="button" data-action="ed-emoji" data-e="${x}">${x}</button>`).join('')}</div>` : ''}
    <div class="colors">${COLORS.map(c => `<button type="button" class="${c === e.color ? 'on' : ''}" style="--c:${c}" data-action="ed-set" data-k="color" data-v="${c}" aria-label="Farbe"></button>`).join('')}</div>

    <div class="field"><span>Wie oft?</span>
      ${seg('kind', e.kind, [['daily', 'Täglich'], ['days', 'Bestimmte Tage'], ['weekly', 'X-mal pro Woche'], ['interval', 'Alle X Tage']])}
      ${rhythm}</div>

    <div class="field"><span>Tageszeit</span>${seg('slot', e.slot, SLOTS.map(s => [s[0], s[1] + ' ' + s[2]]))}</div>

    <div class="field"><label class="switch"><input type="checkbox" data-action="ed-amount" ${e.amountOn ? 'checked' : ''}><i></i>📊 Menge erfassen (z. B. Liegestütze, Seiten, km)</label>
      ${e.amountOn ? `<div class="qty-box">
        <input name="unit" value="${esc(e.unit)}" placeholder="Was zählst du? z. B. Liegestütze" maxlength="20">
        <label class="switch"><input type="checkbox" data-action="ed-daily" ${e.daily ? 'checked' : ''}><i></i>Tagesziel – jeden geplanten Tag mindestens …</label>
        ${e.daily ? `<div class="inline">${stepper('amount', e.amount, 1, 100000)}<span>${esc(e.unit || 'Stück')}</span></div>` : ''}
        <div class="inline"><span>Pro Tipp auf ＋</span>${stepper('step', e.step || (e.daily ? 0 : 10), 0, 100000)}<span>${e.step ? '' : '(0 = automatisch)'}</span></div>
        <p class="hint">${e.daily ? 'Der Tag ist geschafft, wenn das Tagesziel erreicht ist.' : 'Ohne Tagesziel ist der Tag geschafft, sobald du etwas einträgst.'} Wochen- oder Monatsziele wie „300 pro Woche“ legst du unter <b>Ziele</b> an.</p>
      </div>` : ''}</div>

    <div class="field"><label class="switch"><input type="checkbox" data-action="ed-timer" ${e.timerOn ? 'checked' : ''}><i></i>⏱ Mit Timer (z. B. 10 Minuten meditieren)</label>
      ${e.timerOn ? `<div class="inline">${stepper('timer', e.timer, 1, 240)}<span>Minuten – danach automatisch abgehakt</span></div>` : ''}</div>

    <div class="field help"><span>⚡ Mini-Version <em>für Tage, an denen nichts geht – zählt trotzdem</em></span>
      <input name="mini" value="${esc(e.mini)}" placeholder="z. B. 1 Seite, 1 Minute, 5 Liegestütze" maxlength="40"></div>

    <div class="field help"><span>🧭 Wenn-Dann-Plan <em>verknüpft die Gewohnheit mit etwas, das du sowieso tust</em></span>
      <input name="plan" value="${esc(e.plan)}" placeholder="Wenn ich Kaffee mache, dann …" maxlength="120"></div>

    ${progs.length ? `<div class="field"><span>🏋️ Trainingsprogramm <em>nach dem Training automatisch abgehakt</em></span>
      <select name="programId"><option value="">– keins –</option>${progs.map(p => `<option value="${p.id}" ${p.id === e.programId ? 'selected' : ''}>${esc(p.emoji + ' ' + p.name)}</option>`).join('')}</select></div>` : ''}

    ${e.id ? '' : `<div class="field"><span>Startet am</span><input type="date" name="start" value="${e.start}"></div>`}
  </div>
  <footer>
    ${e.id ? `<button type="button" class="btn ghost danger-text" data-action="ed-archive">Archivieren</button>` : ''}
    <span class="grow"></span>
    <button type="button" class="btn" data-action="close">Abbrechen</button>
    <button class="btn primary">${e.id ? 'Speichern' : 'Anlegen'}</button>
  </footer>`;
}
function stepper(name, val, min, max){
  return `<div class="stepper"><button type="button" data-action="ed-step" data-n="${name}" data-d="-1">−</button><input name="${name}" inputmode="numeric" value="${fmtNum(val)}" data-min="${min}" data-max="${max}"><button type="button" data-action="ed-step" data-n="${name}" data-d="1">+</button></div>`;
}

actions['ed-set'] = el => { edRead(); ed[el.dataset.k] = el.dataset.v; renderEditor(); };
actions['ed-pick'] = () => { edRead(); ed.pick = !ed.pick; renderEditor(); };
actions['ed-emoji'] = el => { edRead(); ed.emoji = el.dataset.e; ed.pick = false; renderEditor(); };
actions['ed-day'] = el => {
  edRead(); const i = +el.dataset.i;
  ed.days = ed.days.includes(i) ? ed.days.filter(x => x !== i) : [...ed.days, i].sort();
  renderEditor();
};
actions['ed-amount'] = el => { edRead(); ed.amountOn = el.checked; renderEditor(); };
actions['ed-daily'] = el => { edRead(); ed.daily = el.checked; renderEditor(); };
actions['ed-timer'] = el => { edRead(); ed.timerOn = el.checked; renderEditor(); };
actions['ed-step'] = el => {
  const inp = el.parentElement.querySelector('input'), min = +inp.dataset.min, max = +inp.dataset.max;
  let v = parseNum(inp.value); if (!isFinite(v)) v = min;
  const big = v >= 1000 ? 500 : v >= 100 ? 10 : v >= 20 ? 5 : 1;
  inp.value = fmtNum(clamp(v + big * +el.dataset.d, min, max));
};

forms['editor'] = () => {
  edRead();
  const e = ed, tk = todayKey();
  e.name = e.name.trim();
  if (!e.name) { toast('Gib deiner Gewohnheit einen Namen'); $('#modalRoot [name=name]')?.focus(); return; }
  if (e.kind === 'days' && !e.days.length) return toast('Wähle mindestens einen Tag');
  const amount = e.amountOn && e.daily && isFinite(e.amount) && e.amount > 0 ? e.amount : 0;
  const rh = {
    kind: e.kind === 'daily' ? 'days' : e.kind,
    days: e.kind === 'daily' ? [...ALL_DAYS] : e.kind === 'days' ? e.days : [...ALL_DAYS],
    every: clamp(Math.round(e.every) || 2, 1, 365), perWeek: clamp(Math.round(e.perWeek) || 3, 1, 7), amount,
  };
  const fields = { name:e.name, emoji:e.emoji, color:e.color, slot:e.slot, unit: e.amountOn ? e.unit.trim() : '', count: !!e.amountOn, step: e.amountOn && e.step > 0 ? Math.round(clamp(e.step, 1, 100000)) : 0, mini:e.mini.trim(), plan:e.plan.trim(), programId:e.programId || null,
    timer: e.timerOn && e.timer > 0 ? Math.round(clamp(e.timer, 1, 240)) : 0 };
  if (!e.id) {
    const start = e.start || tk;
    mutate(() => db.habits.push({ id:uid(), ...fields, start, end:null, breaks:[], order: Math.max(0, ...db.habits.map(h => (h.order ?? 0) + 1)), createdAt:Date.now(),
      versions:[{ from:start, anchor:start, ...rh }] }), `${e.emoji} ${e.name} angelegt – du schaffst das!`);
  } else {
    const h = habitById(e.id);
    mutate(() => {
      Object.assign(h, fields);
      const v = curVersion(h), same = v.kind === rh.kind && v.days.join() === rh.days.join() && v.every === rh.every && v.perWeek === rh.perWeek && (v.amount || 0) === rh.amount;
      if (!same) {
        // Rhythmus geändert: vergangene Tage behalten ihren alten Plan
        const hasPast = Object.keys(db.log).some(k => k < tk && db.log[k][h.id] != null);
        if (hasPast && v.from < tk) h.versions.push({ from:tk, anchor: rh.kind === 'interval' ? tk : v.anchor, ...rh });
        else Object.assign(v, rh, { anchor: rh.kind === 'interval' && v.kind !== 'interval' ? tk : v.anchor });
      }
    }, 'Gespeichert ✓');
  }
  todayEnter = false;
  closeModal();
};
actions['ed-archive'] = async () => {
  const h = habitById(ed.id); if (!h) return;
  if (!await ask(`„${h.name}“ archivieren?\n\nSie verschwindet aus „Heute“. Deine bisherigen Erfolge bleiben in der Statistik erhalten, und du kannst sie jederzeit zurückholen.`, { ok:'Archivieren' })) return;
  closeModal();
  mutate(() => { h.end = addDaysKey(todayKey(), -1); }, '📦 Archiviert');
};
