/* =========================================================
   Landschaft oben auf „Heute“
   Wechselt mit der Tageszeit (Morgen, Tag, Abend, Nacht).
   Im Winter (Dez–Feb) schneit es. Der Ausschnitt richtet sich
   rechts aus, damit Sonne und Ballon auch am Handy zu sehen sind.
   ========================================================= */
function phaseNow(){
  const h = new Date().getHours() + new Date().getMinutes() / 60;
  return h >= 5 && h < 10 ? 'morning' : h >= 10 && h < 17 ? 'day' : h >= 17 && h < 21.5 ? 'evening' : 'night';
}
const GREET = { morning:'Guten Morgen', day:'Hallo', evening:'Guten Abend', night:'Gute Nacht' };
const PHASES = {
  morning:{ sky:['#3b3f8f','#c98bb0','#ffcf9e'], glow:'#ffd9a0', sun:'#ffe2a8', sx:830, sy:245, r:40, hills:['#6b5596','#4a3a78','#2c2250'], lake:['#c592b4','#4a3a78'], refl:'#ffe2a8', stars:0,  flies:0, cloud:'#ffe6ef', win:.3 },
  day:    { sky:['#4a6fd0','#8fb6ee','#d9e6ff'], glow:'#fff4c9', sun:'#fff6d6', sx:900, sy:78,  r:40, hills:['#7d8fd0','#5a6ab8','#3a3f86'], lake:['#9fbdf0','#5a6ab8'], refl:'#ffffff', stars:0,  flies:0, cloud:'#ffffff', win:0 },
  evening:{ sky:['#2a1d5e','#8a4a95','#ff9f7a'], glow:'#ffb36b', sun:'#ffc27a', sx:950, sy:238, r:44, hills:['#6a3f8a','#45306f','#221a42'], lake:['#d0789a','#3a2a66'], refl:'#ffd2a0', stars:.6, flies:1, cloud:'#ffc2b4', win:1 },
  night:  { sky:['#0b0920','#1a1544','#33286a'], glow:'#c9c3ff', sun:'#f0ecff', sx:960, sy:70,  r:28, hills:['#2a2356','#1d1842','#120f2a'], lake:['#2e2766','#120f2a'], refl:'#d9d3ff', stars:1,  flies:1, cloud:'#5a4f94', win:1 },
};

// Jahreszeit für Teilchen: Schnee, Blüten, Blätter
function seasonNow(){ const m = new Date().getMonth(); return m === 11 || m <= 1 ? 'winter' : m <= 4 ? 'spring' : m <= 7 ? 'summer' : 'autumn'; }
function particlesSVG(season){
  if (season === 'summer') return '';
  const N = season === 'winter' ? 60 : 22;
  const cols = season === 'spring' ? ['#ffc6dc', '#ffe1ec', '#ffb3cf'] : ['#ff9d4d', '#e8643c', '#ffc35c'];
  return `<g class="fall ${season}">${Array.from({ length:N }, (_, i) => {
    const st = `animation-duration:${(season === 'winter' ? 7 : 11) + (i % 5) * 1.6}s;animation-delay:-${(i * 0.37) % 9}s`;
    return season === 'winter' ? `<circle cx="${(i * 197) % 1200}" cy="${-10 - (i * 53) % 340}" r="${i % 3 ? 1.4 : 2.2}" style="${st}"/>`
      : `<ellipse cx="${(i * 197) % 1200}" cy="${-10 - (i * 53) % 340}" rx="${season === 'spring' ? 3 : 4}" ry="${season === 'spring' ? 2 : 2.4}" fill="${cols[i % 3]}" style="${st}"/>`;
  }).join('')}</g>`;
}
// Schwimmende Laternen: eine pro Gewohnheit des Tages, erledigt = leuchtet.
// Perfekter Tag: Laternen steigen auf, Feuerwerk über dem See.
function lanternsSVG(day){
  if (!day || !day.total) return '';
  const n = Math.min(day.total, 12), lit = day.total <= 12 ? day.nDone : Math.round(day.nDone / day.total * n), up = day.p >= .999;
  const x0 = 765, x1 = 1035, sc = n > 8 ? 1.25 : 1.5;
  return Array.from({ length:n }, (_, i) => {
    const x = n === 1 ? 900 : x0 + (x1 - x0) * i / (n - 1), y = 279 + (i % 3) * 4 - (i % 2) * 3, on = i < lit;
    return `<g transform="translate(${x.toFixed(1)} ${y}) scale(${sc})"><g class="lan ${on ? 'on' : ''} ${up ? 'up' : ''}" style="--d:${(i * .37) % 2}s;--u:${(i * .9) % 5}s">
      <ellipse class="lan-refl" cx="0" cy="11" rx="7" ry="1.6"/>
      <circle class="lan-glow" r="15" fill="url(#lanGlow)"/>
      <path class="lan-body" d="M-4.5 -6 Q-6.5 0 -4.5 6 L4.5 6 Q6.5 0 4.5 -6Z"/><rect class="lan-cap" x="-3" y="-7.5" width="6" height="1.6" rx=".8"/></g></g>`;
  }).join('');
}
function fireworksSVG(day){
  if (!day || !(day.p >= .999)) return '';
  const spots = [[860, 70, '#ffd27a'], [1010, 110, '#ff8fb8'], [720, 120, '#9d8cff'], [960, 50, '#73e0bf'], [790, 60, '#ffb27a']];
  return spots.map(([x, y, c], i) => `<g transform="translate(${x} ${y})"><g class="fw" style="--d:${i * .9}s">${Array.from({ length:12 }, (_, j) => {
    const a = j / 12 * Math.PI * 2;
    return `<line x1="${(Math.cos(a) * 8).toFixed(1)}" y1="${(Math.sin(a) * 8).toFixed(1)}" x2="${(Math.cos(a) * 40).toFixed(1)}" y2="${(Math.sin(a) * 40).toFixed(1)}" stroke="${c}" stroke-width="2.6" stroke-linecap="round"/>`;
  }).join('')}</g></g>`).join('');
}

