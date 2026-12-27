/* =========================================================
   Cloud-Sync (Supabase) – gleiches Projekt und gleiche Konten
   wie der Zielplaner, aber eigene Tabelle „habit_data“
   (einrichten mit supabase.sql). Der Zielplaner bleibt unberührt.
   Lokal geöffnete Datei (file://) = Testversion ohne Cloud.
   ========================================================= */
const SUPABASE_URL = 'https://ceogmwsliqsdigylvfha.supabase.co';
const SUPABASE_KEY = 'sb_publishable_Os-oyEMCH3s53bym7wCRFw_nbNIbqCx';   // öffentlicher Key – NIEMALS den secret/service_role Key hier eintragen!
const TABLE = 'habit_data';

const SYNCKEY = 'habit2027.v1.sync';
let sync = Object.assign({ dirty:false, lastSync:null, userId:null, localOnly:false }, (() => { try { return JSON.parse(localStorage.getItem(SYNCKEY)) || {}; } catch (e) { return {}; } })());
let sb = null, session = null, syncState = 'off', pushT = null, busy = false;
let cloudUI = { email:'', signup:false };
const saveSync = () => localStorage.setItem(SYNCKEY, JSON.stringify(sync));
const STATE_TXT = { off:'Nicht angemeldet', local:'Nur auf diesem Gerät', test:'Testversion (lokal)', ok:'Synchronisiert', pending:'Wird gleich gespeichert …', syncing:'Synchronisiere …', offline:'Offline – wird nachgeholt', error:'Fehler beim Synchronisieren' };

function markDirty(){ sync.dirty = true; saveSync(); schedulePush(); }
function setSyncState(s){
  syncState = s;
  $$('.sync-dot').forEach(el => { el.dataset.state = s; });
  $$('.sync-txt').forEach(el => { el.textContent = STATE_TXT[s]; });
  const box = $('#cloudBox'); if (box) box.innerHTML = cloudBoxHTML();
}
function schedulePush(){ if (!session) return; setSyncState('pending'); clearTimeout(pushT); pushT = setTimeout(push, 1000); }
async function push(){
  if (!session) return setSyncState('off');
  if (!navigator.onLine) return setSyncState('offline');
  if (busy) return schedulePush();
  busy = true; setSyncState('syncing');
  const { error } = await sb.from(TABLE).upsert({ user_id: session.user.id, data: db, updated_at: new Date().toISOString() });
  busy = false;
  if (error) { console.warn(error); return setSyncState('error'); }
  sync.dirty = false; sync.lastSync = Date.now(); saveSync(); setSyncState('ok');
}
function adopt(remote){
  db = ensureDb(remote); localStorage.setItem(KEY, JSON.stringify(db)); sync.dirty = false;
  if (modalOpen) needRender = true; else render();
}
async function pull(manual){
  if (!session) return;
  if (!navigator.onLine) return setSyncState('offline');
  if (busy) return;
  busy = true; setSyncState('syncing');
  const { data, error } = await sb.from(TABLE).select('data').maybeSingle();
  busy = false;
  if (error) { console.warn(error); setSyncState('error'); if (/relation|does not exist|schema cache/i.test(error.message || '')) toast('Cloud-Tabelle fehlt – supabase.sql ausführen'); return; }
  const remote = data && data.data && data.data.version === 1 ? data.data : null;

  if (sync.userId !== session.user.id) {           // erster Login mit diesem Konto auf diesem Gerät
    if (sync.userId) { db = emptyDb(); localStorage.setItem(KEY, JSON.stringify(db)); sync.dirty = false; }   // fremde Daten nie übernehmen
    sync.userId = session.user.id; sync.localOnly = false; saveSync();
    const localHas = db.habits.length || db.events.length || db.tasks.length || Object.keys(db.journal).length;
    if (!remote) {
      if (localHas && !await ask('Auf diesem Gerät sind schon Daten gespeichert.\n\nSollen sie in dein Konto übernommen werden?', { ok:'Übernehmen', cancel:'Leer starten' })) {
        db = emptyDb(); localStorage.setItem(KEY, JSON.stringify(db));
      }
      render(); await push();
      if (!db.habits.length) suggestZielplaner();
      return;
    }
    if (localHas && !await ask('In deiner Cloud sind schon Daten gespeichert.\n\nWelche sollen gelten? Die anderen werden ersetzt.', { ok:'Cloud-Daten laden', cancel:'Daten von diesem Gerät hochladen' })) return push();
    adopt(remote);
  } else if (!remote) {
    return push();
  } else if (sync.dirty && (db.savedAt || 0) >= (remote.savedAt || 0)) {
    return push();                                 // lokale Änderungen sind neuer
  } else if ((remote.savedAt || 0) !== (db.savedAt || 0)) {
    adopt(remote);                                 // anderes Gerät war neuer
  }
  sync.dirty = false; sync.lastSync = Date.now(); saveSync(); setSyncState('ok');
  if (manual) toast('Synchronisiert ✓');
}
// Neues Konto hier, aber im Zielplaner gibt es Daten → anbieten
async function suggestZielplaner(){
  const { data } = await sb.from('plans').select('data').maybeSingle();
  if (data && data.data && data.data.routines && data.data.routines.length) offerMigration(data.data, 'Cloud');
}
function syncNow(){ if (!session || document.hidden) return; sync.dirty ? push() : pull(); }

