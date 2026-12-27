/* =========================================================
   „Heute“
   - oben: Landschaft mit Begrüßung, Motto, Tagesring
   - Gewohnheiten als Kacheln (Kreis antippen = abhaken,
     Kachel antippen = Details), gruppiert nach Tageszeit
   - rechts: „Wie war dein Tag?“ und „Deine Serien“
   Abhaken aktualisiert die Seite gezielt (kein Neuaufbau),
   damit Landschaft und Animationen ruhig weiterlaufen.
   ========================================================= */
const MOODS = [['😣', 'Mies', '#ff8a8a'], ['😕', 'Naja', '#ffb27a'], ['😐', 'Okay', '#ffd27a'], ['🙂', 'Gut', '#73e0bf'], ['🤩', 'Super', '#9d8cff']];
let todayEnter = true;          // Kacheln fliegen nur beim ersten Zeichnen ein

/* ---------- Landschaft ---------- */
function heroHTML(k){
  const tk = todayKey(), ph = phaseNow(), p = db.profile, isT = k === tk;
  const yr = +p.year || 2027, y = parseD(k).getFullYear();
  const yline = y < yr ? `noch ${daysBetween(k, yr + '-01-01')} Tage bis ${yr} ✨` : y === yr ? `Tag ${dayOfYear(k)} von ${daysInYear(y)}` : `KW ${isoWeek(parseD(k)).w}`;
  const title = isT ? `${GREET[ph]}${p.name ? ', ' + esc(p.name) : ''}` : esc(dayTitle(k));
  const motto = p.motto ? `<button class="motto" data-action="go" data-v="settings">✨ Motto ${yr}: <span>${esc(p.motto)}</span></button>`
    : isT ? `<button class="motto ghost" data-action="go" data-v="settings">＋ Motto für ${yr} festlegen</button>` : '';
  return `<section class="hero ph-${ph}">
    ${sceneSVG(ph, dayScore(k))}
    <div class="hero-txt"><h1>${title}</h1><p>${isT ? longDate(k) + ' · ' : ''}${yline}</p>${motto}</div>
    <div class="hero-stats" id="heroStats">${heroStats()}</div>
    ${gearBtn('hero-menu')}
    <div class="hero-ring" id="heroRing">${ringHTML(k)}</div>
    ${isT ? '' : `<button class="hero-back" data-action="day" data-d="${tk}">↩ Zu heute</button>`}
  </section>`;
}
function heroStats(){
  const tk = todayKey(), mk = tk.slice(0, 7), out = [];
  const best = activeHabits().map(h => ({ h, s:streakOf(h) })).filter(x => x.s.n >= 2).sort((a, b) => b.s.n - a.s.n)[0];
  if (best) out.push(`<div class="chip">🔥 ${best.s.n} ${best.s.unit} · ${esc(best.h.name)}</div>`);
  const ms = periodStats(mk + '-01', tk);
  if (ms.avg != null) out.push(`<div class="chip">⭐ ${pct(ms.avg)} im ${MONTHS[+mk.slice(5) - 1]}</div>`);
  return out.join('');
}
function ringHTML(k){
  const d = dayScore(k), C = 276.5, p = d.p ?? 0;
  const label = d.pause ? '🌴' : d.total ? `${d.nDone}/${d.total}` : '–';
  return `<svg viewBox="0 0 100 100"><defs><linearGradient id="ringGrad"><stop offset="0" stop-color="#ffd27a"/><stop offset="1" stop-color="#ff8fb8"/></linearGradient></defs>
      <circle cx="50" cy="50" r="44" fill="none" stroke="rgba(255,255,255,.14)" stroke-width="8"/>
      <circle cx="50" cy="50" r="44" fill="none" stroke="url(#ringGrad)" stroke-width="8" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - p)}" class="ring-arc"/></svg>
    <div class="t ${d.p >= .999 ? 'full' : ''}"><b>${label}</b><small>${d.pause ? 'Pause' : d.p >= .999 ? 'perfekt!' : dayTitle(k) === 'Heute' ? 'heute' : 'geschafft'}</small></div>`;
}

