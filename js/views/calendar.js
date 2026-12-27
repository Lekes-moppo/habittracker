/* =========================================================
   „Kalender“: Monat und Woche
   - Monat: abgerundete Balken, mehrtägige laufen durch, „+2“ öffnet den Tag
   - Woche: Uhrzeiten, freie Stelle antippen = neuer Eintrag
   - Verschieben: Maus ziehen, am Handy gedrückt halten und ziehen
     (Woche: am unteren Rand ziehen = Dauer ändern)
   - Laptop: rechts der gewählte Tag und die TD-Liste (hin und her ziehen)
   Daten und Fenster: js/plan.js
   ========================================================= */
ui.calDay = todayKey();
if (ui.calMode !== 'week') ui.calMode = 'month';
// Seitenbereich (Tag + TD) am Laptop ausblendbar; am Handy gehört die Tagesliste immer dazu
const sideOn = () => ui.calSide !== false || isNarrow();
const hourH = () => isNarrow() ? 48 : 52;
let calScroll = null, calAnim = '';

/* ---------- Balken auf Zeilen verteilen (Monat und Ganztags-Zeile) ---------- */
function layoutLanes(days, itemsOf, max){
  const lanes = [], bars = [], seen = new Set();
  days.forEach((k, c) => {
    for (const i of itemsOf(k)) {
      const key = i.span ? i.id : i.type + i.id + k;
      if (seen.has(key)) continue; seen.add(key);
      const n = i.span ? Math.min(7 - c, daysBetween(k, i.to) + 1) : 1;
      let l = 0; while (lanes[l] && lanes[l].slice(c, c + n).some(Boolean)) l++;
      lanes[l] = lanes[l] || Array(7).fill(0); lanes[l].fill(1, c, c + n);
      bars.push({ i, c, n, l, k, open: i.span && i.date < k, cont: i.span && i.to > days[c + n - 1] });
    }
  });
  // Passt nicht alles: unterste Zeile für „+n“ freimachen
  const hid = new Set(bars.filter(b => b.l >= max)), hits = (b, c) => c >= b.c && c < b.c + b.n;
  for (let again = true; again;) {
    again = false;
    for (let c = 0; c < 7; c++) if ([...hid].some(b => hits(b, c)))
      for (const b of bars) if (b.l === max - 1 && !hid.has(b) && hits(b, c)) { hid.add(b); again = true; }
  }
  const more = days.map((k, c) => [...hid].filter(b => hits(b, c)).length);
  return { bars:bars.filter(b => !hid.has(b)), more, rows:Math.min(max, lanes.length) };
}
function barHTML(b, row0){
  const i = b.i, chk = i.type === 'ev' ? '' : `<button class="ci-k" data-action="pl-check" ${itAttrs(i)} aria-label="${esc(i.title)} abhaken">${CHECK_SVG}</button>`;
  return `<div class="ci ${i.type} ${i.start ? 'timed' : ''} ${i.done ? 'done' : ''} ${i.closed ? 'closed' : ''} ${b.open ? 'open' : ''} ${b.cont ? 'cont' : ''}" style="--c:${i.color};--p:${i.pct || 0}%;grid-row:${b.l + row0};grid-column:${b.c + 1} / span ${b.n}"
    ${itAttrs(i)} data-k="${b.k}" data-action="cal-item" data-drag tabindex="0" role="button" title="${esc(i.title)}">${chk}${i.start ? `<em>${i.start}</em>` : ''}<span>${esc(i.title)}</span></div>`;
}
// Kleiner Ring: Gewohnheiten des Tages
function habRing(k){
  if (k > todayKey()) return '';
  const s = dayScore(k); if (!s.total) return '';
  return `<i class="hr ${s.p >= .999 ? 'full' : ''}" style="--p:${Math.round(s.p * 100)}%" title="Gewohnheiten: ${s.nDone} von ${s.total}"></i>`;
}

