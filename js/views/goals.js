/* =========================================================
   „Ziele“: Übersicht (Woche / Monat / Jahr) und Detailansicht
   je Ziel-Art: Verlauf, Werte eintragen, Etappen abhaken.
   ========================================================= */
function goalCardBig(g){
  const s = goalStatus(g), c = goalColor(g), streak = periodStreak(g);
  const pr = isPeriodic(g) && periodRange(g), dl = pr && daysBetween(todayKey(), pr.b);
  const kindTxt = isPeriodic(g) ? (s.reached ? `${PERIOD_TXT[periodOf(g)][1]} erledigt` : dl === 0 ? 'letzter Tag' : `noch ${dl + 1} Tage ${periodOf(g) === 'week' ? 'diese Woche' : 'im Monat'}`) : g.kind === 'value' ? (g.due ? `bis ${shortDate(g.due)}` : 'Wert-Ziel') : g.kind === 'steps' ? (g.due ? `bis ${shortDate(g.due)}` : 'Etappen') : `im Jahr ${g.year}`;
  const quick = g.kind === 'manual' && !s.reached ? `<button class="goal-plus" data-action="goal-plus" data-id="${g.id}" aria-label="plus eins">+1</button>`
    : g.kind === 'value' && !s.reached ? `<button class="goal-plus" data-action="goal-open" data-id="${g.id}" data-focus="1">+ Wert</button>` : '';
  return `<section class="card gcard ${s.cls}" style="--c:${c}" data-action="goal-open" data-id="${g.id}" tabindex="0" role="button" aria-label="${esc(g.title)}">
    <div class="gc-top"><span class="goal-emo">${esc(g.emoji || '🎯')}</span><div class="gc-t"><b>${esc(g.title)}</b><small>${kindTxt}${streak > 1 ? ` · 🔥 ${streak} ${PERIOD_TXT[periodOf(g)][2]} in Folge` : ''}</small></div>${quick}</div>
    <div class="gc-num">${s.left}</div>
    <div class="goal-bar big"><i style="width:${s.p * 100}%"></i>${s.exp > 0 && s.exp < 1 && !s.reached ? `<em style="left:${s.exp * 100}%"></em>` : ''}</div>
    <small class="gc-s">${s.txt}</small>
  </section>`;
}

views.goals = () => {
  const all = db.goals || [], week = all.filter(g => periodOf(g) === 'week'), month = all.filter(g => periodOf(g) === 'month');
  const years = [...new Set(all.filter(g => !isPeriodic(g)).map(g => +g.year))].sort();
  const sec = (title, sub, list) => list.length ? `<div class="g-sec span12"><h2>${title}</h2><span class="sub">${sub}</span></div>${list.map(g => `<div class="span6">${goalCardBig(g)}</div>`).join('')}` : '';
  const tk = todayKey(), wk = wKey(today());
  const body = all.length ? sec('Diese Woche', weekLabel(wk), week) + sec('Diesen Monat', monthLabel(tk.slice(0, 7)), month)
      + years.map(y => sec(`${y}`, y > today().getFullYear() ? 'startet am 1. Januar' : y < today().getFullYear() ? 'abgeschlossen' : `noch ${daysBetween(tk, y + '-12-31')} Tage`, all.filter(g => !isPeriodic(g) && +g.year === y))).join('')
    : `<section class="card span12 g-empty"><div class="big">🎯</div><h3>Was willst du schaffen?</h3>
        <p>Große Ziele werden greifbar, wenn du sie runterbrichst – auf Wochen, Werte oder Etappen. Tippe eine Idee an:</p>
        <div class="chips">${GOAL_IDEAS.map((x, i) => `<button class="chip-btn" data-action="goal-new" data-idea="${i}">${x.emoji} ${esc(x.title)}</button>`).join('')}</div>
        <button class="btn primary" data-action="goal-new">＋ Eigenes Ziel</button></section>`;
  return `${viewHead('Ziele', `<button class="btn primary" data-action="goal-new">＋ Neu</button>`)}<div class="grid">${body}</div>`;
};