/* ---------- Wochenleiste ---------- */
function weekStrip(k){
  const tk = todayKey(), days = weekDays(wKey(parseD(k)));
  return `<button class="wk-nav" data-action="day" data-d="${addDaysKey(k, -7)}" aria-label="Woche zurück">‹</button>` + days.map(d => {
    const s = dayScore(d), cls = s.pause ? 'pause' : s.p == null || d > tk ? '' : s.p >= .999 ? 'full' : s.p > 0 ? 'half' : d < tk ? 'miss' : '';
    return `<button class="${cls} ${d === k ? 'sel' : ''} ${d === tk ? 'today' : ''}" data-action="day" data-d="${d}">${WDS[wdIdx(parseD(d))]}<b>${parseD(d).getDate()}</b><i></i></button>`;
  }).join('') + `<button class="wk-nav" data-action="day" data-d="${addDaysKey(k, 7)}" aria-label="Woche vor">›</button>`;
}

/* ---------- Kachel ---------- */
function dots7(h, k){
  const tk = todayKey();
  return Array.from({ length:7 }, (_, i) => {
    const d = addDaysKey(k, i - 6), c = creditOn(h, d), pl = plannedOn(h, d);
    const cls = c >= .999 ? (isMini(d, h.id) ? 'mi' : 'd') : c > 0 ? 'p' : pl && d < tk ? 'm' : '';
    return `<i class="${cls}"></i>`;
  }).join('');
}
function tileHTML(h, k, i){
  const tk = todayKey(), v = versionAt(h, k), c = creditOn(h, k), done = c >= .999, mini = done && isMini(k, h.id);
  const flex = v.kind === 'weekly', fut = k > tk, val = logVal(k, h.id) || 0, st = streakOf(h);
  let meta;
  if (flex) { const fp = flexProgress(h, wKey(parseD(k))); meta = fp ? `<span class="${fp.got >= fp.target ? 'ok' : ''}">${fmtNum(fp.got)} von ${fp.target}× diese Woche</span>` : ''; }
  else meta = st.n ? `<span class="fire">🔥 ${st.n}</span><span>${st.unit}</span>` : `<span>${done ? 'Los geht’s!' : 'Heute starten'}</span>`;
  if (mini) meta += `<span class="mini-tag">⚡ Mini</span>`;
  const qty = isQtyHabit(h), hg = qty && habitGoal(h), gs = hg && goalStatus(hg);
  if (gs) meta += `<span class="g-tag ${gs.reached ? 'win' : ''}">🎯 ${fmtNum(gs.v)}/${fmtNum(gs.t)}</span>`;
  const barP = v.amount ? Math.min(1, c) : gs ? gs.p : null;
  const amount = qty && !mini ? `<div class="amt"><button data-action="h-step" data-id="${h.id}" data-d="${k}" data-s="-1" aria-label="weniger">−</button>
      <button class="amt-v" data-action="h-amt" data-id="${h.id}" data-d="${k}">${fmtNum(val)}${v.amount ? ` / ${fmtNum(v.amount)}` : ''}${h.unit ? `<span class="u"> ${esc(h.unit)}</span>` : ''}</button>
      <button data-action="h-step" data-id="${h.id}" data-d="${k}" data-s="1" aria-label="plus ${qtyStep(h, v)}">+${qtyStep(h, v) > 1 ? qtyStep(h, v) : ''}</button></div>
      ${barP != null ? `<div class="bar ${gs && !v.amount ? 'gbar' : ''}"><i style="width:${barP * 100}%"></i></div>` : ''}` : '';
  const nm = !done && !fut && k === tk && missedLast(h, k) ? `<div class="nm">💪 Nie zweimal verpassen</div>` : '';
  const miniBtn = !done && !fut && h.mini ? `<button class="mini-btn" data-action="h-mini" data-id="${h.id}" data-d="${k}">⚡ Mini: ${esc(h.mini)}</button>` : '';
  const prog = h.programId && typeof tpProgram === 'function' && tpProgram(h.programId);
  const play = prog && !fut && !done ? `<button class="play" data-action="pg-view" data-id="${h.programId}" aria-label="Training starten">▶</button>`
    : h.timer && !fut && !done ? `<button class="play" data-action="h-timer" data-id="${h.id}" data-d="${k}" aria-label="Timer starten" title="${h.timer} min Timer">⏱</button>`
    : `<span class="emo">${esc(h.emoji || '🌱')}</span>`;
  return `<div class="habit ${done ? 'done' : ''} ${fut ? 'fut' : ''} ${flex ? 'flex' : ''}" style="--c:${h.color};--i:${i}" data-id="${h.id}" data-action="h-open" data-d="${k}" tabindex="0" role="button" aria-label="${esc(h.name)}">
    <div class="top"><button class="check" data-action="h-toggle" data-id="${h.id}" data-d="${k}" aria-pressed="${done}" aria-label="${esc(h.name)} abhaken">
      <svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></button>${play}</div>
    <h3>${esc(h.name)}</h3>
    <div class="meta">${meta}</div>
    ${amount}
    ${flex ? '' : `<div class="dots">${dots7(h, k)}</div>`}
    ${nm}${miniBtn}
  </div>`;
}

