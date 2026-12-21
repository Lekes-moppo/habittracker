/* =========================================================
   „Gewohnheiten“: alle verwalten, sortieren, archivieren
   ========================================================= */
views.habits = () => {
  const act = activeHabits(), arch = db.habits.filter(isArchived);
  const used = new Set(db.habits.map(h => h.name.toLowerCase()));
  const ideas = TEMPLATES.map((t, i) => ({ t, i })).filter(x => !used.has(x.t.name.toLowerCase()));
  return `${viewHead('Gewohnheiten', `<button class="btn primary" data-action="h-new">＋ Neu</button>`)}
  <div class="grid">
    <section class="card span8">
      <div class="card-h"><div><h2>Aktiv</h2><div class="sub">${act.length} Gewohnheit${act.length === 1 ? '' : 'en'} · Reihenfolge mit ↑ ↓</div></div></div>
      ${act.length ? `<div class="rows">${act.map((h, i) => {
        const st = streakOf(h);
        return `<div class="row" style="--c:${h.color}">
          <button class="row-main" data-action="h-edit" data-id="${h.id}">
            <span class="row-emo">${esc(h.emoji)}</span>
            <span class="row-txt"><b>${esc(h.name)}</b><small>${esc(rhythmLabel(h))} · ${slotLabel(h.slot)}${h.timer ? ` · ⏱ ${h.timer} min` : ''}${h.mini ? ' · ⚡ Mini' : ''}${h.start > todayKey() ? ` · startet ${shortDate(h.start)}` : ''}</small></span>
            <span class="row-st">${st.n ? `🔥 ${st.n}` : ''}</span></button>
          <button class="icon-btn" data-action="h-move" data-id="${h.id}" data-d="-1" ${i ? '' : 'disabled'} aria-label="nach oben">↑</button>
          <button class="icon-btn" data-action="h-move" data-id="${h.id}" data-d="1" ${i < act.length - 1 ? '' : 'disabled'} aria-label="nach unten">↓</button>
        </div>`; }).join('')}</div>`
      : `<div class="empty small"><div class="big">🌱</div><p>Noch keine Gewohnheiten.</p><button class="btn primary" data-action="h-new">＋ Erste Gewohnheit anlegen</button></div>`}
    </section>
    <div class="side-col">
      ${act.length ? goalsCard() : ''}
      ${ideas.length ? `<section class="card"><div class="card-h"><div><h2>Ideen</h2><div class="sub">Antippen, anpassen, fertig</div></div></div>
        <div class="chips">${ideas.map(x => `<button class="chip-btn" data-action="h-new" data-tpl="${x.i}">${x.t.emoji} ${esc(x.t.name)}</button>`).join('')}</div></section>` : ''}
      <section class="card tips"><div class="card-h"><h2>So klappt’s</h2></div>
        <p>🌱 <b>Klein anfangen.</b> Lieber 3 Gewohnheiten jeden Tag als 10 halbherzig.</p>
        <p>⚡ <b>Mini-Version festlegen.</b> An schlechten Tagen zählt auch 1 Seite.</p>
        <p>🧭 <b>Wenn-Dann-Plan.</b> Häng die Gewohnheit an etwas, das du sowieso tust.</p>
        <p>💪 <b>Nie zweimal verpassen.</b> Ein Ausrutscher ist normal – nur nicht zwei hintereinander.</p>
      </section>
      ${arch.length ? `<section class="card"><div class="card-h"><div><h2>Archiv</h2><div class="sub">Erfolge bleiben in der Statistik</div></div></div>
        <div class="rows">${arch.map(h => `<div class="row dim" style="--c:${h.color}"><span class="row-main"><span class="row-emo">${esc(h.emoji)}</span>
          <span class="row-txt"><b>${esc(h.name)}</b><small>bis ${shortDate(h.end)}</small></span></span>
          <button class="btn sm" data-action="h-restore" data-id="${h.id}">Zurückholen</button>
          <button class="icon-btn" data-action="h-delete" data-id="${h.id}" aria-label="Endgültig löschen">🗑</button></div>`).join('')}</div></section>` : ''}
    </div>
  </div>`;
};
actions['h-move'] = el => {
  const list = activeHabits(), i = list.findIndex(h => h.id === el.dataset.id), j = i + +el.dataset.d;
  if (j < 0 || j >= list.length) return;
  mutate(() => {
    // Sortierung innerhalb der Tageszeit-Gruppen: Tageszeit des Nachbarn übernehmen, damit es sichtbar wandert
    if (list[j].slot !== list[i].slot) list[i].slot = list[j].slot;
    [list[i], list[j]] = [list[j], list[i]];
    list.forEach((h, n) => h.order = n);
  });
};
actions['h-restore'] = el => {
  const h = habitById(el.dataset.id);
  mutate(() => {
    const tk = todayKey(), v = curVersion(h);
    // Lücke im Archiv als Pause überspringen, damit die alten Tage nicht als verpasst zählen
    if (h.end && addDaysKey(h.end, 1) < tk) (h.breaks = h.breaks || []).push({ from:addDaysKey(h.end, 1), to:addDaysKey(tk, -1) });
    h.end = null; if (!v) return;
  }, `${h.emoji} ${h.name} ist zurück!`);
};
actions['h-delete'] = async el => {
  const h = habitById(el.dataset.id);
  if (!await ask(`„${h.name}“ endgültig löschen?\n\nAlle Einträge dieser Gewohnheit gehen verloren. Das kann man nicht rückgängig machen.`, { ok:'Endgültig löschen', danger:true })) return;
  mutate(() => {
    db.habits = db.habits.filter(x => x.id !== h.id);
    for (const o of [db.log, db.mini]) for (const k in o) { delete o[k][h.id]; if (!Object.keys(o[k]).length) delete o[k]; }
  }, 'Gelöscht');
};