/* ---------- Anzeige in den Einstellungen ---------- */
function cloudBoxHTML(){
  if (location.protocol === 'file:') return `<div class="cloud-status"><i class="sync-dot" data-state="test"></i>Testversion</div>
    <p class="hint">Diese Datei ist direkt vom Computer geöffnet. Hier wird nur lokal gespeichert – die Cloud gibt’s in der Online-Version.</p>`;
  if (session) {
    const last = sync.lastSync ? new Date(sync.lastSync).toLocaleString('de-DE', { dateStyle:'short', timeStyle:'short' }) : '–';
    return `<div class="cloud-status"><i class="sync-dot" data-state="${syncState}"></i>${STATE_TXT[syncState]}</div>
      <p class="hint">Angemeldet als <b>${esc(session.user.email)}</b><br>Zuletzt synchronisiert: ${last}</p>
      <div class="btn-row"><button class="btn primary" data-action="cloud-sync">Jetzt synchronisieren</button><button class="btn ghost danger-text" data-action="cloud-logout">Abmelden</button></div>`;
  }
  return `<p class="hint">Melde dich mit deinem Zielplaner-Konto an – dann sind deine Gewohnheiten auf allen Geräten.</p>${loginForm()}`;
}
function loginForm(){
  const su = !!cloudUI.signup;
  return `<form data-form="cloud-login" class="login-form">
      <input name="email" type="email" required placeholder="E-Mail" value="${esc(cloudUI.email)}" autocomplete="username">
      <input name="password" type="password" required minlength="6" placeholder="${su ? 'Passwort (mind. 6 Zeichen)' : 'Passwort'}" autocomplete="${su ? 'new-password' : 'current-password'}">
      ${su ? `<input name="password2" type="password" required minlength="6" placeholder="Passwort wiederholen" autocomplete="new-password">` : ''}
      <button class="btn primary full">${su ? 'Konto erstellen' : 'Anmelden'}</button>
      <div class="authMsg err"></div>
      <button type="button" class="link" data-action="auth-toggle">${su ? 'Schon ein Konto? Anmelden' : 'Noch kein Konto? Konto erstellen'}</button>
    </form>`;
}
function setAuthMsg(m){ $$('.authMsg').forEach(el => el.textContent = m); }

/* ---------- Anmeldebildschirm (bis man sich anmeldet oder „ohne Konto“ wählt) ---------- */
let gated = false;
function showGate(on){ gated = on; document.body.classList.toggle('gated', on); renderGate(); }
function renderGate(){
  let g = $('#gate');
  if (!gated) { g?.remove(); return; }
  if (!g) { g = document.createElement('div'); g.id = 'gate'; document.body.appendChild(g); }
  const content = sb ? loginForm()
    : navigator.onLine ? `<p class="hint">Verbinde …</p>`
    : `<p class="hint">Keine Internetverbindung. Zum ersten Anmelden brauchst du Internet.</p><button class="btn primary" onclick="location.reload()">Erneut versuchen</button>`;
  g.innerHTML = `<div class="gate-scene">${sceneSVG()}</div><div class="gate-box"><div class="logo">🌙</div><h1>Habit ${esc(db.profile.year || 2027)}</h1>
    <p class="hint">Kleine Schritte, jeden Tag. Melde dich mit deinem Zielplaner-Konto an.</p>${content}
    <button class="link" data-action="local-only">Erst mal ohne Konto ausprobieren</button></div>`;
  if (!isNarrow()) g.querySelector('input[name=email]')?.focus();
}
actions['local-only'] = () => { sync.localOnly = true; saveSync(); showGate(false); setSyncState('local'); };

