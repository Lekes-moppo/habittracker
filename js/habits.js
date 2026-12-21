/* =========================================================
   Gewohnheiten: Rhythmus, Abhaken, Serien, Auswertung

   Tagesquote (Ring, Jahr in Pixeln):
     alle an diesem Tag fest geplanten Gewohnheiten (Mengen anteilig)
     + „X-mal pro Woche“-Gewohnheiten, die an dem Tag erledigt wurden.
     Flexible Gewohnheiten drücken den Tag also nie runter.
   Serie: wie oft in Folge geschafft. Joker: ein verpasster Tag pro
     Kalenderwoche lässt die Serie nicht reißen (zählt aber nicht mit).
     Pausentage werden übersprungen. Wochen-Gewohnheiten zählen in Wochen.
   ========================================================= */
const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];
const SLOTS = [['morning', '🌅', 'Morgens'], ['day', '☀️', 'Tagsüber'], ['evening', '🌙', 'Abends'], ['any', '✨', 'Jederzeit']];
const slotIdx = s => { const i = SLOTS.findIndex(x => x[0] === s); return i < 0 ? 3 : i; };
const COLORS = ['#ff8fb8', '#ffb27a', '#ffd27a', '#73e0bf', '#7cc4ff', '#9d8cff', '#c79bff', '#ff8a8a'];
const MILESTONES = [3, 7, 14, 21, 30, 50, 66, 100, 150, 200, 250, 300, 365, 500, 730, 1000];

const habitById  = id => db.habits.find(h => h.id === id);
const curVersion = h => h.versions[h.versions.length - 1];
function versionAt(h, k){ let v = null; for (const x of h.versions) { if (x.from <= k) v = x; else break; } return v; }
const breakOn    = (h, k) => (h.breaks || []).find(b => k >= b.from && (!b.to || k <= b.to)) || null;
const isArchived = h => !!h.end && h.end < todayKey();
const isActiveOn = (h, k) => k >= h.start && (!h.end || k <= h.end) && !!versionAt(h, k) && !breakOn(h, k);
const isPause    = k => db.pauses.includes(k);
// Erfasst Mengen? (mit Tagesziel = v.amount, oder nur zählen = h.count)
const isQtyHabit = h => !!(h.count || h.versions.some(v => v.amount));
function qtyStep(h, v){
  if (h.step > 0) return h.step;
  const a = (v || curVersion(h)).amount;
  return !a ? 10 : a <= 20 ? 1 : a <= 100 ? 5 : a <= 2000 ? 50 : 500;
}
const logVal     = (k, id) => db.log[k] ? db.log[k][id] : undefined;
const isMini     = (k, id) => !!(db.mini[k] && db.mini[k][id]);
const activeHabits = () => db.habits.filter(h => !isArchived(h)).sort(bySlot);
const bySlot = (a, b) => slotIdx(a.slot) - slotIdx(b.slot) || (a.order ?? 0) - (b.order ?? 0);

// Fest eingeplant an diesem Tag? (feste Wochentage oder alle X Tage)
function plannedOn(h, k){
  if (!isActiveOn(h, k) || isPause(k)) return false;
  const v = versionAt(h, k);
  if (v.kind === 'days') return v.days.includes(wdIdx(parseD(k)));
  if (v.kind === 'interval') { const n = daysBetween(v.anchor || h.start, k); return n >= 0 && n % Math.max(1, v.every) === 0; }
  return false;
}
// „X-mal pro Woche“ und an diesem Tag aktiv
const flexOn = (h, k) => isActiveOn(h, k) && !isPause(k) && versionAt(h, k).kind === 'weekly';

// Wie viel ist an diesem Tag geschafft? 0 … 1
function creditOn(h, k){
  const val = logVal(k, h.id); if (val == null) return 0;
  if (isMini(k, h.id)) return 1;
  const v = versionAt(h, k) || curVersion(h);
  return v.amount ? clamp(val / v.amount) : (val ? 1 : 0);
}
function setVal(k, id, val, mini){
  const drop = (o) => { if (o[k]) { delete o[k][id]; if (!Object.keys(o[k]).length) delete o[k]; } };
  if (!val) { drop(db.log); drop(db.mini); return; }
  (db.log[k] = db.log[k] || {})[id] = val;
  if (mini) (db.mini[k] = db.mini[k] || {})[id] = 1; else drop(db.mini);
}

// Was steht an diesem Tag an?
function dayHabits(k){
  if (isPause(k)) return [];
  return db.habits.filter(h => plannedOn(h, k) || flexOn(h, k)).sort(bySlot);
}

/* ---------- Zwischenspeicher (wird bei jedem Zeichnen geleert) ---------- */
let calcCache = new Map();
function clearCache(){ calcCache = new Map(); }
function cached(key, fn){ if (calcCache.has(key)) return calcCache.get(key); const v = fn(); calcCache.set(key, v); return v; }

