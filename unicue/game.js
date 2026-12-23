{
// The server decides which tier an answer is in. These are for showing it.
const TIERS = {
  none:     {name:'Miss',       pts:0},
  common:   {name:'Common',     pts:10},
  uncommon: {name:'Uncommon',   pts:30},
  rare:     {name:'Rare',       pts:60},
  ultra:    {name:'Ultra rare', pts:100},
  unique:   {name:'Unique',     pts:150}
};
const SECONDS = 25, KEY = 'unicue.v2', SETS = 4;
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const calm = matchMedia('(prefers-reduced-motion:reduce)');

/* A theme only changes the story and the picture. Points always come from TIERS. */
const THEME = {
  start:17598, top:29032,
  step:{none:0, common:100, uncommon:500, rare:1500, ultra:3000, unique:4000},
  line:{none:'You slipped, but the rope held', common:'Up 100 ft', uncommon:'Up 500 ft', rare:'Up 1,500 ft', ultra:'Up 3,000 ft', unique:'Up 4,000 ft, and a flag planted'},
  camps:[['Base camp',17598],['Camp 1',19900],['Camp 2',21300],['Camp 3',24000],['Camp 4',26000]]
};
const EMOJI = {none:'⬛', common:'⬜', uncommon:'🟩', rare:'🟨', ultra:'🟥', unique:'🟪'};
const CHANCE = {rare:'about 1 to 5% of players', ultra:'under 1% of players', unique:'nobody we expected'};

const now = new Date();
const dayNo = Math.round(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 864e5);
const todaySet = ((dayNo - 20810) % SETS + SETS) % SETS;
const dateText = d => new Date(d * 864e5).toLocaleDateString('en-US', {month:'long', day:'numeric', timeZone:'UTC'});

let store = {days:{}, cur:null, unsent:[]}, raf = 0, lockUntil = 0;
try { store = Object.assign(store, JSON.parse(localStorage.getItem(KEY))) } catch {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)) } catch {} };

const points = g => g.ans.reduce((n, a) => n + TIERS[a.tier].pts, 0);
const height = g => Math.min(THEME.top, g.ans.reduce((n, a) => n + THEME.step[a.tier], THEME.start));
const feet = n => n.toLocaleString('en-US') + ' ft';
const streak = () => { let n = 0, d = store.days[dayNo] ? dayNo : dayNo - 1; while (store.days[d]) { n++; d-- } return n };
const best = () => Math.max(0, ...Object.values(store.days).map(points));

