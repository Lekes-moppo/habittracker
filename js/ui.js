/* =========================================================
   Oberflächen-Kern: Register, Fenster, Rückfragen, Effekte
     Klick auf [data-action="x"]        → actions.x(el, event)
     Absenden von <form data-form="y">  → forms.y(form, event)
     views.name() liefert das HTML einer Ansicht
   ========================================================= */
const actions = {}, forms = {}, views = {};
let modalOpen = null, needRender = false;

/* ---------- Hinweis unten ---------- */
let toastT;
// undo = Funktion → Hinweis bekommt einen „Rückgängig“-Knopf und bleibt länger stehen
function toast(msg, undo){
  const t = $('#toast'); if (!t) return;
  t.textContent = msg; t.classList.add('on'); t.classList.toggle('act', !!undo);
  if (undo) {
    const b = document.createElement('button'); b.textContent = 'Rückgängig';
    b.onclick = () => { t.classList.remove('on'); undo(); }; t.appendChild(b);
  }
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), undo ? 5000 : 2400);
}
const haptic = (ms = 15) => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) {} };

/* ---------- Konfetti ---------- */
function burst(x, y, color, n = 16){
  const cols = [color, '#ffd27a', '#ffffff'];
  for (let i = 0; i < n; i++) {
    const s = document.createElement('i'); s.className = 'spark';
    const a = Math.random() * Math.PI * 2, d = 30 + Math.random() * 55;
    s.style.cssText = `left:${x}px;top:${y}px;background:${cols[i % 3]};--x:${Math.cos(a) * d}px;--y:${Math.sin(a) * d - 24}px;--r:${Math.random() * 360}deg`;
    document.body.appendChild(s); setTimeout(() => s.remove(), 900);
  }
}
// Großes Fest: Konfetti fällt über den ganzen Bildschirm
function celebrate(){
  const cols = ['#ffb27a', '#ff8fb8', '#9d8cff', '#73e0bf', '#ffd27a', '#7cc4ff'];
  for (let i = 0; i < 70; i++) {
    const s = document.createElement('i'); s.className = 'confetto';
    s.style.cssText = `left:${Math.random() * 100}vw;background:${cols[i % cols.length]};animation-delay:${Math.random() * .6}s;animation-duration:${1.8 + Math.random() * 1.4}s;--r:${Math.random() * 720 - 360}deg;--x:${Math.random() * 120 - 60}px;width:${6 + Math.random() * 6}px;height:${8 + Math.random() * 8}px`;
    document.body.appendChild(s); setTimeout(() => s.remove(), 3800);
  }
  haptic([20, 40, 20]);
}
const centerOf = el => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };

/* ---------- Fenster (am Handy von unten) ---------- */
let modalIgnorePop = false;
function openModal(name, html, cls = ''){
  const wasOpen = !!modalOpen;
  modalOpen = name;
  $('#modalRoot').innerHTML = `<div class="modal-back"><div class="modal ${cls}" role="dialog" aria-modal="true">${html}</div></div>`;
  document.documentElement.classList.add('modal-on');
  if (!wasOpen) history.pushState({ modal:1 }, '');
}
function setModal(html){ const m = $('#modalRoot .modal'); if (m) m.innerHTML = html; }
function closeModal(fromPop){
  if (!modalOpen) return;
  modalOpen = null;
  const back = $('#modalRoot .modal-back');
  if (back) { back.classList.add('out'); setTimeout(() => { if (!modalOpen) $('#modalRoot').innerHTML = ''; }, 180); }
  document.documentElement.classList.remove('modal-on');
  if (!fromPop && history.state && history.state.modal) { modalIgnorePop = true; history.back(); }
  if (needRender) { needRender = false; render(); }
}

// Fenster schließen, ohne in der Verlaufsliste zurückzuspringen (wenn direkt danach
// etwas Neues geöffnet wird, z. B. der Trainingsplayer oder eine andere Ansicht)
function dropModal(state = null){
  if (!modalOpen) return;
  const wasPushed = history.state && history.state.modal;
  closeModal(true);
  if (wasPushed) history.replaceState(state, '');
}