/* ---------- Tagesquote ---------- */
function dayScore(k){
  return cached('d' + k, () => {
    if (isPause(k)) return { pause:true, p:null, done:0, total:0, nDone:0 };
    let done = 0, total = 0, nDone = 0;
    for (const h of db.habits) {
      if (plannedOn(h, k)) { const c = creditOn(h, k); total++; done += c; if (c >= .999) nDone++; }
      else if (flexOn(h, k)) { const c = creditOn(h, k); if (c > 0) { total++; done += c; if (c >= .999) nDone++; } }
    }
    return { pause:false, p: total ? done / total : null, done, total, nDone };
  });
}
// Durchschnitt über einen Zeitraum (nur bis heute; heute zählt erst, wenn alles geschafft ist)
function periodStats(a, b){
  return cached('p' + a + b, () => {
    const tk = todayKey(); let n = 0, sum = 0, perfect = 0, pauses = 0;
    for (let k = a, g = 0; k <= b && k <= tk && g < 800; k = addDaysKey(k, 1), g++) {
      const d = dayScore(k);
      if (d.pause) { pauses++; continue; }
      if (d.p == null || (k === tk && d.p < .999)) continue;
      n++; sum += d.p; if (d.p >= .999) perfect++;
    }
    return { avg: n ? sum / n : null, n, perfect, pauses };
  });
}

/* ---------- Wochen-Gewohnheiten ---------- */
function flexProgress(h, wk){
  const days = weekDays(wk).filter(k => flexOn(h, k));
  if (!days.length) return null;
  const v = versionAt(h, days[days.length - 1]);
  return { got: days.reduce((a, k) => a + creditOn(h, k), 0), target: v.perWeek };
}

/* ---------- Serien ---------- */
function streakOf(h){
  return cached('s' + h.id, () => {
    const tk = todayKey(), v = curVersion(h);
    if (v.kind === 'weekly') {
      let wk = wKey(today()), n = 0;
      const fp = flexProgress(h, wk);
      if (!(fp && fp.got >= fp.target)) wk = wKey(addDays(today(), -7));      // laufende Woche zählt erst, wenn geschafft
      for (let i = 0; i < 260; i++) {
        const p = flexProgress(h, wk);
        if (!p || p.got < p.target - 1e-9) break;
        n++; wk = wKey(addDays(weekStart(wk), -7));
      }
      return { n, weeks:true, unit: n === 1 ? 'Woche' : 'Wochen', jokers:0 };
    }
    let n = 0, jokers = 0, pending = null;
    const used = new Set();
    for (let i = 0; i < 1500; i++) {
      const k = addDaysKey(tk, -i);
      if (k < h.start) break;
      if (!plannedOn(h, k)) continue;
      if (creditOn(h, k) >= .999) { n++; if (pending) { jokers++; pending = null; } continue; }
      if (i === 0) continue;                           // heute ist noch offen
      const wk = wKey(parseD(k));
      if (used.has(wk) || pending) break;
      used.add(wk); pending = k;                       // Joker gilt nur, wenn davor wieder erledigt wurde
    }
    return { n, weeks:false, unit: n === 1 ? 'Tag' : 'Tage', jokers };
  });
}
// Längste Serie (Rekord)
function bestStreak(h){
  return cached('b' + h.id, () => {
    const tk = todayKey(), v = curVersion(h);
    let best = 0, n = 0;
    if (v.kind === 'weekly') {
      let wk = wKey(parseD(h.start));
      for (let g = 0; g < 600; g++) {
        const p = flexProgress(h, wk);
        if (p && p.got >= p.target - 1e-9) { n++; best = Math.max(best, n); } else if (p && wk !== wKey(today())) n = 0;
        if (wk === wKey(today())) break;
        wk = wKey(addDays(weekStart(wk), 7));
      }
      return Math.max(best, streakOf(h).n);
    }
    let pending = false; const used = new Set();
    let k = h.start < addDaysKey(tk, -1500) ? addDaysKey(tk, -1500) : h.start;
    for (let g = 0; k <= tk && g < 1600; k = addDaysKey(k, 1), g++) {
      if (!plannedOn(h, k)) continue;
      if (creditOn(h, k) >= .999) { n++; pending = false; best = Math.max(best, n); continue; }
      if (k === tk) continue;
      const wk = wKey(parseD(k));
      if (pending || used.has(wk)) { n = 0; pending = false; }
      else { used.add(wk); pending = true; }
    }
    return Math.max(best, streakOf(h).n);
  });
}
// Nächster Meilenstein für eine Serie
const nextMilestone = n => MILESTONES.find(m => m > n) || null;