/* ---------- Monat ---------- */
function monthHTML(){
  const mk = ui.calDay.slice(0, 7), tk = todayKey(), start = dKey(monday(parseD(mk + '-01')));
  const nW = Math.ceil((daysBetween(start, mk + '-01') + monthDays(mk)) / 7);
  const max = isNarrow() ? 3 : clamp(Math.floor(((innerHeight - 190) / nW - 44) / 26), 3, 6);     // so viele Zeilen, wie auf den Bildschirm passen
  let html = `<div class="cm-wd">${WDS.map((d, i) => `<span class="${i > 4 ? 'we' : ''}">${d}</span>`).join('')}</div>`;
  for (let w = 0; w < nW; w++) {
    const days = Array.from({ length:7 }, (_, i) => addDaysKey(start, w * 7 + i)), L = layoutLanes(days, dayItems, max);
    html += `<div class="cw" style="--n:${max}">${days.map((k, c) => `<div class="cd ${k.slice(0, 7) !== mk ? 'out' : ''} ${c > 4 ? 'we' : ''} ${k === tk ? 'today' : ''} ${k === ui.calDay ? 'sel' : ''}" style="grid-column:${c + 1}" data-day="${k}" data-action="cal-day" data-d="${k}" role="button" aria-label="${longDate(k)}"><b>${+k.slice(8)}</b>${habRing(k)}</div>`).join('')}
      ${L.bars.map(b => barHTML(b, 2)).join('')}${L.more.map((n, c) => n ? `<button class="ci-more" style="grid-row:${max + 1};grid-column:${c + 1}" data-action="cal-more" data-d="${days[c]}">+${n}</button>` : '').join('')}</div>`;
  }
  return `<section class="card cal cm">${html}</section>`;
}

/* ---------- Woche ---------- */
// Gleichzeitiges nebeneinander
function layoutDay(k){
  const list = dayItems(k).filter(i => i.start).map(i => { const a = t2m(i.start), dur = i.dur || 30; return { i, a, b:Math.min(1440, a + dur), vb:Math.min(1440, a + Math.max(dur, 28)) }; }).sort((x, y) => x.a - y.a || y.b - x.b);
  let group = [], end = -1;
  const close = () => { const n = Math.max(0, ...group.map(x => x.col + 1)); group.forEach(x => { x.n = n; }); group = []; };
  for (const x of list) {
    if (x.a >= end) { close(); end = -1; }
    const used = new Set(group.filter(y => y.vb > x.a).map(y => y.col));
    x.col = 0; while (used.has(x.col)) x.col++;
    group.push(x); end = Math.max(end, x.vb);
  }
  close();
  return list;
}
function blockHTML(x, k){
  const i = x.i, h = (x.vb - x.a) / 60, long = x.b - x.a >= 45;
  return `<div class="wb ${i.type} ${i.done ? 'done' : ''} ${i.closed ? 'closed' : ''} ${long ? '' : 'short'} ${x.n > 1 ? 'slim' : ''}" style="--c:${i.color};--p:${i.pct || 0}%;top:calc(${x.a / 60} * var(--hh));height:calc(${h} * var(--hh) - 2px);left:calc(${x.col / x.n * 100}% + 1px);width:calc(${100 / x.n}% - 3px)"
    ${itAttrs(i)} data-k="${k}" data-action="cal-item" data-drag tabindex="0" role="button" title="${esc(i.title)}">
    <button class="ci-k" data-action="pl-check" ${itAttrs(i)} aria-label="${esc(i.title)} abhaken">${CHECK_SVG}</button><b>${esc(i.title)}</b><small>${i.start}${i.end ? ' – ' + i.end : i.dur ? ' · ' + fmtDur(i.dur) : ''}</small>
    ${i.type === 'step' ? '' : '<u data-size></u>'}</div>`;
}
function weekHTML(){
  const days = weekDays(wKey(parseD(ui.calDay))), tk = todayKey(), max = isNarrow() ? 2 : 3, now = today();
  const L = layoutLanes(days, k => dayItems(k).filter(i => !i.start), max), rows = Math.max(1, L.rows);
  return `<section class="card cal cwk" style="--hh:${hourH()}px">
    <div class="wh"><span></span>${days.map((k, c) => `<button class="${k === tk ? 'today' : ''} ${k === ui.calDay ? 'sel' : ''}" data-day="${k}" data-action="cal-head" data-d="${k}" aria-label="${longDate(k)}">${WDS[c]}<b>${+k.slice(8)}</b>${habRing(k)}</button>`).join('')}</div>
    <div class="wa"><small>ganz-<br>tägig</small><div class="wa-g" style="--n:${rows}">${days.map((k, c) => `<div class="wad" style="grid-column:${c + 1}" data-day="${k}" data-action="cal-allday" data-d="${k}"></div>`).join('')}
      ${L.bars.map(b => barHTML(b, 1)).join('')}${L.more.map((n, c) => n ? `<button class="ci-more" style="grid-row:${max};grid-column:${c + 1}" data-action="cal-more" data-d="${days[c]}">+${n}</button>` : '').join('')}</div></div>
    <div class="ws" id="calScroll"><div class="wg"><div class="wt">${Array.from({ length:23 }, (_, h) => `<span style="top:calc(${h + 1} * var(--hh))">${isNarrow() ? h + 1 : pad(h + 1) + ':00'}</span>`).join('')}</div>
      ${days.map((k, c) => `<div class="wc ${c > 4 ? 'we' : ''} ${k === tk ? 'today' : ''}" data-day="${k}" data-action="cal-slot" data-d="${k}">${k === tk ? `<i class="now" style="top:calc(${(now.getHours() * 60 + now.getMinutes()) / 60} * var(--hh))"></i>` : ''}${layoutDay(k).map(x => blockHTML(x, k)).join('')}</div>`).join('')}</div></div>
  </section>`;
}

