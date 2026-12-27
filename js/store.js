/* =========================================================
   Datenhaltung
   db = {
     version: 1,
     habits:   [ Habit ],
     log:      { "JJJJ-MM-TT": { habitId: Wert } },   // 1 = erledigt, Zahl = Menge
     mini:     { "JJJJ-MM-TT": { habitId: 1 } },      // an dem Tag per Mini-Version erledigt
     journal:  { "JJJJ-MM-TT": { mood: 1–5, text } },  // „Wie war dein Tag?“
     pauses:   [ "JJJJ-MM-TT" ],                       // Pausentage zählen nicht, Serien laufen weiter
     programs: [ Trainingsprogramm ],                  // Format siehe js/training/tp-store.js
     trainings:[ { id, date, start, programId, programName, durationMin, done, total, note } ],
     goals:    [ Ziel ]  (Format siehe js/goals.js)
     events:   [ Termin ], tasks: [ Aufgabe ]          // Format siehe js/plan.js
     profile:  { name, motto, year },
     savedAt
   }
   Habit = { id, name, emoji, color, slot:'morning'|'day'|'evening'|'any', unit,
             mini (Mini-Version, Text), plan (Wenn-Dann-Plan, Text), programId,
             start, end (letzter aktiver Tag, null = läuft), breaks:[{ from, to }], order, createdAt,
             versions:[ { from, kind:'days'|'interval'|'weekly', days, every, anchor, perWeek, amount } ] }
   Ändert sich der Rhythmus, entsteht eine neue Version ab heute –
   vergangene Tage bleiben so, wie sie damals geplant waren.
   ========================================================= */
const KEY = 'habit2027.v1', UIKEY = 'habit2027.v1.ui';

function emptyDb(){
  return { version:1, habits:[], log:{}, mini:{}, journal:{}, pauses:[], programs:[], trainings:[], goals:[], events:[], tasks:[],
    profile:{ name:'', motto:'', year:2027 }, savedAt:0 };
}
function ensureDb(d){
  if (!d || typeof d !== 'object' || d.version !== 1) d = emptyDb();
  for (const k of ['habits', 'pauses', 'programs', 'trainings', 'goals', 'events', 'tasks']) if (!Array.isArray(d[k])) d[k] = [];
  for (const k of ['log', 'mini', 'journal']) if (!d[k] || typeof d[k] !== 'object' || Array.isArray(d[k])) d[k] = {};
  d.profile = Object.assign({ name:'', motto:'', year:2027 }, d.profile || {});
  return d;
}
function loadDb(){ try { return ensureDb(JSON.parse(localStorage.getItem(KEY))); } catch (e) { return emptyDb(); } }
let db = loadDb();

// silent = keine echte Nutzeränderung (kein Upload, kein neuer Zeitstempel)
function save(silent){
  if (!silent) db.savedAt = Date.now();
  try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { console.warn(e); }
  if (!silent && typeof markDirty === 'function') markDirty();
}
// Ändern → speichern → neu zeichnen → optional Hinweis
function mutate(fn, msg){ fn(); save(); render(); if (msg) toast(msg); }

const ui = Object.assign({ view:'today' }, (() => { try { return JSON.parse(localStorage.getItem(UIKEY)) || {}; } catch (e) { return {}; } })());
ui.day = todayKey();          // angezeigter Tag in „Heute“
ui.statsYear = null;          // Jahr in „Statistik“ (null = aktuelles)
ui.jMonth = null;             // Monat im Journal (null = aktueller)
ui.theme = 'dark';            // für den Trainingsplayer
function saveUI(){ try { localStorage.setItem(UIKEY, JSON.stringify({ view:ui.view, calMode:ui.calMode, calSide:ui.calSide })); } catch (e) {} }
