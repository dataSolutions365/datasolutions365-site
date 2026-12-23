/* The themes. A theme changes the story and the picture, never the points: those always come from the answer's tier.
   Every theme takes the list of answers so far and says how the journey stands. */
{
const TIER_POINTS = {none:0, common:10, uncommon:30, rare:60, ultra:100, unique:150};
const points = ans => ans.reduce((n, a) => n + TIER_POINTS[a.tier], 0);
const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const capital = s => s[0].toUpperCase() + s.slice(1);

/* ---------- Mountain Climb ---------- */
const BASE = 17598, SUMMIT = 29032;
const CLIMB = {none:0, common:100, uncommon:500, rare:1500, ultra:3000, unique:4000};
const feet = n => n.toLocaleString('en-US') + ' ft';
const height = ans => Math.min(SUMMIT, ans.reduce((n, a) => n + CLIMB[a.tier], BASE));
const mountain = {
  name:'Mountain Climb', night:'#26245a', start:'Start today’s climb', extra:'Extra climb',
  lead:'Seven prompts, 25 seconds each. Any right answer moves you up the mountain. The rarer it is, the higher you climb.',
  gain:ans => height(ans) === SUMMIT ? 'You’re on the summit!' : {
    none:'You slipped, but the rope held', common:'Up 100 ft', uncommon:'Up 500 ft', rare:'Up 1,500 ft', ultra:'Up 3,000 ft', unique:'Up 4,000 ft, and a flag planted'}[ans.at(-1).tier],
  status:ans => `You’re at ${feet(height(ans))}`,
  result:ans => height(ans) === SUMMIT ? ['You reached the summit', `The summit is ${feet(SUMMIT)}.`]
    : ['You climbed to ' + feet(height(ans)), `The summit is ${feet(SUMMIT - height(ans))} above you.`],
  card:ans => '🏔️ ' + (height(ans) === SUMMIT ? 'Reached the summit, ' + feet(SUMMIT) : `Climbed to ${feet(height(ans))} of ${feet(SUMMIT)}`),
  scene:{
    kind:'trail', dashes:true, flags:true,
    progress:ans => (height(ans) - BASE) / (SUMMIT - BASE),
    camps:[['Base camp',17598],['Camp 1',19900],['Camp 2',21300],['Camp 3',24000],['Camp 4',26000]].map(([name, ft]) => [name, (ft - BASE) / (SUMMIT - BASE)]),
    hero:{file:'climber', x:-23, y:-97, w:59, h:100, shadow:true},
    wide:{file:'mountain-wide', size:.95,
      trail:[[905,806],[1040,764],[1148,712],[1166,676],[1094,646],[1020,606],[992,566],[1046,520],[1106,482],[1176,414],[1144,376],[1112,350],[1142,298],[1161,245],[1170,201]]},
    tall:{file:'mountain-tall', size:1.6, bottom:1500,
      trail:[[290,1438],[430,1408],[560,1360],[592,1320],[500,1292],[412,1248],[372,1200],[435,1150],[512,1106],[596,1030],[555,988],[522,958],[553,900],[574,845],[585,784]]}
  }
};

/* ---------- Space Launch ---------- */
// Points are fuel. The first five stops cost what one answer of each tier is worth, so one rare answer reaches the Moon.
// `at` is how far along the route a stop is. Each picture's own `at` list says where those stops fall on its trail. `wide` and `tall` say where its label goes.
const STOPS = [
  {cost:0,   at:0,    did:'stayed on the launch pad'},
  {cost:10,  at:.1,   label:'Clouds', to:'the clouds', did:'reached the clouds', wide:[1356,748], tall:[588,1412]},
  {cost:30,  at:.22,  label:'Orbit', to:'orbit', did:'reached orbit', wide:[1369,662], tall:[775,1305]},
  {cost:60,  at:.37,  label:'Moon', to:'the Moon', did:'reached the Moon', wide:[905,688], tall:[629,1178]},
  {cost:100, at:.52,  label:'Mars', to:'Mars', did:'reached Mars', wide:[1040,458], tall:[272,1055]},
  {cost:150, at:.8,   label:'Solar system’s edge', to:'the edge of the solar system', did:'left the solar system', wide:[1231,360], tall:[731,910]},
  {cost:300, at:.89,  to:'the nearest star', did:'reached the nearest star'},
  {cost:500, at:1,    label:'Next galaxy', to:'the next galaxy', did:'reached the next galaxy', wide:[1200,58], tall:[450,718]}
];
const farthest = ans => STOPS.findLastIndex(s => points(ans) >= s.cost);
const onward = ans => { const next = STOPS[farthest(ans) + 1]; return next && `Next stop: ${next.to}, ${next.cost - points(ans)} points away` };
const space = {
  name:'Space Launch', night:'#141638', start:'Start today’s launch', extra:'Extra flight',
  lead:'Seven prompts, 25 seconds each. Any right answer fuels your rocket. The rarer it is, the farther you fly.',
  gain(ans) {
    const now = farthest(ans), before = farthest(ans.slice(0, -1));
    if (ans.at(-1).tier === 'none') return now ? 'No fuel this time' : 'Stuck on the launch pad';
    return now > before ? `You ${STOPS[now].did}!` : now === STOPS.length - 1 ? 'Deeper into the next galaxy' : 'Flying on';
  },
  status:ans => onward(ans) || 'You’re at the last stop',
  result:ans => ['You ' + STOPS[farthest(ans)].did, onward(ans) ? onward(ans) + '.' : 'That’s as far as the map goes.'],
  card:ans => '🚀 ' + capital(STOPS[farthest(ans)].did),
  scene:{
    kind:'trail',
    progress(ans) {
      const p = points(ans), i = farthest(ans), a = STOPS[i], b = STOPS[i + 1];
      return b ? a.at + (b.at - a.at) * (p - a.cost) / (b.cost - a.cost) : 1;
    },
    at:STOPS.map(s => s.at),
    labels:STOPS.filter(s => s.label),
    hero:{file:'rocket', x:-48, y:-49, w:96, h:98, points:-49},
    wide:{file:'space-wide', size:.95, at:[0.0, 0.142, 0.2, 0.374, 0.417, 0.732, 0.846, 1.0],
      trail:[[1072,775],[1078,750],[1119,740],[1194,742],[1260,722],[1295,688],[1275,656],[1200,631],[1100,610],[1025,588],[1006,562],[1028,538],[1081,515],[1175,481],[1262,446],[1362,419],[1412,375],[1440,338],[1431,304],[1388,285],[1300,278],[1200,269],[1150,250],[1156,225],[1200,200]]},
    tall:{file:'space-tall', size:1.35, bottom:1600, at:[0.0, 0.11, 0.185, 0.239, 0.524, 0.785, 0.889, 1.0],
      trail:[[450,1390],[455,1358],[500,1345],[588,1350],[656,1332],[685,1300],[672,1272],[625,1252],[575,1241],[475,1228],[375,1212],[275,1181],[256,1148],[272,1116],[338,1100],[438,1078],[538,1048],[600,1000],[562,975],[488,952],[412,925],[365,888],[375,856],[444,828]]}
  }
};

/* ---------- Baseball ---------- */
const HITS = {common:'Single', uncommon:'Double', rare:'Triple', ultra:'Home run', unique:'Grand slam'};
// Runners move up as many bases as the batter takes. A grand slam always brings in four.
function innings(ans) {
  let runs = 0, bases = [false, false, false], scored = 0;
  for (const {tier} of ans) {
    const reach = {none:0, common:1, uncommon:2, rare:3, ultra:4, unique:4}[tier];
    const moved = [true, ...bases].map((on, from) => on ? from + reach : 0);
    scored = !reach ? 0 : tier === 'unique' ? 4 : moved.filter(b => b > 3).length;
    if (reach) bases = [1, 2, 3].map(b => moved.includes(b));
    runs += scored;
  }
  return {runs, bases, scored};
}
const runners = ({bases}) => {
  const on = ['first', 'second', 'third'].filter((_, i) => bases[i]);
  return on.length === 3 ? 'bases loaded' : on.length ? `${on.length > 1 ? 'runners' : 'runner'} on ${on.join(' and ')}` : 'bases empty';
};
const hits = ans => ans.filter(a => a.tier !== 'none').length;
const baseball = {
  name:'Baseball', night:'#373870', start:'Start today’s game', extra:'Extra game',
  lead:'Seven at-bats, 25 seconds each. Any right answer is a hit. The rarer it is, the farther it flies.',
  gain(ans) {
    const {tier} = ans.at(-1), {scored} = innings(ans);
    if (tier === 'none') return 'Strikeout';
    return HITS[tier] + (tier === 'ultra' || tier === 'unique' ? '! ' : scored ? ', ' : '') + (scored ? `${plural(scored, 'run')} ${scored === 1 ? 'scores' : 'score'}` : '');
  },
  status:ans => { const s = innings(ans); return `${plural(s.runs, 'run')}, ${runners(s)}` },
  result(ans) {
    const {runs} = innings(ans);
    return [runs ? `You scored ${plural(runs, 'run')}` : 'No runs this time', `${plural(hits(ans), 'hit')} in seven at-bats.`];
  },
  card:ans => `⚾ Scored ${plural(innings(ans).runs, 'run')} on ${plural(hits(ans), 'hit')}`,
  scene:{
    kind:'ballpark', innings,
    hero:{file:'ball', x:-56, y:-36, w:82, h:73.5, points:-40, ball:26},
    // Where each kind of hit lands. A second hit of the same kind goes to the next spot.
    wide:{file:'ballpark-wide', size:1, home:[1178,778], bases:[[1378,700],[1069,671],[806,713]], board:[1020,589], boardText:28,
      spots:{common:[[1150,652],[926,654],[1294,654]], uncommon:[[1230,630],[878,633],[1390,640]], rare:[[1470,630],[1126,620],[822,630]], ultra:[[1270,586],[1374,578],[1198,586]], unique:[[1266,368],[1534,312],[1494,324]]}},
    tall:{file:'ballpark-tall', size:1.35, bottom:1560, home:[449,1400], bases:[[653,1304],[450,1256],[247,1304]], board:[450,1142], boardText:27,
      spots:{common:[[580,1222],[320,1222],[450,1215]], uncommon:[[300,1196],[600,1196],[520,1190]], rare:[[760,1206],[380,1172],[140,1206]], ultra:[[200,1150],[700,1150],[570,1148]], unique:[[145,913],[755,913],[805,903]]}}
  }
};

/* ---------- Treasure Dig ---------- */
// Every 10 points is a foot. The crown lies at 50 ft, and an answer nobody else gives leads straight to it.
const CROWN = 50;
const FINDS = {common:'a bit of dirt', uncommon:'old coins', rare:'a silver chest', ultra:'a gold chest', unique:'the lost crown'};
const depth = ans => ans.some(a => a.tier === 'unique') ? CROWN : Math.min(CROWN, points(ans) / 10);
const bestFind = ans => depth(ans) === CROWN ? 'unique' : Object.keys(FINDS).findLast(t => ans.some(a => a.tier === t));
const dig = {
  name:'Treasure Dig', night:'#343a70', start:'Start today’s dig', extra:'Extra dig',
  lead:'Seven prompts, 25 seconds each. Any right answer digs deeper. The rarer it is, the better the treasure you find.',
  gain(ans) {
    const {tier} = ans.at(-1), there = depth(ans) === CROWN;
    if (tier === 'none') return 'You hit bedrock';
    if (there && depth(ans.slice(0, -1)) < CROWN) return 'You found the lost crown!';
    return tier === 'common' ? there ? 'Just dirt this time' : 'Dug 1 ft deeper' : `You found ${tier === 'unique' ? 'another crown' : FINDS[tier]}!`;
  },
  status:ans => depth(ans) ? `${depth(ans)} ft down` : 'Still at the surface',
  result(ans) {
    const best = bestFind(ans);
    return [!best ? 'Nothing but bedrock' : best === 'common' ? `You dug ${depth(ans)} ft down` : `You found ${FINDS[best]}`,
      depth(ans) === CROWN ? `It was ${CROWN} ft down.` : `You dug ${depth(ans)} ft. The lost crown is ${CROWN - depth(ans)} ft further down.`];
  },
  card(ans) {
    const best = bestFind(ans);
    return `⛏️ Dug ${depth(ans)} ft` + (best && best !== 'common' ? ` and found ${FINDS[best]}` : '');
  },
  scene:{
    kind:'trail',
    progress:ans => depth(ans) / CROWN,
    labels:[10, 20, 30, 40].map(ft => ({at:ft / CROWN, label:ft + ' ft'})),
    hero:{file:'digger', x:-30, y:-95, w:62, h:99, shadow:true},
    wide:{file:'dig-wide', size:.95, trail:[[1290,130],[1278,185],[1230,232],[1070,262],[985,305],[962,360],[990,395],[1070,412],[1230,412],[1354,428],[1427,474],[1434,520],[1378,566],[1230,600],[1070,628],[972,668],[925,726],[954,775],[1046,804],[1169,812],[1300,818]]},
    tall:{file:'dig-tall', size:1.25, bottom:1600, trail:[[433,853],[440,920],[455,980],[507,1016],[627,1033],[733,1067],[765,1125],[733,1187],[640,1220],[440,1247],[240,1268],[155,1310],[145,1380],[195,1450],[293,1480],[427,1487],[580,1480]]}
  }
};

/* ---------- Racing ---------- */
// Twenty cars, and you start last. After the lead is taken, better answers bring the finish closer.
const CARS = 20;
const ordinal = n => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
const place = ans => ans.reduce((p, a) => Math.max(1, p - {none:0, common:1, uncommon:3, rare:CARS, ultra:CARS, unique:CARS}[a.tier]), CARS);
const has = (ans, tier) => ans.some(a => a.tier === tier);
const racing = {
  name:'Racing', night:'#363d74', start:'Start today’s race', extra:'Extra race',
  lead:'Seven laps, 25 seconds each. Any right answer passes a car. The rarer it is, the more you pass.',
  gain(ans) {
    const {tier} = ans.at(-1), before = place(ans.slice(0, -1)), now = place(ans);
    if (tier === 'none') return before === CARS ? 'Stalled on the grid' : 'You stalled, but held your place';
    if (tier === 'unique') return 'You took the checkered flag!';
    if (tier === 'ultra') return 'You lapped the field!';
    if (now === 1) return before > 1 ? 'You took the lead!' : 'You pulled further ahead';
    return `Up ${plural(before - now, 'place')}`;
  },
  status:ans => `You’re ${ordinal(place(ans))} of ${CARS}`,
  result(ans) {
    const p = place(ans);
    return [p === 1 ? 'You won the race' : `You finished ${ordinal(p)}`,
      p === 1 && has(ans, 'ultra') ? 'You lapped the whole field.' : p === CARS ? 'You never left the grid.' : `You started ${ordinal(CARS)} on the grid.`];
  },
  card:ans => `🏎️ ${place(ans) === 1 ? 'Won the race' : 'Finished ' + ordinal(place(ans))} from ${ordinal(CARS)} on the grid`,
  scene:{
    kind:'trail',
    progress(ans) {
      if (has(ans, 'unique')) return 1;
      let far = 0;
      ans.forEach((a, i) => {
        const p = place(ans.slice(0, i + 1));
        far = p > 1 ? (CARS - p) / (CARS - 1) * .7 : Math.min(.95, Math.max(.7, far + {none:0, common:.02, uncommon:.04, rare:.08, ultra:.15}[a.tier]));
      });
      return far;
    },
    labels:[15, 10, 5, 1].map(p => ({at:(CARS - p) / (CARS - 1) * .7, label:ordinal(p)})),
    hero:{file:'car', x:-62, y:-38, w:124, h:42},
    wide:{file:'track-wide', size:1.15, far:.5, trail:[[925,838],[1040,808],[1182,763],[1290,714],[1335,665],[1310,628],[1225,598],[1095,574],[1000,550],[966,520],[1015,490],[1145,470],[1292,447],[1385,428],[1400,408],[1354,384],[1296,372],[1276,358],[1305,342],[1366,334]]},
    tall:{file:'track-tall', size:1.75, far:.42, bottom:1600, trail:[[270,1510],[427,1430],[560,1375],[640,1305],[645,1255],[600,1215],[507,1184],[320,1149],[250,1122],[243,1095],[300,1066],[427,1047],[573,1033],[660,1020],[692,1006]]}
  }
};

/* ---------- Basketball ---------- */
// Counted like real baskets, so the three longest shots are all worth three.
const SHOTS = {none:['Air ball', 0], common:['Free throw', 1], uncommon:['Layup', 2], rare:['Three-pointer', 3], ultra:['Buzzer-beater three', 3], unique:['Half-court shot', 3]};
const scoreboard = ans => ans.reduce((n, a) => n + SHOTS[a.tier][1], 0);
const basketball = {
  name:'Basketball', night:'#3a4078', start:'Start today’s game', extra:'Extra game',
  lead:'Seven shots, 25 seconds each. Any right answer goes in. The rarer it is, the tougher the shot you make.',
  gain:ans => { const {tier} = ans.at(-1); return SHOTS[tier][0] + (tier === 'none' ? '' : ', ' + (tier === 'ultra' || tier === 'unique' ? 'it’s good!' : 'it’s in')) },
  status:ans => `${scoreboard(ans)} on the scoreboard`,
  result:ans => [scoreboard(ans) ? `You put ${scoreboard(ans)} on the scoreboard` : 'Nothing dropped this time', `You made ${hits(ans)} of 7 shots.`],
  card:ans => `🏀 ${scoreboard(ans)} on the scoreboard, made ${hits(ans)} of 7 shots`,
  scene:{
    kind:'court', extra:'<image id="extra" href="art/basketball.webp" x="-10" y="-10" width="20" height="20"/>',
    hero:{file:'player', x:-24, y:-111, w:48.5, h:113, hold:[14.5,-103], shadow:true},
    wide:{file:'court-wide', size:1.3, near:800, shrink:.0015, hoop:[1265,420], airball:[1225,610],
      spots:{common:[[1185,645],[1140,636],[1235,656]], uncommon:[[1215,606],[1325,616],[1180,590]], rare:[[1290,724],[1090,698],[1000,630]], ultra:[[1180,748],[1400,748],[950,680]], unique:[[985,772],[880,752],[1110,808]], none:[[1185,645]]}},
    tall:{file:'court-tall', size:1.6, bottom:1600, near:1500, shrink:.0015, hoop:[450,1306], airball:[560,1540],
      spots:{common:[[315,1342],[585,1342],[345,1338]], uncommon:[[335,1500],[565,1500],[325,1430]], rare:[[170,1292],[730,1292],[300,1256]], ultra:[[250,1226],[650,1226],[450,1214]], unique:[[450,1180],[360,1180],[540,1180]], none:[[315,1342]]}}
  }
};

/* ---------- Fishing Trip ---------- */
const FISH = {common:['a minnow', 1], uncommon:['a bass', 5], rare:['a tuna', 100], ultra:['a marlin', 500], unique:['the legendary fish', 1000]};
const pounds = ans => ans.reduce((n, a) => n + (FISH[a.tier]?.[1] || 0), 0);
const weight = ans => pounds(ans).toLocaleString('en-US') + ' lb';
const biggest = ans => FISH[Object.keys(FISH).findLast(t => has(ans, t))];
const fishing = {
  name:'Fishing Trip', night:'#3c4180', start:'Start today’s trip', extra:'Extra trip',
  lead:'Seven casts, 25 seconds each. Any right answer lands a fish. The rarer it is, the bigger the fish.',
  gain(ans) {
    const {tier} = ans.at(-1);
    return tier === 'none' ? 'You snagged the line' : tier === 'unique' ? 'You landed the legendary fish!' : `You caught ${FISH[tier][0]}`;
  },
  status:ans => pounds(ans) ? weight(ans) + ' in the boat' : 'Nothing in the boat yet',
  result:ans => [pounds(ans) ? `You caught ${weight(ans)} of fish` : 'The fish got away', pounds(ans) ? `Your biggest was ${biggest(ans)[0]}.` : 'There’s always tomorrow.'],
  card:ans => pounds(ans) ? `🎣 Caught ${weight(ans)}, biggest: ${biggest(ans)[0].replace(/^a /, '')}` : '🎣 The fish got away',
  scene:{
    kind:'water', extra:'<path id="extra" fill="none" stroke="#fff" stroke-opacity=".85" stroke-linecap="round"/>',
    hero:{file:'lure', x:-7, y:0, w:14.4, h:60},
    wide:{file:'lake-wide', size:1.1, home:[1077,118], ready:[1125,250],
      spots:{common:[[999,287],[911,297],[948,314]], uncommon:[[1231,345],[1089,443],[1206,396]], rare:[[1095,558],[1163,624],[1060,530]], ultra:[[1130,690],[1165,745],[1110,745]], unique:[[1227,708]], none:[[1160,466]]}},
    tall:{file:'lake-tall', size:1.6, bottom:1600, home:[496,824], ready:[440,1000],
      spots:{common:[[475,960],[442,940],[518,984]], uncommon:[[669,1033],[757,968],[690,1040]], rare:[[645,1107],[505,1110],[590,1135]], ultra:[[470,1230],[420,1300],[540,1250]], unique:[[584,1393]], none:[[640,1218]]}}
  }
};

globalThis.UnicueThemes = {mountain, space, baseball, dig, racing, basketball, fishing};
globalThis.UnicuePoints = TIER_POINTS;
}