/* ---------- Seitenbereich: gewählter Tag + TD ---------- */
function habRow(h, k){
  const c = creditOn(h, k), done = c >= .999, v = versionAt(h, k), val = logVal(k, h.id) || 0;
  const info = v.kind === 'weekly' ? (f => f ? `${fmtNum(f.got)} von ${f.target}× diese Woche` : '')(flexProgress(h, wKey(parseD(k)))) : isQtyHabit(h) ? `${fmtNum(val)}${v.amount ? ' / ' + fmtNum(v.amount) : ''} ${esc(h.unit || '')}` : '';
  return `<div class="ag-row hab ${done ? 'done' : ''}" style="--c:${h.color}" data-action="h-open" data-id="${h.id}" data-d="${k}" tabindex="0" role="button">
    <button class="check" data-action="h-toggle" data-id="${h.id}" data-d="${k}" aria-pressed="${done}" aria-label="${esc(h.name)} abhaken">${CHECK_SVG}</button>
    <div class="ag-t"><b>${esc(h.emoji || '🌱')} ${esc(h.name)}</b>${info ? `<small>${info}</small>` : ''}</div></div>`;
}
function calPanel(){
  const k = ui.calDay, items = dayItems(k), hs = dayHabits(k), s = dayScore(k);
  return `<section class="card cp-day"><div class="card-h"><div><h2>${esc(dayTitle(k))}</h2><div class="sub">${dayTitle(k) === longDate(k) ? relDays(k) : longDate(k)}</div></div><span class="grow"></span>
      <button class="icon-btn" data-action="pl-new" data-d="${k}" aria-label="Neuer Eintrag an diesem Tag">＋</button></div>
      ${items.length ? `<div class="ag-list">${items.map(i => itemRow(i, { drag:true })).join('')}</div>` : `<p class="hint">Nichts eingeplant.</p>`}
      ${hs.length ? `<div class="slot-h">🌱 Gewohnheiten${k <= todayKey() ? ` · ${s.nDone}/${s.total}` : ''}</div><div class="ag-list">${hs.map(h => habRow(h, k)).join('')}</div>` : isPause(k) ? '<p class="hint">🌴 Pausentag</p>' : ''}</section>
    ${tdBoxHTML()}`;
}

