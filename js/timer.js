/* =========================================================
   Timer für Gewohnheiten mit fester Dauer (Habit.timer = Minuten)
   Vollbild mit Landschaft, großer Ring, sanfter Gong am Ende,
   danach ist die Gewohnheit abgehakt. Läuft über die Uhrzeit
   (nicht über Zählschritte), stimmt also auch nach Bildschirm-aus.
   ========================================================= */
let tmr = null, tmrInt = null, tmrWake = null;

actions['h-timer'] = (el, e) => {
  e && e.stopPropagation();
  const h = habitById(el.dataset.id); if (!h || !h.timer) return;
  dropModal();
  const k = el.dataset.d || todayKey();
  tmr = { id:h.id, k, total:h.timer * 60000, endAt:Date.now() + h.timer * 60000, left:h.timer * 60000, paused:false, done:false };
  history.pushState({ timer:1 }, '');
  timerOpen(h);
  chime(true);                     // Ton einmal beim Start freischalten (Handy-Browser)
};
function timerOpen(h){
  const el = document.createElement('div');
  el.id = 'timer'; el.style.setProperty('--c', h.color);
  el.innerHTML = `<div class="tm-scene">${sceneSVG(phaseNow())}</div><div class="tm-veil"></div>
    <div class="tm-box">
      <div class="tm-emo">${esc(h.emoji)}</div><h2>${esc(h.name)}</h2>
      <div class="tm-ring"><svg viewBox="0 0 200 200"><circle cx="100" cy="100" r="90" class="tm-track"/><circle cx="100" cy="100" r="90" class="tm-arc" id="tmArc" stroke-dasharray="565.5" stroke-dashoffset="0"/></svg>
        <div class="tm-t"><b id="tmTime">${fmtClock(tmr.left)}</b><small id="tmSub">${h.timer} Minuten</small></div></div>
      ${h.plan ? `<p class="tm-plan">${esc(h.plan)}</p>` : ''}
      <div class="tm-btns">
        <button class="tm-b" data-action="tm-cancel" aria-label="Abbrechen">✕</button>
        <button class="tm-b big" data-action="tm-pause" id="tmPause" aria-label="Pause">❚❚</button>
        <button class="tm-b" data-action="tm-plus" aria-label="Eine Minute mehr">+1</button>
      </div>
      <button class="link" data-action="tm-finish">Schon fertig – abhaken</button>
    </div>`;
  document.body.appendChild(el);
  document.documentElement.classList.add('modal-on');
  try { navigator.wakeLock?.request('screen').then(w => tmrWake = w).catch(() => {}); } catch (e) {}
  clearInterval(tmrInt); tmrInt = setInterval(timerTick, 250); timerTick();
}
const fmtClock = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${pad(s % 60)}`; };
function timerTick(){
  if (!tmr) return;
  if (!tmr.paused) tmr.left = tmr.endAt - Date.now();
  const t = $('#tmTime'), a = $('#tmArc');
  if (t) t.textContent = fmtClock(tmr.left);
  if (a) a.setAttribute('stroke-dashoffset', (565.5 * (1 - Math.max(0, tmr.left) / tmr.total)).toFixed(1));
  if (tmr.left <= 0 && !tmr.done) timerDone(true);
}
function timerClose(){
  clearInterval(tmrInt); tmrInt = null;
  try { tmrWake?.release(); } catch (e) {} tmrWake = null;
  $('#timer')?.remove();
  document.documentElement.classList.remove('modal-on');
  if (history.state && history.state.timer) { modalIgnorePop = true; history.back(); }
  tmr = null;
}
function timerDone(sound){
  const t = tmr; if (!t) return;
  t.done = true;
  if (sound) { chime(); haptic([60, 80, 60]); }
  const h = habitById(t.id);
  timerClose();
  if (h) {
    if (ui.view !== 'today') { ui.view = 'today'; render(); }
    changeVal(h, t.k, versionAt(h, t.k)?.amount || 1, false);
    toast(`⏱ ${h.name} geschafft – schön ruhig gemacht ✨`);
  }
}
actions['tm-pause'] = () => {
  if (!tmr) return;
  tmr.paused = !tmr.paused;
  if (!tmr.paused) tmr.endAt = Date.now() + tmr.left;
  $('#tmPause').textContent = tmr.paused ? '▶' : '❚❚';
  $('#tmSub').textContent = tmr.paused ? 'Pausiert' : `${Math.round(tmr.total / 60000)} Minuten`;
  $('#timer').classList.toggle('paused', tmr.paused);
};
actions['tm-plus'] = () => { if (!tmr) return; tmr.total += 60000; tmr.left += 60000; tmr.endAt += 60000; timerTick(); };
actions['tm-finish'] = () => timerDone(false);
actions['tm-cancel'] = async () => {
  if (!tmr) return;
  const was = tmr.paused; if (!was) actions['tm-pause']();
  if (await ask('Timer abbrechen? Die Gewohnheit wird nicht abgehakt.', { ok:'Abbrechen', cancel:'Weitermachen' })) timerClose();
  else if (!was && tmr) actions['tm-pause']();
};
// Zurück-Taste während des Timers → nachfragen (läuft vor den anderen Listenern, s. ui.js)
addEventListener('popstate', () => {
  if (!tmr || modalIgnorePop) return;
  history.pushState({ timer:1 }, '');
  actions['tm-cancel']();
});

/* Sanfter Gong (zwei Klangschalen-Töne) */
let chimeCtx = null;
function chime(silent){
  try {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    chimeCtx = chimeCtx || new AC();
    if (chimeCtx.state === 'suspended') chimeCtx.resume();
    if (silent) return;
    const now = chimeCtx.currentTime;
    [[528, 0], [792, .35], [660, .7]].forEach(([f, d]) => {
      const o = chimeCtx.createOscillator(), g = chimeCtx.createGain();
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0, now + d); g.gain.linearRampToValueAtTime(.25, now + d + .02); g.gain.exponentialRampToValueAtTime(.001, now + d + 2.8);
      o.connect(g).connect(chimeCtx.destination); o.start(now + d); o.stop(now + d + 3);
    });
  } catch (e) {}
}