/* ---------- Gewohnheiten-Karte ---------- */
function habitsBody(k){
  if (!db.habits.length) return onboardingHTML();
  if (isPause(k)) return `<div class="empty"><div class="big">🌴</div><h3>Pausentag</h3><p>Heute zählt nichts – deine Serien laufen weiter.</p>
    <button class="btn" data-action="pause-toggle" data-d="${k}">Pause aufheben</button></div>`;
  const list = dayHabits(k), fixed = list.filter(h => versionAt(h, k).kind !== 'weekly'), flex = list.filter(h => versionAt(h, k).kind === 'weekly');
  const slots = [...new Set(fixed.map(h => slotIdx(h.slot)))];
  let i = 0, html = '';
  if (slots.length > 1) for (const s of slots) {
    const hs = fixed.filter(h => slotIdx(h.slot) === s);
    html += `<div class="slot-h">${SLOTS[s][1]} ${SLOTS[s][2]}</div><div class="hgrid">${hs.map(h => tileHTML(h, k, i++)).join('')}</div>`;
  } else if (fixed.length) html += `<div class="hgrid">${fixed.map(h => tileHTML(h, k, i++)).join('')}</div>`;
  if (flex.length) html += `<div class="slot-h">🔄 Flexibel diese Woche</div><div class="hgrid">${flex.map(h => tileHTML(h, k, i++)).join('')}</div>`;
  if (!list.length) html += `<div class="empty small"><div class="big">☁️</div><p>An diesem Tag steht nichts an.</p></div>`;
  html += `<button class="add-tile" data-action="h-new"><span>＋</span>Neue Gewohnheit</button>`;
  const free = activeHabits().filter(h => isActiveOn(h, k) && !plannedOn(h, k) && versionAt(h, k).kind !== 'weekly');
  if (free.length) html += `<p class="free">Heute frei: ${free.map(h => esc(h.emoji + ' ' + h.name)).join(' · ')}</p>`;
  return html;
}
function habitsSub(k){
  const d = dayScore(k);
  if (d.pause) return 'Pausentag 🌴';
  if (!d.total) return db.habits.length ? 'Nichts geplant' : 'Leg los mit deiner ersten Gewohnheit';
  return `${d.nDone} von ${d.total} geschafft${d.p >= .999 ? ' – perfekter Tag! 🎉' : ''}`;
}
function onboardingHTML(){
  const p = db.profile;
  return `<div class="onboard">
    <div class="big">🌙</div>
    <h3>Willkommen${p.name ? ', ' + esc(p.name) : ''}!</h3>
    <p>Starte mit 3–5 Gewohnheiten, die dein ${esc(p.year || 2027)} prägen sollen. Lieber klein anfangen und dranbleiben.</p>
    ${p.name ? '' : `<form class="ob-form" data-form="onboard"><input name="name" placeholder="Wie heißt du?" autocomplete="given-name"><input name="motto" placeholder="Dein Motto für ${esc(p.year || 2027)} (optional)"><button class="btn primary">Weiter</button></form>`}
    <div class="ob-label">Tippe eine Idee an:</div>
    <div class="chips">${TEMPLATES.map((t, i) => `<button class="chip-btn" data-action="h-new" data-tpl="${i}">${t.emoji} ${esc(t.name)}</button>`).join('')}</div>
    <button class="btn primary" data-action="h-new">＋ Eigene Gewohnheit</button>
    <button class="link" data-action="go" data-v="settings">Daten aus dem Zielplaner übernehmen →</button>
  </div>`;
}
forms['onboard'] = f => {
  const name = f.elements.name.value.trim(), motto = f.elements.motto.value.trim();
  mutate(() => { db.profile.name = name; if (motto) db.profile.motto = motto; }, name ? `Schön, dass du da bist, ${name} ✨` : null);
};

