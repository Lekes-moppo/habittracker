/* =========================================================
   „Statistik“: Mein Jahr in Pixeln, Monate, Stimmung,
   und eine Karte pro Gewohnheit (Serie, Rekord, Raster)
   ========================================================= */
function pixLevel(k){
  const tk = todayKey(), d = dayScore(k);
  if (k > tk) return 'f';
  if (d.pause) return 'z';
  if (d.p == null) return 'e';
  if (k === tk && d.p < .999) return d.p > 0 ? 'l2' : 'e';
  return d.p >= .999 ? 'l4' : d.p >= .6 ? 'l3' : d.p >= .3 ? 'l2' : d.p > 0 ? 'l1' : 'l0';
}
function yearPixels(y){
  const tk = todayKey();
  let html = '';
  for (let m = 0; m < 12; m++) {
    const mk = `${y}-${pad(m + 1)}`, n = monthDays(mk);
    html += `<span class="m">${MONTHS_SHORT[m]}</span>`;
    for (let d = 1; d <= 31; d++) {
      if (d > n) { html += '<i class="x"></i>'; continue; }
      const k = `${mk}-${pad(d)}`, lv = pixLevel(k), s = dayScore(k), j = db.journal[k];
      const tip = `${shortDate(k)}${s.pause ? ' · Pause' : s.total ? ` · ${s.nDone}/${s.total}` : ''}${j && j.mood ? ' · ' + MOODS[j.mood - 1][0] : ''}`;
      html += `<i class="${lv} ${k === tk ? 't' : ''}" ${lv === 'f' ? '' : `data-action="day-open" data-d="${k}"`} title="${tip}"></i>`;
    }
  }
  return html;
}
actions['goto-day'] = el => { ui.day = el.dataset.d; todayEnter = true; go('today'); };
actions['year'] = el => { ui.statsYear = +el.dataset.y; render(); };

views.stats = () => {
  const tk = todayKey(), y = ui.statsYear || today().getFullYear();
  const a = `${y}-01-01`, b = `${y}-12-31`, ps = periodStats(a, b);
  const moods = Object.entries(db.journal).filter(([k, j]) => k.startsWith(y + '') && j.mood);
  const jCount = Object.entries(db.journal).filter(([k, j]) => k.startsWith(y + '') && (j.mood || (j.text || '').trim())).length;
  const best = Math.max(0, ...db.habits.map(bestStreak));
  const yearSel = (y === today().getFullYear() ? `<button class="btn" data-action="recap" data-m="${tk.slice(0, 7)}">✨ Rückblick</button>` : '') + `<div class="yr"><button class="icon-btn" data-action="year" data-y="${y - 1}" aria-label="Jahr zurück">‹</button><b>${y}</b><button class="icon-btn" data-action="year" data-y="${y + 1}" aria-label="Jahr vor">›</button></div>`;
  const future = a > tk;

  // Monate
  const bars = MONTHS_SHORT.map((l, m) => {
    const mk = `${y}-${pad(m + 1)}`, s = periodStats(mk + '-01', mk + '-' + pad(monthDays(mk)));
    return `<div class="mb ${mk === tk.slice(0, 7) ? 'cur' : ''}" ${s.n ? `data-action="recap" data-m="${mk}" title="Rückblick ${MONTHS[m]}"` : ''}><span class="mb-v">${s.avg == null ? '' : Math.round(s.avg * 100)}</span><div class="mb-bar"><i style="height:${(s.avg || 0) * 100}%"></i></div><small>${l}</small></div>`;
  }).join('');

  // Stimmung im Jahr
  const mCount = [0, 0, 0, 0, 0]; moods.forEach(([, j]) => mCount[j.mood - 1]++);
  const mTot = moods.length;

  const habits = db.habits.filter(h => h.start <= b && (!h.end || h.end >= a)).sort(bySlot);
  return `${viewHead('Statistik', yearSel)}
  <div class="grid">
    <section class="card year span8">
      <div class="card-h wrap"><div><h2>Mein ${y}</h2><div class="sub">${future ? `Noch ${daysBetween(tk, a)} Tage – dann füllt sich hier Tag für Tag dein Jahr ✨` : 'Jeder Tag ein Pixel – je heller, desto mehr geschafft. Tippe einen Tag an, um ihn anzusehen oder nachzutragen.'}</div></div>
        <span class="grow"></span>
        <div class="ystats"><span class="ystat">✅ Perfekte Tage <b>${ps.perfect}</b></span><span class="ystat">⭐ Durchschnitt <b>${pct(ps.avg)}</b></span>
          <span class="ystat">🏆 Längste Serie <b>${best}</b></span><span class="ystat">🌴 Pausen <b>${ps.pauses}</b></span><span class="ystat">📔 Journal <b>${jCount}</b></span></div></div>
      <div class="pix">${yearPixels(y)}</div>
      <div class="legend">wenig <i class="l1"></i><i class="l2"></i><i class="l3"></i><i class="l4"></i> alles geschafft <span class="gap"></span><i class="z"></i> Pausentag <span class="gap"></span><i class="l0"></i> nichts geschafft</div>
    </section>
    <div class="side-col">
    ${yearGoals(y).length ? goalsCard(y) : ''}
    <section class="card">
      <div class="card-h"><div><h2>Monate</h2><div class="sub">Antippen für den Rückblick als Story</div></div></div>
      <div class="months">${bars}</div>
    </section>
    <section class="card">
      <div class="card-h"><div><h2>Stimmung</h2><div class="sub">${mTot ? `${mTot} Tage eingetragen` : 'Noch keine Einträge'}</div></div></div>
      ${mTot ? `<div class="mood-bars">${MOODS.map(([e, l, c], i) => `<div class="mdb"><span>${e}</span><div class="mdb-bar"><i style="width:${mCount[i] / mTot * 100}%;background:${c}"></i></div><b>${mCount[i]}</b></div>`).join('')}</div>`
        : `<p class="hint">Trag auf „Heute“ ein, wie dein Tag war – hier siehst du dann dein Stimmungsjahr.</p>`}
    </section>
    </div>
    ${habits.length ? `<div class="span12 hs-grid">${habits.map(h => habitStatCard(h, y)).join('')}</div>` : ''}
  </div>`;
};
function habitStatCard(h, y){
  const st = streakOf(h), best = bestStreak(h), rate = habitRate(h), n = doneCount(h, `${y}-01-01`, `${y}-12-31`);
  return `<section class="card hs ${isArchived(h) ? 'dim' : ''}" style="--c:${h.color}" data-action="h-open" data-id="${h.id}" data-d="${todayKey()}" tabindex="0" role="button" aria-label="${esc(h.name)} – Details">
    <div class="hs-top"><span class="hs-emo">${esc(h.emoji)}</span><div><b>${esc(h.name)}</b><small>${esc(rhythmLabel(h))}${isArchived(h) ? ' · archiviert' : ''}</small></div></div>
    <div class="nums"><div><b>🔥 ${st.n}</b><small>Serie</small></div><div><b>🏆 ${best}</b><small>Rekord</small></div><div><b>${pct(rate)}</b><small>30 Tage</small></div><div><b>${n}</b><small>mal ${y}</small></div></div>
    ${heatHTML(h, 20)}
  </section>`;
}