async function cloudAuth(email, password, password2){
  if (!email || !password || !sb) return;
  const mode = cloudUI.signup ? 'signup' : 'login';
  cloudUI.email = email;
  if (password.length < 6) return setAuthMsg('Das Passwort braucht mindestens 6 Zeichen.');
  if (mode === 'signup' && password !== password2) return setAuthMsg('Die beiden Passwörter stimmen nicht überein.');
  setAuthMsg(mode === 'signup' ? 'Erstelle Konto …' : 'Melde an …');
  const { data, error } = mode === 'signup' ? await sb.auth.signUp({ email, password }) : await sb.auth.signInWithPassword({ email, password });
  if (error) {
    const m = error.message || '';
    return setAuthMsg(/invalid login/i.test(m) ? 'E-Mail oder Passwort stimmt nicht.'
      : /already registered|already exists/i.test(m) ? 'Für diese E-Mail gibt es schon ein Konto. Tippe auf „Anmelden“.'
      : /signups? not allowed|disabled/i.test(m) ? 'Neue Konten sind deaktiviert. Melde dich mit deinem bestehenden Konto an.'
      : /not confirmed/i.test(m) ? 'Die E-Mail ist noch nicht bestätigt.'
      : /rate|too many/i.test(m) ? 'Zu viele Versuche. Bitte warte ein paar Minuten.'
      : /fetch|network/i.test(m) ? 'Keine Verbindung zum Server. Bist du online?'
      : 'Fehler: ' + m);
  }
  if (!data.session) return setAuthMsg('Konto erstellt, aber es fehlt noch die E-Mail-Bestätigung.');
  session = data.session; cloudUI = { email:'', signup:false };
  if (gated) showGate(false);
  await pull(); render(); toast('Angemeldet ☁');
}
async function cloudLogout(){
  if (!await ask('Abmelden?\n\nDeine Daten bleiben sicher in der Cloud. Auf diesem Gerät werden sie entfernt, bis du dich wieder anmeldest.', { ok:'Abmelden' })) return;
  if (sync.dirty) {
    await push();
    if (sync.dirty && !await ask('Einige Änderungen konnten nicht hochgeladen werden (keine Verbindung?).\nTrotzdem abmelden? Diese Änderungen gehen dann verloren.', { ok:'Trotzdem abmelden', danger:true })) return;
  }
  await sb.auth.signOut({ scope:'local' });
  session = null;
  db = emptyDb(); localStorage.setItem(KEY, JSON.stringify(db));
  sync = { dirty:false, lastSync:null, userId:null, localOnly:false }; saveSync();
  render(); setSyncState('off'); showGate(true);
}

actions['cloud-sync'] = () => pull(true);
actions['cloud-logout'] = () => cloudLogout();
actions['auth-toggle'] = el => {
  const em = el.closest('form')?.elements.email?.value; if (em !== undefined) cloudUI.email = em;
  cloudUI.signup = !cloudUI.signup; renderGate(); const box = $('#cloudBox'); if (box) box.innerHTML = cloudBoxHTML();
};
forms['cloud-login'] = f => cloudAuth(f.elements.email.value.trim(), f.elements.password.value, f.elements.password2?.value);

function initCloud(){
  if (location.protocol === 'file:') return setSyncState('test');
  if (!sync.userId && !sync.localOnly) showGate(true);
  const s = document.createElement('script');
  s.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';
  s.onerror = () => { setSyncState(sync.localOnly ? 'local' : 'offline'); renderGate(); };
  s.onload = async () => {
    sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, { auth:{ persistSession:true, autoRefreshToken:true, detectSessionInUrl:false } });
    sb.auth.onAuthStateChange((ev, s2) => { session = s2; if (!s2) setSyncState(sync.localOnly ? 'local' : 'off'); });
    const { data } = await sb.auth.getSession(); session = data.session;
    if (session) { if (gated) showGate(false); pull(); }
    else { setSyncState(sync.localOnly ? 'local' : 'off'); if (!sync.localOnly) { if (navigator.onLine) showGate(true); else renderGate(); } }
  };
  document.head.appendChild(s);
  addEventListener('online', syncNow);
  addEventListener('focus', syncNow);
  document.addEventListener('visibilitychange', syncNow);
  setInterval(syncNow, 120000);
}