/* ---------- Stimmung ---------- */
function moodCard(k){
  const j = db.journal[k] || {}, isT = k === todayKey(), fut = k > todayKey();
  if (fut) return '';
  return `<section class="card mood">
    <div class="card-h"><div><h2>${isT ? 'Wie war dein Tag?' : 'Wie war der Tag?'}</h2><div class="sub">Ein Klick und ein Satz – mehr braucht’s nicht</div></div></div>
    <div class="moods">${MOODS.map(([e, l], i) => `<button class="${j.mood === i + 1 ? 'on' : ''}" data-action="mood" data-d="${k}" data-m="${i + 1}" title="${l}">${e}<small>${l}</small></button>`).join('')}</div>
    <textarea class="jinput" rows="2" data-jtext="${k}" placeholder="Ein Satz zu ${isT ? 'heute' : 'diesem Tag'} …">${esc(j.text || '')}</textarea>
    <button class="link" data-action="go" data-v="journal">📔 Zum Journal →</button>
  </section>`;
}
actions['mood'] = el => {
  const k = el.dataset.d, m = +el.dataset.m, j = db.journal[k] = db.journal[k] || {};
  j.mood = j.mood === m ? null : m;
  if (!j.mood && !j.text) delete db.journal[k];
  save(); if (modalOpen) needRender = true;
  $$(`.moods button[data-d="${k}"]`).forEach(b => b.classList.toggle('on', +b.dataset.m === (j.mood || 0)));
  if (j.mood) { haptic(10); if (j.mood >= 4) burst(...centerOf(el), MOODS[m - 1][2], 10); }
};
// Text automatisch speichern (ohne Neuzeichnen)
let jT;
document.addEventListener('input', e => {
  const k = e.target.dataset && e.target.dataset.jtext; if (!k) return;
  clearTimeout(jT);
  jT = setTimeout(() => {
    const t = e.target.value, j = db.journal[k] = db.journal[k] || {};
    j.text = t; if (!j.mood && !t.trim()) delete db.journal[k];
    save(); if (modalOpen) needRender = true;
  }, 500);
});

/* ---------- Serien ---------- */
function streakCard(){
  const list = activeHabits().map(h => ({ h, s:streakOf(h) })).filter(x => x.s.n > 0).sort((a, b) => b.s.n - a.s.n).slice(0, 5);
  if (!db.habits.length) return '';
  return `<section class="card streaks" id="streakCard">
    <div class="card-h"><div><h2>Deine Serien</h2><div class="sub">Nächster Meilenstein in Sicht</div></div></div>
    ${list.length ? list.map(({ h, s }) => {
      const nx = nextMilestone(s.n), prev = [...MILESTONES].reverse().find(m => m <= s.n) || 0, p = nx ? (s.n - prev) / (nx - prev) : 1;
      return `<div class="sk" style="--c:${h.color}"><span class="sk-emo">${esc(h.emoji)}</span>
        <div class="sk-body"><div class="sk-top"><b>${esc(h.name)}</b><span>🔥 ${s.n} ${s.unit}</span></div>
        <div class="sk-bar"><i style="width:${p * 100}%"></i></div>
        <small>${nx ? `noch ${nx - s.n} bis ${nx} ${s.weeks ? 'Wochen' : 'Tage'} 🏅` : 'Legende 👑'}${s.jokers ? ' · 🃏 Joker genutzt' : ''}</small></div></div>`;
    }).join('') : `<p class="hint">Hak heute etwas ab – morgen beginnt deine erste Serie 🔥</p>`}
  </section>`;
}

/* ---------- Ansicht ---------- */
views.today = () => {
  const k = ui.day, enter = todayEnter; todayEnter = false;
  return `${heroHTML(k)}
  ${k === todayKey() ? recapBanner() : ''}
  <div class="grid">
    <div class="main-col">
    ${db.habits.length || db.events.length || db.tasks.length ? agendaCard(k) : ''}
    <section class="card habits ${enter ? 'enter' : ''}">
      <div class="card-h wrap">
        <div><h2>Gewohnheiten</h2><div class="sub" id="habSub">${habitsSub(k)}</div></div>
        <span class="grow"></span>
        <div class="week" id="weekStrip">${weekStrip(k)}</div>
        ${db.habits.length && k <= todayKey() ? `<button class="icon-btn ${isPause(k) ? 'on' : ''}" data-action="pause-toggle" data-d="${k}" title="${isPause(k) ? 'Pause aufheben' : 'Pausentag (Urlaub, krank …)'}">🌴</button>` : ''}
      </div>
      <div id="habBody">${habitsBody(k)}</div>
    </section></div>
    <div class="side-col">${db.habits.length ? goalsCard() : ''}${moodCard(k)}${streakCard()}</div>
  </div>`;
};