/* ---------- Ansicht ---------- */
views.calendar = () => {
  const k = ui.calDay, w = ui.calMode === 'week', anim = calAnim; calAnim = '';
  // Woche über den Monatswechsel: Monat vom Donnerstag
  const mk = w ? weekDays(wKey(parseD(k)))[3].slice(0, 7) : k.slice(0, 7);
  return `<div class="cal-page ${w ? 'is-week' : 'is-month'}"><header class="cal-h"><h1>${MONTHS[+mk.slice(5) - 1]} <span>${mk.slice(0, 4)}</span>${w ? `<small>KW ${isoWeek(parseD(k)).w}</small>` : ''}</h1>
      <div class="cal-nav"><button class="icon-btn" data-action="cal-go" data-n="-1" aria-label="Zurück">‹</button><button class="btn sm" data-action="cal-today">Heute</button><button class="icon-btn" data-action="cal-go" data-n="1" aria-label="Weiter">›</button></div>
      <div class="seg cal-seg"><button class="${w ? '' : 'on'}" data-action="cal-mode" data-v="month">Monat</button><button class="${w ? 'on' : ''}" data-action="cal-mode" data-v="week">Woche</button></div>
      <button class="icon-btn cal-side ${sideOn() ? 'on' : ''}" data-action="cal-side" aria-pressed="${sideOn()}" aria-label="Seitenbereich" title="Tag & TD ${sideOn() ? 'ausblenden' : 'einblenden'}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="4"/><path d="M15 4v16"/></svg></button>
      <button class="btn primary cal-new" data-action="pl-new" data-d="${k}" aria-label="Neuer Eintrag">＋<span> Neu</span></button></header>
    <div class="cal-wrap ${anim} ${sideOn() ? '' : 'solo'}">${w ? weekHTML() : monthHTML()}${sideOn() ? `<aside id="calPanel">${calPanel()}</aside>` : ''}</div></div>`;
};
// Nach dem Zeichnen: Woche auf eine sinnvolle Uhrzeit scrollen
views.calendar.after = () => {
  const s = $('#calScroll'); if (!s) return;
  if (calScroll == null) {
    const inWeek = weekDays(wKey(parseD(ui.calDay))).includes(todayKey());
    calScroll = Math.max(0, (inWeek ? clamp(today().getHours() - 2, 0, 15) : 7) * hourH() - 8);
  }
  s.scrollTop = calScroll;
  s.addEventListener('scroll', () => { if (s.isConnected) calScroll = s.scrollTop; }, { passive:true });
};
matchMedia('(max-width:760px)').addEventListener('change', () => { if (ui.view === 'calendar' && !modalOpen) { calScroll = null; render(); } });

/* ---------- Bedienung ---------- */
// Tag auswählen, ohne alles neu zu zeichnen
function calSelect(k){
  const other = ui.calMode === 'month' && k.slice(0, 7) !== ui.calDay.slice(0, 7);
  ui.calDay = k;
  if (other) return render();
  $$('.cal [data-day].sel').forEach(e => e.classList.remove('sel'));
  $$(`.cd[data-day="${k}"],.wh [data-day="${k}"]`).forEach(e => e.classList.add('sel'));
  const p = $('#calPanel'); if (p) p.innerHTML = calPanel();
}
function calMove(n){
  const k = ui.calDay, tk = todayKey();
  if (ui.calMode === 'week') ui.calDay = addDaysKey(k, 7 * n);
  else {
    const d = parseD(k.slice(0, 7) + '-01'); d.setMonth(d.getMonth() + n); const mk = mKey(d);
    ui.calDay = mk === tk.slice(0, 7) ? tk : `${mk}-01`;
  }
  calAnim = n > 0 ? 'sl-l' : 'sl-r';
  render();
}
actions['cal-go'] = el => calMove(+el.dataset.n);
actions['cal-today'] = () => { ui.calDay = todayKey(); calScroll = null; render(); };
actions['cal-mode'] = el => { if (ui.calMode === el.dataset.v) return; ui.calMode = el.dataset.v; calScroll = null; saveUI(); render(); };
actions['cal-side'] = () => { ui.calSide = !sideOn(); saveUI(); render(); };
// Ohne Seitenbereich öffnet sich der Tag als Fenster
actions['cal-day'] = el => { calSelect(el.dataset.d); if (!sideOn()) openDayModal(el.dataset.d); };
actions['cal-head'] = el => { const k = el.dataset.d; calSelect(k); if (isNarrow() || !sideOn()) openDayModal(k); };
actions['cal-more'] = el => openDayModal(el.dataset.d);
actions['cal-allday'] = el => { openItemNew({ type:'ev', date:el.dataset.d, start:'', allday:true }); };
actions['cal-slot'] = (el, e) => {
  if (e.target !== el) return;
  const m = Math.floor((e.clientY - el.getBoundingClientRect().top) / hourH() * 2) * 30;
  openItemNew({ type:'ev', date:el.dataset.d, start:m2t(clamp(m, 0, 1410)) });
};
// Monat am Handy: Balken sind klein, also erst den Tag darunter zeigen
actions['cal-item'] = el => {
  if (isNarrow() && ui.calMode === 'month') return calSelect(el.dataset.k);
  actions['pl-open'](el);
};
document.addEventListener('dblclick', e => {
  const c = e.target.closest('.cd'); if (c && !isNarrow() && !modalOpen) openItemNew({ type:'ev', date:c.dataset.d, start:'' });
});
document.addEventListener('keydown', e => {
  if (ui.view !== 'calendar' || modalOpen || drag || isField(document.activeElement) || e.ctrlKey || e.metaKey || e.altKey || $('.ask-back')) return;
  if (e.key === 'ArrowLeft') calMove(-1);
  else if (e.key === 'ArrowRight') calMove(1);
  else if (e.key === 't') actions['cal-today']();
  else if (e.key === 'n') { e.preventDefault(); openItemNew({ type:'ev', date:ui.calDay, start:'' }); }
});