/* ---------- Detailansicht ---------- */
let gvId = null;
actions['goal-open'] = (el, e) => {
  if (e && e.target.closest('button') && e.target.closest('button') !== el && e.target.closest('button').dataset.action !== 'goal-open') return;
  gvId = el.dataset.id; const g = goalById(gvId); if (!g) return;
  openModal('goalView', goalViewHTML(g), 'sheet');
  if (el.dataset.focus) setTimeout(() => $('#modalRoot [name=gv]')?.focus(), 80);
};
function goalViewRefresh(id){
  const g = goalById(id || gvId); if (!g || modalOpen !== 'goalView') return;
  clearCache(); setModal(goalViewHTML(g)); needRender = true;
}

// Verlauf der letzten Wochen/Monate (bzw. Monate im Jahr) als Balken
function periodBars(g){
  const t = +g.target || 1, tk = todayKey(), bars = [];
  if (isPeriodic(g)) {
    let r = periodRange(g);
    for (let i = 0; i < 10; i++) {
      if (g.from && r.b < g.from && i) break;
      const v = goalValueIn(g, r.a, r.b, r.key);
      bars.unshift({ v, l: periodOf(g) === 'week' ? 'KW' + +r.key.split('-W')[1] : MONTHS_SHORT[+r.key.slice(5) - 1], cur: i === 0 });
      r = periodRange(g, addDaysKey(r.a, -1));
    }
  } else {
    for (let m = 1; m <= 12; m++) {
      const mk = `${g.year}-${pad(m)}`;
      if (mk > tk.slice(0, 7)) { bars.push({ v:null, l:MONTHS_SHORT[m - 1] }); continue; }
      const fake = { ...g, period:'month' };
      bars.push({ v: g.kind === 'manual' ? null : goalValueIn(fake, mk + '-01', `${mk}-${pad(monthDays(mk))}`, mk), l:MONTHS_SHORT[m - 1], cur: mk === tk.slice(0, 7) });
    }
  }
  const line = isPeriodic(g) ? t : t / 12, max = Math.max(line * 1.15, ...bars.map(b => b.v || 0));
  if (bars.every(b => b.v == null)) return '';
  return `<div class="gv-bars" style="--lh:${line / max * 100}%">${bars.map(b => `<div class="gvb ${b.cur ? 'cur' : ''} ${b.v != null && b.v >= line ? 'hit' : ''}">
      <span>${b.v == null ? '' : fmtNum(b.v)}</span><div><i style="height:${b.v == null ? 0 : b.v / max * 100}%"></i></div><small>${b.l}</small></div>`).join('')}
</div><p class="hint">Linie = ${isPeriodic(g) ? 'dein Ziel' : 'nötig pro Monat'} (${fmtNum(Math.round(line * 10) / 10)}${g.unit ? ' ' + esc(g.unit) : ''})</p>`;
}
// Werte als kleine Kurve
function valueChart(g){
  const i = valueInfo(g), pts = [{ d:null, v:+g.start }, ...i.es];
  if (pts.length < 2) return '';
  const vs = pts.map(p => p.v).concat(+g.target), lo = Math.min(...vs), hi = Math.max(...vs), W = 300, H = 110, pd = 10;
  const x = j => pd + j * (W - 2 * pd) / (pts.length - 1), y = v => hi === lo ? H / 2 : pd + (hi - v) / (hi - lo) * (H - 2 * pd);
  const path = pts.map((p, j) => `${j ? 'L' : 'M'}${x(j).toFixed(1)} ${y(p.v).toFixed(1)}`).join(' ');
  return `<svg class="gv-chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><line x1="0" x2="${W}" y1="${y(+g.target)}" y2="${y(+g.target)}" class="tl"/>
    <path d="${path}" class="pl"/>${pts.map((p, j) => `<circle cx="${x(j)}" cy="${y(p.v)}" r="3.5" class="${p.v === i.best ? 'best' : ''}"/>`).join('')}</svg>
    <p class="hint">Gestrichelt: dein Ziel ${fmtGoalVal(+g.target, g.fmt)}${g.unit ? ' ' + esc(g.unit) : ''}</p>`;
}

