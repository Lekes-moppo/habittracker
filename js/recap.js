/* =========================================================
   Monatsrückblick als Story (wie Insta-Stories)
   Tippen rechts = weiter, links = zurück, läuft auch von selbst.
   Auf „Heute“ erscheint in den ersten Tagen eines Monats ein Hinweis
   auf den Rückblick des Vormonats (bis er angesehen/weggeklickt ist:
   db.profile.recapSeen = "JJJJ-MM").
   ========================================================= */
function monthRecap(mk){
  const n = monthDays(mk), tk = todayKey(), days = [];
  for (let d = 1; d <= n; d++) { const k = `${mk}-${pad(d)}`; if (k > tk) break; days.push(k); }
  const ps = periodStats(mk + '-01', mk + '-' + pad(n));
  let checks = 0, minis = 0;
  for (const k of days) { const l = db.log[k] || {}; for (const id in l) if (habitById(id) && creditOn(habitById(id), k) >= .999) { checks++; if (isMini(k, id)) minis++; } }
  // Stärkste Gewohnheit: höchste Quote (feste Tage) bzw. Wochenziele
  const hs = db.habits.map(h => {
    if (curVersion(h).kind === 'weekly') {
      // Wochen-Gewohnheit: in wie vielen (ganz oder teilweise im Monat liegenden) Wochen war das Ziel erreicht?
      const wks = [...new Set(days.filter(k => flexOn(h, k)).map(k => wKey(parseD(k))))];
      const met = wks.filter(wk => { const p = flexProgress(h, wk); return p && p.got >= p.target - 1e-9; }).length;
      const got = days.filter(k => creditOn(h, k) >= .999).length;
      return { h, weekly:true, need:wks.length, got:met, times:got, rate: wks.length ? met / wks.length : 0 };
    }
    let need = 0, got = 0;
    for (const k of days) if (plannedOn(h, k)) { need++; got += creditOn(h, k) >= .999 ? 1 : 0; }
    return { h, need, got, rate: need ? got / need : 0 };
  }).filter(x => x.need > 0).sort((a, b) => b.rate - a.rate || b.got - a.got);
  const moods = days.map(k => db.journal[k]).filter(j => j && j.mood);
  const avgMood = moods.length ? moods.reduce((a, j) => a + j.mood, 0) / moods.length : null;
  const best = days.map(k => ({ k, j:db.journal[k] })).filter(x => x.j && x.j.text && x.j.text.trim()).sort((a, b) => (b.j.mood || 0) - (a.j.mood || 0))[0];
  const trs = db.trainings.filter(t => t.date.startsWith(mk));
  const [y, m] = mk.split('-').map(Number), prevK = mKey(new Date(y, m - 2, 1));
  const prev = periodStats(prevK + '-01', prevK + '-' + pad(monthDays(prevK)));
  return { mk, days, ps, checks, minis, top:hs[0], hs, moods, avgMood, best, trs, prev };
}

let story = null, storyT = null;
const STORY_MS = 6500;
actions['recap'] = el => {
  const mk = el.dataset.m;
  const r = monthRecap(mk);
  if (!r.days.length) return toast('Für diesen Monat gibt es noch nichts zu sehen');
  dropModal();
  if (db.profile.recapSeen !== mk && mk < todayKey().slice(0, 7)) { db.profile.recapSeen = mk; save(); }
  story = { r, slides:recapSlides(r), i:0 };
  const el2 = document.createElement('div'); el2.id = 'story';
  document.body.appendChild(el2);
  document.documentElement.classList.add('modal-on');
  history.pushState({ story:1 }, '');
  storyShow(0);
};
actions['recap-dismiss'] = el => { db.profile.recapSeen = el.dataset.m; save(); el.closest('.recap-banner')?.remove(); };

