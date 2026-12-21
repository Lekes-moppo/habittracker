/* =========================================================
   „Journal“: Stimmung + ein paar Sätze pro Tag
   Gleiche Daten wie „Wie war dein Tag?“ auf „Heute“ (db.journal)
   ========================================================= */
views.journal = () => {
  const tk = todayKey(), mk = ui.jMonth || tk.slice(0, 7), [y, m] = mk.split('-').map(Number);
  const first = parseD(mk + '-01'), n = monthDays(mk), lead = wdIdx(first);
  const prev = mKey(new Date(y, m - 2, 1)), next = mKey(new Date(y, m, 1));
  let cells = WDS.map(d => `<span class="cal-wd">${d}</span>`).join('') + '<span></span>'.repeat(lead);
  for (let d = 1; d <= n; d++) {
    const k = `${mk}-${pad(d)}`, j = db.journal[k] || {}, s = dayScore(k), fut = k > tk;
    const c = j.mood ? MOODS[j.mood - 1][2] : null;
    cells += `<button class="cal-d ${fut ? 'fut' : ''} ${k === tk ? 'today' : ''} ${j.text && j.text.trim() ? 'txt' : ''}" ${fut ? 'disabled' : `data-action="j-open" data-d="${k}"`} style="${c ? `--mc:${c}` : ''}">
      <small>${d}</small><span>${j.mood ? MOODS[j.mood - 1][0] : s.p >= .999 ? '✨' : ''}</span></button>`;
  }
  const entries = Object.keys(db.journal).filter(k => k.startsWith(mk) && ((db.journal[k].text || '').trim() || db.journal[k].mood)).sort().reverse();
  const head = `<div class="yr"><button class="icon-btn" data-action="j-month" data-m="${prev}" aria-label="Monat zurück">‹</button><b>${MONTHS[m - 1]} ${y}</b><button class="icon-btn" data-action="j-month" data-m="${next}" aria-label="Monat vor">›</button></div>`;
  return `${viewHead('Journal', head)}
  <div class="grid">
    <section class="card span5 jcal-card">
      <div class="card-h"><div><h2>Stimmungs-Kalender</h2><div class="sub">Tag antippen zum Schreiben</div></div></div>
      <div class="jcal">${cells}</div>
      <button class="btn primary full" data-action="j-open" data-d="${tk}">✍️ Heute schreiben</button>
    </section>
    <section class="card span7">
      <div class="card-h"><div><h2>Einträge</h2><div class="sub">${entries.length ? `${entries.length} im ${MONTHS[m - 1]}` : 'Noch nichts geschrieben'}</div></div></div>
      ${entries.length ? `<div class="jlist">${entries.map(k => {
        const j = db.journal[k], s = dayScore(k), tr = db.trainings.filter(t => t.date === k);
        return `<button class="je" data-action="j-open" data-d="${k}" style="--mc:${j.mood ? MOODS[j.mood - 1][2] : 'var(--line2)'}">
          <span class="je-mood">${j.mood ? MOODS[j.mood - 1][0] : '📝'}</span>
          <span class="je-body"><b>${esc(dayTitle(k))}${k === todayKey() || k === addDaysKey(todayKey(), -1) ? ' · ' + shortDate(k) : ''}</b>
            ${j.text && j.text.trim() ? `<span class="je-text">${esc(j.text)}</span>` : ''}
            <span class="je-tags">${s.total ? `<em>✓ ${s.nDone}/${s.total}</em>` : ''}${s.pause ? '<em>🌴 Pause</em>' : ''}${tr.map(t => `<em>🏋️ ${esc(t.programName)}</em>`).join('')}</span></span></button>`;
      }).join('')}</div>`
      : `<div class="empty small"><div class="big">📔</div><p>Schreib einen Satz pro Tag – in einem Jahr hast du ein ganzes Buch über dein ${y}.</p></div>`}
    </section>
  </div>`;
};
actions['j-month'] = el => { ui.jMonth = el.dataset.m; render(); };
actions['j-open'] = el => {
  const k = el.dataset.d, j = db.journal[k] || {}, s = dayScore(k);
  const done = dayHabits(k).filter(h => creditOn(h, k) >= .999);
  openModal('journal', `<form data-form="journal" data-d="${k}">
    <header><div><h2>${esc(dayTitle(k))}</h2><small>${longDate(k)}${s.total ? ` · ${s.nDone}/${s.total} geschafft` : ''}</small></div><button type="button" class="icon-btn" data-action="close">✕</button></header>
    <div class="mbody">
      <div class="moods">${MOODS.map(([e, l], i) => `<button type="button" class="${j.mood === i + 1 ? 'on' : ''}" data-action="j-mood" data-m="${i + 1}">${e}<small>${l}</small></button>`).join('')}</div>
      <input type="hidden" name="mood" value="${j.mood || ''}">
      <textarea name="text" rows="7" placeholder="Was war schön? Was hast du gelernt? Wofür bist du dankbar?">${esc(j.text || '')}</textarea>
      ${done.length ? `<div class="je-tags">${done.map(h => `<em style="--c:${h.color}">${esc(h.emoji + ' ' + h.name)}</em>`).join('')}</div>` : ''}
    </div>
    <footer>${db.journal[k] ? `<button type="button" class="btn ghost danger-text" data-action="j-del" data-d="${k}">Löschen</button>` : ''}<span class="grow"></span>
      <button type="button" class="btn" data-action="close">Abbrechen</button><button class="btn primary">Speichern</button></footer>
  </form>`, 'sheet');
  setTimeout(() => $('#modalRoot textarea')?.focus(), 80);
};
actions['j-mood'] = el => {
  const f = el.closest('form'), m = +el.dataset.m, cur = +f.elements.mood.value;
  f.elements.mood.value = cur === m ? '' : m;
  $$('.moods button', f).forEach(b => b.classList.toggle('on', +b.dataset.m === +f.elements.mood.value));
};
forms['journal'] = f => {
  const k = f.dataset.d, mood = +f.elements.mood.value || null, text = f.elements.text.value;
  needRender = true;
  if (!mood && !text.trim()) delete db.journal[k]; else db.journal[k] = { mood, text };
  save(); closeModal(); toast('📔 Gespeichert');
};
actions['j-del'] = async el => {
  if (!await ask('Diesen Eintrag löschen?', { ok:'Löschen', danger:true })) return;
  delete db.journal[el.dataset.d]; save(); needRender = true; closeModal();
};
