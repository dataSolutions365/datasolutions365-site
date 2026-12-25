{
// The server decides which tier an answer is in. These are for showing it.
const POINTS = UnicuePoints;
const TIERS = Object.fromEntries(Object.entries({none:'Miss', common:'Common', uncommon:'Uncommon', rare:'Rare', ultra:'Ultra rare', unique:'Unique'})
  .map(([tier, name]) => [tier, {name, pts:POINTS[tier]}]));
const SECONDS = 25, KEY = 'unicue.v2';
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const calm = matchMedia('(prefers-reduced-motion:reduce)');

const THEMES = UnicueThemes, scene = UnicueScene;
// Games from before there was a choice were all mountain climbs.
const themeOf = g => THEMES[g.theme] || THEMES.mountain;
// What the top line calls a game. An adventure with its own questions goes by its name.
const title = g => g.practice ? themeOf(g).extra : g.own ? themeOf(g).name : dateText(g.day);
const EMOJI = {none:'⬛', common:'⬜', uncommon:'🟩', rare:'🟨', ultra:'🟥', unique:'🟪'};
const CHANCE = {rare:'about 1 to 5% of players', ultra:'under 1% of players', unique:'nobody we expected'};

const now = new Date();
const dayNo = Math.round(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 864e5);
const dayCode = d => new Date(d * 864e5).toISOString().slice(0, 10);
const dateText = d => new Date(d * 864e5).toLocaleDateString('en-US', {month:'long', day:'numeric', timeZone:'UTC'});

let store = {days:{}, cur:null, unsent:[]}, raf = 0, lockUntil = 0;
try { store = Object.assign(store, JSON.parse(localStorage.getItem(KEY))) } catch {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)) } catch {} };

const points = g => g.ans.reduce((n, a) => n + TIERS[a.tier].pts, 0);
const streak = () => { let n = 0, d = store.days[dayNo] ? dayNo : dayNo - 1; while (store.days[d]) { n++; d-- } return n };
const best = () => Math.max(0, ...Object.values(store.days).map(points));

const steps = g => `<div class="steps" role="img" aria-label="${g.ans.length} of 7 answered">${[0,1,2,3,4,5,6].map(i =>
  `<i ${g.ans[i] ? `style="background:var(--${g.ans[i].tier})"` : i === g.ans.length && g.phase === 'ask' ? 'class="now"' : ''}></i>`).join('')}</div>`;

/* ---------- screens ---------- */
const chip = t => `<span class="tier t-${t}">${TIERS[t].name}</span>`;
const chance = a => a.share ? `about ${a.share}% of players` : CHANCE[a.tier];

const HELP = '<button class="line help" aria-label="How to play">?</button>';
const SHARE = `<span class="tools">${HELP}<button id="share" class="line">Share game</button></span>`;
// Sharing sends people to the home page.
const LINK = location.origin + location.pathname.replace(/[^/]*$/, '');
// Phones get their own share menu, computers get the link copied.
async function share() {
  const said = $('said');
  if (navigator.share && matchMedia('(pointer:coarse)').matches) {
    try { return await navigator.share({title:'Unicue', text:'Seven quick prompts. The rarer your right answer, the farther you go.', url:LINK}) }
    catch (e) { if (e.name === 'AbortError') return }
  }
  try { await navigator.clipboard.writeText(LINK); said.textContent = 'Link copied. Paste it in a message to anyone.' }
  catch { said.textContent = 'Copy this link: ' + LINK }
}

// The question mark is left off while the clock is running.
$('panel').addEventListener('click', e => { if (e.target.closest('.help')) { $('faq').showModal(); $('faq').scrollTop = 0 } });
$('faq').addEventListener('click', e => { if (e.target === $('faq')) $('faq').close() });