function goalViewHTML(g){
  const s = goalStatus(g), c = goalColor(g), streak = periodStreak(g), tk = todayKey();
  let body = '';
  if (g.kind === 'habit' || g.kind === 'manual') {
    const h = g.kind === 'habit' ? habitById(g.habitId) : null;
    body = `<div class="gv-big"><b>${fmtNum(s.v)}</b><span>/ ${fmtNum(s.t)}${g.unit ? ' ' + esc(g.unit) : ''} ${PERIOD_TXT[periodOf(g)][1]}</span></div>
      <div class="goal-bar big"><i style="width:${s.p * 100}%"></i>${s.exp > 0 && s.exp < 1 && !s.reached ? `<em style="left:${s.exp * 100}%"></em>` : ''}</div>
      <p class="gv-s ${s.cls}">${s.txt}</p>
      ${isPeriodic(g) ? `<div class="nums"><div><b>🔥 ${streak}</b><small>${PERIOD_TXT[periodOf(g)][2]} in Folge</small></div><div><b>${periodHits(g)}</b><small>geschafft</small></div><div><b>${fmtNum(periodBest(g))}</b><small>Bestwert</small></div></div>` : ''}
      ${periodBars(g)}
      ${h ? `<p class="hint">Füllt sich aus ${esc(h.emoji + ' ' + h.name)}${g.measure === 'amount' ? ' – jede eingetragene Menge zählt' : ''}.</p>` : ''}`;
  } else if (g.kind === 'value') {
    const i = valueInfo(g), f = v => fmtGoalVal(v, g.fmt);
    body = `<div class="gv-big"><b>${f(i.best)}</b><span>Bestwert · Ziel ${f(+g.target)}${g.unit ? ' ' + esc(g.unit) : ''}</span></div>
      <div class="goal-bar big"><i style="width:${s.p * 100}%"></i></div><p class="gv-s ${s.cls}">${s.txt}</p>
      <form class="gv-add" data-form="gv-value" data-id="${g.id}"><input name="gv" inputmode="decimal" placeholder="${g.fmt === 'time' ? 'Neuer Wert, z. B. 5:32' : 'Neuer Wert'}" autocomplete="off">
        <input type="date" name="gd" value="${tk}" max="${tk}"><button class="btn primary">Eintragen</button></form>
      ${valueChart(g)}
      ${i.es.length ? `<div class="gv-list">${[...i.es].reverse().slice(0, 12).map(e => `<div class="gv-row"><span>${shortDate(e.d)}</span><b class="${e.v === i.best ? 'best' : ''}">${f(e.v)}${e.v === i.best ? ' 🏅' : ''}</b><button class="icon-btn sm" data-action="gv-del" data-id="${g.id}" data-d="${e.d}" data-v="${e.v}" aria-label="Löschen">✕</button></div>`).join('')}</div>` : ''}`;
  } else {
    const st = [...(g.steps || [])].sort((a, b) => (!!a.done - !!b.done) || ((a.due || '9') < (b.due || '9') ? -1 : 1));
    body = `<div class="gv-big"><b>${s.v} / ${s.t}</b><span>Etappen geschafft${g.due ? ` · Ziel ${relDays(g.due)}` : ''}</span></div>
      <div class="goal-bar big"><i style="width:${s.p * 100}%"></i></div>
      <div class="gv-steps">${st.map(x => `<div class="gv-step ${x.done ? 'done' : ''} ${!x.done && x.due && x.due < tk ? 'late' : ''}">
          <button class="check" data-action="gs-toggle" data-id="${g.id}" data-s="${x.id}" aria-pressed="${!!x.done}" aria-label="${esc(x.t)}"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></button>
          <div class="gs-t"><b>${esc(x.t)}</b><small>${x.done ? `✓ geschafft am ${shortDate(x.done)}` : x.due ? `${shortDate(x.due)} · ${relDays(x.due)}` : 'ohne Termin'}</small></div>
          <button class="icon-btn sm" data-action="gs-del" data-id="${g.id}" data-s="${x.id}" aria-label="Etappe löschen">✕</button></div>`).join('') || '<p class="hint">Noch keine Etappen – leg unten die erste an.</p>'}</div>
      <form class="gv-add" data-form="gs-add" data-id="${g.id}"><input name="t" placeholder="Neue Etappe, z. B. Mathe-Klausur" maxlength="60" autocomplete="off"><input type="date" name="d"><button class="btn primary">＋ Hinzufügen</button></form>`;
  }
  return `<header class="hs-head" style="--c:${c}"><span class="hs-emo">${esc(g.emoji || '🎯')}</span><div><h2>${esc(g.title)}</h2><small>${isPeriodic(g) ? 'Ziel ' + PERIOD_TXT[periodOf(g)][0] : GOAL_KINDS.find(k => k[0] === g.kind)[2] + ' · ' + g.year}</small></div>
      <button type="button" class="icon-btn" data-action="close">✕</button></header>
    <div class="mbody gv" style="--c:${c}">${body}</div>
    <footer><button class="btn" data-action="goal-edit" data-id="${g.id}">✎ Bearbeiten</button><span class="grow"></span>
      ${g.kind === 'manual' && !s.reached ? `<button class="btn" data-action="goal-plus" data-id="${g.id}">+1</button>` : ''}
      <button class="btn primary" data-action="close">Fertig</button></footer>`;
}
function periodHits(g){
  let r = periodRange(g), n = 0, tot = 0;
  for (let i = 0; i < 260; i++) { if (g.from && r.b < g.from) break; tot++; if (goalValueIn(g, r.a, r.b, r.key) >= +g.target) n++; r = periodRange(g, addDaysKey(r.a, -1)); }
  return `${n} / ${tot}`;
}
function periodBest(g){
  let r = periodRange(g), best = 0;
  for (let i = 0; i < 260; i++) { if (g.from && r.b < g.from) break; best = Math.max(best, goalValueIn(g, r.a, r.b, r.key)); r = periodRange(g, addDaysKey(r.a, -1)); }
  return best;
}