// Anteil geschafft in den letzten N Tagen (heute zählt nur, wenn erledigt)
function habitRate(h, days = 30){
  const tk = todayKey();
  let got = 0, need = 0;
  if (curVersion(h).kind === 'weekly') {
    let act = 0;
    for (let i = 0; i < days; i++) { const k = addDaysKey(tk, -i); if (!flexOn(h, k)) continue; act++; got += creditOn(h, k); }
    need = curVersion(h).perWeek * act / 7;
    return need ? clamp(got / need) : null;
  }
  for (let i = 0; i < days; i++) {
    const k = addDaysKey(tk, -i); if (!plannedOn(h, k)) continue;
    const c = creditOn(h, k); if (i === 0 && c < .999) continue;
    need++; got += c;
  }
  return need ? got / need : null;
}
// Wie oft in einem Zeitraum geschafft
function doneCount(h, a, b){
  let n = 0;
  for (let k = a, g = 0; k <= b && g < 800; k = addDaysKey(k, 1), g++) if (creditOn(h, k) >= .999) n++;
  return n;
}
// „Nie zweimal verpassen“: war der letzte geplante Tag vor k verpasst?
function missedLast(h, k){
  if (curVersion(h).kind === 'weekly') return false;
  for (let i = 1; i <= 14; i++) {
    const d = addDaysKey(k, -i);
    if (d < h.start) return false;
    if (plannedOn(h, d)) return creditOn(h, d) < .999;
  }
  return false;
}

/* ---------- Texte ---------- */
function rhythmLabel(h, v = curVersion(h)){
  let s = v.kind === 'weekly' ? `${v.perWeek}× pro Woche` : v.kind === 'interval' ? (v.every === 1 ? 'Täglich' : `Alle ${v.every} Tage`) : daysLabel(v.days);
  if (v.amount) s += ` · ${fmtNum(v.amount)}${h.unit ? ' ' + h.unit : ''}`;
  return s;
}
const slotLabel = s => { const x = SLOTS[slotIdx(s)]; return x[1] + ' ' + x[2]; };

/* ---------- Vorlagen ---------- */
const TEMPLATES = [
  { emoji:'📖', name:'Lesen', kind:'days', days:ALL_DAYS, amount:10, unit:'Seiten', mini:'1 Seite', slot:'evening', color:'#ffb27a' },
  { emoji:'🧘', name:'Meditieren', kind:'days', days:ALL_DAYS, timer:5, mini:'3 tiefe Atemzüge', slot:'morning', color:'#9d8cff', plan:'Wenn ich aufgestanden bin, dann meditiere ich 5 Minuten.' },
  { emoji:'💪', name:'Training', kind:'weekly', perWeek:3, mini:'10 Liegestütze', slot:'day', color:'#ff8fb8' },
  { emoji:'🤜', name:'Liegestütze', kind:'days', days:ALL_DAYS, count:true, unit:'Liegestütze', step:10, mini:'5 Liegestütze', slot:'any', color:'#ff8a8a' },
  { emoji:'🚶', name:'Spazieren', kind:'days', days:ALL_DAYS, mini:'5 Minuten raus', slot:'day', color:'#7cc4ff' },
  { emoji:'😴', name:'Vor 23 Uhr schlafen', kind:'days', days:ALL_DAYS, slot:'evening', color:'#c79bff' },
  { emoji:'📵', name:'Kein Handy am Morgen', kind:'days', days:ALL_DAYS, mini:'erste 10 Minuten', slot:'morning', color:'#ffd27a' },
  { emoji:'🗣️', name:'Sprache lernen', kind:'days', days:[0, 1, 2, 3, 4], mini:'5 Vokabeln', slot:'any', color:'#73e0bf' },
  { emoji:'✍️', name:'Tagebuch', kind:'days', days:ALL_DAYS, mini:'1 Satz', slot:'evening', color:'#ff8a8a' },
  { emoji:'🤸', name:'Dehnen', kind:'days', days:ALL_DAYS, mini:'1 Minute', slot:'morning', color:'#73e0bf' },
  { emoji:'🥗', name:'Gesund essen', kind:'days', days:ALL_DAYS, slot:'any', color:'#73e0bf' },
];
const EMOJIS = ['🌱','📖','🧘','💪','🏃','🚶','🚴','🏊','🤸','🧗','⚽','🎾','😴','🛏️','📵','💧','🥗','🍎','🥦','☕','🚭','🍷','🗣️','🎓','✍️','📝','🎨','🎸','🎹','📷',
  '💻','🧠','🧹','🧺','🪴','🐶','💊','🦷','🧴','☀️','🌙','⭐','✨','🔥','❤️','🙏','😊','💰','📈','🎯','⏰','📚','🌿','🧊','🫶','🎧'];