/* ---------- Freiwilliges Datums-/Zeitfeld mit ✕ zum Leeren ---------- */
const optIn = (type, name, val, attrs = '') => `<span class="opt-in"><input type="${type}" name="${name}" value="${val || ''}" ${attrs}><button type="button" class="opt-x" data-action="opt-clear" aria-label="${type === 'time' ? 'Uhrzeit' : 'Datum'} entfernen" ${val ? '' : 'hidden'}>✕</button></span>`;
const optSync = e => { const x = e.target.closest?.('.opt-in')?.querySelector('.opt-x'); if (x) x.hidden = !e.target.value; };
document.addEventListener('input', optSync); document.addEventListener('change', optSync);
actions['opt-clear'] = (el, e) => { e.preventDefault(); const i = el.parentNode.querySelector('input'); i.value = ''; i.dispatchEvent(new Event('change', { bubbles:true })); };

/* ---------- Rückfrage (statt confirm) → Promise<true|false> ---------- */
function ask(text, { ok = 'OK', cancel = 'Abbrechen', danger = false, title = '' } = {}){
  $('.ask-back')?.remove();
  const back = document.createElement('div');
  back.className = 'ask-back';
  back.innerHTML = `<div class="ask" role="alertdialog" aria-modal="true">${title ? `<h3>${esc(title)}</h3>` : ''}<p>${esc(text).replace(/\n/g, '<br>')}</p>
    <div class="ask-btns">${cancel ? `<button class="btn" data-a="0">${esc(cancel)}</button>` : ''}<button class="btn ${danger ? 'danger' : 'primary'}" data-a="1">${esc(ok)}</button></div></div>`;
  document.body.appendChild(back);
  back.querySelector('[data-a="1"]').focus();
  return new Promise(res => {
    back.addEventListener('click', e => {
      const b = e.target.closest('[data-a]');
      if (b || (e.target === back && cancel)) { back.remove(); res(!!b && b.dataset.a === '1'); }
    });
  });
}

// Auswahl mit mehreren Knöpfen → Promise<Wert|null>. options = [[Wert, Text], …]
function choose(title, text, options){
  $('.ask-back')?.remove();
  const back = document.createElement('div');
  back.className = 'ask-back';
  back.innerHTML = `<div class="ask" role="alertdialog" aria-modal="true"><h3>${esc(title)}</h3><p>${esc(text).replace(/\n/g, '<br>')}</p>
    <div class="ask-list">${options.map(([v, l], i) => `<button class="btn ${i ? '' : 'primary'}" data-a="${esc(v)}">${esc(l)}</button>`).join('')}<button class="btn ghost" data-a="0">Abbrechen</button></div></div>`;
  document.body.appendChild(back);
  back.querySelector('[data-a]').focus();
  return new Promise(res => {
    back.addEventListener('click', e => {
      const b = e.target.closest('[data-a]');
      if (b || e.target === back) { back.remove(); res(b && b.dataset.a !== '0' ? b.dataset.a : null); }
    });
  });
}

/* ---------- Zurück-Taste (Android) ----------
   Reihenfolge: Rückfrage → Fenster → Unterseite → Heute → App verlassen.
   Der Trainingsplayer hat eigene Regeln (js/training/tp-bridge.js).
   Dieser Listener wird VOR dem des Trainingsplayers registriert. */
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
addEventListener('popstate', () => {
  if (modalIgnorePop) { modalIgnorePop = false; return; }
  if (typeof tpIgnorePop !== 'undefined' && tpIgnorePop) return;
  if (typeof tpIsOpen === 'function' && tpIsOpen()) return;
  if (typeof tmr !== 'undefined' && tmr) return;
  if (typeof story !== 'undefined' && story) return;           // Monatsrückblick (js/recap.js)               // Timer regelt das selbst (js/timer.js)
  if ($('.ask-back')) { $('.ask-back [data-a="0"]')?.click(); history.pushState({ modal:1 }, ''); return; }
  if (modalOpen) { closeModal(true); return; }
  if (ui.view !== 'today') { ui.view = 'today'; ui.day = todayKey(); saveUI(); render(); scrollTo({ top:0 }); }
});
// Ansicht wechseln: von „Heute“ aus einen Verlaufseintrag anlegen, damit „Zurück“ nach Heute führt
function go(view){
  const from = ui.view;
  ui.view = view;
  if (modalOpen && view !== 'today' && from !== 'today') closeModal();      // Unterseite → Unterseite: Verlauf bleibt gleich lang
  else if (modalOpen) dropModal(view === 'today' ? null : { view });
  else if (view !== 'today' && from === 'today') history.pushState({ view }, '');
  else if (view === 'today' && from !== 'today' && history.state && history.state.view) { modalIgnorePop = true; history.back(); }
  saveUI(); render(); scrollTo({ top:0 });
}