/* ---------- scene ---------- */
// Two pictures of the same mountain. Each lists the points its trail runs through, from base camp to summit.
const ART = {
  wide:{file:'mountain-wide', w:1600, h:900, view:'0 0 1600 900', fit:'xMaxYMid slice', size:.95,
    trail:[[905,806],[1040,764],[1148,712],[1166,676],[1094,646],[1020,606],[992,566],[1046,520],[1106,482],[1176,414],[1144,376],[1112,350],[1142,298],[1161,245],[1170,201]]},
  tall:{file:'mountain-tall', w:900, h:1600, view:'0 0 900 1500', fit:'xMidYMax slice', size:1.6,
    trail:[[290,1438],[430,1408],[560,1360],[592,1320],[500,1292],[412,1248],[372,1200],[435,1150],[512,1106],[596,1030],[555,988],[522,958],[553,900],[574,845],[585,784]]}
};
const roomy = matchMedia('(min-width:820px) and (min-aspect-ratio:5/4)');
const route = $('route');
let LEN = 0, size = 1, shown = THEME.start;
const at = ft => route.getPointAtLength(LEN * (ft - THEME.start) / (THEME.top - THEME.start));
const smooth = p => p.slice(1).reduce((d, b, i) => {
  const a = p[i], z = p[i - 1] || a, n = p[i + 2] || b;
  return d + `C${a[0] + (b[0] - z[0]) / 6} ${a[1] + (b[1] - z[1]) / 6} ${b[0] - (n[0] - a[0]) / 6} ${b[1] - (n[1] - a[1]) / 6} ${b}`;
}, 'M' + p[0]);
function setScene() {
  const a = ART[roomy.matches ? 'wide' : 'tall'];
  size = a.size;
  $('art').setAttribute('viewBox', a.view);
  $('art').setAttribute('preserveAspectRatio', a.fit);
  const m = $('mountain');
  m.setAttribute('href', `art/${a.file}.webp`); m.setAttribute('width', a.w); m.setAttribute('height', a.h);
  $('sky').style.display = roomy.matches ? 'none' : '';
  route.setAttribute('d', smooth(a.trail));
  route.setAttribute('stroke-width', 4 * size); route.setAttribute('stroke-dasharray', `.1 ${10 * size}`);
  $('glow').setAttribute('stroke-width', 9 * size); $('climbed').setAttribute('stroke-width', 4.5 * size);
  LEN = route.getTotalLength();
  $('camps').innerHTML = THEME.camps.map(([name, ft], i) => {
    const p = at(ft), wide = name.length * 11.5 + 24, x = i % 2 ? 32 : -32 - wide;
    return `<g transform="translate(${p.x} ${p.y}) scale(${size * .8})"><ellipse cy="2" rx="27" ry="5" fill="#1c1a48" opacity=".25"/><path d="M-24 2Q-19-29 0-31Q19-29 24 2Z" fill="url(#tent)"/><path d="M0-31Q19-29 24 2H9Q8-20 0-31Z" fill="#c22f4e" opacity=".5"/><path d="M-9 2Q-7-15 0-21Q6-14 8 2Z" fill="#fff0b8"/>
    <rect x="${x}" y="-29" width="${wide}" height="32" rx="16" fill="#26245a" fill-opacity=".85"/><text x="${x + wide / 2}" y="-6" text-anchor="middle">${name}</text></g>`;
  }).join('');
}
function place(ft) {
  const back = ft < shown;
  shown = ft;
  const p = at(ft), stop = LEN * (ft - THEME.start) / (THEME.top - THEME.start), ahead = route.getPointAtLength(Math.min(LEN, stop + 12));
  const left = ahead.x < p.x - 2 && !back;
  $('climber').setAttribute('transform', `translate(${p.x} ${p.y}) scale(${left ? -size : size} ${size})`);
  let d = '';
  for (let l = 0; l <= stop; l += 6) { const q = route.getPointAtLength(l); d += `${l ? 'L' : 'M'}${q.x.toFixed(1)} ${q.y.toFixed(1)}` }
  for (const id of ['glow', 'climbed']) $(id).setAttribute('d', stop > 3 ? d : '');
}
function plant(g) {
  let ft = THEME.start, out = '';
  for (const a of g ? g.ans : []) {
    ft = Math.min(THEME.top, ft + THEME.step[a.tier]);
    if (a.tier === 'unique' || (ft === THEME.top && !out.includes('top'))) {
      const p = at(ft);
out += `<g class="${ft === THEME.top ? 'top' : ''}" transform="translate(${p.x - 14 * size} ${p.y}) scale(${size})"><path d="M0 2V-62" stroke="#26245a" stroke-width="4" stroke-linecap="round"/><path d="M0-62Q-14-68-26-60T-48-60V-34Q-36-40-26-34T0-36Z" fill="url(#flag)"/></g>`;
    }
  }
  $('planted').innerHTML = out;
}
function climb(to) {
  const from = shown, t0 = performance.now(), ms = 700 + Math.min(1100, Math.abs(to - from) / 3);
  if (calm.matches || from === to) return place(to);
  const step = t => {
    const k = Math.min(1, (t - t0) / ms), e = 1 - (1 - k) ** 3;
    place(from + (to - from) * e);
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
const steps = g => `<div class="steps" role="img" aria-label="${g.ans.length} of 7 answered">${[0,1,2,3,4,5,6].map(i =>
  `<i ${g.ans[i] ? `style="background:var(--${g.ans[i].tier})"` : i === g.ans.length && g.phase === 'ask' ? 'class="now"' : ''}></i>`).join('')}</div>`;

/* ---------- screens ---------- */
const chip = t => `<span class="tier t-${t}">${TIERS[t].name}</span>`;
const chance = a => a.share ? `about ${a.share}% of players` : CHANCE[a.tier];

const SHARE = '<button id="share" class="line">Share game</button>';
const LINK = location.origin + location.pathname.replace(/index\.html$/, '');
// Phones get their own share menu, computers get the link copied.
async function share() {
  const said = $('said');
  if (navigator.share && matchMedia('(pointer:coarse)').matches) {
    try { return await navigator.share({title:'Unicue', text:'Seven quick prompts. The rarer your right answer, the higher you climb.', url:LINK}) }
    catch (e) { if (e.name === 'AbortError') return }
  }
  try { await navigator.clipboard.writeText(LINK); said.textContent = 'Link copied. Paste it in a message to anyone.' }
  catch { said.textContent = 'Copy this link: ' + LINK }
}

function home() {
  $('results').innerHTML = '';
  $('panel').innerHTML = `<div class="top"><h1>Unicue</h1>${SHARE}</div>
  <p class="lead">Seven prompts, 25 seconds each. Any right answer moves you up the mountain. The rarer it is, the higher you climb.</p>
  <ul class="tiers" aria-label="Points for each kind of answer">${Object.keys(TIERS).slice(1).map(t => `<li class="tier t-${t}">${TIERS[t].name} ${TIERS[t].pts}</li>`).join('')}</ul>
  <label class="who">Your name or nickname (optional)<input id="who" maxlength="40" autocomplete="nickname" value="${esc(store.name || '')}"></label>
  <p class="small">When you finish, your name, score and answers are sent to the people who make Unicue.</p>
  <div class="row"><button id="go">Start today’s climb</button><span class="small">${dateText(dayNo)}${streak() ? `, ${streak()}-day streak` : ''}</span></div><p class="small" id="said" role="status"></p>`;
  place(THEME.start); plant(null);
  $('share').onclick = share;
  $('who').oninput = () => { store.name = $('who').value; save() };
  $('go').onclick = () => begin(todaySet, false);
}
async function begin(set, practice) {
  const b = $(practice ? 'more' : 'go');
  b.disabled = true;
  $('said').textContent = 'Getting your prompts…';
  let prompts;
  try { ({prompts} = await UnicueApi.call({do:'start', set})) }
  catch {
    b.disabled = false;
    $('said').textContent = 'The prompts didn’t load. Check your connection and try again.';
    return;
  }
  store.cur = {id:crypto.randomUUID(), day:dayNo, set, practice, prompts, ans:[], phase:'ask', end:0};
  $('results').innerHTML = '';
  scrollTo(0, 0); plant(null); place(THEME.start);
  ask();
}
function ask() {
  const g = store.cur, i = g.ans.length, p = g.prompts[i];
  g.phase = 'ask';
  if (!g.end) g.end = Date.now() + SECONDS * 1000;
  save();
  $('panel').innerHTML = `<div class="top"><span>${g.practice ? 'Extra climb' : dateText(g.day)}, prompt ${i + 1} of 7</span><b>${points(g)} pts</b></div>${steps(g)}
  <div class="clock" id="clock"><b role="timer">25</b><h2>${esc(p.q)}</h2></div>
  <form id="f"><input id="answer" aria-label="Your answer" placeholder="One answer" maxlength="60" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="send"><button>Lock in</button></form>
  <button class="plain" id="pass">Pass on this one</button>`;
  const input = $('answer');
  if (g.typed) input.value = g.typed;
  input.focus({preventScroll:true});
  input.oninput = () => { g.typed = input.value; save() };
  $('f').onsubmit = e => { e.preventDefault(); if (input.value.trim()) lock(input.value) };
  $('pass').onclick = () => lock('');
  cancelAnimationFrame(raf);
  const num = $('clock').querySelector('b');
  const tick = () => {
    const left = g.end - Date.now();
    if (left <= 0) return lock(input.value, true);
    num.textContent = Math.ceil(left / 1000);
    num.style.setProperty('--p', left / SECONDS / 1000);
    $('clock').classList.toggle('low', left < 6000);
    raf = requestAnimationFrame(tick);
  };
  tick();
}
function lock(text, late) {
  const g = store.cur;
  if (g.phase !== 'ask') return;
  cancelAnimationFrame(raf);
  Object.assign(g, {phase:'wait', typed:text.trim().slice(0, 60), late:!!late, end:0});
  save();
  judge();
}
// The clock has stopped by now, so a slow connection costs the player nothing.
async function judge() {
  const g = store.cur, i = g.ans.length, given = g.typed;
  $('panel').innerHTML = `<div class="top"><span>${g.practice ? 'Extra climb' : dateText(g.day)}, prompt ${i + 1} of 7</span><b>${points(g)} pts</b></div>${steps(g)}
  <p class="lead" id="said" role="status">Checking your answer…</p>`;
  let a = {name:null, share:null, tier:'none'};
  try { if (given) a = await UnicueApi.call({do:'check', id:g.prompts[i].id, text:given}) }
  catch {
    $('said').textContent = 'Your answer couldn’t be checked. It’s safe, and the clock is stopped.';
    $('panel').insertAdjacentHTML('beforeend', '<div class="row"><button id="again">Try again</button></div>');
    $('again').onclick = judge;
    return;
  }
  g.ans.push({given, name:a.name, share:a.share, tier:a.tier, late:g.late});
  g.typed = ''; g.phase = 'told';
  save();
  tell(true);
}
function tell(fresh) {
  const g = store.cur, a = g.ans.at(-1), last = g.ans.length === 7, top = height(g) === THEME.top;
  const said = !a.given ? (a.late ? 'Time ran out.' : 'You passed.')
    : a.name ? `<b>${esc(a.name)}</b>, ${chance(a)}` : `“${esc(a.given)}” isn’t on our list, so it scores nothing for now.`;
  $('panel').innerHTML = `<div class="top"><span>${g.practice ? 'Extra climb' : dateText(g.day)}, prompt ${g.ans.length} of 7</span><b>${points(g)} pts</b></div>${steps(g)}
  <div class="row">${chip(a.tier)}<b>+${TIERS[a.tier].pts} pts</b></div>
  <p class="gain" role="status">${top ? 'You’re on the summit!' : THEME.line[a.tier]}</p>
  <p class="lead">${said}</p>
  <div class="row"><button id="next">${last ? 'See your result' : 'Next prompt'}</button><span class="small">You’re at ${feet(height(g))}</span></div>`;
  lockUntil = performance.now() + (fresh ? 400 : 0);
  $('next').focus({preventScroll:true});
  $('next').onclick = () => { if (performance.now() >= lockUntil) last ? finish() : ask() };
  climb(height(g)); plant(g);
}
function finish() {
  const g = store.cur;
  g.phase = 'done';
  if (!g.practice) store.days[g.day] = g;
  store.unsent.push(row(g));
  save();
  scrollTo(0, 0);
  result();
}
// What gets sent for each finished game. The server works out the score itself.
const row = g => ({
  do:'finish', id:g.id, day:new Date(g.day * 864e5).toISOString().slice(0, 10), set:g.set, extra:g.practice,
  player:(store.name || '').trim(), answers:g.ans.map(a => ({given:a.given, late:a.late}))
});
async function send() {
  const say = text => { if ($('saved')) $('saved').textContent = text };
  if (!store.unsent.length) return;
  say('Sending your answers…');
  say(await UnicueApi.sendAll(store.unsent, save) ? 'Your score and answers were sent. Thanks for testing!'
    : 'Your answers couldn’t be sent just now. They’ll be sent next time you open the game, or you can copy them below.');
}
const tally = g => Object.keys(TIERS).reverse().map(t => {
  const n = g.ans.filter(a => a.tier === t).length;
  return n && `${n} ${t === 'none' ? (n > 1 ? 'misses' : 'miss') : TIERS[t].name.toLowerCase()}`;
}).filter(Boolean).join(', ');
const card = g => `Unicue, ${g.practice ? 'extra climb' : dateText(g.day)}\n🏔️ ${height(g) === THEME.top ? 'Reached the summit, ' + feet(THEME.top) : `Climbed to ${feet(height(g))} of ${feet(THEME.top)}`}\n${g.ans.map(a => EMOJI[a.tier]).join('')}\n${tally(g)}\n${points(g)} points`;
// For playtesters to send back. Unlike card(), this names the answers.
const report = g => `${card(g)}\n\nMy answers:\n${g.ans.map((a, i) => {
  const q = g.prompts[i].q;
  const said = !a.given ? (a.late ? 'ran out of time' : 'passed') : a.name && a.name.toLowerCase() !== a.given.toLowerCase() ? `${a.given} (counted as ${a.name})` : a.given;
  return `${i + 1}. ${q}: ${said}, ${a.given && !a.name ? 'not on the list' : TIERS[a.tier].name.toLowerCase()}, ${TIERS[a.tier].pts}`;
}).join('\n')}`;
async function copy(text, box, note, ok) {
  try { await navigator.clipboard.writeText(text); note.textContent = ok }
  catch {
    box.hidden = false; box.textContent = text;
    const r = document.createRange(); r.selectNodeContents(box); getSelection().removeAllRanges(); getSelection().addRange(r);
    box.scrollIntoView({block:'center'}); note.textContent = 'Copying is blocked here, so the text is selected for you to copy.';
  }
}

function result() {
  const g = store.cur, h = height(g), top = h === THEME.top;
  $('panel').innerHTML = `<div class="top"><span>${g.practice ? 'Extra climb, not counted in your streak' : dateText(g.day)}</span>${SHARE}</div>${steps(g)}
  <p class="gain">${top ? 'You reached the summit' : 'You climbed to ' + feet(h)}</p>
  <p class="lead">${points(g)} points. ${top ? `The summit is ${feet(THEME.top)}.` : `The summit is ${feet(THEME.top - h)} above you.`}</p>
  <div class="row"><button id="copy">Copy result</button><button id="mine" class="line">See your answers</button></div><button id="more" class="plain">Play another set</button><p class="small" id="said" role="status"></p><p class="small" id="saved" role="status"></p>`;
  $('results').innerHTML = `<div><h2>Your seven answers</h2>
  ${g.practice ? '' : `<div class="stats"><span><b>${streak()}</b>day streak</span><span><b>${best()}</b>best score</span></div>`}
  <ol>${g.ans.map((a, i) => {
    // Never show other possible answers here: players share this screen, and sets come round again.
    const p = g.prompts[i];
    return `<li><p class="q">${esc(p.q)}</p><span class="ans">${esc(a.name || a.given || (a.late ? 'Out of time' : 'Passed'))}</span><span>${chip(a.tier)} <b>+${TIERS[a.tier].pts}</b></span>
    <p>${a.name ? 'Expected from ' + chance(a) + '.' : a.given ? 'Not on our list yet.' : 'No answer given.'}</p></li>`;
  }).join('')}</ol>
  <h2>Testing the game for someone?</h2>
  <p class="note">Send them your score and your answers, so they can see what was scored wrongly. Don’t post it where other players will see it.</p>
  <div class="row"><button id="full">Copy score and answers</button><span id="sent" class="note" role="status"></span></div><pre id="report" class="card" hidden></pre>
  <h2>Share it</h2><pre id="card" class="card">${esc(card(g))}</pre>
  <p class="note">Each square is one answer, in order: ${Object.keys(TIERS).map(t => `${EMOJI[t]} ${TIERS[t].name.toLowerCase()}`).join(', ')}.</p>
  <p class="note">This is a first playable version. The percentages are estimates, not counts from real players, and the prompts are still drafts.</p></div>`;
  climb(h); plant(g);
  send();
  $('share').onclick = share;
  $('copy').onclick = () => copy(card(g), $('card'), $('said'), 'Copied. Paste it anywhere, it gives no answers away.');
  $('full').onclick = () => copy(report(g), $('report'), $('sent'), 'Copied with your answers. Send it to whoever invited you, not to other players.');
  $('mine').onclick = () => $('results').scrollIntoView({behavior:calm.matches ? 'auto' : 'smooth'});
  // Step backwards, so tomorrow's set is the last one an extra climb shows
  $('more').onclick = () => begin((g.set + SETS - 1) % SETS, true);
  if ($('check')) $('check').onclick = () => check(g);
}

setScene();
roomy.onchange = () => { setScene(); place(shown); plant(store.cur && store.cur.ans.length ? store.cur : null) };
const g = store.cur;
if (g && g.day === dayNo && g.phase !== 'done') { place(height(g)); plant(g); ({ask, wait:judge, told:tell})[g.phase]() }
else if (store.days[dayNo]) { store.cur = store.days[dayNo]; result() }
else home();
send();
}
