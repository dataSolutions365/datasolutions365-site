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
const say = (text, kind = '') => { const p = $('said'); if (p) { p.textContent = text; p.className = 'said ' + kind; if (text && kind === 'bad') p.scrollIntoView({block:'nearest'}) } };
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
function popup(html) {
  box.innerHTML = html;
  if (!box.open) box.showModal();
  for (const b of box.querySelectorAll('.close')) b.onclick = () => box.close();
}
box.onclick = e => { if (e.target === box) box.close() };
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

/* ---------- lists ---------- */
let data = null, missed = null, dirty = false, note = '';
const TABS = {review:'To review', game:'In the game', aside:'Set aside', missed:'Missed answers', people:'People'};
const of = status => data.prompts.filter(p => p.status === status);
async function load() { data = await api('list') }
async function loadMissed() { ({missed} = await api('missed')) }

function frame(tab, inside) {
  const counts = {review:of('draft').length, game:of('approved').length, aside:of('aside').length, missed:missed?.length};
  app.innerHTML = `<div class="row between"><h1>Questions</h1><div class="row"><button id="new" class="main">Add questions</button><button id="out" class="plain">Sign out</button></div></div>
  <nav aria-label="Lists">${Object.entries(TABS).filter(([t]) => t !== 'people' || data.me.owner).map(([t, name]) =>
    `<button data-go="${t}" ${t === tab ? 'aria-current="page"' : ''}>${name}${counts[t] === undefined ? '' : `<b>${counts[t]}</b>`}</button>`).join('')}</nav>
  ${SAID}${inside}`;
  for (const b of app.querySelectorAll('[data-go]')) b.onclick = () => { location.hash = b.dataset.go };
  app.querySelector('nav [aria-current]')?.scrollIntoView({block:'nearest', inline:'center'});
  $('new').onclick = () => { location.hash = 'new' };
  $('out').onclick = () => { keep(null); door() };
  if (note) { say(note, 'good'); note = '' }
}
function stock() {
  const waiting = of('approved').filter(p => p.set === null).length, days = Math.floor(waiting / 7);
  return days ? `${many(waiting, 'approved question')} not played yet, enough for ${many(days, 'new day')}. After that, the oldest days come round again.`
    : waiting ? `${many(waiting, 'approved question')} not played yet. A new day needs seven, so approve ${7 - waiting} more. Until then, the oldest days come round again.`
    : 'Every approved question has been played, so the oldest days are coming round again. Approve seven new ones for a new day.';
}
const when = p => p.status !== 'approved' ? '' : p.set === null ? 'Not played yet' : p.played ? `Last played ${date(p.played)}` : 'In the game';
const EMPTY = {review:'Nothing to review. Add questions to see them here.', game:'Nothing is approved yet.', aside:'Questions you decide not to use are kept here.'};
function listed(tab) {
  const all = of({review:'draft', game:'approved', aside:'aside'}[tab]);
  frame(tab, `${tab === 'aside' ? '' : `<p class="soft">${stock()}</p>`}
  ${all.length > 8 ? '<input id="find" type="search" aria-label="Find a question" placeholder="Find a question or category">' : ''}<div id="rows" class="list"></div>`);
  const draw = () => {
    const find = $('find')?.value.trim().toLowerCase() || '';
    const some = all.filter(p => (p.question + ' ' + p.category).toLowerCase().includes(find));
    $('rows').innerHTML = some.map(p => `<button class="item" data-id="${p.id}">${esc(p.question)}<span>${many(p.answers, 'answer')}</span><span>${esc(p.category)}${when(p) && ', ' + when(p).toLowerCase()}</span></button>`).join('')
      || `<p class="soft">${find ? 'No question matches that.' : EMPTY[tab]}</p>`;
  };
  draw();
  if ($('find')) $('find').oninput = draw;
  $('rows').onclick = e => { const b = e.target.closest('[data-id]'); if (b) location.hash = 'q' + b.dataset.id };
}

