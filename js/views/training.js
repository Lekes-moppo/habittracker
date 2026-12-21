/* =========================================================
   „Training“: Programme (geführtes Training mit Ansagen) + Verlauf
   Der eigentliche Player liegt in js/training/ (aus dem Zielplaner).
   ========================================================= */
views.training = () => {
  const progs = [...(db.programs || [])].sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
  const hist = [...db.trainings].sort((a, b) => (b.date + b.start).localeCompare(a.date + a.start));
  const tk = todayKey(), wk = weekDays(wKey(today())), monthKey = tk.slice(0, 7);
  const thisWeek = hist.filter(t => t.date >= wk[0] && t.date <= wk[6]).length;
  const minMonth = hist.filter(t => t.date.startsWith(monthKey)).reduce((a, t) => a + (t.durationMin || 0), 0);
  const linked = id => db.habits.filter(h => h.programId === id && !isArchived(h));
  return `${viewHead('Training', `<button class="icon-btn" data-action="tp-voice" title="Stimme & Ablauf">🔊</button><button class="btn primary" data-action="pg-new">＋ Programm</button>`)}
  <div class="grid">
    <div class="span8">
      <div class="tr-stats"><div class="card"><b>${thisWeek}</b><small>Trainings diese Woche</small></div><div class="card"><b>${minMonth}</b><small>Minuten im ${MONTHS[+monthKey.slice(5) - 1]}</small></div><div class="card"><b>${hist.length}</b><small>insgesamt</small></div></div>
      ${progs.length ? `<div class="pg-grid">${progs.map(p => {
        const last = hist.find(t => t.programId === p.id), cnt = hist.filter(t => t.programId === p.id).length, ln = linked(p.id);
        return `<section class="card pg">
          <button class="pg-main" data-action="pg-view" data-id="${p.id}">
            <span class="pg-emo">${esc(p.emoji || '💪')}</span>
            <b>${esc(p.name)}</b>
            <small>${p.exercises.length} Übungen · ca. ${tpProgramMinutes(p)} min</small>
            <small class="muted">${cnt ? `${cnt}× gemacht · zuletzt ${esc(dayTitle(last.date))}` : 'noch nicht gemacht'}</small>
            ${ln.length ? `<span class="pg-link">${ln.map(h => esc(h.emoji + ' ' + h.name)).join(', ')} wird abgehakt</span>` : ''}
          </button>
          <div class="pg-btns"><button class="btn primary" data-action="pg-view" data-id="${p.id}">▶ Starten</button><button class="icon-btn" data-action="pg-edit" data-id="${p.id}" aria-label="Bearbeiten">✎</button></div>
        </section>`; }).join('')}</div>`
      : `<section class="card"><div class="empty small"><div class="big">🏋️</div><p>Leg ein Programm mit deinen Übungen an. Beim Training sagt dir eine Stimme jede Übung an und zählt mit.</p><button class="btn primary" data-action="pg-new">＋ Erstes Programm</button></div></section>`}
    </div>
    <div class="side-col">
      <section class="card tips"><div class="card-h"><h2>Tipp</h2></div>
        <p>🔗 Verknüpfe ein Programm mit einer Gewohnheit (Gewohnheit bearbeiten → Trainingsprogramm). Dann erscheint dort ein ▶, und nach dem Training ist sie automatisch abgehakt.</p></section>
      <section class="card"><div class="card-h"><div><h2>Verlauf</h2><div class="sub">${hist.length ? 'Deine letzten Trainings' : 'Noch keine Trainings'}</div></div></div>
        ${hist.length ? `<div class="rows">${hist.slice(0, 12).map(t => { const p = (db.programs || []).find(x => x.id === t.programId);
          return `<div class="row"><span class="row-main"><span class="row-emo">${esc(p ? p.emoji : '💪')}</span><span class="row-txt"><b>${esc(t.programName)}</b>
            <small>${esc(dayTitle(t.date))}${t.date < addDaysKey(tk, -1) ? '' : ''}, ${esc(t.start)} · ${t.durationMin} min · ${t.done}/${t.total} Übungen</small>${t.note ? `<small class="muted">„${esc(t.note)}“</small>` : ''}</span>
            <span class="row-st">${t.done === t.total ? '✅' : '👍'}</span></span></div>`; }).join('')}</div>` : `<p class="hint">Fertige Trainings landen hier.</p>`}
      </section>
    </div>
  </div>`;
};
