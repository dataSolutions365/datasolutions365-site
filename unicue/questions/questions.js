/* The question screen. It holds no answers itself: the server only sends them to people on the permission list. */
{
const LOCAL = location.hostname === 'localhost';
const ROOT = LOCAL ? location.origin : 'https://msefwhitwijkpwwirdvn.supabase.co';
// This key only says which project to talk to. It's meant to be public.
const KEY = 'sb_publishable_PJSx34MeEGWB75T-981mxA_7f-M82wf';
const STORE = 'unicue.editor', app = document.getElementById('app'), box = document.getElementById('box');
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const many = (n, one, more = one + 's') => `${n.toLocaleString('en-US')} ${n === 1 ? one : more}`;
const date = d => new Date(d.slice(0, 10) + 'T00:00Z').toLocaleDateString('en-US', {month:'short', day:'numeric', timeZone:'UTC'});
const TIERS = {common:['Common', '10 pts, over 15% of players'], uncommon:['Uncommon', '30 pts, 5 to 15%'], rare:['Rare', '60 pts, 1 to 5%'], ultra:['Ultra rare', '100 pts, under 1%']};
const tierOptions = pick => Object.entries(TIERS).map(([t, [name]]) => `<option value="${t}" ${t === pick ? 'selected' : ''}>${name}</option>`).join('');

/* ---------- signing in ---------- */
let session = null, renewing = null;
try { session = JSON.parse(localStorage.getItem(STORE)) } catch {}
function keep(s) {
  session = s && {access:s.access_token, refresh:s.refresh_token, until:Date.now() + s.expires_in * 1000};
  try { session ? localStorage.setItem(STORE, JSON.stringify(session)) : localStorage.removeItem(STORE) } catch {}
}
class Problem extends Error { constructor(message, status) { super(message); this.status = status } }
async function send(url, body, headers, wait = 30000) {
  let r;
  try { r = await fetch(ROOT + url, {method:'POST', signal:AbortSignal.timeout(wait), headers:{'Content-Type':'application/json', ...headers}, body:JSON.stringify(body)}) }
  catch { throw new Problem('Couldn’t reach the server. Check your connection and try again.', 0) }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Problem(typeof data.error === 'string' ? data.error : 'Something went wrong. Please try again.', r.status);
  return data;
}
const auth = (kind, body) => send('/auth/v1/token?grant_type=' + kind, body, {apikey:KEY});
async function signIn(email, password) {
  try { keep(await auth('password', {email, password})) }
  catch (e) {
    throw e.status === 400 ? new Problem('That email and password don’t match an account.', 400)
      : e.status === 429 ? new Problem('Too many tries. Wait a few minutes, then try again.', 429) : e;
  }
}
async function fresh() {
  if (session && session.until < Date.now() + 60000) {
    renewing ??= auth('refresh_token', {refresh_token:session.refresh}).then(keep, e => {
      // Another tab may have renewed it already
      try { const s = JSON.parse(localStorage.getItem(STORE)); if (s?.refresh !== session.refresh && s?.until > Date.now()) { session = s; return } } catch {}
      if (e.status >= 400 && e.status < 500) { keep(null); throw new Problem('Please sign in again.', 401) }
      throw e;
    }).finally(() => { renewing = null });
    await renewing;
  }
}
async function api(what, body = {}) {
  await fresh();
  if (!session) throw new Problem('Please sign in.', 401);
  try { return await send('/functions/v1/bank', {do:what, ...body}, {Authorization:'Bearer ' + session.access}, what === 'wikidata' ? 90000 : undefined) }
  catch (e) { if (e.status === 401) keep(null); throw e }
}

/* ---------- small helpers ---------- */
const say = (text, kind = '') => { const p = $('said'); if (p) { p.textContent = text; p.className = 'said ' + kind; if (text && kind === 'bad') p.scrollIntoView({block:'nearest'}); clearTimeout(hush); if (text && kind === 'good' && data) hush = setTimeout(() => { if (p.textContent === text) say('') }, 7000) } };
const SAID = '<p id="said" class="said" role="status"></p>';
// Runs a button's work with the button switched off, and shows what went wrong if it fails.
async function busy(button, work, tell = say) {
  if (button.disabled) return;
  button.disabled = true;
  tell('');
  try { await work() }
  catch (e) {
    if (e.status === 401 || e.status === 403 && !data) { if (box.open) box.close(); keep(null); return door(e.message) }
    if (!(e instanceof Problem)) console.error(e);
    tell(e instanceof Problem ? e.message : 'Something went wrong. Please try again.', 'bad');
  } finally { button.disabled = false }
}
const form = (id, work, tell) => { $(id).onsubmit = e => { e.preventDefault(); busy(e.submitter || $(id).querySelector('.main'), work, tell) } };
function popup(html, big = false) {
  box.innerHTML = html;
  box.className = big ? 'big' : '';
  if (!box.open) box.showModal();
  for (const b of box.querySelectorAll('.close')) b.onclick = () => box.close();
}
// Pressing outside closes it, unless something typed or ticked would be lost
box.onclick = e => { if (e.target === box && !$('batch')?.value.trim() && !box.querySelector(':checked[type=checkbox]')) box.close() };
const popupSay = (text, kind) => { const p = box.querySelector('.said'); p.textContent = text; p.className = 'said ' + (kind || '') };

/* ---------- the door ---------- */
function door(message = '') {
  data = null; dirty = false;
  app.innerHTML = `<form id="in" class="stack narrow"><h1>Unicue questions</h1><p class="soft">For the people who make Unicue. Sign in to add and approve questions.</p>
  <label>Email<input id="email" type="email" autocomplete="username" required></label>
  <label>Password<input id="password" type="password" autocomplete="current-password" required></label>
  ${SAID}<div class="row"><button class="main">Sign in</button></div>
  <p class="soft">No account yet, or forgot your password? Ask the owner for a personal link. It opens the screen where you create your account.</p>
  <p><a href="../">Play the game</a></p></form>`;
  say(message, message ? 'bad' : '');
  form('in', async () => { await signIn($('email').value.trim(), $('password').value); await load(); go() });
}
async function join(code) {
  // The link stays in the address bar until it's used, so reloading the page doesn't lose it
  const forget = () => history.replaceState(null, '', location.pathname);
  let person;
  try { person = await send('/functions/v1/bank', {do:'link', code}) }
  catch (e) {
    if (e.status === 400) forget();
    return door(e.message);
  }
  app.innerHTML = `<form id="up" class="stack narrow"><h1>Create your account</h1><p class="soft">${person.owner ? 'You’ll be the owner, so you decide who else can come in.' : 'You’ve been invited to help with Unicue’s questions.'}</p>
  <label>Email<input id="email" type="email" autocomplete="username" required ${person.email ? `value="${esc(person.email)}" readonly` : ''}></label>
  <label>Choose a password, at least 10 characters<input id="password" type="password" autocomplete="new-password" minlength="10" maxlength="72" required></label>
  <label>Type it again<input id="again" type="password" autocomplete="new-password" required></label>
  ${SAID}<div class="row"><button class="main">Create account</button></div></form>`;
  form('up', async () => {
    const password = $('password').value;
    if (password !== $('again').value) throw new Problem('The two passwords don’t match.');
    const {email} = await send('/functions/v1/bank', {do:'join', code, email:$('email').value.trim(), password});
    forget();
    keep(null);
    try { await signIn(email, password); await load(); go() }
    catch { door(); say('Your account is ready. Sign in with your new password.', 'good') }
  });
}

/* ---------- the frame, tabs and pages ---------- */
let data = null, missed = null, dirty = false, note = '', hush;
const TABS = {dashboard:['Dashboard'], questions:['Questions'], missed:['Missed answers', 'Missed'], people:['People']};
const STATUS = {review:'draft', game:'approved', aside:'aside'};
const LISTS = {review:'To review', game:'In the game', aside:'Set aside'};
const ADVENTURES = {'':'Daily game, for everyone', mountain:'Mountain Climb', space:'Space Launch', baseball:'Baseball', dig:'Treasure Dig', racing:'Racing', basketball:'Basketball', fishing:'Fishing Trip'};
const listOf = status => Object.keys(STATUS).find(k => STATUS[k] === status);
const of = status => data.prompts.filter(p => p.status === status);
const low = s => s.slice(0, 1).toLowerCase() + s.slice(1);
const wide = matchMedia('(min-width:900px)');
async function load() { data = await api('list') }
async function loadMissed() { ({missed} = await api('missed')) }
// Goes to a tab or question, also when it's the one already open.
const visit = to => { if (location.hash === '#' + to) show(); else location.hash = to };

function frame(tab, inside) {
  app.innerHTML = `<div class="shell"><header class="head"><h1>Unicue</h1>
  <nav class="tabs" aria-label="Sections">${Object.entries(TABS).filter(([t]) => t !== 'people' || data.me.owner).map(([t, [name, short]]) =>
    `<button data-go="${t}" ${t === tab ? 'aria-current="page"' : ''}>${short ? `<span class="long">${name}</span><span class="short">${short}</span>` : name}${t === 'missed' && missed?.length ? `<b>${missed.length}</b>` : ''}</button>`).join('')}</nav>
  <a class="home" href="../">Game home</a><button id="out" class="plain">Sign out</button></header>${inside}${SAID}</div>`;
  for (const b of app.querySelectorAll('[data-go]')) b.onclick = () => visit(b.dataset.go === 'questions' ? side : b.dataset.go);
  $('out').onclick = () => { if (!dirty || confirm('Leave without saving your changes?')) { keep(null); door() } };
  $('said').onclick = () => say('');
  if (note) { say(note, 'good'); note = '' }
}
// Shows as many items as fit in the room there is, with Back and Next for the rest, so nothing hides below the edge.
function paged(room, bar, item, empty = '') {
  const inner = room.firstElementChild;
  let total = 0, starts = [0], fits = 0, size = '';
  const draw = () => {
    const from = starts.at(-1);
    inner.innerHTML = Array.from({length:Math.min(total - from, 250)}, (_, i) => item(from + i)).join('') || empty;
    const edge = room.getBoundingClientRect().bottom + 1, all = [...inner.children], over = all.findIndex(k => k.getBoundingClientRect().bottom > edge);
    fits = over < 0 ? all.length : Math.max(1, over);
    for (const k of all.slice(fits)) k.remove();
    const last = Math.min(total, from + fits), more = last < total;
    bar.style.visibility = from || more ? '' : 'hidden';
    bar.innerHTML = `<button type="button" ${from ? '' : 'disabled'}>Back</button><span>${(from + 1).toLocaleString('en-US')} to ${last.toLocaleString('en-US')} of ${total.toLocaleString('en-US')}</span><button type="button" ${more ? '' : 'disabled'}>Next</button>`;
    const [back, , next] = bar.children;
    back.onclick = () => { starts.pop(); draw(); (bar.children[0].disabled ? bar.children[2] : bar.children[0]).focus() };
    next.onclick = () => { starts.push(from + fits); draw(); (bar.children[2].disabled ? bar.children[0] : bar.children[2]).focus() };
    return more;
  };
  // Turns to the page that holds item i
  const to = (i = 0) => { starts = [0]; while (draw() && i >= starts.at(-1) + fits) starts.push(starts.at(-1) + fits) };
  const again = () => { if (room.isConnected) to(starts.at(-1)) };
  new ResizeObserver(() => { const now = room.clientWidth + 'x' + room.clientHeight; if (size && now !== size) again(); size = now }).observe(room);
  document.fonts?.ready.then(again);
  return {set(n, i) { total = n; to(i) }, to};
}

/* ---------- questions ---------- */
// only: the adventure whose questions are listed, or 'all'
let side = 'review', search = '', only = 'all', open = null;
function stock() {
  const adventure = only === 'all' ? '' : only, mine = of('approved').filter(p => p.adventure === adventure);
  const waiting = mine.filter(p => p.set === null).length, days = Math.floor(waiting / 7), name = adventure ? ADVENTURES[adventure] : 'the daily game';
  return days ? `Enough approved for ${many(days, 'new day')} of ${name}.`
    : `Approve ${7 - waiting} ${waiting ? 'more ' : ''}for a new day of ${name}. Until then, ${adventure && mine.length === waiting ? 'it shares the daily game' : 'old days repeat'}.`;
}
const when = p => p.status !== 'approved' ? '' : p.set === null ? 'Not played yet' : p.played ? `Last played ${date(p.played)}` : 'In the game';
const EMPTY = {review:'Nothing to review. Add questions to see them here.', game:'Nothing is approved yet.', aside:'Questions you decide not to use are kept here.'};
function questions(p, picked) {
  frame('questions', `<div class="two ${picked ? 'picked' : ''}"><section class="pane pick" aria-label="Lists">
  <div class="seg">${Object.entries(LISTS).map(([t, name]) => `<button data-list="${t}" aria-pressed="${t === side}">${name}<b>${of(STATUS[t]).length}</b></button>`).join('')}</div>
  ${side === 'aside' ? '' : '<p id="stock" class="soft"></p>'}
  <input id="search" type="search" aria-label="Find a question" placeholder="Find a question or category" value="${esc(search)}">
  <select id="only" aria-label="Adventure"><option value="all">Every adventure</option>${Object.entries(ADVENTURES).map(([a, name]) => `<option value="${a}" ${a === only ? 'selected' : ''}>${name}</option>`).join('')}</select>
  <div class="fit"><div id="rows" class="list"></div></div><div class="pages"></div><button id="new" class="main">Add questions</button></section>
  <section id="edit" class="pane edit" aria-label="Question"><p class="soft empty">${of(STATUS[side]).length ? 'Pick a question to see its answers.' : EMPTY[side]}</p></section></div>`);
  const pane = app.querySelector('.pick');
  let some = [];
  const list = paged(pane.querySelector('.fit'), pane.querySelector('.pages'), i => {
    const x = some[i];
    return `<button class="item" data-id="${x.id}" ${x.id === p?.id ? 'aria-current="true"' : ''}>${esc(x.question)}<span>${x.adventure ? ADVENTURES[x.adventure] : esc(x.category)}, ${many(x.answers, 'answer')}${when(x) && ', ' + low(when(x))}</span></button>`;
  }, '<p class="soft">No question here matches that.</p>');
  const draw = () => {
    if ($('stock')) $('stock').textContent = stock();
    some = of(STATUS[side]).filter(x => (only === 'all' || x.adventure === only) && (x.question + ' ' + x.category).toLowerCase().includes(search.trim().toLowerCase()));
    list.set(some.length, Math.max(0, some.findIndex(x => x.id === p?.id)));
  };
  draw();
  $('search').oninput = () => { search = $('search').value; draw() };
  $('only').onchange = () => { only = $('only').value; draw() };
  pane.querySelector('.seg').onclick = e => { const b = e.target.closest('[data-list]'); if (b) { search = ''; visit(b.dataset.list) } };
  $('rows').onclick = e => { const b = e.target.closest('[data-id]'); if (b) visit('q' + b.dataset.id) };
  $('new').onclick = adding;
  if (p) editor(p);
}

/* ---------- one question ---------- */
const CATEGORIES = () => [...new Set(data.prompts.map(p => p.category))].sort();
const touched = () => { dirty = true };
// The rarity being looked at. 'all' shows every answer, most common first.
let tier = 'all', chips = null, shown = [];
function editor(p) {
  open = p; dirty = false; tier = 'all';
  const isNew = p.id === undefined, status = p.status || 'draft', info = data.prompts.find(x => x.id === p.id);
  $('edit').innerHTML = `<button id="back" class="plain back">Back to the list</button>
  <div class="title"><div class="tight"><h2 id="qtext"></h2><p id="qabout" class="soft"></p></div><button id="word">Change wording</button></div>
  <div id="tiers" class="seg"></div><p id="about" class="soft"></p>
  <div class="fit"><div id="answers" class="chips"></div></div><div id="turn" class="pages"></div>
  <form id="add" class="adding"><input id="more" aria-label="New answers" placeholder="Add answers, with commas between" autocomplete="off"><select id="rarity" aria-label="How rare">${tierOptions('ultra')}</select><button>Add</button><button type="button" id="finder">Find more answers</button></form>
  <form id="test" class="trying"><input id="typed" aria-label="Answer to try" placeholder="Try an answer like a player" maxlength="60" autocomplete="off"><button>Try it</button><p id="verdict" role="status"></p></form>
  <div class="foot">${status === 'approved' ? '<button id="save" class="main">Save changes</button><button id="aside">Take out of the game</button>'
    : `<button id="approve" class="main">Approve${status === 'draft' && !isNew ? '<span class="long">&nbsp;and open next</span>' : ''}</button><button id="save">Save<span class="long">&nbsp;for later</span></button>${isNew || status === 'aside' ? '' : '<button id="aside">Don’t use</button>'}${status === 'aside' ? '<button id="restore">Move to review</button>' : ''}`}</div>`;
  const heading = () => {
    $('qtext').textContent = p.question || 'New question';
    $('qabout').textContent = [p.adventure && ADVENTURES[p.adventure], p.category, isNew ? 'not saved yet' : {draft:'waiting for approval', approved:info ? low(when(info)) : 'approved', aside:'set aside'}[status]].filter(Boolean).join(', ');
  };
  heading();
  chips = paged($('edit').querySelector('.fit'), $('turn'), i => {
    const a = p.answers[shown[i]];
    return `<button type="button" class="${a.tier}" data-i="${shown[i]}">${esc(a.name)}${a.share ? `<i>${a.share}%</i>` : ''}${a.also.length ? `<i>+${a.also.length}</i>` : ''}</button>`;
  }, '<p class="soft">None yet.</p>');
  drawAnswers();
  $('answers').onclick = e => { const b = e.target.closest('[data-i]'); if (b) answer(+b.dataset.i) };
  $('tiers').onclick = e => { const b = e.target.closest('[data-tier]'); if (b) { tier = b.dataset.tier; if (TIERS[tier]) $('rarity').value = tier; drawAnswers() } };
  $('back').onclick = () => visit(side);
  const wording = () => {
    popup(`<form id="words" class="stack"><h2>${isNew ? 'Write a question' : 'Change the wording'}</h2>
    <label>Question<textarea id="question" rows="2" maxlength="200" placeholder="Name something you’d find at the beach" required>${esc(p.question)}</textarea></label>
    <label>Category<input id="category" list="cats" maxlength="40" value="${esc(p.category)}"><datalist id="cats">${CATEGORIES().map(c => `<option>${esc(c)}`).join('')}</datalist></label>
    <label>Who gets it<select id="adventure" ${(p.set_no ?? null) === null ? '' : 'disabled'}>${Object.entries(ADVENTURES).map(([a, name]) => `<option value="${a}" ${a === p.adventure ? 'selected' : ''}>${name}</option>`).join('')}</select></label>
    <div class="row"><button class="main">Done</button><button type="button" class="plain close">Cancel</button></div></form>`);
    $('words').onsubmit = e => { e.preventDefault(); p.question = $('question').value.trim(); p.category = $('category').value.trim(); p.adventure = $('adventure').value; touched(); box.close(); heading() };
  };
  $('word').onclick = wording;
  $('add').onsubmit = e => {
    e.preventDefault();
    const have = new Set(p.answers.flatMap(a => [a.name, ...a.also]).map(s => s.toLowerCase())), twice = [], before = p.answers.length;
    for (const name of $('more').value.split(/[,\n]/).map(s => s.trim()).filter(Boolean)) {
      if (have.has(name.toLowerCase())) twice.push(name);
      else { have.add(name.toLowerCase()); p.answers.push({name, also:[], tier:$('rarity').value}); touched() }
    }
    say(twice.length ? `Already on the list: ${twice.join(', ')}.` : '');
    $('more').value = ''; $('more').focus();
    if (p.answers.length > before) drawAnswers(p.answers.length - 1);
  };
  $('finder').onclick = e => busy(e.target, find);
  form('test', async () => {
    const text = $('typed').value.trim();
    if (!text) return;
    const got = await api('try', {id:p.id, answers:p.answers, text}), i = p.answers.findIndex(a => a.name === got.name && a.tier === got.tier);
    $('verdict').textContent = got.name ? `Counts as ${got.name}, ${TIERS[got.tier][0].toLowerCase()}, ${TIERS[got.tier][1].split(',')[0]}.` : `“${text}” isn’t on the list, so it scores nothing.`;
    if (i >= 0) drawAnswers(i, true)
  });
  const save = async approve => {
    const {prompt} = await api('save', {id:p.id, seen:p.updated_at, question:p.question, category:p.category, adventure:p.adventure, answers:p.answers, approve});
    dirty = false;
    const next = approve && !isNew && status === 'draft' && nextDraft(p.id);
    await load();
    note = approve ? `Approved: ${prompt.question}` : 'Saved.' + (status === 'approved' ? ' The game picks it up within about a minute.' : '');
    visit(next ? 'q' + next : approve ? 'review' : 'q' + prompt.id);
  };
  const move = (what, tab, text) => async () => { await api(what, {id:p.id}); dirty = false; await load(); note = text; visit(tab) };
  $('save').onclick = e => busy(e.target, () => save(false));
  if ($('approve')) $('approve').onclick = e => busy(e.target, () => save(true));
  if ($('aside')) $('aside').onclick = e => busy(e.target, move('aside', status === 'draft' ? 'review' : 'game', 'Moved to “Set aside”. You can bring it back from there.'));
  if ($('restore')) $('restore').onclick = e => busy(e.target, move('restore', 'review', 'Moved back to “To review”.'));
  if (isNew) wording();
}
function nextDraft(id) {
  const drafts = of('draft').filter(p => p.id !== id && (only === 'all' || p.adventure === only)).map(p => p.id);
  return drafts.find(x => x > id) ?? drafts[0];
}
// Draws the answers, turned to the page with answer number i if given.
function drawAnswers(i, mark) {
  const kinds = Object.keys(TIERS), count = t => open.answers.filter(a => a.tier === t).length;
  if (i !== undefined && tier !== 'all' && open.answers[i]) tier = open.answers[i].tier;
  $('tiers').innerHTML = `<button type="button" data-tier="all" aria-pressed="${tier === 'all'}">All<b>${open.answers.length}</b></button>` + kinds.map(t =>
    `<button type="button" data-tier="${t}" aria-pressed="${t === tier}"><i style="background:var(--${t})"></i>${TIERS[t][0]}<b>${count(t)}</b></button>`).join('');
  $('about').className = 'soft' + (tier === 'all' ? ' long' : '');
  $('about').textContent = (tier === 'all' ? '' : TIERS[tier][1] + '. ') + 'Press an answer to change it.';
  shown = (tier === 'all' ? kinds : [tier]).flatMap(t => open.answers.flatMap((a, n) => a.tier === t ? [n] : []));
  chips.set(shown.length, Math.max(0, shown.indexOf(i)));
  if (mark) $('answers').querySelector(`[data-i="${i}"]`)?.classList.add('found');
}
function answer(i) {
  const a = open.answers[i];
  popup(`<form id="one" class="stack"><h2>Change this answer</h2>
  <label>Answer<input id="aname" value="${esc(a.name)}" required></label>
  <label>Other ways to say it, with commas between<textarea id="aalso" rows="2">${esc(a.also.join(', '))}</textarea></label>
  <label>How rare<select id="atier">${tierOptions(a.tier)}</select></label>
  <label id="apart">About how many players in 100 would say it<input id="ashare" type="number" inputmode="numeric" min="1" max="100"></label>
  <div class="row"><button class="main">Done</button><button type="button" id="gone">Remove</button><button type="button" class="plain close">Cancel</button></div></form>`);
  const sync = () => {
    const t = $('atier').value;
    $('apart').hidden = t !== 'common' && t !== 'uncommon';
    $('ashare').value = t === a.tier && a.share || {common:20, uncommon:8}[t] || '';
    [$('ashare').min, $('ashare').max] = t === 'common' ? [16, 100] : [5, 15];
    $('ashare').disabled = $('apart').hidden;
  };
  sync();
  $('atier').onchange = sync;
  $('gone').onclick = () => { open.answers.splice(i, 1); touched(); box.close(); drawAnswers(Math.min(i, open.answers.length - 1)) };
  $('one').onsubmit = e => {
    e.preventDefault();
    const tier = $('atier').value;
    open.answers[i] = {name:$('aname').value.trim(), also:$('aalso').value.split(/[,\n]/).map(s => s.trim()).filter(Boolean), tier,
      share:$('ashare').disabled ? (tier === a.tier ? a.share : null) : +$('ashare').value};
    touched(); box.close(); drawAnswers(i);
  };
}

/* ---------- finding more answers ---------- */
// Wikidata is Wikipedia's free public database, so nothing here needs AI or costs anything.
// Our server asks first. If Wikidata turns it away for being busy, this browser asks directly.
async function wikidata(query) {
  const {rows} = await api('wikidata', {query});
  if (rows) return rows;
  try {
    const r = await fetch('https://query.wikidata.org/sparql?' + new URLSearchParams({query, format:'json'}), {signal:AbortSignal.timeout(30000)});
    if (r.ok) return (await r.json()).results.bindings;
  } catch {}
  throw new Problem('Wikidata is slow or busy right now. Try again in a few minutes.', 0);
}
// Only kinds of things, such as cheese, not one particular thing.
const topics = text => wikidata(`SELECT ?x ?name ?about WHERE { SERVICE wikibase:mwapi { bd:serviceParam wikibase:endpoint "www.wikidata.org"; wikibase:api "EntitySearch"; wikibase:limit 20; mwapi:search ${JSON.stringify(text)}; mwapi:language "en". ?x wikibase:apiOutputItem mwapi:item. ?i wikibase:apiOrdinal true. }
  ?x rdfs:label ?name. FILTER(LANG(?name) = "en") OPTIONAL { ?x schema:description ?about. FILTER(LANG(?about) = "en") }
  FILTER EXISTS { ?x wdt:P279 ?kind } } ORDER BY ?i LIMIT 6`);
// Items with an article in at least this many languages, best known first.
const items = async (where, min) => (await wikidata(`SELECT ?name (MAX(?n) AS ?links) WHERE { ${where} ?x wikibase:sitelinks ?n. FILTER(?n >= ${min}) ?x rdfs:label ?name. FILTER(LANG(?name) = "en") } GROUP BY ?name ORDER BY DESC(?links) LIMIT 400`)).map(b => b.name.value);
async function byTopic(id) {
  const where = ways => ways.map(way => `{?x ${way} wd:${id}}`).join(' UNION ');
  const direct = where(['wdt:P31', 'wdt:P279', 'wdt:P106']);
  // Starting with the best known keeps huge topics, like mountains, quick enough
  const known = await items(direct, 40).catch(() => []);
  if (known.length >= 100) return known;
  // Two smaller searches, so one slow one doesn't lose the other's results
  const more = await Promise.allSettled([items(direct, 8), items(where(['wdt:P31/wdt:P279', 'wdt:P279/wdt:P279']), 8)]);
  const all = [...new Set([known, ...more.map(m => m.value || [])].flat())];
  if (!all.length && more.some(m => m.reason)) throw more.find(m => m.reason).reason;
  return all.slice(0, 500);
}
const guess = question => question.trim().replace(/[.?!]+$/, '').replace(/^name\s+(?:(?:a|an|the|some)\s+)?(?:(?:famous|popular)\s+)?(?:(?:kind|type|style|sort)s?\s+of\s+)?/i, '');

async function find() {
  const p = open, ready = p.id === undefined ? {} : await api('lookup', {id:p.id});
  popup(`<div class="fill"><div class="row between"><h2>Find more answers</h2><button class="plain close">Close</button></div>
  <p class="soft">This searches Wikipedia’s free database. It works for topics with a known list, like cheeses or lakes, not for everyday things, like what’s in a purse.</p>
  <form id="look" class="looking"><input id="topic" aria-label="Topic" maxlength="80" value="${esc(guess(p.question))}" required><button class="main">Search</button></form>
  <p class="said" role="status"></p><div id="found" class="fill"></div></div>`, true);
  // The box may be closed, or opened for something else, while a search is still running
  const here = $('found'), still = () => box.open && here.isConnected;
  const gather = async search => {
    popupSay('Searching. Big topics can take half a minute.');
    here.innerHTML = '';
    const names = await search();
    const {names:fresh} = names.length ? await api('sift', {id:p.id, answers:p.answers, names, topic:guess(p.question) + ' ' + $('topic').value}) : {names:[]};
    if (!still()) return;
    popupSay(fresh.length ? '' : names.length ? 'Your list already has everything this found.' : 'Nothing found for that. Try another topic.');
    if (fresh.length) choose(fresh);
  };
  const choose = names => {
    const ticks = new Set();
    here.innerHTML = `<form id="pick" class="fill"><h3>${many(names.length, 'answer')} your list doesn’t have, best known first. Tick only the right ones.</h3>
    <div class="fit"><div class="ticks"></div></div><div class="pages"></div>
    <div class="row pickbar"><select id="ptier" aria-label="How rare">${tierOptions('ultra')}</select><button class="main" disabled>Add</button></div></form>`;
    paged(here.querySelector('.fit'), here.querySelector('.pages'), i => `<label><input type="checkbox" value="${i}" ${ticks.has(i) ? 'checked' : ''}>${esc(names[i][0].toUpperCase() + names[i].slice(1))}</label>`).set(names.length);
    const add = here.querySelector('.main');
    $('pick').onchange = e => {
      if (e.target.type === 'checkbox') ticks[e.target.checked ? 'add' : 'delete'](+e.target.value);
      add.disabled = !ticks.size; add.textContent = ticks.size ? `Add ${ticks.size}` : 'Add';
    };
    $('pick').onsubmit = e => {
      e.preventDefault();
      const some = [...ticks].sort((x, y) => x - y).map(i => names[i][0].toUpperCase() + names[i].slice(1));
      const tier = $('ptier').value;
      p.answers.push(...some.map(name => ({name, also:[], tier})));
      touched(); box.close(); drawAnswers(p.answers.length - 1);
      say(`${many(some.length, 'answer')} added. Save to keep ${some.length === 1 ? 'it' : 'them'}.`, 'good');
    };
  };
  form('look', async () => {
    here.innerHTML = '';
    popupSay('Searching…');
    const some = await topics($('topic').value.trim());
    if (!still()) return;
    if (!some.length) return popupSay('No topic by that name. Try one or two plain words, like “cheese”.');
    popupSay('');
    here.innerHTML = '<h3>Which one do you mean?</h3><div class="fit"><div class="list"></div></div><div class="pages"></div>';
    paged(here.querySelector('.fit'), here.querySelector('.pages'), i => `<button type="button" class="item" data-q="${esc(some[i].x.value.split('/').pop())}">${esc(some[i].name.value)}<span>${esc(some[i].about?.value)}</span></button>`).set(some.length);
    here.onclick = e => { const b = e.target.closest('[data-q]'); if (b) busy(b, () => gather(() => byTopic(b.dataset.q)), popupSay) };
  }, popupSay);
  if (ready.where) busy($('look').querySelector('.main'), () => gather(() => items(ready.where, ready.min)), popupSay);
}

/* ---------- adding ---------- */
const ASK = () => `Write 14 new questions for Unicue, a daily trivia game. Players give one answer to an open question, and rarer right answers score more. Each question should have many right answers that can be checked, be friendly for families, and make sense to people of any age. Cover these categories: ${CATEGORIES().join(', ')}.

Reply with only the questions, each in exactly this layout, with commas between answers and = between other ways to say the same answer:

Question: Name a fruit that is red inside
Category: Food
Common: Watermelon 35, Strawberry 20, Raspberry 10
Rare: Blood orange, Dragon fruit=pitaya, Guava
Ultra rare: Lychee=litchi, Mulberry, Salmonberry

Under Common, put the 4 to 8 answers most people would say, each with a whole number: about how many players in 100 would say it. Under Rare, list every answer 1 to 5 in 100 would say. Under Ultra rare, list as many other right answers as you can, at least 40. Leave out anything that isn't correct.

Don't repeat these:
${data.prompts.map(p => p.question).join('\n')}`;
function adding() {
  popup(`<div class="fill"><div class="row between"><h2>Add questions</h2><button class="plain close">Close</button></div>
  <div class="row between"><p class="soft">Type one question and its answers yourself.</p><button id="blank" class="main">Write a question</button></div>
  <div class="row between"><p class="soft">Or paste a batch. Copy these instructions into any AI chat, like the free Claude, and paste its reply below.</p><button id="ask">Copy the instructions</button></div>
  <pre id="asktext" class="code" hidden></pre>
  <form id="paste" class="fill"><textarea id="batch" class="fit" aria-label="Questions to add" placeholder="Question: Name a fruit that is red inside&#10;Category: Food&#10;Common: Watermelon 35, Strawberry 20&#10;Rare: Blood orange, Guava&#10;Ultra rare: Lychee, Mulberry"></textarea>
  <p class="said" role="status"></p><div class="row"><button class="main">Add to review</button></div></form></div>`, true);
  $('blank').onclick = () => { box.close(); visit('write') };
  $('ask').onclick = async () => {
    try { await navigator.clipboard.writeText(ASK()); popupSay('Copied.', 'good') }
    catch { $('asktext').hidden = false; $('asktext').textContent = ASK(); popupSay('Select the text above and copy it.') }
  };
  form('paste', async () => {
    const {added, skipped} = await api('import', {text:$('batch').value});
    box.close();
    await load();
    note = `${many(added, 'question')} added.${skipped ? ` ${many(skipped, 'question')} left out because ${skipped === 1 ? 'it was' : 'they were'} already in the bank.` : ''}`;
    visit('review');
  }, popupSay);
}

/* ---------- dashboard ---------- */
let span = 30, panel = 'games';
const PANELS = {games:'Games', scores:'Scores', hard:'Hardest', kinds:'Answers'};
const KINDS = {...Object.fromEntries(Object.entries(TIERS).map(([t, [name]]) => [t, name])), unlisted:'Not on the list', blank:'No answer'};
const localDay = (back = 0) => { const d = new Date(); d.setDate(d.getDate() - back); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-') };
async function dashboard() {
  const {stats:s} = await api('dashboard', {span, today:localDay()});
  if (at !== 'dashboard') return;
  const byDay = new Map(s.days.map(d => [d.day, d])), days = Array.from({length:span}, (_, i) => { const day = localDay(span - 1 - i); return {day, games:0, average:null, ...byDay.get(day)} });
  const counted = s.answers - (s.tiers.unlisted || 0) - (s.tiers.blank || 0), num = n => n === null ? '–' : n.toLocaleString('en-US');
  const than = (now, before, unit, up, down) => before === null || !before ? '' : now === before ? `Same as the ${span} days before` : `${num(Math.abs(now - before))}${unit} ${now > before ? up : down} than the ${span} days before`;
  const tile = (name, value, more) => `<div class="tile"><span>${name}</span><b>${value}</b><span>${more}</span></div>`;
  const pane = (id, title, inside) => `<section class="pane ${id === panel ? 'on' : ''}" data-panel="${id}"><h3>${title}</h3>${s.games ? inside : '<p class="soft empty">No games in these days yet.</p>'}</section>`;
  frame('dashboard', `<div class="dash"><div class="row between"><div id="span" class="seg">${[7, 30, 90].map(n => `<button data-span="${n}" aria-pressed="${n === span}">${n} days</button>`).join('')}</div></div>
  <div class="tiles">${tile('Games played', num(s.games), than(s.games, s.games_before, '', 'more', 'fewer') || (s.extra ? `${num(s.extra)} on extra sets` : 'Finished games'))}
  ${tile('Average score', num(s.average), than(s.average, s.average_before, ' points', 'higher', 'lower') || 'Out of 1,050')}${tile('Best score', num(s.best), 'Out of 1,050')}
  ${tile('Answers that scored', s.answers ? Math.round(counted / s.answers * 100) + '%' : '–', `${num(counted)} of ${num(s.answers)}`)}</div>
  <div class="seg which">${Object.entries(PANELS).map(([k, name]) => `<button data-show="${k}" aria-pressed="${k === panel}">${name}</button>`).join('')}</div>
  <div class="panels">${pane('games', 'Games played each day', '<div id="pgames" class="plot"></div>')}
  ${pane('hard', 'Hardest questions', '<div class="fit"><div id="hard" class="list"></div></div><div class="pages"></div>')}
  ${pane('scores', 'Average score each day', '<div id="pscores" class="plot"></div>')}
  ${pane('kinds', 'How answers scored', `<div class="bars">${Object.entries(KINDS).map(([k, name]) => { const n = s.tiers[k] || 0, most = Math.max(...Object.values(s.tiers)); return `<div class="bar"><span>${name}</span><i style="width:${n / most * 100}%;background:var(--${k})"></i><span>${num(n)}, ${Math.round(n / s.answers * 100)}%</span></div>` }).join('')}</div>`)}</div></div>`);
  $('span').onclick = e => { const b = e.target.closest('[data-span]'); if (b) busy(b, async () => { span = +b.dataset.span; await dashboard() }) };
  app.querySelector('.which').onclick = e => {
    const b = e.target.closest('[data-show]');
    if (!b) return;
    panel = b.dataset.show;
    for (const x of app.querySelectorAll('[data-show]')) x.setAttribute('aria-pressed', x === b);
    for (const x of app.querySelectorAll('[data-panel]')) x.classList.toggle('on', x.dataset.panel === panel);
  };
  if (!s.games) return;
  plot($('pgames'), days, 'games', 'bars', 'Games played', d => many(d.games, 'game') + (d.extra ? `, ${d.extra} on extra sets` : ''));
  plot($('pscores'), days, 'average', 'line', 'Average score', d => d.average === null ? 'No daily games' : `${num(d.average)} points on average`);
  const hard = app.querySelector('[data-panel=hard]');
  paged(hard.querySelector('.fit'), hard.querySelector('.pages'), i => { const h = s.hardest[i]; return `<button class="hard" data-id="${h.id}">${esc(h.question)}<span>${h.missed} of ${h.times} missed</span></button>` },
    '<p class="soft">Nobody has missed one yet.</p>').set(s.hardest.length);
  $('hard').onclick = e => { const b = e.target.closest('[data-id]'); if (b) data.prompts.some(p => p.id === +b.dataset.id) ? visit('q' + b.dataset.id) : say('That question is no longer in the bank.') };
}
// One series over days: bars from zero for counts, a line with dots for averages.
function plot(el, days, key, kind, name, tell) {
  const top = Math.max(...days.map(d => d[key] || 0), 1), step = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 350, 500, 1000, 2500, 5000, 10000].find(n => top / n <= 3) ?? Math.ceil(top / 3), high = Math.ceil(top / step) * step;
  el.innerHTML = `<div class="sr"><table><caption>${name}</caption>${days.filter(d => d.games).map(d => `<tr><th>${date(d.day)}</th><td>${tell(d)}</td></tr>`).join('')}</table></div><div class="tip" hidden></div>`;
  const tip = el.querySelector('.tip');
  let svg = null;
  const draw = () => {
    const W = el.clientWidth, H = el.clientHeight, L = String(high).length * 8 + 8, B = 22, T = 8;
    if (W < 40 || H < 40) return;
    const slot = (W - L) / days.length, x = i => L + slot * (i + .5), y = v => T + (H - B - T) * (1 - v / high), f = n => n.toFixed(1);
    let out = '';
    for (let v = 0; v <= high; v += step) out += `<path d="M${L} ${f(y(v))}H${W}" stroke="#fff" stroke-opacity="${v ? .1 : .3}"/><text x="${L - 7}" y="${f(y(v) + 4)}" text-anchor="end">${v.toLocaleString('en-US')}</text>`;
    const gap = Math.max(1, Math.ceil(64 / slot));
    // Counting back from today keeps today's label on the axis
    days.forEach((d, i) => { if ((days.length - 1 - i) % gap === 0 && x(i) > L + 18) out += `<text x="${f(Math.min(x(i), W - 20))}" y="${H - 3}" text-anchor="middle">${date(d.day)}</text>` });
    if (kind === 'bars') {
      const w = Math.min(28, Math.max(2, slot - 2));
      days.forEach((d, i) => { if (d[key]) { const h = y(0) - y(d[key]), r = Math.min(4, w / 2, h); out += `<path fill="var(--data)" d="M${f(x(i) - w / 2)} ${f(y(0))}v${f(r - h)}q0 ${f(-r)} ${f(r)} ${f(-r)}h${f(w - 2 * r)}q${f(r)} 0 ${f(r)} ${f(r)}v${f(h - r)}z"/>` } });
    } else {
      const has = days.flatMap((d, i) => d[key] === null ? [] : [i]);
      out += `<path fill="none" stroke="var(--data)" stroke-width="2" stroke-linejoin="round" d="${has.map((i, n) => `${n ? 'L' : 'M'}${f(x(i))} ${f(y(days[i][key]))}`).join('')}"/>`;
      if (slot > 9 || has.length < 20) out += has.map(i => `<circle cx="${f(x(i))}" cy="${f(y(days[i][key]))}" r="4.5" fill="var(--data)" stroke="var(--night)" stroke-width="2"/>`).join('');
    }
    out += days.map((d, i) => `<rect class="hit" data-i="${i}" x="${f(x(i) - slot / 2)}" y="${T}" width="${f(slot)}" height="${f(H - B - T)}"/>`).join('');
    svg?.remove();
    el.insertAdjacentHTML('afterbegin', `<svg aria-hidden="true">${out}</svg>`);
    svg = el.firstElementChild;
    const over = e => {
      const i = e.target.dataset?.i;
      tip.hidden = i === undefined;
      if (tip.hidden) return;
      tip.innerHTML = `<b>${date(days[i].day)}</b>${tell(days[i])}`;
      tip.style.left = Math.max(0, Math.min(W - tip.offsetWidth, x(+i) - tip.offsetWidth / 2)) + 'px';
      const above = y(days[i][key] || 0) - tip.offsetHeight - 10;
      tip.style.top = (above < 0 ? Math.min(H - tip.offsetHeight, 0) : above) + 'px';
    };
    svg.onpointermove = svg.onpointerdown = over;
    svg.onpointerleave = () => { tip.hidden = true };
  };
  new ResizeObserver(draw).observe(el);
}

/* ---------- answers the game missed ---------- */
function misses() {
  frame('missed', `<section class="pane"><p class="soft">Players gave these answers in the last 90 days and scored nothing. Add the right ones, and they’ll count from then on.</p>
  <div class="fit"><div id="rows" class="list"></div></div><div class="pages"></div></section>`);
  paged(app.querySelector('.fit'), app.querySelector('.pages'), i => { const m = missed[i];
    return `<div class="missed" data-i="${i}"><div class="tight"><b>${esc(m.given)}</b><span class="soft">${esc(m.question)}, ${m.times > 1 ? `${m.times} times, last on` : 'on'} ${date(m.day)}</span></div><div class="row"><button class="yes main">It’s right, add it</button><button class="no">Not right</button></div></div>`;
  }, '<p class="soft">Nothing here. Every answer players gave is either on the lists or checked.</p>').set(missed.length);
  const done = async text => { await loadMissed(); note = text; if (at === 'missed') misses() };
  $('rows').onclick = e => {
    const b = e.target.closest('button'), m = b && missed[b.closest('[data-i]').dataset.i];
    if (!m) return;
    if (b.classList.contains('no')) return busy(b, async () => { await api('dismiss', m); await done(`“${m.given}” won’t be suggested again.`) });
    busy(b, async () => {
      const {prompt} = await api('get', {id:m.id});
      popup(`<form id="learn" class="stack"><h2>${esc(m.question)}</h2>
      <label>Answer<input id="lname" maxlength="60" value="${esc(m.given.replace(/\b\p{L}/gu, c => c.toUpperCase()))}" required></label>
      <label>How rare<select id="ltier">${tierOptions('ultra')}<option value="same">Another way to say an answer on the list</option></select></label>
      <label id="lsame" hidden>Which answer<select id="lwhich">${prompt.answers.map(a => a.name).sort((x, y) => x.localeCompare(y)).map(n => `<option>${esc(n)}`).join('')}</select></label>
      <p class="said" role="status"></p><div class="row"><button class="main">Add</button><button type="button" class="plain close">Cancel</button></div></form>`);
      $('ltier').onchange = () => { $('lsame').hidden = $('ltier').value !== 'same' };
      form('learn', async () => {
        const same = $('ltier').value === 'same';
        await api('learn', same ? {id:m.id, name:m.given, same:$('lwhich').value} : {id:m.id, name:$('lname').value, given:m.given, tier:$('ltier').value});
        box.close();
        await done(`Added. “${m.given}” counts from now on.`);
      }, popupSay);
    });
  };
}

/* ---------- who may come in ---------- */
async function people() {
  const {people:list} = await api('people');
  const state = p => p.owner ? 'Owner' : p.joined ? 'Has an account' : !p.link_until ? 'No link yet' : Date.parse(p.link_until) > Date.now() ? `Hasn’t used their link yet. It works until ${date(p.link_until)}` : 'Their link has run out';
  frame('people', `<section class="pane"><p class="soft">Only these people can open this screen. They can add, change and approve questions, but only you can change this list.</p>
  <form id="allow" class="looking"><input id="email" type="email" aria-label="Email address to let in" placeholder="Email address to let in" autocomplete="off" required><button class="main">Add to the list</button></form>
  <div class="fit"><div id="rows" class="list"></div></div><div class="pages"></div></section>`);
  paged(app.querySelector('.fit'), app.querySelector('.pages'), i => { const p = list[i];
    return `<div class="missed"><div class="tight"><h3>${esc(p.email || 'You, before you made your account')}</h3><span class="soft">${state(p)}</span></div>${p.owner ? '' : `<div class="row"><button data-link="${p.id}">${p.joined ? 'New link (forgot password)' : 'New link'}</button><button data-remove="${p.id}" data-email="${esc(p.email)}">Remove</button></div>`}</div>`;
  }).set(list.length);
  const give = ({email, code}) => {
    const url = location.origin + location.pathname + '#join=' + code;
    popup(`<div class="stack"><h2>Send this link to ${esc(email)}</h2><p class="soft">It lets them choose a password and come in. It works once, for 7 days. Send it only to them, because anyone who has it could use it.</p>
    <p class="code">${esc(url)}</p><div class="row"><button id="copy" class="main">Copy link</button><button class="plain close">Close</button></div><p class="said" role="status"></p></div>`);
    $('copy').onclick = async () => { try { await navigator.clipboard.writeText(url); popupSay('Copied.', 'good') } catch { popupSay('Select the link above and copy it.') } };
  };
  form('allow', async () => { const r = await api('allow', {email:$('email').value}); await people(); give(r) });
  $('rows').onclick = e => {
    const {link, remove, email} = e.target.dataset;
    if (link) busy(e.target, async () => { const r = await api('relink', {id:link}); await people(); give(r) });
    if (remove) {
      popup(`<div class="stack"><h2>Remove ${esc(email)}?</h2><p class="soft">They’ll be signed out right away. The questions they added stay.</p><p class="said" role="status"></p><div class="row"><button id="sure" class="main">Remove</button><button class="plain close">Cancel</button></div></div>`);
      $('sure').onclick = x => busy(x.target, async () => { await api('remove', {id:remove}); box.close(); note = `${email} can no longer come in.`; await people() }, popupSay);
    }
  };
}

/* ---------- getting around ---------- */
let at = '';
async function show() {
  const to = location.hash.slice(1);
  if (to.startsWith('join=')) return join(to.slice(5));
  if (!session) return door();
  if (dirty && to !== at) {
    if (!confirm('Leave without saving your changes?')) { history.replaceState(null, '', '#' + at); return }
    dirty = false;
  }
  if (box.open) box.close();
  at = to;
  try {
    if (!data) await load();
    if (!missed) await loadMissed();
    if (to[0] === 'q' || to === 'write') {
      const prompt = to === 'write' ? {question:'', category:'', adventure:only === 'all' ? '' : only, answers:[]} : (await api('get', {id:+to.slice(1)})).prompt;
      if (at !== to) return;
      if (prompt.status) side = listOf(prompt.status);
      questions(prompt, true);
    } else if (LISTS[to]) {
      // With room for both, the first question opens beside the list
      const first = wide.matches && of(STATUS[to]).find(p => only === 'all' || p.adventure === only), prompt = first ? (await api('get', {id:first.id})).prompt : null;
      if (at !== to) return;
      side = to;
      questions(prompt, false);
    } else if (to === 'missed') { await loadMissed(); if (at === to) misses() }
    else if (to === 'people' && data.me.owner) await people();
    else { at = 'dashboard'; await dashboard() }
  } catch (e) {
    if (e.status === 401 || e.status === 403) { keep(null); return door(e.message) }
    console.error(e);
    app.innerHTML = `<div class="stack narrow"><h2>This didn’t load</h2><p>${esc(e instanceof Problem ? e.message : 'Something went wrong.')}</p><div class="row"><button id="retry" class="main">Try again</button></div></div>`;
    $('retry').onclick = show;
  }
}
const go = () => { missed = null; visit('dashboard') };
addEventListener('hashchange', show);
addEventListener('beforeunload', e => { if (dirty) e.preventDefault() });
show();
}
