/* Draws the picture behind the game: the scenery, and whatever moves through it. */
{
const $ = id => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion:reduce)');
const roomy = matchMedia('(min-width:820px) and (min-aspect-ratio:5/4)');
const route = $('route');
let theme, scene, art, size = 1, len = 0, shown = 0, answers = [], run = 0;

const smooth = p => p.slice(1).reduce((d, b, i) => {
  const a = p[i], z = p[i - 1] || a, n = p[i + 2] || b;
  return d + `C${a[0] + (b[0] - z[0]) / 6} ${a[1] + (b[1] - z[1]) / 6} ${b[0] - (n[0] - a[0]) / 6} ${b[1] - (n[1] - a[1]) / 6} ${b}`;
}, 'M' + p[0]);
const pill = (x, y, name, k, on) => {
  const w = name.length * 11.5 + 24;
  return `<g transform="translate(${x} ${y}) scale(${k})"><rect x="${-w / 2}" y="-16" width="${w}" height="32" rx="16" fill="${on ? '#ffd05c' : '#26245a'}" fill-opacity="${on ? 1 : .85}"/><text y="7" text-anchor="middle"${on ? ' style="fill:#24123a"' : ''}>${name}</text></g>`;
};
// Runs step(0..1) over the given time. A newer animation, or a new screen, stops the one before it.
function animate(ms, step) {
  const mine = ++run, t0 = performance.now();
  if (calm.matches) return step(1);
  const frame = t => {
    if (mine !== run) return;
    const k = Math.min(1, Math.max(0, (t - t0) / ms));
    step(1 - (1 - k) ** 3);
    if (k < 1) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
function drawn(to) {
  if (to <= 3) { for (const id of ['glow', 'climbed']) $(id).setAttribute('d', ''); return }
  let d = '';
  for (let l = 0; l <= to; l += 6) { const q = route.getPointAtLength(l); d += `${l ? 'L' : 'M'}${q.x.toFixed(1)} ${q.y.toFixed(1)}` }
  for (const id of ['glow', 'climbed']) $(id).setAttribute('d', d);
}
const heading = l => {
  const a = route.getPointAtLength(Math.max(0, l - 8)), b = route.getPointAtLength(Math.min(len, l + 8));
  return Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI;
};

/* ---------- a trail from start to finish ---------- */
// Turns progress into a distance along this picture's trail. Stops can fall in different places in the wide and tall pictures.
const along = f => {
  if (!art.at) return len * f;
  const i = Math.max(1, scene.at.findIndex(a => a >= f)), [a, b] = [scene.at[i - 1], scene.at[i]];
  return len * (art.at[i - 1] + (art.at[i] - art.at[i - 1]) * (f - a) / (b - a));
};
const trail = {
  set() {
    route.setAttribute('d', smooth(art.trail));
    len = route.getTotalLength();
    $('back').innerHTML = (scene.camps || []).map(([name, f], i) => {
      const p = route.getPointAtLength(along(f)), wide = name.length * 11.5 + 24, x = i % 2 ? 32 + wide / 2 : -32 - wide / 2;
      return `<g transform="translate(${p.x} ${p.y}) scale(${size * .8})"><ellipse cy="2" rx="27" ry="5" fill="#1c1a48" opacity=".25"/><path d="M-24 2Q-19-29 0-31Q19-29 24 2Z" fill="url(#tent)"/><path d="M0-31Q19-29 24 2H9Q8-20 0-31Z" fill="#c22f4e" opacity=".5"/><path d="M-9 2Q-7-15 0-21Q6-14 8 2Z" fill="#fff0b8"/>${pill(x, -13, name, 1)}</g>`;
    }).join('');
  },
  place(f) {
    const l = along(f), p = route.getPointAtLength(l), hero = scene.hero, back = f < shown;
    shown = f;
    const k = size * (1 - f * (1 - (art.far || 1)));  // smaller as the road runs into the distance
    let turn = `scale(${k})`;
    if (hero.points !== undefined) turn += ` rotate(${heading(l) - hero.points})`;
    else if (!back && route.getPointAtLength(Math.min(len, l + 12)).x < p.x - 2) turn = `scale(${-k} ${k})`;
    $('hero').setAttribute('transform', `translate(${p.x} ${p.y}) ${turn}`);
    drawn(l);
  },
  marks() {
    const at = scene.progress(answers);
    if (scene.labels) $('marks').innerHTML = scene.labels.map(s => {
      const p = route.getPointAtLength(along(s.at)), k = roomy.matches ? .8 : 1.1;
      // Without a place of its own, a label sits just under the trail.
      return pill(...(s[roomy.matches ? 'wide' : 'tall'] || [p.x, p.y + 26 * k]), s.label, k, at >= s.at);
    }).join('');
    if (scene.flags) {
      let out = '', top = false;
      answers.forEach((a, i) => {
        const f = scene.progress(answers.slice(0, i + 1));
        if (a.tier !== 'unique' && (f < 1 || top)) return;
        top ||= f === 1;
        const p = route.getPointAtLength(along(f));
        out += `<g transform="translate(${p.x - 14 * size} ${p.y}) scale(${size})"><path d="M0 2V-62" stroke="#26245a" stroke-width="4" stroke-linecap="round"/><path d="M0-62Q-14-68-26-60T-48-60V-34Q-36-40-26-34T0-36Z" fill="url(#flag)"/></g>`;
      });
      $('marks').innerHTML = out;
    }
  },
  still() { this.place(scene.progress(answers)); this.marks() },
  next() { this.still() },
  play() {
    const from = shown, to = scene.progress(answers);
    this.marks();
    if (from !== to) animate(700 + Math.min(1100, Math.abs(to - from) * 3800), k => this.place(from + (to - from) * k));
  }
};

/* ---------- themes where every answer is a new try from the start ---------- */
// Where try number i ends up. A second one of the same tier goes to the next spot on the list.
const spot = i => {
  const {tier} = answers[i], list = art.spots[tier];
  return list && list[answers.slice(0, i).filter(a => a.tier === tier).length % list.length];
};
const dots = count => answers.slice(0, count).map((a, i) => spot(i) && a.tier !== 'none'
  ? `<circle cx="${spot(i)[0]}" cy="${spot(i)[1]}" r="${8 * size}" style="fill:var(--${a.tier})" stroke="#24123a" stroke-width="2"/>` : '').join('');
const curve = (a, b, top) => {
  route.setAttribute('d', `M${a}Q${a[0] + (b[0] - a[0]) * .45} ${top} ${b}`);
  len = route.getTotalLength();
};

const ballpark = {
  // The ball gets smaller as it flies away, and loses its streak once it has landed.
  ball(x, y, k, turn, resting) {
    $('hero').setAttribute('transform', `translate(${x} ${y}) scale(${size * k}) rotate(${turn})`);
    $('piece').setAttribute('clip-path', resting ? 'url(#justball)' : '');
  },
  field(count) {
    const {runs, bases} = scene.innings(answers.slice(0, count)), [x, y] = art.board;
    $('marks').innerHTML = `<text x="${x}" y="${y}" text-anchor="middle" style="font-size:${art.boardText}px;font-weight:700;fill:#ffd05c">${runs} ${runs === 1 ? 'RUN' : 'RUNS'}</text>`
      + bases.map((on, i) => on ? `<g transform="translate(${art.bases[i]}) scale(${size})"><ellipse rx="24" ry="12" fill="#ffd05c" opacity=".45"/><path d="M0-9L18 0L0 9L-18 0Z" fill="#ffd05c" stroke="#24123a" stroke-width="2"/></g>` : '').join('') + dots(count);
  },
  still() {
    const to = answers.length && spot(answers.length - 1);
    this.next();
    if (to) this.ball(...to, .6, 0, true);
  },
  next() { this.field(answers.length); drawn(0); this.ball(...art.home, .8, 0, true) },
  play() {
    const last = answers.length - 1, to = spot(last);
    if (!to) return this.next();
    const far = Math.hypot(to[0] - art.home[0], to[1] - art.home[1]);
    curve(art.home, to, to[1] - far * .45);
    this.field(last);
    animate(900 + far, k => {
      const p = route.getPointAtLength(len * k);
      this.ball(p.x, p.y, .8 - .2 * k, k < 1 ? heading(len * k) - scene.hero.points : 0, k === 1);
      drawn(len * k);
      if (k === 1) this.field(answers.length);
    });
  }
};

const court = {
  // Stands the player at a spot, facing the hoop. Farther away is smaller. Returns where the ball is held.
  stand([x, y]) {
    const k = size * (1 - (art.near - y) * art.shrink), side = x > art.hoop[0] ? -1 : 1, {hold} = scene.hero;
    $('hero').setAttribute('transform', `translate(${x} ${y}) scale(${side * k} ${k})`);
    return [x + side * k * hold[0], y + k * hold[1], k];
  },
  ball(x, y, k) {
    $('extra').setAttribute('transform', `translate(${x} ${y}) scale(${k})`);
    $('extra').style.display = k ? '' : 'none';
  },
  next() { $('marks').innerHTML = dots(answers.length); drawn(0); this.ball(...this.stand(art.spots.none[0])) },
  still() {
    this.next();
    if (answers.length) { this.stand(spot(answers.length - 1)); this.ball(0, 0, 0) }
  },
  play() {
    const last = answers.length - 1, miss = answers[last].tier === 'none';
    const [x, y, k0] = this.stand(spot(last)), to = miss ? art.airball : art.hoop, far = Math.hypot(to[0] - x, to[1] - y);
    $('marks').innerHTML = dots(last);
    curve([x, y], to, Math.min(y, to[1]) - 60 * size - far * .5);
    animate(1000 + far, k => {
      const p = route.getPointAtLength(len * k);
      this.ball(p.x, p.y, k < 1 ? k0 + (size - k0) * k : miss ? size : 0);
      if (!miss) drawn(len * k);
      if (k === 1) $('marks').innerHTML = dots(answers.length);
    });
  }
};

const water = {
  // The lure hangs from the boat on its line, with the hook at the given spot.
  lure([x, y]) {
    const top = y - scene.hero.h * size, [a, b] = art.home;
    $('hero').setAttribute('transform', `translate(${x} ${top}) scale(${size})`);
    $('extra').setAttribute('d', `M${a} ${b}Q${x} ${b + (top - b) * .3} ${x} ${top}`);
    $('extra').setAttribute('stroke-width', 2.2 * size);
  },
  next() { $('marks').innerHTML = dots(answers.length); this.lure(art.ready) },
  still() { this.next(); if (answers.length) this.lure(spot(answers.length - 1)) },
  play() {
    const last = answers.length - 1, a = art.ready, b = spot(last);
    $('marks').innerHTML = dots(last);
    animate(900 + Math.hypot(b[0] - a[0], b[1] - a[1]), k => {
      this.lure([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]);
      if (k === 1) $('marks').innerHTML = dots(answers.length);
    });
  }
};

const kind = () => ({trail, ballpark, court, water})[scene.kind];
function set() {
  art = scene[roomy.matches ? 'wide' : 'tall'];
  size = art.size;
  const wide = roomy.matches, pic = $('scenery'), hero = scene.hero;
  $('art').setAttribute('viewBox', wide ? '0 0 1600 900' : `0 0 900 ${art.bottom}`);
  $('art').setAttribute('preserveAspectRatio', wide ? 'xMaxYMid slice' : 'xMidYMax slice');
  pic.setAttribute('href', `art/${art.file}.webp`); pic.setAttribute('width', wide ? 1600 : 900); pic.setAttribute('height', wide ? 900 : 1600);
  route.setAttribute('stroke-width', 4 * size); route.setAttribute('stroke-dasharray', `.1 ${10 * size}`);
  route.style.visibility = scene.dashes ? '' : 'hidden';
  $('glow').setAttribute('stroke-width', 9 * size); $('climbed').setAttribute('stroke-width', 4.5 * size);
  $('piece').setAttribute('href', `art/${hero.file}.webp`);
  for (const [k, v] of Object.entries({x:hero.x, y:hero.y, width:hero.w, height:hero.h, 'clip-path':''})) $('piece').setAttribute(k, v);
  $('shadow').style.display = hero.shadow ? '' : 'none';
  if (hero.ball) $('justball').firstElementChild.setAttribute('r', hero.ball);
  for (const id of ['back', 'marks']) $(id).innerHTML = '';
  $('behind').innerHTML = scene.extra || '';
  route.setAttribute('d', ''); drawn(0);
  kind().set?.();
}
const show = (how, ans) => { run++; answers = ans; kind()[how]() };

globalThis.UnicueScene = {
  use(t) {
    if (theme === t) return;
    theme = t; scene = t.scene; shown = 0; run++;
    document.documentElement.style.setProperty('--night', t.night);
    set();
  },
  still:ans => show('still', ans),  // how things stand, without moving
  next:ans => show('next', ans),    // ready for the next answer
  play:ans => show('play', ans)     // the last answer, moving
};
roomy.onchange = () => { if (theme) { set(); show('still', answers) } };
}