/* ---------- one question ---------- */
let open = null;
const CATEGORIES = () => [...new Set(data.prompts.map(p => p.category))].sort();
const touched = () => { dirty = true };
function editor(p) {
  open = p; dirty = false;
  const isNew = p.id === undefined, status = p.status || 'draft', info = data.prompts.find(x => x.id === p.id);
  app.innerHTML = `<div class="row between"><button id="back" class="plain">Back to the list</button><span class="soft">${isNew ? 'New question' : {draft:'Waiting for approval', approved:info ? when(info) : 'Approved', aside:'Set aside'}[status]}</span></div>
  <div class="two"><label>Question<textarea id="question" rows="2" maxlength="200" placeholder="Name something you’d find at the beach">${esc(p.question)}</textarea></label>
  <label>Category<input id="category" list="cats" maxlength="40" value="${esc(p.category)}"><datalist id="cats">${CATEGORIES().map(c => `<option>${esc(c)}`).join('')}</datalist></label></div>
  <section class="stack"><h2>Answers that count</h2>
  <form id="add" class="add"><input id="more" aria-label="New answers" placeholder="Add answers, with commas between" autocomplete="off"><select id="rarity" aria-label="How rare">${tierOptions('rare')}</select><button>Add</button></form>
  <p class="soft">Small typing mistakes and plurals are forgiven, so you don’t need to list them. Press an answer to change it.</p><div class="row"><button id="finder">Find more answers</button></div><div id="answers" class="stack"></div></section>
  <form id="test" class="box stack"><h3>Try an answer as a player would type it</h3><div class="row"><input id="typed" style="flex:1 1 200px" aria-label="Answer to try" maxlength="60" autocomplete="off"><button>Try it</button></div><p id="verdict" role="status"></p></form>
  <div class="bar stack">${SAID}<div class="row">${status === 'approved' ? '<button id="save" class="main">Save changes</button><button id="aside">Take out of the game</button>'
    : `<button id="approve" class="main">${status === 'draft' && !isNew ? 'Approve and open next' : 'Approve'}</button><button id="save">Save for later</button>${isNew || status === 'aside' ? '' : '<button id="aside">Don’t use</button>'}${status === 'aside' ? '<button id="restore">Move to review</button>' : ''}`}</div></div>`;
  drawAnswers();
  $('question').oninput = $('category').oninput = touched;
  $('back').onclick = () => { location.hash = {draft:'review', approved:'game', aside:'aside'}[status] };
  $('add').onsubmit = e => {
    e.preventDefault();
    const tier = $('rarity').value, have = new Set(p.answers.flatMap(a => [a.name, ...a.also]).map(s => s.toLowerCase())), twice = [];
    for (const name of $('more').value.split(/[,\n]/).map(s => s.trim()).filter(Boolean)) {
      if (have.has(name.toLowerCase())) twice.push(name);
      else { have.add(name.toLowerCase()); p.answers.push({name, also:[], tier}); touched() }
    }
    say(twice.length ? `Already on the list: ${twice.join(', ')}.` : '');
    $('more').value = ''; $('more').focus();
    drawAnswers();
  };
  $('finder').onclick = e => busy(e.target, find);
  form('test', async () => {
    const text = $('typed').value.trim();
    if (!text) return;
    const {name, tier} = await api('try', {id:p.id, answers:p.answers, text});
    $('verdict').textContent = name ? `“${text}” counts as ${name}: ${TIERS[tier][0].toLowerCase()}, ${TIERS[tier][1].split(',')[0]}.` : `“${text}” isn’t on the list, so it would score nothing.`;
  });
  const save = async approve => {
    const {prompt} = await api('save', {id:p.id, seen:p.updated_at, question:$('question').value, category:$('category').value, answers:p.answers, approve});
    dirty = false;
    const next = approve && !isNew && status === 'draft' && nextDraft(p.id);
    await load();
    note = approve ? `Approved: ${prompt.question}` : 'Saved.';
    if (next) location.hash = 'q' + next;
    else if (approve || isNew) location.hash = approve ? 'review' : 'q' + prompt.id;
    else { editor(prompt); say('Saved.' + (status === 'approved' ? ' The game picks it up within about a minute.' : ''), 'good'); note = '' }
  };
  const move = (what, tab, text) => async () => { await api(what, {id:p.id}); dirty = false; await load(); note = text; location.hash = tab };
  $('save').onclick = e => busy(e.target, () => save(false));
  if ($('approve')) $('approve').onclick = e => busy(e.target, () => save(true));
  if ($('aside')) $('aside').onclick = e => busy(e.target, move('aside', status === 'draft' ? 'review' : 'game', 'Moved to “Set aside”. You can bring it back from there.'));
  if ($('restore')) $('restore').onclick = e => busy(e.target, move('restore', 'review', 'Moved back to “To review”.'));
  if (note) { say(note, 'good'); note = '' }
}
function nextDraft(id) {
  const drafts = of('draft').map(p => p.id).filter(x => x !== id);
  return drafts.find(x => x > id) ?? drafts[0];
}
function drawAnswers() {
  $('answers').innerHTML = Object.entries(TIERS).map(([t, [name, about]]) => {
    const some = open.answers.map((a, i) => [a, i]).filter(([a]) => a.tier === t);
    return `<div class="tight"><h3>${name} <span class="soft">${about}</span></h3><div class="chips ${t}">${some.map(([a, i]) =>
      `<button type="button" data-i="${i}">${esc(a.name)}${a.share ? `<i>${a.share}%</i>` : ''}${a.also.length ? `<i>+${a.also.length}</i>` : ''}</button>`).join('') || '<span class="soft">None yet</span>'}</div></div>`;
  }).join('');
  $('answers').onclick = e => { const b = e.target.closest('[data-i]'); if (b) answer(+b.dataset.i) };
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
  $('gone').onclick = () => { open.answers.splice(i, 1); touched(); box.close(); drawAnswers() };
  $('one').onsubmit = e => {
    e.preventDefault();
    const tier = $('atier').value;
    open.answers[i] = {name:$('aname').value.trim(), also:$('aalso').value.split(/[,\n]/).map(s => s.trim()).filter(Boolean), tier,
      share:$('ashare').disabled ? (tier === a.tier ? a.share : null) : +$('ashare').value};
    touched(); box.close(); drawAnswers();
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
  popup(`<div class="stack"><h2>Find more answers</h2><p class="soft">This searches Wikidata, the free public database behind Wikipedia. It works for topics with a known list, like cheeses or lakes. It won’t help with everyday questions, like things in a purse.</p>
  <form id="look" class="stack"><label>Topic<input id="topic" maxlength="80" value="${esc(guess($('question').value))}" required></label><div class="row"><button class="main">Search</button><button type="button" class="plain close">Cancel</button></div></form>
  <p class="said" role="status"></p><div id="found" class="stack"></div></div>`);
  // The box may be closed, or opened for something else, while a search is still running
  const here = $('found'), still = () => box.open && here.isConnected;
  const gather = async search => {
    popupSay('Searching. Big topics can take half a minute.');
    here.innerHTML = '';
    const names = await search();
    const {names:fresh} = names.length ? await api('sift', {id:p.id, answers:p.answers, names, topic:guess($('question').value) + ' ' + $('topic').value}) : {names:[]};
    if (!still()) return;
    popupSay(fresh.length ? '' : names.length ? 'Your list already has everything this found.' : 'Nothing found for that. Try another topic.');
    if (fresh.length) choose(fresh);
  };
  const choose = names => {
    here.innerHTML = `<form id="pick" class="stack"><h3>${many(names.length, 'answer')} your list doesn’t have, best known first</h3><p class="soft">Tick only the ones that are right for this question. Some won’t be.</p>
    <div class="ticks">${names.map((n, i) => `<label><input type="checkbox" value="${i}">${esc(n[0].toUpperCase() + n.slice(1))}</label>`).join('')}</div>
    <div class="row pickbar"><label>Add them as<select id="ptier">${tierOptions('ultra')}</select></label><button class="main" disabled>Add</button></div></form>`;
    const ticked = () => [...here.querySelectorAll(':checked[type=checkbox]')].map(c => c.parentNode.textContent);
    const add = here.querySelector('.main');
    $('pick').onchange = () => { const n = ticked().length; add.disabled = !n; add.textContent = n ? `Add ${n}` : 'Add' };
    $('pick').onsubmit = e => {
      e.preventDefault();
      const some = ticked();
      p.answers.push(...some.map(name => ({name, also:[], tier:$('ptier').value})));
      touched(); box.close(); drawAnswers();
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
    here.innerHTML = `<h3>Which one do you mean?</h3><div class="list">${some.map(t => `<button type="button" class="item" data-q="${esc(t.x.value.split('/').pop())}">${esc(t.name.value)}<span></span><span>${esc(t.about?.value)}</span></button>`).join('')}</div>`;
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
  frame('', `<section class="box stack"><h2>Write one yourself</h2><p class="soft">Type the question and its answers, then approve it or save it for later.</p><div class="row"><button id="blank" class="main">Write a question</button></div></section>
  <section class="box stack"><h2>Paste a batch</h2><p class="soft">Any AI chat can draft these, including the free version of Claude. Copy the instructions, paste them into a chat, then paste its reply here. Everything lands in “To review” first.</p>
  <div class="row"><button id="ask">Copy the instructions</button><span id="copied" class="soft" role="status"></span></div><pre id="asktext" class="code" hidden></pre>
  <form id="paste" class="stack"><textarea id="batch" rows="8" aria-label="Questions to add" placeholder="Question: Name a fruit that is red inside&#10;Category: Food&#10;Common: Watermelon 35, Strawberry 20&#10;Rare: Blood orange, Guava&#10;Ultra rare: Lychee, Mulberry"></textarea><div class="row"><button class="main">Add to review</button></div></form></section>`);
  $('blank').onclick = () => { location.hash = 'write' };
  $('ask').onclick = async () => {
    try { await navigator.clipboard.writeText(ASK()); $('copied').textContent = 'Copied.' }
    catch { $('asktext').hidden = false; $('asktext').textContent = ASK(); $('copied').textContent = 'Select the text below and copy it.' }
  };
  $('batch').oninput = () => { dirty = !!$('batch').value.trim() };
  form('paste', async () => {
    const {added, skipped} = await api('import', {text:$('batch').value});
    dirty = false;
    await load();
    note = `${many(added, 'question')} added.${skipped ? ` ${many(skipped, 'question')} left out because ${skipped === 1 ? 'it was' : 'they were'} already in the bank.` : ''}`;
    location.hash = 'review';
  });
}

/* ---------- answers the game missed ---------- */
function misses() {
  frame('missed', `<p class="soft">Players gave these answers in the last 90 days and scored nothing. Add the right ones, and they’ll count from then on. Finished games keep their scores.</p><div id="rows" class="list">${missed.map((m, i) =>
    `<div class="missed" data-i="${i}"><div class="tight"><b>${esc(m.given)}</b><span class="soft">${esc(m.question)}, ${m.times > 1 ? `${m.times} times, last on` : 'on'} ${date(m.day)}</span></div><div class="row"><button class="yes main">It’s right, add it</button><button class="no">Not right</button></div></div>`).join('') || '<p class="soft">Nothing here. Every answer players gave is either on the lists or checked.</p>'}</div>`);
  const done = async text => { await loadMissed(); note = text; if (location.hash === '#missed') misses() };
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
  frame('people', `<p class="soft">Only the people on this list can open this screen. They can add, change and approve questions, but only you can change this list.</p>
  <form id="allow" class="box stack"><label>Email address to let in<input id="email" type="email" autocomplete="off" required></label><div class="row"><button class="main">Add to the list</button></div></form>
  <div id="rows" class="list">${list.map(p => `<div class="missed"><div class="tight"><h3>${esc(p.email)}</h3><span class="soft">${state(p)}</span></div>${p.owner ? '' : `<div class="row"><button data-link="${p.id}">${p.joined ? 'New link (forgot password)' : 'New link'}</button><button data-remove="${p.id}" data-email="${esc(p.email)}">Remove</button></div>`}</div>`).join('')}</div>`);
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
    if (to[0] === 'q') { const {prompt} = await api('get', {id:+to.slice(1)}); if (at === to) editor(prompt) }
    else if (to === 'write') editor({question:'', category:'', answers:[]});
    else if (to === 'new') adding();
    else if (to === 'missed') { await loadMissed(); if (at === to) misses() }
    else if (to === 'people' && data.me.owner) await people();
    else listed(TABS[to] ? to : 'review');
    scrollTo(0, 0);
  } catch (e) {
    if (e.status === 401 || e.status === 403) { keep(null); return door(e.message) }
    console.error(e);
    app.innerHTML = `<div class="stack narrow"><h2>This didn’t load</h2><p>${esc(e instanceof Problem ? e.message : 'Something went wrong.')}</p><div class="row"><button id="retry" class="main">Try again</button></div></div>`;
    $('retry').onclick = show;
  }
}
const go = () => { missed = null; location.hash = ''; show() };
addEventListener('hashchange', show);
addEventListener('beforeunload', e => { if (dirty) e.preventDefault() });
show();
}