function sceneSVG(ph = phaseNow(), day = null){
  const S = PHASES[ph], season = seasonNow(), winter = season === 'winter';
  const stars = Array.from({ length:46 }, (_, i) => `<circle class="star" cx="${(i * 263) % 1200}" cy="${(i * 97) % 170 + 8}" r="${i % 4 ? 1.1 : 1.8}" style="animation-delay:${(i % 9) * .35}s"/>`).join('');
  const flies = Array.from({ length:14 }, (_, i) => `<circle class="fly" cx="${60 + (i * 83) % 1100}" cy="${272 + (i * 37) % 50}" r="${i % 3 ? 1.6 : 2.3}" style="animation-delay:${(i % 7) * .7}s"/>`).join('');
  const hill = S.hills, ground = winter && ph !== 'night' ? '#e9e6fb' : hill[2], groundOp = winter && ph !== 'night' ? (ph === 'day' ? .9 : .35) : 0;
  return `<svg class="scene" viewBox="0 0 1200 340" preserveAspectRatio="xMaxYMax slice" aria-hidden="true">
    <defs>
      <linearGradient id="scSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${S.sky[0]}"/><stop offset=".58" stop-color="${S.sky[1]}"/><stop offset="1" stop-color="${S.sky[2]}"/></linearGradient>
      <radialGradient id="scGlow"><stop offset="0" stop-color="${S.glow}" stop-opacity=".9"/><stop offset=".35" stop-color="${S.glow}" stop-opacity=".35"/><stop offset="1" stop-color="${S.glow}" stop-opacity="0"/></radialGradient>
      <radialGradient id="lanGlow"><stop offset="0" stop-color="#ffc27a" stop-opacity=".85"/><stop offset=".4" stop-color="#ffb06b" stop-opacity=".3"/><stop offset="1" stop-color="#ffb06b" stop-opacity="0"/></radialGradient>
      ${ph === 'night' ? `<mask id="scMoon"><rect width="1200" height="340" fill="#fff"/><circle cx="${S.sx + 13}" cy="${S.sy - 9}" r="${S.r - 3}" fill="#000"/></mask>` : ''}
      <linearGradient id="scLake" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${S.lake[0]}"/><stop offset="1" stop-color="${S.lake[1]}"/></linearGradient>
    </defs>
    <rect width="1200" height="340" fill="url(#scSky)"/>
    <g fill="#fff" opacity="${S.stars}">${stars}${ph === 'night' ? '<path class="shoot" d="M300 40 l70 22" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>' : ''}</g>
    <circle cx="${S.sx}" cy="${S.sy}" r="220" fill="url(#scGlow)"/>
    <circle class="sun" cx="${S.sx}" cy="${S.sy}" r="${S.r}" fill="${S.sun}"${ph === 'night' ? ' mask="url(#scMoon)"' : ''}/>
    <g class="cloud" fill="${S.cloud}" opacity="${ph === 'night' ? .35 : .6}">
      <ellipse cx="640" cy="150" rx="70" ry="10"/><ellipse cx="672" cy="143" rx="38" ry="10"/>
      <ellipse cx="780" cy="58" rx="56" ry="9"/><ellipse cx="756" cy="52" rx="30" ry="9"/></g>
    ${ph !== 'night' ? `<g class="balloon"><g transform="translate(1110 150)">
      <path d="M0 -30 C-22 -30 -26 -6 -14 8 L-6 18 L6 18 L14 8 C26 -6 22 -30 0 -30Z" fill="#ff9a8a"/>
      <path d="M0 -30 C-8 -30 -10 -6 -6 8 L-3 18 L3 18 L6 8 C10 -6 8 -30 0 -30Z" fill="#ffd27a"/>
      <path d="M-6 18 L-5 26 M6 18 L5 26" stroke="#3a2a4a" stroke-width="1"/><rect x="-6" y="26" width="12" height="8" rx="2" fill="#7a4a3a"/></g></g>` : ''}
    <path fill="${hill[0]}" d="M0 230 L90 170 L170 205 L260 150 L360 210 L450 175 L540 215 L650 160 L760 205 L840 180 L940 222 L1040 170 L1130 200 L1200 182 L1200 340 L0 340Z"/>
    ${winter ? `<path fill="#fff" opacity=".55" d="M78 178 L90 170 L102 178 L95 181 L88 177 L82 181Z M248 158 L260 150 L273 158 L265 161 L258 157 L252 161Z M638 168 L650 160 L663 168 L655 171 L648 167 L642 171Z M1028 178 L1040 170 L1053 178 L1045 181 L1038 177 L1032 181Z"/>` : ''}
    <path fill="${hill[1]}" d="M0 258 C120 230 220 245 330 236 C440 226 520 250 640 246 C760 242 860 226 980 238 C1080 248 1150 236 1200 240 L1200 340 L0 340Z"/>
    <rect y="262" width="1200" height="78" fill="url(#scLake)"/>
    <g class="shimmer" fill="${S.refl}" transform="translate(${S.sx - 940} 0)">
      <rect x="880" y="270" width="120" height="3" rx="2"/><rect x="900" y="280" width="80" height="3" rx="2"/>
      <rect x="912" y="291" width="56" height="2.5" rx="2"/><rect x="926" y="301" width="30" height="2" rx="2"/></g>
    <g id="lanterns">${lanternsSVG(day)}</g>
    <g fill="${hill[2]}">
      <path d="M0 296 C80 284 180 290 260 294 C330 298 400 300 470 310 C520 318 560 330 600 340 L0 340Z"/>
      <path d="M640 340 C700 320 760 302 840 298 C940 292 1060 284 1200 284 L1200 340Z"/>
      <path d="M60 300 l14 -46 l14 46z"/><path d="M92 302 l10 -34 l10 34z"/><path d="M130 298 l16 -56 l16 56z"/>
      <path d="M170 300 l11 -38 l11 38z"/><path d="M330 300 l12 -40 l12 40z"/><path d="M360 298 l9 -30 l9 30z"/>
      <path d="M1080 290 l13 -44 l13 44z"/><path d="M1110 288 l10 -34 l10 34z"/><path d="M1150 286 l15 -52 l15 52z"/>
    </g>
    <g fill="${ground}" opacity="${groundOp}">
      <path d="M0 300 C80 288 180 294 260 298 C330 302 400 304 470 314 C520 321 560 332 600 340 L0 340Z"/>
      <path d="M640 340 C700 324 760 306 840 302 C940 296 1060 288 1200 288 L1200 340Z"/></g>
    <g transform="translate(220 268)" fill="${hill[2]}">
      <g class="smoke"><circle cx="28" cy="-18" r="5" fill="#fff" opacity=".3"/></g>
      <rect x="24" y="-16" width="6" height="12"/><path d="M-4 6 L18 -14 L40 6Z"/>
      ${winter ? '<path d="M-4 6 L18 -14 L40 6 L36 6 L18 -9 L0 6Z" fill="#fff" opacity=".7"/>' : ''}
      <rect x="0" y="5" width="36" height="24"/>
      <rect x="7" y="11" width="9" height="9" rx="1.5" fill="#ffd27a" opacity="${.3 + S.win * .7}"/>
      <circle cx="11.5" cy="15.5" r="16" fill="#ffd27a" opacity="${S.win * .16}"/></g>
    <g fill="#ffe7a3" opacity="${S.flies}">${flies}</g>
    <g id="sceneFx">${fireworksSVG(day)}</g>
    ${particlesSVG(season)}
  </svg>`;
}
