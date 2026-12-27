/* =========================================================
   App-Kern: Navigation, Zeichnen, zentrale Ereignisse
   ========================================================= */
const ICONS = {
  gear:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
};
// [Ansicht, Name, Symbol, kurzer Name für die Handy-Leiste]
// Die ersten vier stehen in der Handy-Leiste, der Rest unter „Mehr“
const NAV = [['today', 'Heute', '☀️', 'Heute'], ['calendar', 'Kalender', '📅', 'Kalender'], ['goals', 'Ziele', '🎯', 'Ziele'], ['stats', 'Statistik', '📊', 'Statistik'], ['habits', 'Gewohnheiten', '🌱', 'Gewohnh.'], ['journal', 'Journal', '📔', 'Journal'], ['training', 'Training', '🏋️', 'Training']];
// Zahnrad oben rechts (Handy): direkt zu den Einstellungen, Punkt zeigt Sync-Probleme
const gearBtn = cls => `<button class="${cls}" data-action="go" data-v="settings" aria-label="Einstellungen">${ICONS.gear}<i class="sync-dot" data-state="${syncState}"></i></button>`;

// Kopf für Unterseiten (am Handy mit Menü-Knopf)
function viewHead(title, right = ''){
  return `<header class="vhead"><h1>${title}</h1><span class="grow"></span><div class="vhead-r">${right}</div>
    ${gearBtn('icon-btn menu-btn')}</header>`;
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
  const main = NAV.slice(0, 4), more = !main.some(n => n[0] === ui.view);
  return main.map(([v, l, e, s]) => `<button class="${ui.view === v ? 'active' : ''}" data-action="go" data-v="${v}" aria-label="${l}"${ui.view === v ? ' aria-current="page"' : ''}><span class="ic">${e}</span>${s}</button>`).join('')
    + `<button class="${more ? 'active' : ''}" data-action="more" aria-label="Mehr"><span class="ic">✨</span>Mehr</button>`;
}
actions['more'] = () => {
  haptic(6);
  openModal('more', `<header><div><h2>Mehr</h2></div><button type="button" class="icon-btn" data-action="close" aria-label="Schließen">✕</button></header>
    <div class="mbody"><div class="more-grid">${[...NAV.slice(4), ['settings', 'Einstellungen', '⚙️']].map(([v, l, e]) => `<button class="${ui.view === v ? 'on' : ''}" data-action="go" data-v="${v}"><span>${e}</span>${l}</button>`).join('')}</div></div><footer></footer>`, 'sheet');
};

function render(){
  if (isDragging()) { needRender = true; return; }          // während des Verschiebens nichts neu zeichnen
  if (typeof tpEnsurePrograms === 'function' && typeof tpData !== 'undefined' && tpData) tpEnsurePrograms();
  clearCache();
  if (!views[ui.view]) ui.view = 'today';
  document.body.dataset.view = ui.view;
  $('#side').innerHTML = sideNav();
  $('#bnav').innerHTML = bottomNav();
  $('#view').innerHTML = views[ui.view]();
  views[ui.view].after?.();
}

actions['go'] = el => {
  const v = el.dataset.v;
  if (el.closest('.bnav')) haptic(6);
  if (v === 'today') { ui.day = todayKey(); todayEnter = true; }
  if (v === 'calendar' && v === ui.view) { ui.calDay = todayKey(); calScroll = null; }
  if (v === ui.view) { dropModal(); render(); scrollTo({ top:0, behavior:'smooth' }); return; }
  go(v);
};
actions['close'] = () => closeModal();

/* ---------- Zentrale Ereignisse ---------- */
document.addEventListener('click', e => {
  if (e.target.classList.contains('modal-back')) return closeModal();
  const el = e.target.closest('[data-action]'); if (!el || el.closest('#tp-app')) return;
  const fn = actions[el.dataset.action];
  if (fn) fn(el, e);
});
// Handy: solange ein Eingabefeld aktiv ist (Tastatur offen), Leiste ausblenden
const isField = el => el && (/TEXTAREA|SELECT/.test(el.tagName) || (el.tagName === 'INPUT' && !/checkbox|radio|button|submit|range|color|file/.test(el.type)));
document.addEventListener('focusin', e => { if (isField(e.target)) document.documentElement.classList.add('kb'); });
document.addEventListener('focusout', () => setTimeout(() => { if (!isField(document.activeElement)) document.documentElement.classList.remove('kb'); }, 60));
document.addEventListener('submit', e => {
  const fn = forms[e.target.dataset.form]; if (!fn) return;
  e.preventDefault(); fn(e.target, e);
});
document.addEventListener('change', e => {
  if (e.target.id === 'importFile' && e.target.files[0]) { importFile(e.target.files[0]); e.target.value = ''; }
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && $('.ask-back')) return $('.ask-back [data-a="0"]')?.click();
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
    if (ui.calDay === lastDay) ui.calDay = k;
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
