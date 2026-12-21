/* =========================================================
   App-Kern: Navigation, Zeichnen, zentrale Ereignisse
   ========================================================= */
const ICONS = {
  menu:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h10"/></svg>',
};
// [Ansicht, Name, Symbol, in der Handy-Leiste?]
const NAV = [['today', 'Heute', '☀️', 1], ['stats', 'Statistik', '📊', 1], ['habits', 'Gewohnheiten', '🌱', 0], ['journal', 'Journal', '📔', 1], ['training', 'Training', '🏋️', 1]];

// Kopf für Unterseiten (am Handy mit Menü-Knopf)
function viewHead(title, right = ''){
  return `<header class="vhead"><h1>${title}</h1><span class="grow"></span><div class="vhead-r">${right}</div>
    <button class="icon-btn menu-btn" data-action="menu" aria-label="Menü">${ICONS.menu}</button></header>`;
}

function sideNav(){
  const y = db.profile.year || 2027;
  return `<div class="brand"><div class="logo">🌙</div><div>Habit ${esc(y)}<small>${esc(db.profile.motto || 'Jahr der kleinen Schritte')}</small></div></div>
    <button class="new-btn" data-action="h-new"><span>＋</span>Neue Gewohnheit</button>
    ${NAV.map(([v, l, e]) => `<button class="nav-item ${ui.view === v ? 'active' : ''}" data-action="go" data-v="${v}"><span class="ic">${e}</span>${l}</button>`).join('')}
    <span class="grow"></span>
    <button class="nav-item ${ui.view === 'settings' ? 'active' : ''}" data-action="go" data-v="settings"><span class="ic">⚙️</span>Einstellungen</button>
    <button class="sync" data-action="go" data-v="settings"><i class="sync-dot" data-state="${syncState}"></i><span class="sync-txt">${STATE_TXT[syncState]}</span></button>`;
}
function bottomNav(){
  const items = NAV.filter(n => n[3]);
  const btn = ([v, l, e]) => `<button class="${ui.view === v ? 'active' : ''}" data-action="go" data-v="${v}"><span class="ic">${e}</span>${l}</button>`;
  return items.slice(0, 2).map(btn).join('') + `<button class="fab" data-action="h-new" aria-label="Neue Gewohnheit">＋</button>` + items.slice(2).map(btn).join('');
}

function render(){
  if (typeof tpEnsurePrograms === 'function' && typeof tpData !== 'undefined' && tpData) tpEnsurePrograms();
  clearCache();
  if (!views[ui.view]) ui.view = 'today';
  document.body.dataset.view = ui.view;
  $('#side').innerHTML = sideNav();
  $('#bnav').innerHTML = bottomNav();
  $('#view').innerHTML = views[ui.view]();
}

actions['go'] = el => {
  const v = el.dataset.v;
  if (v === 'today') { ui.day = todayKey(); todayEnter = true; }
  if (v === ui.view) { dropModal(); render(); scrollTo({ top:0, behavior:'smooth' }); return; }
  go(v);
};
actions['close'] = () => closeModal();
// Handy: Menü mit allen Bereichen
actions['menu'] = () => {
  openModal('menu', `<header><h2>Habit ${esc(db.profile.year || 2027)}</h2><button class="icon-btn" data-action="close">✕</button></header>
    <div class="mbody menu-list">
      ${[...NAV, ['settings', 'Einstellungen', '⚙️']].map(([v, l, e]) => `<button class="nav-item ${ui.view === v ? 'active' : ''}" data-action="go" data-v="${v}"><span class="ic">${e}</span>${l}</button>`).join('')}
      <div class="sync"><i class="sync-dot" data-state="${syncState}"></i><span class="sync-txt">${STATE_TXT[syncState]}</span></div>
    </div>`, 'sheet');
};

/* ---------- Zentrale Ereignisse ---------- */
document.addEventListener('click', e => {
  if (e.target.classList.contains('modal-back')) return closeModal();
  const el = e.target.closest('[data-action]'); if (!el || el.closest('#tp-app')) return;
  const fn = actions[el.dataset.action];
  if (fn) fn(el, e);
});
document.addEventListener('submit', e => {
  const fn = forms[e.target.dataset.form]; if (!fn) return;
  e.preventDefault(); fn(e.target, e);
});
document.addEventListener('change', e => {
  if (e.target.id === 'importFile' && e.target.files[0]) { importFile(e.target.files[0]); e.target.value = ''; }
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && modalOpen) return closeModal();
  // Kacheln (div mit data-action) auch per Enter/Leertaste bedienbar
  const t = e.target;
  if ((e.key === 'Enter' || e.key === ' ') && t.dataset?.action && !/BUTTON|^A$|INPUT|SELECT|TEXTAREA/.test(t.tagName)) { e.preventDefault(); t.click(); return; }
  const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName);
  if (typing || modalOpen || e.ctrlKey || e.metaKey || e.altKey || $('.ask-back')) return;
  if (ui.view === 'today') {
    if (e.key === 'ArrowLeft') { ui.day = addDaysKey(ui.day, -1); render(); }
    if (e.key === 'ArrowRight') { ui.day = addDaysKey(ui.day, 1); render(); }
    if (e.key === 'n') { e.preventDefault(); actions['h-new']({ dataset:{} }); }
  }
});

/* ---------- Neuer Tag, während die App offen ist ---------- */
let lastDay = todayKey(), lastPhase = phaseNow();
function checkNewDay(){
  const k = todayKey(), ph = phaseNow();
  if (k !== lastDay) {
    if (ui.day === lastDay) ui.day = k;
    lastDay = k; lastPhase = ph;
    if (modalOpen) { needRender = true; return; }
    render(); toast('Neuer Tag – los geht’s ☀️');
  } else if (ph !== lastPhase) {                      // Tageszeit gewechselt → Landschaft neu
    lastPhase = ph;
    const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName);
    if (ui.view === 'today' && !modalOpen && !typing) render();
  }
}
setInterval(checkNewDay, 60000);
addEventListener('focus', checkNewDay);
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkNewDay(); });

/* ---------- Start ---------- */
// Schnellzugriff vom App-Symbol (manifest „shortcuts“): index.html?v=journal
{ const qv = new URLSearchParams(location.search).get('v'); if (qv && views[qv]) { ui.view = qv; history.replaceState(null, '', location.pathname); } }
render();
initCloud();
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