/* ---------- Wischen: nächster Monat / nächste Woche ---------- */
let csX = null, csY = 0;
document.addEventListener('touchstart', e => {
  csX = ui.view === 'calendar' && !modalOpen && e.touches.length === 1 && e.target.closest('.cal') ? e.touches[0].clientX : null; csY = e.touches[0].clientY;
}, { passive:true });
document.addEventListener('touchend', e => {
  if (csX == null) return;
  const dx = e.changedTouches[0].clientX - csX, dy = e.changedTouches[0].clientY - csY; csX = null;
  if (Math.abs(dx) < 60 || Math.abs(dy) > Math.abs(dx) * .6) return;
  haptic(8); calMove(dx < 0 ? 1 : -1);
}, { passive:true });

/* ---------- Ziehen ----------
   Maus: ab 5 px. Finger: erst nach kurzem Gedrückthalten, sonst wird gescrollt. */
let drag = null, dragEnd = 0;
const isDragging = () => !!(drag && drag.on);
document.addEventListener('pointerdown', e => {
  if (drag) return isDragging() ? dragStop(true) : dragReset();
  const el = e.target.closest('[data-drag]');
  if (!el || modalOpen || e.button || $('.ask-back')) return;
  const btn = e.target.closest('button'); if (btn && btn !== el && e.pointerType === 'mouse') return;
  const { t:type, id, d, g } = el.dataset;
  drag = { el, type, id, d, g, pid:e.pointerId, x0:e.clientX, y0:e.clientY, x:e.clientX, y:e.clientY, touch:e.pointerType !== 'mouse', size:!!e.target.closest('[data-size]') };
  if (drag.touch) drag.timer = setTimeout(dragStart, 350);
});
document.addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.pid) return;
  drag.x = e.clientX; drag.y = e.clientY;
  if (drag.on) return dragMove();
  const dist = Math.hypot(drag.x - drag.x0, drag.y - drag.y0);
  if (drag.touch ? dist > 8 : dist > 5) drag.touch ? dragReset() : dragStart();
});
document.addEventListener('pointerup', e => { if (drag && e.pointerId === drag.pid) dragStop(false); });
document.addEventListener('pointercancel', e => { if (drag && e.pointerId === drag.pid) dragStop(true); });
document.addEventListener('touchmove', e => { if (isDragging() && e.cancelable) e.preventDefault(); }, { passive:false });
document.addEventListener('contextmenu', e => { if (drag && drag.touch) e.preventDefault(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && isDragging()) { e.stopImmediatePropagation(); dragStop(true); } }, true);
addEventListener('blur', () => { if (isDragging()) dragStop(true); });
// Der Klick direkt nach dem Loslassen soll nichts öffnen
document.addEventListener('click', e => { if (Date.now() - dragEnd < 250) { e.stopPropagation(); e.preventDefault(); } }, true);