/* Nach dem Abhaken: nur das Nötige neu zeichnen */
function paintAfter(h, k){
  clearCache();
  const el = $(`.habit[data-id="${h.id}"]`);
  if (el) { const i = el.style.getPropertyValue('--i'); el.outerHTML = tileHTML(h, k, i); }
  $('#heroRing') && ($('#heroRing').innerHTML = ringHTML(k));
  $('#lanterns') && ($('#lanterns').innerHTML = lanternsSVG(dayScore(k)));
  $('#sceneFx') && ($('#sceneFx').innerHTML = fireworksSVG(dayScore(k)));
  $('#heroStats') && ($('#heroStats').innerHTML = heroStats());
  $('#habSub') && ($('#habSub').innerHTML = habitsSub(k));
  $('#weekStrip') && ($('#weekStrip').innerHTML = weekStrip(k));
  const sc = $('#streakCard'); if (sc) sc.outerHTML = streakCard();
  const gc = $('#goalsCard'); if (gc) gc.outerHTML = goalsCard();
}
function changeVal(h, k, val, mini, ev){
  if (k > todayKey()) return toast('Das geht erst an dem Tag 😉');
  const before = dayScore(k).p, wasDone = creditOn(h, k) >= .999, gBefore = goalsReached();
  setVal(k, h.id, val, mini); save();
  if (ui.view === 'today') paintAfter(h, k); else if (modalOpen) needRender = true; else render();
  const nowDone = creditOn(h, k) >= .999, after = dayScore(k).p;
  if (nowDone && !wasDone) {
    haptic();
    const chk = $(`.habit[data-id="${h.id}"] .check`);
    if (chk) burst(...centerOf(chk), h.color);
    const s = streakOf(h);
    if (MILESTONES.includes(s.n) && s.n >= 7) setTimeout(() => toast(`🏅 ${s.n} ${s.unit} ${h.name} – Meilenstein!`), 400);
    else if (mini) toast('⚡ Mini-Version zählt – Serie gerettet!');
  }
  if (after >= .999 && !(before >= .999)) setTimeout(() => { celebrate(); toast('Perfekter Tag! 🎉'); }, 250);
  celebrateGoals(gBefore);
}
actions['h-toggle'] = (el, e) => {
  e.stopPropagation();
  const h = habitById(el.dataset.id), k = el.dataset.d, v = versionAt(h, k), done = creditOn(h, k) >= .999;
  if (qtyAsk(h, k)) return openQty(h, k);
  changeVal(h, k, done ? 0 : (v.amount || 1), false, e);
};
actions['h-mini'] = (el, e) => {
  e.stopPropagation();
  const h = habitById(el.dataset.id), k = el.dataset.d;
  if (modalOpen) closeModal();
  changeVal(h, k, versionAt(h, k).amount || 1, true, e);
};
// Mengen: ohne Tagesziel (oder schon erledigt) lieber eintragen statt blind setzen/löschen
function qtyAsk(h, k){
  const v = versionAt(h, k) || curVersion(h), done = creditOn(h, k) >= .999;
  return isQtyHabit(h) && k <= todayKey() && (done ? (logVal(k, h.id) || 0) > 0 && !isMini(k, h.id) : !v.amount);
}
actions['h-step'] = (el, e) => {
  e.stopPropagation();
  const h = habitById(el.dataset.id), k = el.dataset.d, v = versionAt(h, k), cur = logVal(k, h.id) || 0;
  changeVal(h, k, Math.max(0, cur + qtyStep(h, v) * +el.dataset.s), false, e);
};
actions['h-amt'] = (el, e) => { e.stopPropagation(); openQty(habitById(el.dataset.id), el.dataset.d); };
// Menge eintragen: große Zahl, Schnellknöpfe, Ziel-Hinweis
function openQty(h, k){
  if (k > todayKey()) return toast('Das geht erst an dem Tag 😉');
  const v = versionAt(h, k) || curVersion(h), val = logVal(k, h.id) || 0, st = qtyStep(h, v), g = habitGoal(h), gs = g && goalStatus(g);
  const chips = [...new Set(st <= 1 ? [1, 2, 5, 10] : [Math.max(1, Math.round(st / 2)), st, st * 2, st * 5])];
  const info = [v.amount ? `Tagesziel: ${fmtNum(v.amount)}` : '', gs ? `🎯 ${esc(g.title)}: ${fmtNum(gs.v)} / ${fmtNum(gs.t)}${gs.reached ? ' ✓' : ` – noch ${fmtNum(gs.t - gs.v)}`}` : ''].filter(Boolean).join('<br>');
  openModal('amt', `<form data-form="h-amt" data-id="${h.id}" data-d="${k}" style="--c:${h.color}"><header><div><h2>${esc(h.emoji)} ${esc(h.name)}</h2><small>${esc(dayTitle(k))}</small></div><button type="button" class="icon-btn" data-action="close">✕</button></header>
    <div class="mbody">
      <div class="qty-big"><button type="button" data-action="qty-add" data-n="-${st}" aria-label="minus ${st}">−</button>
        <label><input name="v" inputmode="decimal" value="${fmtNum(val)}" autocomplete="off" aria-label="Menge"><span>${esc(h.unit || 'Menge')}</span></label>
        <button type="button" data-action="qty-add" data-n="${st}" aria-label="plus ${st}">+</button></div>
      <div class="qty-chips">${chips.map(n => `<button type="button" class="chip-btn" data-action="qty-add" data-n="${n}">+${fmtNum(n)}</button>`).join('')}</div>
      ${info ? `<p class="hint center">${info}</p>` : ''}
    </div>
    <footer>${val ? `<button type="button" class="btn ghost" data-action="qty-zero">Auf 0</button>` : ''}<span class="grow"></span><button class="btn primary">Speichern</button></footer></form>`, 'small');
  if (!isNarrow()) setTimeout(() => { const i = $('#modalRoot [name=v]'); i && (i.focus(), i.select()); }, 50);
}
actions['qty-add'] = el => {
  const i = $('#modalRoot [name=v]'); let n = parseNum(i.value); if (!isFinite(n)) n = 0;
  i.value = fmtNum(Math.max(0, n + +el.dataset.n)); haptic(6);
  i.classList.remove('bump'); void i.offsetWidth; i.classList.add('bump');
};
actions['qty-zero'] = () => { $('#modalRoot [name=v]').value = '0'; $('#modalRoot form').requestSubmit(); };
forms['h-amt'] = f => {
  const h = habitById(f.dataset.id), k = f.dataset.d, n = parseNum(f.elements.v.value);
  if (!isFinite(n) || n < 0) return toast('Bitte eine Zahl eingeben');
  const old = logVal(k, h.id) || 0, wasMini = isMini(k, h.id);
  closeModal(); if (n === old) return;
  changeVal(h, k, n, false);
  toast(`${esc(h.emoji)} ${fmtNum(old)} → ${fmtNum(n)} ${h.unit || ''}`, () => changeVal(h, k, old, wasMini));
};
actions['day'] = el => { ui.day = el.dataset.d; render(); };
actions['pause-toggle'] = el => {
  const k = el.dataset.d || ui.day, on = isPause(k);
  if (modalOpen) closeModal();
  mutate(() => { db.pauses = on ? db.pauses.filter(x => x !== k) : [...db.pauses, k]; }, on ? 'Pause aufgehoben' : '🌴 Pausentag – gönn dir!');
};

