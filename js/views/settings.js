/* =========================================================
   „Einstellungen“: Profil, Cloud, Daten
   ========================================================= */
views.settings = () => {
  const p = db.profile, hasLocalZ = !!(localZielplaner() && localZielplaner().routines?.length);
  return `${viewHead('Einstellungen')}
  <div class="grid">
    <section class="card span6">
      <div class="card-h"><div><h2>Über dich</h2><div class="sub">Für die Begrüßung und dein Jahresmotto</div></div></div>
      <form class="form" data-form="profile">
        <label class="field"><span>Dein Name</span><input name="name" value="${esc(p.name)}" placeholder="z. B. Leo" autocomplete="given-name"></label>
        <label class="field"><span>Dein Motto</span><input name="motto" value="${esc(p.motto)}" placeholder="z. B. Jeden Tag ein bisschen" maxlength="60"></label>
        <label class="field"><span>Dein Jahr</span><input name="year" type="number" min="2020" max="2100" value="${esc(p.year)}" style="max-width:140px"></label>
        <button class="btn primary">Speichern</button>
      </form>
    </section>
    <section class="card span6">
      <div class="card-h"><div><h2>Cloud-Sync</h2><div class="sub">Deine Daten auf Handy und Laptop</div></div></div>
      <div id="cloudBox">${cloudBoxHTML()}</div>
    </section>
    <section class="card span6">
      <div class="card-h"><div><h2>Aus dem Zielplaner übernehmen</h2><div class="sub">Termine, offene Aufgaben, Routinen mit Serien, Trainingsprogramme</div></div></div>
      <p class="hint">Bestehende Einträge werden nicht überschrieben – du kannst das gefahrlos mehrmals machen. Der Zielplaner bleibt unverändert.</p>
      <div class="btn-row">
        ${typeof session !== 'undefined' && session ? `<button class="btn primary" data-action="mig-cloud">☁ Aus der Cloud</button>` : ''}
        ${hasLocalZ ? `<button class="btn" data-action="mig-local">💻 Aus diesem Browser</button>` : ''}
        <button class="btn" data-action="mig-file">📄 Aus einer Datei</button>
      </div>
    </section>
    <section class="card span6">
      <div class="card-h"><div><h2>Sicherung</h2><div class="sub">Alles als Datei speichern oder zurückholen</div></div></div>
      <div class="btn-row"><button class="btn" data-action="export">💾 Sicherung speichern</button><button class="btn" data-action="import">📂 Sicherung einspielen</button></div>
      <p class="hint" style="margin-top:14px">📱 <b>Als App installieren:</b> am Handy im Browser-Menü „Zum Startbildschirm hinzufügen“ bzw. „App installieren“ wählen.</p>
    </section>
  </div>`;
};
forms['profile'] = f => {
  const y = parseInt(f.elements.year.value, 10);
  mutate(() => { db.profile.name = f.elements.name.value.trim(); db.profile.motto = f.elements.motto.value.trim(); if (y >= 2020 && y <= 2100) db.profile.year = y; }, 'Gespeichert ✓');
};
