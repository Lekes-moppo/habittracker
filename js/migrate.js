/* =========================================================
   Daten aus dem alten Zielplaner übernehmen
   Quellen: Cloud (Tabelle „plans“, gleiches Konto), dieser Browser
   (localStorage „zielplaner.v2“) oder eine Sicherungsdatei.
   Übernommen werden Routinen (→ Gewohnheiten, gleiche IDs),
   ihr Protokoll, Pausentage und Trainingsprogramme.
   Bereits vorhandene Einträge werden nie überschrieben.
   ========================================================= */
function slotFromTime(t){
  if (!t) return 'any';
  const h = +String(t).split(':')[0];
  return h < 11 ? 'morning' : h < 17 ? 'day' : 'evening';
}
function fromZielplaner(z){
  if (!z || z.version !== 2 || !Array.isArray(z.routines)) return null;
  const habits = z.routines.filter(r => r && r.id && Array.isArray(r.versions) && r.versions.length).map((r, i) => ({
    id:r.id, name:r.name || 'Gewohnheit', emoji:r.emoji || '🌱', color:r.color || COLORS[i % COLORS.length],
    slot:slotFromTime(r.time), unit:r.unit || '', mini:'', plan:'', programId:r.programId || null,
    start:r.start, end:r.end || null, breaks:Array.isArray(r.breaks) ? r.breaks : [], order:i, createdAt:r.createdAt || Date.now(),
    versions:r.versions.map(v => ({ from:v.from, kind: ['days', 'interval', 'weekly'].includes(v.kind) ? v.kind : 'days',
      days:Array.isArray(v.days) ? v.days : [...ALL_DAYS], every:v.every || 1, anchor:v.anchor || r.start, perWeek:v.perWeek || 3, amount:v.amount || 0 })),
  }));
  const ids = new Set(habits.map(h => h.id)), log = {};
  let entries = 0;
  for (const k in z.log || {}) for (const id in z.log[k]) if (ids.has(id)) { (log[k] = log[k] || {})[id] = z.log[k][id]; entries++; }
  const programs = (z.programs || []).filter(p => Array.isArray(p.exercises) && p.exercises.length && p.exercises.every(e => e.type));
  return { habits, log, entries, pauses:Array.isArray(z.pauses) ? z.pauses : [], programs };
}
function applyMigration(m){
  let nH = 0, nP = 0;
  mutate(() => {
    for (const h of m.habits) if (!habitById(h.id)) { db.habits.push({ ...h, order:db.habits.length }); nH++; }
    for (const k in m.log) for (const id in m.log[k]) if (logVal(k, id) == null) (db.log[k] = db.log[k] || {})[id] = m.log[k][id];
    db.pauses = [...new Set([...db.pauses, ...m.pauses])].sort();
    for (const p of m.programs) if (!db.programs.some(x => x.id === p.id)) { db.programs.push(p); nP++; }
    if (m.programs.length) db.tpSamplesAdded = true;
  });
  toast(`✓ ${nH} Gewohnheit${nH === 1 ? '' : 'en'}${nP ? ` und ${nP} Trainingsprogramm${nP === 1 ? '' : 'e'}` : ''} übernommen`);
  if (nH) celebrate();
}
async function offerMigration(z, source){
  const m = fromZielplaner(z);
  if (!m || !m.habits.length) { toast('Keine Zielplaner-Daten gefunden'); return false; }
  const ok = await ask(`Im Zielplaner (${source}) gefunden:\n\n🌱 ${m.habits.length} Routinen mit ${m.entries} Einträgen\n🌴 ${m.pauses.length} Pausentage\n🏋️ ${m.programs.length} Trainingsprogramme\n\nAlles übernehmen? Deine Serien laufen weiter. Der Zielplaner selbst bleibt unverändert.`,
    { ok:'Übernehmen', title:'Zielplaner-Daten übernehmen' });
  if (ok) applyMigration(m);
  return ok;
}
const localZielplaner = () => { try { return JSON.parse(localStorage.getItem('zielplaner.v2')); } catch (e) { return null; } };

actions['mig-local'] = () => offerMigration(localZielplaner(), 'dieser Browser');
actions['mig-cloud'] = async () => {
  if (!sb || !session) return toast('Erst in der Cloud anmelden');
  const { data, error } = await sb.from('plans').select('data').maybeSingle();
  if (error) return toast('Zielplaner-Daten konnten nicht geladen werden');
  offerMigration(data && data.data, 'Cloud');
};
actions['mig-file'] = () => { importMode = 'zielplaner'; $('#importFile').click(); };

/* ---------- Sicherung als Datei ---------- */
let importMode = 'backup';
actions['export'] = () => {
  const blob = new Blob([JSON.stringify(db, null, 1)], { type:'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = `habit2027-sicherung-${todayKey()}.json`;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast('💾 Sicherung gespeichert');
};
actions['import'] = () => { importMode = 'backup'; $('#importFile').click(); };
async function importFile(file){
  let data;
  try { data = JSON.parse(await file.text()); } catch (e) { return toast('Die Datei konnte nicht gelesen werden'); }
  if (importMode === 'zielplaner' || (data && data.version === 2 && data.routines)) return offerMigration(data, 'Datei');
  if (!data || data.version !== 1 || !Array.isArray(data.habits)) return toast('Das ist keine Habit-2027-Sicherung');
  if (!await ask('Sicherung einspielen?\n\nDeine aktuellen Daten werden dabei komplett ersetzt.', { ok:'Ersetzen', danger:true })) return;
  db = ensureDb(data); save(); render(); toast('✓ Sicherung eingespielt');
}