/* ---------- Wischen zwischen Tagen (Handy) ---------- */
let swX = null, swY = 0;
document.addEventListener('touchstart', e => {
  if (ui.view !== 'today' || modalOpen || !e.target.closest('.habits')) { swX = null; return; }
  swX = e.touches[0].clientX; swY = e.touches[0].clientY;
}, { passive:true });
document.addEventListener('touchend', e => {
  if (swX == null) return;
  const dx = e.changedTouches[0].clientX - swX, dy = e.changedTouches[0].clientY - swY; swX = null;
  if (Math.abs(dx) < 70 || Math.abs(dy) > Math.abs(dx) * .6) return;
  const next = addDaysKey(ui.day, dx < 0 ? 1 : -1);
  if (next > addDaysKey(todayKey(), 7)) return;
  ui.day = next; render();
  const c = $('.habits'); if (c) c.classList.add(dx < 0 ? 'sw-l' : 'sw-r');
  haptic(8);
}, { passive:true });

/* ---------- Details einer Gewohnheit ---------- */
actions['h-open'] = (el, e) => {
  if (e.target.closest('button') && e.target.closest('button') !== el) return;
  openHabitSheet(el.dataset.id, el.dataset.d || ui.day);
};
function openHabitSheet(id, k){
  const h = habitById(id); if (!h) return;
  const st = streakOf(h), best = bestStreak(h), rate = habitRate(h), v = versionAt(h, k) || curVersion(h), done = creditOn(h, k) >= .999;
  const prog = h.programId && typeof tpProgram === 'function' && tpProgram(h.programId);
  openModal('habit', `<header class="hs-head" style="--c:${h.color}"><span class="hs-emo">${esc(h.emoji)}</span><div><h2>${esc(h.name)}</h2><small>${esc(rhythmLabel(h, v))} · ${slotLabel(h.slot)}</small></div>
      <button type="button" class="icon-btn" data-action="close">✕</button></header>
    <div class="mbody">
      <div class="nums"><div><b>🔥 ${st.n}</b><small>${st.weeks ? 'Wochen' : 'Tage'} Serie</small></div><div><b>🏆 ${best}</b><small>Rekord</small></div><div><b>${pct(rate)}</b><small>letzte 30 Tage</small></div></div>
      ${h.plan ? `<div class="plan"><small>Dein Wenn-Dann-Plan</small>${esc(h.plan)}</div>` : ''}
      <div class="heat-wrap"><small class="muted">Letzte 16 Wochen</small>${heatHTML(h, 16)}</div>
    </div>
    <footer>
      <button class="btn" data-action="h-edit" data-id="${h.id}">✎ Bearbeiten</button>
      <span class="grow"></span>
      ${prog ? `<button class="btn" data-action="pg-view" data-id="${h.programId}">▶ Training</button>` : ''}
      ${h.timer && !done && k <= todayKey() ? `<button class="btn" data-action="h-timer" data-id="${h.id}" data-d="${k}">⏱ ${h.timer} min</button>` : ''}
      ${!done && h.mini && k <= todayKey() ? `<button class="btn" data-action="h-mini" data-id="${h.id}" data-d="${k}">⚡ Mini</button>` : ''}
      ${k <= todayKey() ? `<button class="btn primary" data-action="h-sheet-toggle" data-id="${h.id}" data-d="${k}">${qtyAsk(h, k) ? (done ? '✎ Menge ändern' : '＋ Eintragen') : done ? '↺ Nicht erledigt' : '✓ Erledigt'}</button>` : ''}
    </footer>`, 'sheet');
}
actions['h-sheet-toggle'] = (el, e) => {
  const h = habitById(el.dataset.id), k = el.dataset.d;
  if (qtyAsk(h, k)) return openQty(h, k);          // ersetzt das Fenster direkt (kein Zurück-Gewackel)
  closeModal(); actions['h-toggle'](el, e);
};

// Kleines Wochenraster (Spalte = Woche, Zeile = Wochentag)
function heatHTML(h, weeks){
  const tk = todayKey(), start = addDays(monday(today()), -(weeks - 1) * 7);
  let cells = '';
  for (let w = 0; w < weeks; w++) for (let d = 0; d < 7; d++) {
    const k = dKey(addDays(start, w * 7 + d)), c = creditOn(h, k);
    const cls = k > tk || k < h.start ? 'f' : c >= .999 ? (isMini(k, h.id) ? 'mi' : 'd') : c > 0 ? 'p' : plannedOn(h, k) && k < tk ? 'm' : isPause(k) ? 'z' : '';
    cells += `<i class="${cls}" style="grid-column:${w + 1};grid-row:${d + 1}" title="${shortDate(k)}"${cls === 'f' ? '' : ` data-action="day-open" data-d="${k}"`}></i>`;
  }
  return `<div class="heat" style="--c:${h.color};grid-template-columns:repeat(${weeks},1fr)">${cells}</div>`;
}
