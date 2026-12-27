/* =========================================================
   Tages-Fenster: einen vergangenen Tag ansehen und nachträglich
   ändern (abhaken, Mengen, Mini, Stimmung, Pausentag).
   Geöffnet aus der Statistik (Jahrespixel, Raster einer Gewohnheit) und
   aus dem Kalender – dort auch für kommende Tage. Zeigt auch Termine & Aufgaben.
   ========================================================= */
function dayModalHTML(k){
  const fut = k > todayKey(), items = dayItems(k);
  const pause = isPause(k), list = pause ? [] : dayHabits(k), j = db.journal[k] || {};
  const rows = list.map(h => {
    const v = versionAt(h, k), c = creditOn(h, k), done = c >= .999, mini = done && isMini(k, h.id), val = logVal(k, h.id) || 0;
    let info;
    if (v.kind === 'weekly') { const fp = flexProgress(h, wKey(parseD(k))); info = fp ? `${fmtNum(fp.got)} von ${fp.target}× in dieser Woche` : 'Flexibel'; }
    else if (v.amount) info = `${fmtNum(val)} / ${fmtNum(v.amount)}${h.unit ? ' ' + esc(h.unit) : ''}`;
    else if (isQtyHabit(h)) info = `${fmtNum(val)} ${esc(h.unit || '')}`;
    else info = done ? 'Geschafft' : 'Offen';
    if (mini) info += ' · ⚡ Mini';
    const step = isQtyHabit(h) && !mini && !fut ? `<div class="dm-amt"><button data-action="dm-step" data-id="${h.id}" data-d="${k}" data-s="-1" aria-label="weniger">−</button><button data-action="dm-step" data-id="${h.id}" data-d="${k}" data-s="1" aria-label="mehr">+</button></div>` : '';
    const miniBtn = !done && h.mini && !fut ? `<button class="dm-mini" data-action="dm-mini" data-id="${h.id}" data-d="${k}" title="Mini: ${esc(h.mini)}">⚡</button>` : '';
    return `<div class="dm-row ${done ? 'done' : c > 0 ? 'part' : ''}" style="--c:${h.color}" data-id="${h.id}">
      <button class="check" data-action="dm-toggle" data-id="${h.id}" data-d="${k}" aria-pressed="${done}" aria-label="${esc(h.name)} ${done ? 'zurücknehmen' : 'abhaken'}"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></button>
      <span class="dm-emo">${esc(h.emoji || '🌱')}</span>
      <div class="dm-txt"><b>${esc(h.name)}</b><small>${info}</small></div>
      ${step}${miniBtn}
    </div>`;
  }).join('');
  const body = pause ? `<div class="empty small"><div class="big">🌴</div><p>Pausentag – an diesem Tag zählt nichts, deine Serien laufen weiter.</p></div>`
    : rows || `<div class="empty small"><div class="big">☁️</div><p>An diesem Tag ${fut ? 'steht' : 'stand'} nichts an.</p></div>`;
  return `<header><div><h2>${esc(longDate(k))}</h2><small>${fut ? relDays(k) : habitsSub(k)}</small></div><button type="button" class="icon-btn" data-action="pl-new" data-d="${k}" aria-label="Termin oder Aufgabe anlegen">＋</button><button type="button" class="icon-btn" data-action="close" aria-label="Schließen">✕</button></header>
    <div class="mbody">
      ${items.length ? `<div class="ag-list">${items.map(i => itemRow(i)).join('')}</div>` : ''}
      ${items.length && !list.length && !pause ? '' : `<div class="dm-list">${body}</div>`}
      ${fut ? '' : `<div class="dm-mood"><small class="muted">Wie war der Tag?</small>
        <div class="moods">${MOODS.map(([e, l], i) => `<button class="${j.mood === i + 1 ? 'on' : ''}" data-action="mood" data-d="${k}" data-m="${i + 1}" title="${l}">${e}<small>${l}</small></button>`).join('')}</div>
        <textarea class="jinput" rows="2" data-jtext="${k}" placeholder="Ein Satz zu diesem Tag …">${esc(j.text || '')}</textarea></div>`}
    </div>
    <footer>
      <button class="btn" data-action="dm-pause" data-d="${k}">${pause ? 'Pause aufheben' : '🌴 Pausentag'}</button>
      <span class="grow"></span>
      <button class="btn primary" data-action="close">Fertig</button>
    </footer>`;
}
let dayOpen = null;            // Tag im offenen Fenster
function openDayModal(k){
  if (!k) return;
  dayOpen = k;
  openModal('day', dayModalHTML(k), 'sheet');
}
actions['day-open'] = el => openDayModal(el.dataset.d);

// Fenster neu zeichnen, Textfeld & Fokus behalten
function dmRefresh(k){
  const ta = $('#modalRoot .jinput'), txt = ta && ta.value;
  setModal(dayModalHTML(k));
  const nt = $('#modalRoot .jinput'); if (nt && txt != null) nt.value = txt;
  needRender = true;
}
function dmChange(h, k, val, mini){
  if (k > todayKey()) return toast('Das geht erst an dem Tag 😉');
  const before = dayScore(k).p, wasDone = creditOn(h, k) >= .999, gBefore = goalsReached();
  setVal(k, h.id, val, mini); save(); clearCache();
  celebrateGoals(gBefore);
  dmRefresh(k);
  if (creditOn(h, k) >= .999 && !wasDone) {
    haptic();
    const chk = $(`#modalRoot .dm-row[data-id="${h.id}"] .check`);
    if (chk) burst(...centerOf(chk), h.color);
    if (mini) toast('⚡ Mini-Version zählt');
  }
  if (dayScore(k).p >= .999 && !(before >= .999)) setTimeout(() => { celebrate(); toast('Perfekter Tag! 🎉'); }, 250);
}
actions['dm-toggle'] = el => {
  const h = habitById(el.dataset.id), k = el.dataset.d;
  const v = versionAt(h, k);
  dmChange(h, k, creditOn(h, k) >= .999 ? 0 : (v.amount || (isQtyHabit(h) ? qtyStep(h, v) : 1)), false);
};
actions['dm-mini'] = el => {
  const h = habitById(el.dataset.id), k = el.dataset.d;
  dmChange(h, k, versionAt(h, k).amount || 1, true);
};
actions['dm-step'] = el => {
  const h = habitById(el.dataset.id), k = el.dataset.d, v = versionAt(h, k), cur = logVal(k, h.id) || 0;
  dmChange(h, k, Math.max(0, cur + qtyStep(h, v) * +el.dataset.s), false);
};
actions['dm-pause'] = el => {
  const k = el.dataset.d, on = isPause(k);
  db.pauses = on ? db.pauses.filter(x => x !== k) : [...db.pauses, k].sort();
  save(); clearCache(); dmRefresh(k);
  toast(on ? 'Pause aufgehoben' : '🌴 Pausentag eingetragen');
};