/* ---------- Aktionen in der Detailansicht ---------- */
forms['gv-value'] = f => {
  const g = goalById(f.dataset.id), v = parseGoalVal(f.elements.gv.value, g.fmt), d = f.elements.gd.value || todayKey();
  if (!isFinite(v) || v <= 0) return toast(g.fmt === 'time' ? 'Bitte eine Zeit wie 5:32 eingeben' : 'Bitte eine Zahl eingeben');
  const before = valueInfo(g);
  g.entries = [...(g.entries || []), { d, v }]; save();
  const after = valueInfo(g);
  goalViewRefresh(g.id); refreshGoals();
  if (after.reached && !before.reached) { celebrate(); toast(`🏆 Ziel erreicht: ${g.title}!`); }
  else if (after.best !== before.best) { haptic(); toast(`🏅 Neuer Bestwert: ${fmtGoalVal(v, g.fmt)}!`); }
  else toast('Eingetragen ✓');
};
actions['gv-del'] = el => {
  const g = goalById(el.dataset.id), i = (g.entries || []).findIndex(e => e.d === el.dataset.d && String(e.v) === el.dataset.v);
  if (i < 0) return;
  g.entries.splice(i, 1); save(); goalViewRefresh(g.id); refreshGoals();
};
actions['gs-toggle'] = el => {
  const g = goalById(el.dataset.id), x = (g.steps || []).find(s => s.id === el.dataset.s); if (!x) return;
  const was = goalStatus(g).reached;
  x.done = x.done ? '' : todayKey(); save();
  goalViewRefresh(g.id); refreshGoals();
  if (x.done) {
    haptic(); const b = $(`#modalRoot [data-s="${x.id}"].check`); if (b) burst(...centerOf(b), goalColor(g), 14);
    if (!was && goalStatus(g).reached) setTimeout(() => { celebrate(); toast(`🏆 ${g.title} – alles geschafft!`); }, 300);
    else toast(`✓ ${x.t} geschafft!`);
  }
};
actions['gs-del'] = async el => {
  const g = goalById(el.dataset.id), x = (g.steps || []).find(s => s.id === el.dataset.s); if (!x) return;
  if (!await ask(`Etappe „${x.t}“ löschen?`, { ok:'Löschen', danger:true })) return;
  g.steps = g.steps.filter(s => s !== x); save(); goalViewRefresh(g.id); refreshGoals();
};
forms['gs-add'] = f => {
  const g = goalById(f.dataset.id), t = f.elements.t.value.trim(); if (!t) return f.elements.t.focus();
  const p = f.elements.d.value ? { t, due:f.elements.d.value } : parseStepLine(t, +g.year);
  g.steps = [...(g.steps || []), { id:uid(), ...p, done:'' }]; save();
  goalViewRefresh(g.id); refreshGoals();
  setTimeout(() => $('#modalRoot [name=t]')?.focus(), 30);
};