function recapSlides(r){
  const [y, m] = r.mk.split('-').map(Number), mon = MONTHS[m - 1], tk = todayKey(), done = r.mk < tk.slice(0, 7);
  const S = [];
  S.push({ bg:'a', html:`<small>Dein Rückblick</small><div class="st-big">${seasonEmoji(m)}</div><h1>${mon} ${y}</h1>
    <p>${done ? 'Ein ganzer Monat voller kleiner Schritte.' : `Dein ${mon} bis jetzt.`} Schauen wir mal, was du geschafft hast ✨</p>` });
  const pix = r.days.map(k => `<i class="${pixLevel(k)}"></i>`).join('');
  S.push({ bg:'b', html:`<small>Dein Monat in Pixeln</small><div class="st-pix" style="--lead:${wdIdx(parseD(r.mk + '-01'))}">${pix}</div>
    <h2>${r.ps.perfect ? `${r.ps.perfect} perfekte${r.ps.perfect === 1 ? 'r Tag' : ' Tage'} ✨` : 'Jeder Pixel zählt'}</h2>
    <p>Im Schnitt hast du <b>${pct(r.ps.avg)}</b> deiner Gewohnheiten geschafft.</p>` });
  if (r.top) S.push({ bg:'c', html:`<small>Deine stärkste Gewohnheit</small><div class="st-big st-emo" style="--c:${r.top.h.color}">${esc(r.top.h.emoji)}</div>
    <h1>${esc(r.top.h.name)}</h1><p>${r.top.weekly ? `<b>${r.top.times}×</b> gemacht – Wochenziel in ${r.top.got} von ${r.top.need} Wochen erreicht` : `<b>${r.top.got}</b> von ${r.top.need} Tagen geschafft`}${r.top.rate >= .999 ? ' – kein einziges Mal ausgelassen! 👑' : '. Richtig stark.'}</p>` });
  S.push({ bg:'d', html:`<small>Abgehakt</small><div class="st-num">${r.checks}</div><h2>Mal hast du diesen Monat etwas für dich getan</h2>
    ${r.minis ? `<p>Davon <b>${r.minis}× mit der Mini-Version</b> – an Tagen, an denen wenig ging, bist du trotzdem drangeblieben. Genau darum geht’s. ⚡</p>` : `<p>Jedes Häkchen ist eine Stimme für die Person, die du werden willst.</p>`}` });
  if (r.moods.length) {
    const mi = Math.round(r.avgMood) - 1, cnt = [0, 0, 0, 0, 0]; r.moods.forEach(j => cnt[j.mood - 1]++);
    S.push({ bg:'e', html:`<small>Deine Stimmung</small><div class="st-big">${MOODS[mi][0]}</div><h2>Meistens: ${MOODS[mi][1].toLowerCase()}</h2>
      <div class="st-moods">${MOODS.map(([e], i) => `<span><i style="height:${cnt[i] / Math.max(...cnt) * 100}%;background:${MOODS[i][2]}"></i>${e}</span>`).join('')}</div>
      ${r.best ? `<blockquote>„${esc(r.best.j.text.trim().slice(0, 140))}“<cite>${esc(longDate(r.best.k))}</cite></blockquote>` : ''}` });
  }
  if (r.trs.length) S.push({ bg:'f', html:`<small>Training</small><div class="st-num">${r.trs.length}</div><h2>Trainings mit zusammen ${r.trs.reduce((a, t) => a + t.durationMin, 0)} Minuten</h2><p>Dein Körper sagt danke. 💪</p>` });
  const diff = r.ps.avg != null && r.prev.avg != null ? Math.round((r.ps.avg - r.prev.avg) * 100) : null;
  const next = MONTHS[m % 12];
  S.push({ bg:'a', html:`<div class="st-big">🌙</div><h1>${diff == null ? 'Stark gemacht!' : diff > 0 ? `+${diff} % zum Vormonat!` : diff === 0 ? 'Genauso stark wie im Vormonat' : 'Weiter geht’s!'}</h1>
    <p>${diff != null && diff < 0 ? 'Nicht jeder Monat ist gleich – wichtig ist, dass du dranbleibst.' : 'Du bist auf einem richtig guten Weg.'}</p>
    <p class="st-next">${done ? `Auf in den ${next} ✨` : 'Der Monat ist noch nicht vorbei ✨'}</p>
    <button class="btn primary" data-action="story-close">Fertig</button>` });
  return S;
}
const seasonEmoji = m => ['❄️', '❄️', '🌱', '🌷', '🌸', '☀️', '🌻', '🏖️', '🍂', '🍁', '🌧️', '✨'][m - 1];

function storyShow(i){
  if (!story) return;
  story.i = Math.max(0, Math.min(story.slides.length - 1, i));
  const s = story.slides[story.i], el = $('#story');
  el.className = 'bg-' + s.bg;
  el.innerHTML = `<div class="st-bars">${story.slides.map((_, j) => `<i class="${j < story.i ? 'done' : j === story.i ? 'cur' : ''}" style="--dur:${STORY_MS}ms"><b></b></i>`).join('')}</div>
    <button class="st-x" data-action="story-close" aria-label="Schließen">✕</button>
    <div class="st-tap l" data-action="story-prev"></div><div class="st-tap r" data-action="story-next"></div>
    <div class="st-slide">${s.html}</div>`;
  clearTimeout(storyT);
  if (story.i < story.slides.length - 1) storyT = setTimeout(() => storyShow(story.i + 1), STORY_MS);
  if (story.i === story.slides.length - 1) setTimeout(() => { if (story && story.i === story.slides.length - 1) celebrate(); }, 300);
}
function storyClose(fromPop){
  clearTimeout(storyT); story = null;
  $('#story')?.remove();
  document.documentElement.classList.remove('modal-on');
  if (!fromPop && history.state && history.state.story) { modalIgnorePop = true; history.back(); }
  if (ui.view === 'today') render();
}
actions['story-next'] = () => story && (story.i < story.slides.length - 1 ? storyShow(story.i + 1) : storyClose());
actions['story-prev'] = () => story && storyShow(story.i - 1);
actions['story-close'] = () => storyClose();
addEventListener('keydown', e => {
  if (!story) return;
  if (e.key === 'ArrowRight' || e.key === ' ') actions['story-next']();
  if (e.key === 'ArrowLeft') actions['story-prev']();
  if (e.key === 'Escape') storyClose();
});
addEventListener('popstate', () => { if (story && !modalIgnorePop) storyClose(true); });

// Hinweis auf „Heute“: in den ersten 7 Tagen eines Monats für den Vormonat
function recapBanner(){
  const tk = todayKey(), d = parseD(tk);
  if (d.getDate() > 7) return '';
  const pk = mKey(new Date(d.getFullYear(), d.getMonth() - 1, 1));
  if (db.profile.recapSeen === pk) return '';
  const r = periodStats(pk + '-01', pk + '-' + pad(monthDays(pk)));
  if (r.n < 5) return '';
  return `<div class="recap-banner"><button class="rb-main" data-action="recap" data-m="${pk}"><span class="rb-emo">${seasonEmoji(+pk.slice(5))}</span>
    <span><b>Dein ${MONTHS[+pk.slice(5) - 1]} ist fertig ✨</b><small>Schau dir deinen Monatsrückblick an</small></span></button>
    <button class="icon-btn" data-action="recap-dismiss" data-m="${pk}" aria-label="Ausblenden">✕</button></div>`;
}
