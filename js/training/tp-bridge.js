/* =========================================================
   Trainingsplayer ↔ Habit 2027 (Verbindungsstück)
   Der Trainingsplayer (aus dem Zielplaner übernommen) liegt als
   Vollbild-Ebene <div id="tp-app"> über der App.
     tpOpen / tpClose     Ebene öffnen und schließen
     tpApplyResult        fertiges Training → Verlauf + verknüpfte Gewohnheit abhaken
   Muss nach den übrigen tp-Dateien geladen werden.
   ========================================================= */
let tpIgnorePop = false;

function tpShow(){
  const root = tpRoot();
  if (!root.hidden) return;
  root.hidden = false;
  document.documentElement.classList.add('tp-open');
  history.pushState({ tp:1 }, '');                 // „Zurück“ schließt die Ebene statt die App
}
function tpOpen(view, extra = {}){
  tpShow();
  tpUI.eventId = null;
  tpGo(view, extra);
}
function tpClose(){
  const root = tpRoot(); if (root.hidden) return;
  if (tpRun && !tpRun.finished) { tpStopTimers(); tpWakeOff(); tpSayStop(); tpRun = null; }
  tpSheetClose();
  root.hidden = true; root.innerHTML = '';
  document.documentElement.classList.remove('tp-open');
  Object.assign(tpUI, { view:null, eventId:null, draft:null });
  if (history.state && history.state.tp) { tpIgnorePop = true; history.back(); }
  render();
}

/* ---------- Zurück-Taste (Android) und Esc ---------- */
addEventListener('popstate', () => {
  if (tpIgnorePop) { tpIgnorePop = false; return; }
  if (!tpIsOpen()) return;
  const v = tpUI.view, stay = () => history.pushState({ tp:1 }, '');
  if (tpSheetIsOpen()) { stay(); tpSheetClose(); return; }
  if (v === 'run')  { stay(); tpActions['tp-stop'](); return; }
  if (v === 'done') { stay(); return; }
  if (v === 'edit') { stay(); tpActions['tp-draft-cancel'](); return; }
  if (v === 'settings') { stay(); tpActions['tp-settings-back'](); return; }
  tpClose();
});
addEventListener('keydown', e => {
  if (!tpIsOpen()) return;
  e.stopPropagation();
  if (e.key !== 'Escape' || tp$('.tp-ask-back')) return;
  if (tpSheetIsOpen()) return tpSheetClose();
  const v = tpUI.view;
  if (v === 'program') tpClose();
  else if (v === 'settings') tpActions['tp-settings-back']();
  else if (v === 'edit') tpActions['tp-draft-cancel']();
}, true);

/* ---------- Fertiges Training ----------
   - landet im Trainings-Verlauf (db.trainings)
   - alle Übungen geschafft → verknüpfte Gewohnheiten sind für den Tag erledigt
   - die Notiz wandert ins Journal des Tages */
function tpApplyResult(res){
  const n = res.exercises.filter(x => x.done).length, all = n === res.exercises.length;
  tpClose();
  const linked = db.habits.filter(h => h.programId === res.programId && isActiveOn(h, res.date));
  const ticked = [];
  mutate(() => {
    db.trainings.push({ id:uid(), date:res.date, start:res.start, programId:res.programId, programName:res.programName,
      durationMin:res.durationMin, done:n, total:res.exercises.length, note:res.note || '' });
    if (all) linked.forEach(h => { if (creditOn(h, res.date) < .999) { setVal(res.date, h.id, versionAt(h, res.date).amount || 1, false); ticked.push(h); } });
    if (res.note) {
      const j = db.journal[res.date] = db.journal[res.date] || {};
      j.text = (j.text ? j.text.trimEnd() + '\n' : '') + '💪 ' + res.note;
    }
  }, all ? (ticked.length ? `💪 Geschafft – ${ticked[0].name} ist abgehakt!` : '💪 Training geschafft!') : 'Training gespeichert');
  if (all) celebrate();
}
function tpOnProgramSaved(){ /* nichts nachzuziehen */ }
function tpOnProgramDeleted(id){ db.habits.forEach(h => { if (h.programId === id) h.programId = null; }); }

/* Knöpfe der Ebene, die es hier nicht gibt (Einplanen in den Kalender) */
tpActions['tp-plan'] = () => {};
tpActions['tp-ev-details'] = () => {};

/* ---------- Knöpfe in der App, die den Trainingsplayer öffnen ---------- */
actions['pg-view'] = (el, e) => { e && e.stopPropagation(); dropModal(); tpOpen('program', { programId: el.dataset.id }); };
actions['pg-new']  = () => { dropModal(); tpShow(); tpActions['tp-new'](); };
actions['pg-edit'] = el => { dropModal(); tpShow(); tpActions['tp-edit'](el); };
actions['tp-voice'] = () => { dropModal(); tpOpen('settings', { backTo:null }); };

tpLoad();