// The start screen, for today's set or for an extra one. The server picks the set.
function home(practice = false) {
  if (!THEMES[store.theme]) store.theme = 'mountain';
  $('results').innerHTML = '';
  $('panel').innerHTML = `<a class="all" href="./">All games</a><div class="top"><h1>Unicue</h1>${SHARE}</div>
  <fieldset class="themes"><legend>Pick your adventure</legend>${Object.entries(THEMES).map(([id, t]) =>
    `<label><input type="radio" name="theme" value="${id}" ${id === store.theme ? 'checked' : ''}><img src="art/pick-${id}.webp" alt="" width="300" height="200"><span>${t.name}</span></label>`).join('')}</fieldset>
  <p class="lead" id="lead"></p>
  <ul class="tiers" aria-label="Points for each kind of answer">${Object.keys(TIERS).slice(1).map(t => `<li class="tier t-${t}">${TIERS[t].name} ${TIERS[t].pts}</li>`).join('')}</ul>
  ${practice ? '' : `<label class="who">Name for the leaderboard (optional)<input id="who" maxlength="40" autocomplete="nickname" value="${esc(store.name || '')}"></label>`}
  <div class="row"><button id="go"></button>${practice ? '<button id="back" class="plain">Back to today’s result</button>' : `<span class="small">${dateText(dayNo)}${streak() ? `, ${streak()}-day streak` : ''}</span>`}</div><p class="small" id="said" role="status"></p>
  ${practice ? '' : '<p class="small">Players see your name and score on today’s leaderboard. Only the people who make Unicue see your answers.</p>'}`;
  const pick = () => {
    const t = THEMES[store.theme];
    $('lead').textContent = t.lead;
    $('go').textContent = practice ? `Start ${t.extra.toLowerCase()}` : t.start;
    scene.use(t); scene.still([]);
  };
  pick();
  for (const r of document.getElementsByName('theme')) r.onchange = () => { store.theme = r.value; save(); pick() };
  $('share').onclick = share;
  if (!practice) $('who').oninput = () => { store.name = $('who').value; save() };
  else $('back').onclick = () => { store.cur = store.days[dayNo] || store.cur; scrollTo(0, 0); result() };
  $('go').onclick = () => begin(practice);
}
async function begin(practice) {
  const b = $('go');
  b.disabled = true;
  $('said').textContent = 'Getting your prompts…';
  let prompts, set, own;
  // An extra set is the one played before the set they just had, so repeats stay as far apart as they can
  try { ({prompts, set, own} = await UnicueApi.call({do:'start', day:dayCode(dayNo), theme:store.theme, ...practice && {extra:true, after:store.cur?.set}})) }
  catch {
    b.disabled = false;
    $('said').textContent = 'The prompts didn’t load. Check your connection and try again.';
    return;
  }
  store.cur = {id:crypto.randomUUID(), theme:store.theme, day:dayNo, set, own, practice, prompts, ans:[], phase:'ask', end:0};
  $('results').innerHTML = '';
  scrollTo(0, 0);
  ask();
}
function ask() {
  const g = store.cur, i = g.ans.length, p = g.prompts[i];
  g.phase = 'ask';
  if (!g.end) g.end = Date.now() + SECONDS * 1000;
  save();
  scene.next(g.ans);
  // The player's own keyboard may fix spelling. autocomplete="off" would stop that on Android, so a name that is
  // never used twice keeps the browser from offering old answers instead.
  $('panel').innerHTML = `<div class="top"><span>${title(g)}, prompt ${i + 1} of 7</span><b>${points(g)} pts</b></div>${steps(g)}
  <div class="clock" id="clock"><b role="timer">25</b><h2>${esc(p.q)}</h2></div>
  <form id="f"><input id="answer" aria-label="Your answer" placeholder="One answer" name="a-${g.id}-${i}" maxlength="60" autocapitalize="off" autocorrect="on" spellcheck="true" enterkeyhint="send"><button>Lock in</button></form>
  <button class="plain" id="pass">Pass on this one</button>`;
  const input = $('answer');
  if (g.typed) input.value = g.typed;
  input.focus({preventScroll:true});
  // Keeps what was typed before the keyboard swapped a word, in case the swap was wrong. More typing means the player kept it.
  input.onbeforeinput = e => { if (e.inputType === 'insertReplacementText') g.meant = input.value.trim() };
  input.oninput = e => {
    if (e.inputType !== 'insertReplacementText' && input.value.trim() !== g.typed?.trim()) g.meant = '';
    g.typed = input.value; save();
  };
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
  const g = store.cur, i = g.ans.length, check = text => UnicueApi.call({do:'check', id:g.prompts[i].id, text});
  let given = g.typed;
  $('panel').innerHTML = `<div class="top"><span>${title(g)}, prompt ${i + 1} of 7</span><b>${points(g)} pts</b></div>${steps(g)}
  <p class="lead" id="said" role="status">Checking your answer…</p>`;
  let a = {name:null, share:null, tier:'none'};
  try {
    if (given) a = await check(given);
    // The keyboard may have turned a right answer into a wrong one, sometimes only as it was sent
    if (given && !a.name && g.meant && g.meant !== given) {
      const b = await check(g.meant);
      if (b.name) { a = b; given = g.meant }
    }
  }
  catch {
    $('said').textContent = 'Your answer couldn’t be checked. It’s safe, and the clock is stopped.';
    $('panel').insertAdjacentHTML('beforeend', '<div class="row"><button id="again">Try again</button></div>');
    $('again').onclick = judge;
    return;
  }
  g.ans.push({given, name:a.name, share:a.share, tier:a.tier, late:g.late});
  g.typed = g.meant = ''; g.phase = 'told';
  save();
  tell(true);
}
function tell(fresh) {
  const g = store.cur, a = g.ans.at(-1), last = g.ans.length === 7, theme = themeOf(g);
  const said = !a.given ? (a.late ? 'Time ran out.' : 'You passed.')
    : a.name ? `<b>${esc(a.name)}</b>, ${chance(a)}` : `“${esc(a.given)}” isn’t on our list, so it scores nothing for now.`;
  $('panel').innerHTML = `<div class="top"><span>${title(g)}, prompt ${g.ans.length} of 7</span><span class="tools"><b>${points(g)} pts</b>${HELP}</span></div>${steps(g)}
  <div class="row">${chip(a.tier)}<b>+${TIERS[a.tier].pts} pts</b></div>
  <p class="gain" role="status">${theme.gain(g.ans)}</p>
  <p class="lead">${said}</p>
  <div class="row"><button id="next">${last ? 'See your result' : 'Next prompt'}</button><span class="small">${theme.status(g.ans)}</span></div>`;
  lockUntil = performance.now() + (fresh ? 400 : 0);
  $('next').focus({preventScroll:true});
  $('next').onclick = () => { if (performance.now() >= lockUntil) last ? finish() : ask() };
  scene[fresh ? 'play' : 'still'](g.ans);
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
  do:'finish', id:g.id, day:dayCode(g.day), set:g.set, extra:g.practice, board:true,
  player:(store.name || '').trim(), answers:g.ans.map(a => ({given:a.given, late:a.late}))
});
async function send() {
  const say = text => { if ($('saved')) $('saved').textContent = text };
  if (!store.unsent.length) return;
  say('Sending your answers…');
  say(await UnicueApi.sendAll(store.unsent, save) ? 'Your score and answers were sent. Thanks for testing!'
    : 'Your answers couldn’t be sent just now. They’ll be sent next time you open the game, or you can copy them below.');
}
/* ---------- today's scores ---------- */
const nth = n => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
// A percentage means little with a handful of players, so it waits until there are ten others.
function compared({players, beat, place}) {
  const others = players - 1, all = others === 1 ? 'the other player' : `all ${others} other players`;
  if (!others) return 'You’re the first to finish today. Come back later to see how others did.';
  if (beat === others) return `You beat ${all} so far today!`;
  if (!beat) return `You’re ${nth(place)} of ${players} players so far today.`;
  return others < 10 ? `You beat ${beat} of ${others} other players so far today.` : `You beat ${Math.max(1, Math.floor(beat / others * 100))}% of players so far today.`;
}
function board(s, mine) {
  const line = p => `<li${p.you ? ' class="you"' : ''}><span>${p.place}</span><b>${p.name ? esc(p.name) : p.you ? 'You' : 'No name'}${p.you && p.name ? ' <i>(you)</i>' : ''}</b><span>${p.points} pts</span></li>`;
  return `<ol class="board">${s.top.map(line).join('')}${s.top.some(p => p.you) ? '' : line({place:s.place, name:(store.name || '').trim(), points:mine, you:true})}</ol>
  <p class="note">${s.players === 1 ? '1 player has' : s.players.toLocaleString('en-US') + ' players have'} finished ${dateText(store.cur.day)}’s ${store.cur.own ? themeOf(store.cur).name + ' ' : ''}game. Extra sets don’t count.</p>`;
}
async function scores(g) {
  let s = null;
  try { ({scores:s} = await UnicueApi.call({do:'scores', id:g.id})) } catch {}
  if (store.cur !== g || !$('board')) return;
  if (!s) { $('board').innerHTML = '<p class="note">Today’s scores didn’t load. Open the game again to see them.</p>'; return }
  $('beat').textContent = compared(s);
  $('board').innerHTML = board(s, points(g));
}
const tally = g => Object.keys(TIERS).reverse().map(t => {
  const n = g.ans.filter(a => a.tier === t).length;
  return n && `${n} ${t === 'none' ? (n > 1 ? 'misses' : 'miss') : TIERS[t].name.toLowerCase()}`;
}).filter(Boolean).join(', ');
const card = g => `Unicue, ${g.practice ? 'extra climb' : dateText(g.day)}\n${themeOf(g).card(g.ans)}\n${g.ans.map(a => EMOJI[a.tier]).join('')}\n${tally(g)}\n${points(g)} points`;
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
  const g = store.cur, [headline, detail] = themeOf(g).result(g.ans);
  $('panel').innerHTML = `<div class="top"><span>${g.practice ? `${themeOf(g).extra}, not counted in your streak` : g.own ? `${themeOf(g).name}, ${dateText(g.day)}` : dateText(g.day)}</span>${SHARE}</div>${steps(g)}
  <p class="gain">${headline}</p>
  <p class="lead">${points(g)} points. ${detail}</p>${g.practice ? '' : '<p class="lead" id="beat" role="status"></p>'}
  <div class="row"><button id="copy">Copy result</button><button id="mine" class="line">${g.practice ? 'See your answers' : 'See leaderboard'}</button></div><div class="row"><a class="line" href="./">All games</a><button id="more" class="plain">Play another set</button></div><p class="small" id="said" role="status"></p><p class="small" id="saved" role="status"></p>`;
  $('results').innerHTML = `<div>${g.practice ? '' : '<h2>Today’s leaderboard</h2><div id="board"><p class="note">Getting today’s scores…</p></div>'}
  <h2>Your seven answers</h2>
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
  scene.use(themeOf(g)); scene.still(g.ans);
  // The game has to be saved before it can be compared.
  send().then(() => { if (!g.practice) scores(g) });
  $('share').onclick = share;
  $('copy').onclick = () => copy(card(g), $('card'), $('said'), 'Copied. Paste it anywhere, it gives no answers away.');
  $('full').onclick = () => copy(report(g), $('report'), $('sent'), 'Copied with your answers. Send it to whoever invited you, not to other players.');
  $('mine').onclick = () => $('results').scrollIntoView({behavior:calm.matches ? 'auto' : 'smooth'});
  $('more').onclick = () => { scrollTo(0, 0); home(true) };
}

// The home page can send the player to one adventure: play.html?a=racing. After today's game that means an extra set.
const wanted = new URLSearchParams(location.search).get('a'), chosen = Object.hasOwn(THEMES, wanted);
if (chosen) { store.theme = wanted; save(); history.replaceState(null, '', location.pathname) }
const g = store.cur;
if (g && g.day === dayNo && g.phase !== 'done') { scene.use(themeOf(g)); scene.still(g.ans); ({ask, wait:judge, told:tell})[g.phase]() }
else if (chosen && store.days[dayNo]) home(true);
else if (store.days[dayNo]) { store.cur = store.days[dayNo]; result() }
else home();
send();
}