const calSrc = s => s.type === 'ev' ? evById(s.id) : s.type === 'task' ? taskById(s.id) : (goalById(s.g)?.steps || []).find(x => x.id === s.id);
const under = sel => document.elementsFromPoint(drag.x, drag.y).map(n => n.closest(sel)).find(Boolean);
const yMin = col => (drag.y - col.getBoundingClientRect().top) / hourH() * 60;
function dragStart(){
  const s = drag, o = s && calSrc(s); if (!o) return dragReset();
  clearTimeout(s.timer); s.on = true; csX = null;
  const r = s.el.getBoundingClientRect(), block = s.el.classList.contains('wb');
  s.start = s.type === 'ev' ? o.start : s.type === 'task' ? o.time : '';
  s.dur = (s.type === 'ev' ? evDur(o) : o.dur) || (s.type === 'ev' ? 60 : 30);
  s.grab = block ? (s.y0 - r.top) / hourH() * 60 : 0;                                  // Griff bleibt, wo man angefasst hat
  const cell = under('[data-day]'); s.d0 = s.el.closest('.cal') && cell ? cell.dataset.day : null;
  document.documentElement.classList.add('dragging'); s.el.classList.add('drag-src');
  getSelection()?.removeAllRanges();
  if (!s.size) {
    const g = s.ghost = s.el.cloneNode(true); g.removeAttribute('data-drag'); g.classList.remove('drag-src'); g.classList.add('drag-ghost');
    s.gw = Math.min(r.width, 260); s.gx = clamp(s.x0 - r.left, 0, s.gw); s.gy = clamp(s.y0 - r.top, 0, r.height);
    g.style.cssText += `;left:0;top:0;width:${s.gw}px;height:${r.height}px;--hh:${hourH()}px`;
    g.insertAdjacentHTML('beforeend', '<i class="ghost-t" hidden></i>');            // zeigt die neue Uhrzeit über dem Finger
    document.body.appendChild(g);
  }
  if (s.touch) haptic(20);
  s.raf = requestAnimationFrame(dragScroll);
  dragMove();
}
function dragMove(){
  const s = drag;
  if (s.ghost) s.ghost.style.transform = `translate(${s.x - s.gx}px,${s.y - s.gy}px) rotate(1.5deg)`;
  $$('.over').forEach(e => e.classList.remove('over')); $('.drop-prev')?.remove(); s.tgt = null;
  const gt = s.ghost && $('.ghost-t', s.ghost); if (gt) gt.hidden = true;
  if (s.size) {
    const col = s.el.closest('.wc'), a = t2m(s.start), b = clamp(Math.round(yMin(col) / 15) * 15, a + 15, 1440);
    s.tgt = { kind:'size', dur:b - a }; s.el.style.height = `calc(${(b - a) / 60} * var(--hh) - 2px)`;
    const sm = $('small', s.el); if (sm) sm.textContent = `${s.start} – ${m2t(b)}`;
    return;
  }
  const td = s.type === 'task' && under('#tdBox'); if (td) { td.classList.add('over'); s.tgt = { kind:'td' }; return; }
  const scr = under('#calScroll'), col = scr && under('.wc');
  if (col && s.type !== 'step') {
    const m = clamp(Math.round((yMin(col) - s.grab) / 15) * 15, 0, 1425);
    s.tgt = { kind:'time', d:col.dataset.day, m };
    if (gt) { gt.hidden = false; gt.textContent = m2t(m); }
    col.insertAdjacentHTML('beforeend', `<div class="drop-prev" style="--c:${s.el.style.getPropertyValue('--c')};top:calc(${m / 60} * var(--hh));height:calc(${Math.min(s.dur, 1440 - m) / 60} * var(--hh) - 2px)"></div>`);
    return;
  }
  const cell = col || under('.cd') || under('.wad'); if (!cell) return;
  cell.classList.add('over');
  s.tgt = { kind:cell.classList.contains('wad') ? 'allday' : 'day', d:cell.dataset.day };
}
// Am Rand automatisch weiterscrollen
function dragScroll(){
  if (!isDragging()) return;
  const s = drag, box = $('#calScroll'), r = box && box.getBoundingClientRect(), sp = (p, a, b) => p < a + 44 ? -Math.min(12, (a + 44 - p) / 4) : p > b - 44 ? Math.min(12, (p - b + 44) / 4) : 0;
  if (r && s.x > r.left && s.x < r.right && s.y > r.top - 10 && s.y < r.bottom + 60 && (s.tgt?.kind === 'time' || s.size)) { const v = sp(s.y, r.top, r.bottom); if (v) { box.scrollTop += v; dragMove(); } }
  else if (!box) { const v = sp(s.y, 0, innerHeight - (isNarrow() ? 70 : 0)), y = scrollY; if (v) { scrollBy(0, v); if (scrollY !== y) dragMove(); } }
  s.raf = requestAnimationFrame(dragScroll);
}
function dragReset(){ if (drag) clearTimeout(drag.timer); drag = null; }
function dragStop(cancel){
  const s = drag; if (!s.on) return dragReset();
  cancelAnimationFrame(s.raf); s.ghost?.remove(); s.el.classList.remove('drag-src');
  $$('.over').forEach(e => e.classList.remove('over')); $('.drop-prev')?.remove();
  document.documentElement.classList.remove('dragging');
  drag = null; dragEnd = Date.now(); csX = null;
  const late = needRender; needRender = false;
  if (cancel || !s.tgt) { if (late || s.size) render(); return; }
  if (late) render();
  dropItem(s, s.tgt);
}
async function dropItem(s, t){
  const o = calSrc(s); if (!o) return render();
  const delta = t.d && s.d0 ? daysBetween(s.d0, t.d) : 0;
  const where = k => k === todayKey() ? 'heute' : shortDate(k);
  if (s.type === 'step') {
    if (!t.d || t.d === o.due) return;
    planCommit(() => { o.due = t.d; }, `${o.t}: ${where(t.d)}`); return planPaint();
  }
  if (s.type === 'task') {
    const f = t.kind === 'td' ? { date:'', time:'' } : t.kind === 'time' ? { date:t.d, time:m2t(t.m) } : t.kind === 'allday' ? { date:t.d, time:'' } : t.kind === 'size' ? { dur:t.dur } : { date:t.d };
    if (Object.keys(f).every(k => (o[k] || '') === f[k])) { if (t.kind === 'size') render(); return; }
    planCommit(() => Object.assign(o, f), t.kind === 'td' ? '📥 Auf der TD-Liste' : t.kind === 'size' ? `${o.title}: ${fmtDur(t.dur)}` : `${o.title}: ${where(f.date)}${t.kind === 'time' ? ', ' + f.time : ''}`);
    return planPaint();
  }
  // Termin
  const d = o.rep ? s.d : o.date; let f;
  if (t.kind === 'size') f = { end:m2t(t2m(o.start) + t.dur) };
  else if (t.kind === 'time') f = { date:t.d, to:'', start:m2t(t.m), end:m2t(t.m + (evDur(o) || 60)) };
  else {
    const date = s.d0 ? addDaysKey(d, delta) : t.d;
    f = { date, to:o.to ? addDaysKey(o.to, daysBetween(d, date)) : '' };
    if (t.kind === 'allday') Object.assign(f, { start:'', end:'' });
  }
  const same = Object.keys(f).every(k => (k === 'date' ? d : o[k] || '') === f[k]);
  if (same) { if (t.kind === 'size') render(); return; }
  const scope = o.rep ? await askScope(t.kind === 'size' ? 'ändern' : 'verschieben') : 'all';
  if (!scope) return render();
  const e = evById(s.id); if (!e) return render();
  planCommit(() => changeEvent(e, d, f, scope), t.kind === 'size' ? `${e.title}: bis ${f.end}` : `${e.title}: ${where(f.date)}${t.kind === 'time' ? ', ' + f.start : ''}`);
  planPaint();
}
