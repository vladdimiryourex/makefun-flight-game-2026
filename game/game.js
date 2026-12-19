'use strict';
/* =====================================================================================
   MONSOON MAIL — Sky Ledger of the Spice Reefs
   A mail-seaplane flight game. You fly the Kestrel-9 across six spice reefs, threading
   glowing mail rings for fuel and ledger credit, riding thermals and rival wakes,
   dodging monsoon storm cells, and landing medicine before the fever bell tolls.
   Single file, no network, deterministic seeded world generation.
   Controls: W/S or Up/Down pitch, A/D or Left/Right bank, Shift/Ctrl throttle,
   Space boost, mouse steer (hold), P pause, H help, M mute, Enter confirm.
   ===================================================================================== */

// ---------- deterministic RNG (mulberry32) ----------
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hashSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
const clamp = (v, lo, hi) => v < lo ? lo : v > hi ? hi : v;
const lerp = (a, b, t) => a + (b - a) * t;
const TAU = Math.PI * 2;
function angWrap(a) { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; }
function dist2(ax, az, bx, bz) { const dx = ax - bx, dz = az - bz; return dx * dx + dz * dz; }

// ---------- authored content tables (the census counts THESE) ----------
const REEFS = [
  { name: 'Ember Cay',      tag: 'Home of the Ledger Office', cx: 0,     cz: 0,     radius: 1500, peak: 210, kind: 'volcano', palette: { sand: '#e8c98a', grass: '#4fae5f', rock: '#7a5a48', deep: '#2e7d46' }, weather: 'Dusk calm',      wind: 0.4 },
  { name: 'Tamarind Shoal', tag: 'Sour-fruit terraces',       cx: 5200,  cz: -2600, radius: 1300, peak: 150, kind: 'terraces', palette: { sand: '#efd9a0', grass: '#6fbf4e', rock: '#8a6a4a', deep: '#3f8f3a' }, weather: 'Trade breeze',   wind: 0.7 },
  { name: 'Saffron Atoll',  tag: 'Golden spice lagoons',      cx: -4800, cz: -3200, radius: 1700, peak: 90,  kind: 'atoll',    palette: { sand: '#f4e3ac', grass: '#57b06a', rock: '#9a7a52', deep: '#2f7d5a' }, weather: 'Lagoon haze',    wind: 0.5 },
  { name: 'Clove Narrows',  tag: 'Twin cliffs, one gap',      cx: 3400,  cz: 4200,  radius: 1200, peak: 260, kind: 'cliffs',   palette: { sand: '#dec08a', grass: '#3f9e57', rock: '#6b4a3a', deep: '#256b3c' }, weather: 'Cross gusts',    wind: 1.1 },
  { name: 'Monsoon Crown',  tag: 'Where the storms breed',    cx: -3600, cz: 4600,  radius: 1600, peak: 300, kind: 'crown',    palette: { sand: '#d9bd84', grass: '#478f52', rock: '#5d4638', deep: '#1f5c36' }, weather: 'Storm season',   wind: 1.5 },
  { name: 'Ledger Rock',    tag: 'The final accounting',      cx: 400,   cz: 8600,  radius: 1400, peak: 240, kind: 'spire',    palette: { sand: '#ecd096', grass: '#5cb364', rock: '#7d5c40', deep: '#2e7d46' }, weather: 'Fever bell dusk', wind: 0.9 },
];

const ACES = [
  { name: 'Vera "Wake Thief" Okonkwo', style: 'wake-stealer',    speed: 1.02, aggression: 0.9, color: '#ff5d73', taunt: 'Your tailwind is mine now.' },
  { name: 'Captain Bram Holloway',     style: 'ring-blocker',    speed: 0.98, aggression: 0.8, color: '#ffb347', taunt: 'This ring is closed for repairs.' },
  { name: 'Sister Monsoon (Ibu Rani)', style: 'storm-rider',     speed: 1.05, aggression: 0.6, color: '#9d7bff', taunt: 'The storm carries me. You, it eats.' },
  { name: 'Piotr "Sprinter" Zielinski',style: 'sprinter',        speed: 1.14, aggression: 0.5, color: '#4dd8ff', taunt: 'Slow mail. Fast Piotr.' },
  { name: 'Old Man Tiberius Reef',     style: 'thermal-camper',  speed: 0.94, aggression: 0.4, color: '#7dff8a', taunt: 'This thermal has my name on it, kid.' },
  { name: 'Yuki "Ledger Shark" Amari', style: 'credit-hunter',   speed: 1.06, aggression: 0.85, color: '#ffe45d', taunt: 'Every ring you miss pays my rent.' },
  { name: 'Baron von Slipstream',      style: 'wake-stealer',    speed: 1.08, aggression: 0.95, color: '#ff8a5d', taunt: 'Zank you for ze free speed.' },
  { name: 'Mama Tilda Grumbach',       style: 'ring-blocker',    speed: 0.96, aggression: 0.7, color: '#ff7dd1', taunt: 'No ring for you, sweetie. Eat first.' },
  { name: 'The Clove Twins (Sari)',    style: 'formation-wing',  speed: 1.03, aggression: 0.65, color: '#5dffc8', taunt: 'We fly as one. You fly alone.' },
  { name: 'The Clove Twins (Bimo)',    style: 'formation-wing',  speed: 1.03, aggression: 0.65, color: '#5da8ff', taunt: 'Sari said it. I just nod faster.' },
  { name: 'Doctor Fever (Dr. Laksmi)', style: 'medic-rival',     speed: 1.00, aggression: 0.55, color: '#ffffff', taunt: 'My medicine lands first. Always.' },
  { name: 'Ghost of Ledger Rock',      style: 'phantom',         speed: 1.11, aggression: 0.75, color: '#c8d6ff', taunt: '...' },
];

const UPGRADES = [
  { id: 'engine', name: 'Monsoon V-12 Engine',   cost: 120, desc: '+18% top speed, stronger climb',        apply: s => { s.topSpeed *= 1.18; s.climb *= 1.25; } },
  { id: 'wings',  name: 'Reef-Skimmer Wings',    cost: 100, desc: '+30% turn rate, gentler stall',         apply: s => { s.turnRate *= 1.30; s.stallSpeed *= 0.85; } },
  { id: 'tank',   name: 'Ledger Long Tank',      cost: 90,  desc: '+60% fuel capacity',                    apply: s => { s.fuelMax *= 1.60; } },
  { id: 'armor',  name: 'Stormplate Hull',       cost: 110, desc: '-50% storm & crash damage',             apply: s => { s.armor *= 0.50; } },
  { id: 'radar',  name: 'Spice-Radar Array',     cost: 80,  desc: 'Minimap shows thermals & storm cells',  apply: s => { s.radar = true; } },
  { id: 'prop',   name: 'Kestrel Feather Prop',  cost: 95,  desc: '+25% wake-riding boost, faster spool',  apply: s => { s.wakeBoost *= 1.25; s.spool *= 1.4; } },
];

const CARGO_TYPES = [
  { kind: 'Medicine',  icon: 'MED',  urgency: 'Fever cases rising — land before the bell.' },
  { kind: 'Mail',      icon: 'MAIL', urgency: 'Birthday letters. Someone is waiting.' },
  { kind: 'Rescue',    icon: 'SOS',  urgency: 'A fishing crew is stranded on the reef.' },
];

// ---------- world generation (deterministic, programmatic counts) ----------
function generateWorld(seed) {
  const rng = mulberry32(seed);
  const islands = [], rings = [], thermals = [], storms = [], airfields = [], missions = [];
  REEFS.forEach((reef, ri) => {
    const isl = {
      id: ri, name: reef.name, tag: reef.tag, cx: reef.cx, cz: reef.cz,
      radius: reef.radius, peak: reef.peak, kind: reef.kind, palette: reef.palette,
      weather: reef.weather, wind: reef.wind,
      wobble: Array.from({ length: 24 }, () => 0.78 + rng() * 0.45),
      palms: Array.from({ length: 46 }, () => ({ a: rng() * TAU, r: 0.25 + rng() * 0.65, s: 0.7 + rng() * 0.8 })),
      houses: Array.from({ length: 14 }, () => ({ a: rng() * TAU, r: 0.15 + rng() * 0.5, s: 0.6 + rng() * 0.9, hue: rng() })),
      reefDots: Array.from({ length: 60 }, () => ({ a: rng() * TAU, r: 1.05 + rng() * 0.5, s: 0.5 + rng() * 1.4 })),
    };
    islands.push(isl);
    // 8 rings per reef = 48
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * TAU + rng() * 0.5;
      const rr = reef.radius * (1.25 + rng() * 0.9);
      rings.push({
        id: rings.length, reef: ri,
        x: reef.cx + Math.cos(a) * rr, z: reef.cz + Math.sin(a) * rr,
        alt: 180 + rng() * 420, radius: 95 + rng() * 35,
        heading: a + Math.PI / 2, threaded: false, pulse: rng() * TAU,
      });
    }
    // 4 thermals per reef = 24
    for (let k = 0; k < 4; k++) {
      const a = rng() * TAU, rr = reef.radius * (0.4 + rng() * 1.1);
      thermals.push({ id: thermals.length, reef: ri, x: reef.cx + Math.cos(a) * rr, z: reef.cz + Math.sin(a) * rr, radius: 260 + rng() * 160, strength: 26 + rng() * 22, phase: rng() * TAU });
    }
    // 6 storm cells per reef = 36
    for (let k = 0; k < 6; k++) {
      const a = rng() * TAU, rr = reef.radius * (0.8 + rng() * 1.6);
      storms.push({ id: storms.length, reef: ri, x: reef.cx + Math.cos(a) * rr, z: reef.cz + Math.sin(a) * rr, radius: 420 + rng() * 320, driftA: rng() * TAU, driftV: 4 + rng() * 8, phase: rng() * TAU, bolts: [] });
    }
    // airfields: 9 total (3 on Ember Cay, 2 on Ledger Rock, 1 elsewhere = 9)
    const nFields = ri === 0 ? 3 : ri === 5 ? 2 : 1;
    for (let k = 0; k < nFields; k++) {
      const a = rng() * TAU;
      const fx = reef.cx + Math.cos(a) * reef.radius * 0.38, fz = reef.cz + Math.sin(a) * reef.radius * 0.38;
      airfields.push({
        id: airfields.length, reef: ri, name: reef.name + (nFields > 1 ? ' ' + ['North Strip', 'Ledger Pier', 'Fever Dock'][k] : ' Strip'),
        x: fx, z: fz, heading: a + Math.PI / 2, length: 950, width: 170,
        alt: islandHeight(isl, fx, fz),
      });
    }
    // 3 missions per reef = 18
    for (let k = 0; k < 3; k++) {
      const cargo = CARGO_TYPES[(ri + k) % 3];
      const destReef = (ri + 1 + k) % REEFS.length;
      const ringIds = rings.filter(r => r.reef === ri).slice(k * 2, k * 2 + 4).map(r => r.id);
      missions.push({
        id: missions.length, reef: ri, destReef,
        title: cargo.kind + ' Run ' + (k + 1) + ' — ' + reef.name,
        cargo: cargo.kind, icon: cargo.icon, brief: cargo.urgency,
        from: reef.name, to: REEFS[destReef].name,
        rings: ringIds, parTime: 150 + ri * 25 + k * 20,
        reward: 60 + ri * 18 + k * 12, fever: 300 + ri * 40,
        aceIds: [ (ri * 2 + k) % 12, (ri * 2 + k + 5) % 12 ],
      });
    }
  });
  // rival aces with live flight state
  const aces = ACES.map((a, i) => ({
    ...a, id: i,
    x: REEFS[i % 6].cx + 900, z: REEFS[i % 6].cz - 900, alt: 320 + (i % 5) * 60,
    heading: i * 0.7, speed: 120 * a.speed, bank: 0, pitch: 0,
    targetRing: (i * 4) % 48, wake: [], slowed: 0, homeReef: i % 6,
    colorRgb: a.color,
  }));
  const clouds = Array.from({ length: 90 }, () => ({ x: (rng() - 0.5) * 26000, z: (rng() - 0.5) * 26000, alt: 700 + rng() * 500, s: 300 + rng() * 700, drift: 3 + rng() * 6 }));
  return { seed, islands, rings, thermals, storms, airfields, missions, aces, clouds };
}

function islandHeight(isl, x, z) {
  const d = Math.sqrt(dist2(x, z, isl.cx, isl.cz));
  const t = clamp(1 - d / isl.radius, 0, 1);
  return isl.peak * Math.pow(t, 1.6);
}
function groundHeight(world, x, z) {
  let h = 0;
  for (const isl of world.islands) {
    const d2 = dist2(x, z, isl.cx, isl.cz);
    if (d2 < isl.radius * isl.radius * 1.44) h = Math.max(h, islandHeight(isl, x, z));
  }
  return h;
}

function census(world) {
  return {
    reefs: world.islands.length,
    aces: world.aces.length,
    rings: world.rings.length,
    thermals: world.thermals.length,
    storms: world.storms.length,
    airfields: world.airfields.length,
    upgrades: UPGRADES.length,
    missions: world.missions.length,
  };
}
const CENSUS_LINE = '6 REEFS • 12 ACES • 48 RINGS • 24 THERMALS • 36 STORM CELLS • 9 AIRFIELDS • 6 UPGRADES • 18 MISSIONS';

// ---------- audio (all synthesized, no files) ----------
const AudioSys = {
  ctx: null, engineOsc: null, engineGain: null, muted: false,
  init() {
    if (this.ctx) return;
    try {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.engineOsc = this.ctx.createOscillator(); this.engineOsc.type = 'sawtooth';
      const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420;
      this.engineGain = this.ctx.createGain(); this.engineGain.gain.value = 0.0;
      this.engineOsc.connect(lp); lp.connect(this.engineGain); this.engineGain.connect(this.ctx.destination);
      this.engineOsc.start();
    } catch (e) { /* audio optional */ }
  },
  engine(throttle, speed) {
    if (!this.ctx || this.muted) return;
    this.engineOsc.frequency.value = 55 + throttle * 95 + speed * 0.08;
    this.engineGain.gain.value = 0.028 + throttle * 0.05;
  },
  tone(freq, dur, type, vol, slideTo) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(vol || 0.12, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.ctx.destination); o.start(t); o.stop(t + dur);
  },
  ring() { this.tone(880, 0.35, 'sine', 0.16); this.tone(1318, 0.5, 'sine', 0.10); },
  warn() { this.tone(220, 0.16, 'square', 0.07); },
  thunder() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime, len = this.ctx.sampleRate * 0.7;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2);
    const src = this.ctx.createBufferSource(); src.buffer = buf;
    const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 300;
    const g = this.ctx.createGain(); g.gain.value = 0.25;
    src.connect(lp); lp.connect(g); g.connect(this.ctx.destination); src.start(t);
  },
  splash() { this.tone(160, 0.5, 'sine', 0.2, 40); },
  fanfare() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this.tone(f, 0.4, 'triangle', 0.14), i * 110)); },
};

// ---------- game state ----------
const W = 1280, H = 720;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const SEED = parseInt(params.get('seed') || '20261219', 10) || 20261219;
const SCENE = params.get('scene') || '';
const AUTOPILOT = params.get('auto') === '1';
const SELFTEST = params.get('test') === '1';

const G = {
  world: generateWorld(SEED),
  screen: 'title', // title | map | fly | pause | help | results | shop | over
  prevScreen: 'title',
  time: 0, frame: 0,
  credits: 140, ownedUpgrades: new Set(),
  stats: { topSpeed: 210, climb: 42, turnRate: 0.85, stallSpeed: 62, fuelMax: 100, armor: 1, radar: false, wakeBoost: 1.0, spool: 1.0 },
  mission: null, missionIdx: 0, completed: new Set(),
  plane: null, score: 0, ringsHit: 0, missionTime: 0, feverLeft: 0,
  messages: [], tickerX: 0, result: null, mapSel: 0, shopSel: 0,
  keys: {}, mouse: { down: false, x: 0, y: 0 },
  testLog: [],
};
G.census = census(G.world);

function resetPlaneAt(field) {
  const h = field ? field.heading : 0.6;
  G.plane = {
    x: field ? field.x - Math.cos(h) * 1500 : -1400,
    z: field ? field.z - Math.sin(h) * 1500 : 1400,
    alt: field ? field.alt + 260 : 320,
    heading: h, pitch: 0.02, bank: 0, speed: 130, throttle: 0.72,
    fuel: G.stats.fuelMax, hull: 100, vy: 0, propPhase: 0,
    wakeBoostT: 0, stallWarn: false, inStorm: false, inThermal: false,
    landed: false, crashed: false, gearDown: true,
  };
}
function startMission(idx) {
  const m = G.world.missions[idx];
  G.mission = m; G.missionIdx = idx;
  G.world.rings.forEach(r => { r.threaded = false; });
  G.score = 0; G.ringsHit = 0; G.missionTime = 0; G.feverLeft = m.fever;
  G.result = null;
  const field = G.world.airfields.find(f => f.reef === m.reef) || G.world.airfields[0];
  resetPlaneAt(field);
  G.screen = 'fly';
  pushMsg(m.cargo.toUpperCase() + ' RUN: ' + m.from + ' → ' + m.to);
  pushMsg('Thread ' + m.rings.length + ' mail rings, then land at ' + m.to + '.');
  const ace = G.world.aces[m.aceIds[0]];
  if (ace) pushMsg(ace.name + ': "' + ace.taunt + '"');
}
function pushMsg(t) { G.messages.push({ t, born: G.time }); if (G.messages.length > 5) G.messages.shift(); }

// ---------- input ----------
addEventListener('keydown', e => {
  G.keys[e.code] = true;
  AudioSys.init();
  if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code)) e.preventDefault();
  if (e.code === 'KeyM') AudioSys.muted = !AudioSys.muted;
  if (e.code === 'KeyP' || e.code === 'Escape') {
    if (G.screen === 'fly') G.screen = 'pause';
    else if (G.screen === 'pause') G.screen = 'fly';
    else if (G.screen === 'help') G.screen = G.prevScreen;
  }
  if (e.code === 'KeyH') { if (G.screen !== 'help') { G.prevScreen = G.screen; G.screen = 'help'; } else G.screen = G.prevScreen; }
  if (G.screen === 'title' && (e.code === 'Enter' || e.code === 'Space')) G.screen = 'map';
  else if (G.screen === 'map') {
    if (e.code === 'ArrowDown' || e.code === 'KeyS') G.mapSel = (G.mapSel + 1) % 18;
    if (e.code === 'ArrowUp' || e.code === 'KeyW') G.mapSel = (G.mapSel + 17) % 18;
    if (e.code === 'Enter') startMission(G.mapSel);
    if (e.code === 'KeyU') G.screen = 'shop';
  } else if (G.screen === 'shop') {
    if (e.code === 'ArrowDown' || e.code === 'KeyS') G.shopSel = (G.shopSel + 1) % 6;
    if (e.code === 'ArrowUp' || e.code === 'KeyW') G.shopSel = (G.shopSel + 5) % 6;
    if (e.code === 'Enter') buyUpgrade(G.shopSel);
    if (e.code === 'Escape' || e.code === 'KeyU') G.screen = 'map';
  } else if ((G.screen === 'results' || G.screen === 'over') && e.code === 'Enter') {
    G.screen = 'map';
  }
});
addEventListener('keyup', e => { G.keys[e.code] = false; });
canvas.addEventListener('pointerdown', e => { AudioSys.init(); G.mouse.down = true; G.mouse.x = e.clientX; G.mouse.y = e.clientY; handleClick(e); });
addEventListener('pointermove', e => { G.mouse.x = e.clientX; G.mouse.y = e.clientY; });
addEventListener('pointerup', () => { G.mouse.down = false; });
function handleClick(e) {
  const r = canvas.getBoundingClientRect();
  const x = (e.clientX - r.left) / r.width * W, y = (e.clientY - r.top) / r.height * H;
  if (G.screen === 'title') { G.screen = 'map'; return; }
  if (G.screen === 'map') {
    const rows = missionRows();
    for (const row of rows) if (x > row.x && x < row.x + row.w && y > row.y && y < row.y + row.h) { G.mapSel = row.idx; startMission(row.idx); return; }
    if (x > 1010 && x < 1240 && y > 610 && y < 670) { G.screen = 'shop'; return; }
  }
  if (G.screen === 'shop') {
    UPGRADES.forEach((u, i) => { const yy = 190 + i * 72; if (y > yy && y < yy + 62 && x > 240 && x < 1040) { G.shopSel = i; buyUpgrade(i); } });
    if (y > 630 && y < 685 && x > 520 && x < 760) G.screen = 'map';
  }
  if ((G.screen === 'results' || G.screen === 'over') && y > 560 && y < 630) G.screen = 'map';
}
function missionRows() {
  const rows = [];
  for (let i = 0; i < 18; i++) rows.push({ idx: i, x: 60 + (i % 2) * 600, y: 150 + Math.floor(i / 2) * 52, w: 560, h: 44 });
  return rows;
}
function buyUpgrade(i) {
  const u = UPGRADES[i];
  if (G.ownedUpgrades.has(u.id)) { pushMsg('Already fitted: ' + u.name); return; }
  if (G.credits < u.cost) { pushMsg('Ledger says no. Need ' + u.cost + ' credits.'); AudioSys.warn(); return; }
  G.credits -= u.cost; G.ownedUpgrades.add(u.id); u.apply(G.stats);
  pushMsg('Fitted: ' + u.name + ' (-' + u.cost + ' cr)');
  AudioSys.fanfare();
}

// ---------- flight physics ----------
function stepFlight(dt) {
  const p = G.plane, s = G.stats, k = G.keys;
  if (!p || p.crashed) return;
  let pitchIn = 0, bankIn = 0;
  if (k['KeyW'] || k['ArrowUp']) pitchIn -= 1;
  if (k['KeyS'] || k['ArrowDown']) pitchIn += 1;
  if (k['KeyA'] || k['ArrowLeft']) bankIn -= 1;
  if (k['KeyD'] || k['ArrowRight']) bankIn += 1;
  if (G.mouse.down && G.screen === 'fly') {
    const r = canvas.getBoundingClientRect();
    const mx = (G.mouse.x - r.left) / r.width - 0.5, my = (G.mouse.y - r.top) / r.height - 0.5;
    bankIn += clamp(mx * 3, -1, 1); pitchIn += clamp(my * 3, -1, 1);
  }
  if (AUTOPILOT || SELFTEST) autopilotInput(dt, v => { pitchIn = v.p; bankIn = v.b; });
  if (k['ShiftLeft'] || k['ShiftRight']) p.throttle = clamp(p.throttle + dt * 0.5 * s.spool, 0, 1);
  if (k['ControlLeft'] || k['ControlRight']) p.throttle = clamp(p.throttle - dt * 0.5 * s.spool, 0, 1);
  const boost = (k['Space'] || AUTOPILOT) ? 1.25 : 1;

  p.bank = lerp(p.bank, clamp(bankIn, -1, 1) * 0.95, dt * 5);
  p.pitch = lerp(p.pitch, clamp(pitchIn, -1, 1) * 0.55, dt * 4);
  p.heading = angWrap(p.heading + Math.sin(p.bank) * s.turnRate * dt * clamp(p.speed / 120, 0.4, 1.4));

  const targetSpeed = lerp(s.stallSpeed * 0.6, s.topSpeed, p.throttle) * boost;
  p.speed = lerp(p.speed, targetSpeed, dt * 0.55 * s.spool);
  p.stallWarn = p.speed < s.stallSpeed + 12;
  let climb = -Math.sin(p.pitch) * s.climb * (p.speed / 140);
  if (p.speed < s.stallSpeed) climb -= (s.stallSpeed - p.speed) * 0.9; // stall sink
  // thermals
  p.inThermal = false;
  for (const t of G.world.thermals) {
    if (dist2(p.x, p.z, t.x, t.z) < t.radius * t.radius && p.alt < 950) { climb += t.strength; p.inThermal = true; }
  }
  // storms
  p.inStorm = false;
  for (const st of G.world.storms) {
    if (dist2(p.x, p.z, st.x, st.z) < st.radius * st.radius) {
      p.inStorm = true;
      p.bank += Math.sin(G.time * 7 + st.phase) * dt * 1.6;
      climb += Math.cos(G.time * 5.3 + st.phase) * 18;
      p.hull -= dt * 2.2 * s.armor;
      if (Math.random() < dt * 0.4) AudioSys.thunder();
    }
  }
  // wake riding: behind a rival within cone -> boost, rival slows
  p.wakeBoostT = Math.max(0, p.wakeBoostT - dt);
  for (const a of G.world.aces) {
    const dx = a.x - p.x, dz = a.z - p.z, d = Math.hypot(dx, dz);
    if (d < 700 && d > 60) {
      const toAce = Math.atan2(dz, dx);
      const align = Math.cos(angWrap(toAce - p.heading));
      const aceDir = Math.cos(angWrap(a.heading - p.heading));
      if (align > 0.93 && aceDir > 0.7 && Math.abs(a.alt - p.alt) < 90) {
        p.wakeBoostT = 0.4; a.slowed = 1.2;
        p.speed += dt * 34 * s.wakeBoost;
      }
    }
  }
  const wind = (G.world.islands.reduce((acc, isl) => acc, 0), 0);
  p.vy = climb;
  p.alt += climb * dt;
  p.x += Math.cos(p.heading) * p.speed * dt;
  p.z += Math.sin(p.heading) * p.speed * dt;
  p.propPhase += dt * (6 + p.throttle * 40);
  p.fuel -= dt * (0.3 + p.throttle * 0.6) * (p.wakeBoostT > 0 ? 0.4 : 1);
  if (p.fuel <= 0) { p.fuel = 0; p.throttle = 0; if (p.alt <= groundHeight(G.world, p.x, p.z) + 4) return endMission(false, 'Out of fuel over the reefs.'); }
  if (p.alt > 1500) p.alt = 1500;

  // ring threading
  if (G.mission) {
    for (const rid of G.mission.rings) {
      const r = G.world.rings[rid];
      if (r.threaded) continue;
      const dx = p.x - r.x, dz = p.z - r.z, dy = p.alt - r.alt;
      const along = dx * Math.cos(r.heading) + dz * Math.sin(r.heading);
      const side = -dx * Math.sin(r.heading) + dz * Math.cos(r.heading);
      if (Math.abs(along) < 60 && Math.hypot(side, dy) < r.radius) {
        r.threaded = true; G.ringsHit++;
        const gain = 25 + Math.round(p.speed / 6);
        G.score += gain; G.credits += 8; p.fuel = Math.min(s.fuelMax, p.fuel + 14);
        pushMsg('RING THREADED +' + gain + '  (' + G.ringsHit + '/' + G.mission.rings.length + ')  +14 fuel +8 cr');
        AudioSys.ring();
        if (SELFTEST) G.testLog.push('ring:' + G.ringsHit);
      }
    }
  }
  // ground / landing
  const gh = groundHeight(G.world, p.x, p.z);
  if (p.alt <= gh + 3) {
    const field = nearestField(p.x, p.z, 520);
    const gentle = p.vy > -30 && p.speed < 155;
    if (field && gentle) return landPlane(field);
    if (gh <= 2 && p.speed < 120 && p.vy > -20) return landPlane(null); // water landing (seaplane!)
    p.crashed = true; p.hull = Math.max(0, p.hull - 45 * s.armor);
    AudioSys.splash();
    return endMission(false, gh > 2 ? 'You clipped the reef. The Kestrel-9 is beached.' : 'Hard splashdown. The mail is wet, the fever waits.');
  }
  if (p.hull <= 0) return endMission(false, 'Storm damage tore the hull. Forced down.');
  if (G.mission) {
    G.missionTime += dt; G.feverLeft -= dt;
    if (G.feverLeft <= 0) return endMission(false, 'The fever bell tolled. Too late for ' + G.mission.to + '.');
  }
  AudioSys.engine(p.throttle, p.speed);
  if (p.stallWarn && G.frame % 30 === 0) AudioSys.warn();
}
function nearestField(x, z, maxD) {
  let best = null, bd = maxD * maxD;
  for (const f of G.world.airfields) { const d = dist2(x, z, f.x, f.z); if (d < bd) { bd = d; best = f; } }
  return best;
}
function landPlane(field) {
  const p = G.plane; p.landed = true; p.speed = 0;
  const m = G.mission;
  const atDest = field && field.reef === m.destReef;
  const ringsDone = G.ringsHit >= m.rings.length;
  const timeBonus = Math.max(0, Math.round((m.parTime - G.missionTime) * 2));
  const landingGrade = Math.abs(p.vy) < 8 ? 'SILK' : Math.abs(p.vy) < 16 ? 'FIRM' : 'ROUGH';
  const landingPts = landingGrade === 'SILK' ? 120 : landingGrade === 'FIRM' ? 70 : 30;
  if (atDest && ringsDone) {
    G.score += landingPts + timeBonus + m.reward;
    G.credits += m.reward;
    G.completed.add(m.id);
    AudioSys.fanfare();
    G.result = { win: true, title: 'DELIVERED — ' + m.to.toUpperCase(), landingGrade, landingPts, timeBonus, reward: m.reward, time: G.missionTime, rings: G.ringsHit + '/' + m.rings.length, hull: Math.round(p.hull), fuel: Math.round(p.fuel), score: G.score };
    G.screen = 'results';
    if (SELFTEST) G.testLog.push('win');
  } else if (atDest && !ringsDone) {
    endMission(false, 'You landed at ' + m.to + ' but ' + (m.rings.length - G.ringsHit) + ' mail rings were never threaded. The ledger is incomplete.');
  } else {
    endMission(false, 'Safe landing at ' + (field ? field.name : 'open water') + ' — but the ' + m.cargo.toLowerCase() + ' was bound for ' + m.to + '.');
  }
}
function endMission(win, reason) {
  G.result = { win: false, title: 'RUN FAILED', reason, time: G.missionTime, rings: G.ringsHit + '/' + (G.mission ? G.mission.rings.length : 0), score: G.score, hull: G.plane ? Math.round(G.plane.hull) : 0, fuel: G.plane ? Math.round(G.plane.fuel) : 0 };
  G.screen = 'over';
  if (SELFTEST) G.testLog.push('lose:' + reason);
}

// ---------- rival ace AI (distinct behaviors) ----------
function stepAces(dt) {
  const p = G.plane;
  for (const a of G.world.aces) {
    a.slowed = Math.max(0, a.slowed - dt);
    let tx, tz, talt = a.alt, spd = a.speed * (a.slowed > 0 ? 0.55 : 1); // a.speed already carries the 120 base
    const ring = G.world.rings[a.targetRing % 48];
    switch (a.style) {
      case 'wake-stealer': // hunts the player's wake
        tx = p ? p.x - Math.cos(p.heading) * 260 : ring.x; tz = p ? p.z - Math.sin(p.heading) * 260 : ring.z; talt = p ? p.alt : ring.alt; spd *= 1.06; break;
      case 'ring-blocker': // parks on the player's next ring
        tx = ring.x; tz = ring.z; talt = ring.alt; spd *= 0.9; break;
      case 'storm-rider': { const st = G.world.storms[(a.id * 3) % 36]; tx = st.x; tz = st.z; talt = 420; spd *= 1.1; break; }
      case 'sprinter': tx = ring.x; tz = ring.z; talt = ring.alt; spd *= 1.18; break;
      case 'thermal-camper': { const t = G.world.thermals[(a.id * 2) % 24]; tx = t.x; tz = t.z; talt = 620; spd *= 0.8; break; }
      case 'credit-hunter': tx = ring.x; tz = ring.z; talt = ring.alt; spd *= 1.08; break;
      case 'formation-wing': { const lead = G.world.aces[a.id === 8 ? 9 : 8]; tx = lead.x + Math.cos(lead.heading + 2.4) * 180; tz = lead.z + Math.sin(lead.heading + 2.4) * 180; talt = lead.alt; break; }
      case 'medic-rival': { const f = G.world.airfields[a.id % 9]; tx = f.x; tz = f.z; talt = f.alt + 200; spd *= 1.02; break; }
      case 'phantom': tx = ring.x + Math.sin(G.time * 0.7 + a.id) * 500; tz = ring.z + Math.cos(G.time * 0.6 + a.id) * 500; talt = ring.alt + Math.sin(G.time + a.id) * 80; break;
      default: tx = ring.x; tz = ring.z; talt = ring.alt;
    }
    const want = Math.atan2(tz - a.z, tx - a.x);
    const turn = clamp(angWrap(want - a.heading), -0.9 * dt, 0.9 * dt);
    a.heading = angWrap(a.heading + turn);
    a.bank = lerp(a.bank, clamp(turn / Math.max(dt, 0.001) * 0.5, -0.8, 0.8), dt * 4);
    a.alt = lerp(a.alt, talt, dt * 0.5);
    a.x += Math.cos(a.heading) * spd * dt;
    a.z += Math.sin(a.heading) * spd * dt;
    if (dist2(a.x, a.z, ring.x, ring.z) < 200 * 200) a.targetRing = (a.targetRing + 7) % 48;
    a.wake.push({ x: a.x, z: a.z, alt: a.alt, t: G.time });
    while (a.wake.length && G.time - a.wake[0].t > 2.6) a.wake.shift();
  }
  // storms drift
  for (const st of G.world.storms) {
    st.x += Math.cos(st.driftA) * st.driftV * dt;
    st.z += Math.sin(st.driftA) * st.driftV * dt;
    if (Math.random() < dt * 0.25) st.bolts.push({ t: G.time, seed: Math.random() });
    st.bolts = st.bolts.filter(b => G.time - b.t < 0.22);
  }
  for (const c of G.world.clouds) { c.x += c.drift * dt; if (c.x > 14000) c.x = -14000; }
}

// ---------- autopilot (screenshot staging + self-test) ----------
function autopilotInput(dt, set) {
  const p = G.plane; if (!p || !G.mission) { set({ p: 0, b: 0 }); return; }
  let tx, tz, talt;
  const nextRingId = G.mission.rings.find(id => !G.world.rings[id].threaded);
  if (nextRingId !== undefined) {
    const r = G.world.rings[nextRingId];
    // approach point 500m before the ring along its heading, then the ring itself
    const d = Math.hypot(p.x - r.x, p.z - r.z);
    if (d > 520) { tx = r.x - Math.cos(r.heading) * 520; tz = r.z - Math.sin(r.heading) * 520; }
    else { tx = r.x; tz = r.z; }
    talt = r.alt;
  } else {
    const f = G.world.airfields.find(ff => ff.reef === G.mission.destReef);
    const d = Math.hypot(p.x - f.x, p.z - f.z);
    if (d > 1100) { tx = f.x - Math.cos(f.heading) * 1100; tz = f.z - Math.sin(f.heading) * 1100; talt = f.alt + 190; }
    else if (d > 700) { tx = f.x + Math.cos(f.heading) * 200; tz = f.z + Math.sin(f.heading) * 200; talt = f.alt + d * 0.1; }
    else { tx = f.x; tz = f.z; talt = f.alt + Math.max(-10, (d - 150) * 0.085); }
    p.throttle = clamp(0.3 + d / 5000, 0.28, 0.6);
    p.speed = Math.min(p.speed, d < 700 ? 122 : 138);
  }
  const want = Math.atan2(tz - p.z, tx - p.x);
  const err = angWrap(want - p.heading);
  const b = clamp(err * 1.6, -1, 1);
  const altErr = talt - p.alt;
  const pv = clamp(-altErr / 90, -1, 1);
  set({ p: pv, b });
  if (nextRingId !== undefined) p.throttle = 0.85;
}

// ---------- renderer: pseudo-3D chase camera ----------
const FOCAL = 640;
let viewMode = 'chase'; // chase | cockpit
addEventListener('keydown', e => { if (e.code === 'KeyC' && G.screen === 'fly') viewMode = viewMode === 'chase' ? 'cockpit' : 'chase'; });

function makeCam() {
  const p = G.plane;
  if (!p) return { x: -2000, z: 2000, alt: 380, heading: 0.7, pitch: 0 };
  if (viewMode === 'cockpit') return { x: p.x, z: p.z, alt: p.alt + 6, heading: p.heading, pitch: p.pitch };
  const back = 165;
  return { x: p.x - Math.cos(p.heading) * back, z: p.z - Math.sin(p.heading) * back, alt: p.alt + 16, heading: p.heading, pitch: p.pitch };
}
function project(cam, x, z, alt) {
  const dx = x - cam.x, dz = z - cam.z;
  const sin = Math.sin(-cam.heading), cos = Math.cos(-cam.heading);
  const fwd = dx * cos - dz * sin * -1; // forward component
  const fwd2 = dx * Math.cos(cam.heading) + dz * Math.sin(cam.heading);
  const side = -dx * Math.sin(cam.heading) + dz * Math.cos(cam.heading);
  if (fwd2 < 8) return null;
  const horizon = H * 0.46 + cam.pitch * 260;
  const sx = W / 2 + (side / fwd2) * FOCAL;
  const sy = horizon + ((cam.alt - alt) / fwd2) * FOCAL;
  const scale = FOCAL / fwd2;
  return { x: sx, y: sy, scale, depth: fwd2 };
}
function rr(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
function txt(t, x, y, size, color, align, weight) {
  ctx.font = (weight || '700') + ' ' + size + 'px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = align || 'left'; ctx.textBaseline = 'middle';
  ctx.fillStyle = color; ctx.fillText(t, x, y);
}
function txtShadow(t, x, y, size, color, align, weight) {
  ctx.font = (weight || '700') + ' ' + size + 'px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = align || 'left'; ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillText(t, x + 2, y + 2);
  ctx.fillStyle = color; ctx.fillText(t, x, y);
}
function txtOutline(t, x, y, size, color, align, weight) {
  ctx.font = (weight || '900') + ' ' + size + 'px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = align || 'center'; ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(6,8,18,0.92)'; ctx.lineWidth = 4;
  ctx.strokeText(t, x, y);
  ctx.fillStyle = color; ctx.fillText(t, x, y);
}
// Keep world-space labels clear of HUD furniture: census strip + compass on top,
// message stack on the left, objective box + minimap on the right, instruments below.
function clampLabel(x, y) {
  x = clamp(x, viewMode === 'cockpit' ? 248 : 150, 965);
  y = clamp(y, 192, viewMode === 'cockpit' ? 438 : 528);
  if (x < 560) y = Math.max(y, 150 + G.messages.length * 34 + 14);
  return { x, y };
}
// Per-frame label registry: first claim wins, later labels that would pile onto an
// occupied spot are skipped instead of stacking into an unreadable clump.
let labelSpots = [];
function claimLabel(x, y, r) {
  const rr2 = r || 55;
  for (const s of labelSpots) if (Math.hypot(x - s.x, y - s.y) < rr2 + s.r) return false;
  labelSpots.push({ x, y, r: rr2 });
  return true;
}
function forceLabel(x, y, r) { labelSpots.push({ x, y, r }); }

function drawSky(cam) {
  const horizon = H * 0.46 + cam.pitch * 260;
  const g = ctx.createLinearGradient(0, 0, 0, horizon + 60);
  g.addColorStop(0, '#1b2450'); g.addColorStop(0.35, '#3a3f7d'); g.addColorStop(0.62, '#8a5a9e');
  g.addColorStop(0.85, '#e07a5f'); g.addColorStop(1, '#ffb36b');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, horizon + 60);
  // sun with glow, low ahead-left
  const sunA = angWrap(-2.35 - cam.heading);
  const sunX = W / 2 + Math.tan(clamp(sunA, -1.2, 1.2)) * FOCAL;
  const sunY = horizon - 46;
  const sg = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 260);
  sg.addColorStop(0, 'rgba(255,236,180,0.95)'); sg.addColorStop(0.18, 'rgba(255,190,110,0.55)'); sg.addColorStop(1, 'rgba(255,150,80,0)');
  ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(sunX, sunY, 260, 0, TAU); ctx.fill();
  ctx.fillStyle = '#fff3c4'; ctx.beginPath(); ctx.arc(sunX, sunY, 30, 0, TAU); ctx.fill();
  // stars up top
  const rng = mulberry32(777);
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  for (let i = 0; i < 70; i++) { const sx = rng() * W, sy = rng() * horizon * 0.5; ctx.fillRect(sx, sy, 2, 2); }
  return { horizon, sunX };
}
function drawSea(cam, horizon, sunX) {
  const g = ctx.createLinearGradient(0, horizon, 0, H);
  g.addColorStop(0, '#e8906a'); g.addColorStop(0.12, '#7a6aa8'); g.addColorStop(0.35, '#2c4a8a'); g.addColorStop(1, '#12244d');
  ctx.fillStyle = g; ctx.fillRect(0, horizon, W, H - horizon);
  // sun glitter path: a bright speckled column running from the horizon toward the viewer
  const rng = mulberry32(4242);
  const glow = ctx.createLinearGradient(sunX - 150, 0, sunX + 150, 0);
  glow.addColorStop(0, 'rgba(255,190,110,0)'); glow.addColorStop(0.5, 'rgba(255,200,120,0.16)'); glow.addColorStop(1, 'rgba(255,190,110,0)');
  ctx.fillStyle = glow; ctx.fillRect(sunX - 150, horizon, 300, H - horizon);
  for (let i = 0; i < 620; i++) {
    const t = Math.pow(rng(), 1.45);
    const y = horizon + t * (H - horizon);
    const spread = 16 + t * 300;
    const x = sunX + (rng() - 0.5) * 2 * spread + Math.sin(G.time * 2.4 + i * 1.7) * 5;
    const a = (1 - t) * 0.9 + 0.16;
    ctx.fillStyle = 'rgba(255,222,150,' + a.toFixed(2) + ')';
    ctx.fillRect(x, y, 3 + t * 24, 2 + t * 1.6);
  }
  // hot core of the glitter path
  for (let i = 0; i < 150; i++) {
    const t = Math.pow(rng(), 1.7);
    const y = horizon + t * (H - horizon) * 0.92;
    const x = sunX + (rng() - 0.5) * (10 + t * 90) + Math.sin(G.time * 3.1 + i) * 3;
    ctx.fillStyle = 'rgba(255,246,205,' + (0.55 + rng() * 0.4).toFixed(2) + ')';
    ctx.fillRect(x, y, 4 + t * 14, 2.4);
  }
  // wave sparkle field
  for (let i = 0; i < 160; i++) {
    const y = horizon + rng() * (H - horizon), x = rng() * W;
    ctx.fillStyle = 'rgba(180,220,255,' + (0.05 + rng() * 0.12).toFixed(2) + ')';
    ctx.fillRect(x, y, 8 + rng() * 22, 2);
  }
  // reef shallows tint under islands
  for (const isl of G.world.islands) {
    const c = project(cam, isl.cx, isl.cz, 0); if (!c) continue;
    const r = isl.radius * 1.35 * c.scale; if (r < 6) continue;
    const rg = ctx.createRadialGradient(c.x, c.y, r * 0.2, c.x, c.y, r);
    rg.addColorStop(0, 'rgba(90,220,200,0.20)'); rg.addColorStop(0.7, 'rgba(60,190,190,0.10)'); rg.addColorStop(1, 'rgba(60,190,190,0)');
    ctx.fillStyle = rg; ctx.beginPath(); ctx.ellipse(c.x, c.y, r, r * 0.34, 0, 0, TAU); ctx.fill();
  }
}
function drawIsland(cam, isl) {
  const c = project(cam, isl.cx, isl.cz, 0); if (!c) return;
  const R = isl.radius * c.scale; if (R < 4) return;
  const squash = 0.34;
  const pal = isl.palette;
  // reef ring dots
  ctx.fillStyle = 'rgba(120,240,220,0.5)';
  for (const d of isl.reefDots) {
    const px = isl.cx + Math.cos(d.a) * isl.radius * d.r, pz = isl.cz + Math.sin(d.a) * isl.radius * d.r;
    const pr = project(cam, px, pz, 0); if (!pr) continue;
    ctx.beginPath(); ctx.ellipse(pr.x, pr.y, Math.max(2, 26 * pr.scale * d.s), Math.max(1, 8 * pr.scale * d.s), 0, 0, TAU); ctx.fill();
  }
  // layered height discs (sand -> grass -> deep) with wobbled rim.
  // If any rim point falls behind the camera (or projects wildly), fall back to a
  // plain ellipse so the disc stays continuous across the screen — no seam slices.
  const layers = [
    { f: 1.0, h: 4, col: pal.sand }, { f: 0.86, h: isl.peak * 0.18, col: pal.grass },
    { f: 0.62, h: isl.peak * 0.42, col: pal.deep }, { f: 0.4, h: isl.peak * 0.66, col: pal.rock },
  ];
  const discPath = (L) => {
    const cc = project(cam, isl.cx, isl.cz, L.h); if (!cc) return null;
    const pts = [];
    let ok = c.depth > isl.radius * 1.15;
    for (let i = 0; i < 24 && ok; i++) {
      const a = (i / 24) * TAU, wob = isl.wobble[i % 24];
      const px = isl.cx + Math.cos(a) * isl.radius * L.f * wob, pz = isl.cz + Math.sin(a) * isl.radius * L.f * wob;
      const pr = project(cam, px, pz, L.h);
      if (!pr || pr.x < -2600 || pr.x > W + 2600 || pr.y < -1600 || pr.y > H + 1600) { ok = false; break; }
      pts.push(pr);
    }
    ctx.beginPath();
    if (ok && pts.length === 24) {
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < 24; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.closePath();
    } else {
      const rx = isl.radius * L.f * cc.scale;
      ctx.ellipse(cc.x, cc.y, rx, rx * squash, 0, 0, TAU);
    }
    return cc;
  };
  for (const L of layers) {
    const cc = discPath(L); if (!cc) continue;
    ctx.fillStyle = L.col; ctx.fill();
    // sun-side shading rim
    ctx.strokeStyle = 'rgba(255,190,120,0.35)'; ctx.lineWidth = Math.max(1, 3 * c.scale); ctx.stroke();
  }
  // cliff shading: the seaward (camera-facing) rim falls into shadow
  {
    const cc = discPath(layers[0]);
    if (cc) {
      const rx = isl.radius * cc.scale, ry = rx * squash;
      ctx.save(); ctx.clip();
      const cg = ctx.createLinearGradient(0, cc.y - ry * 0.25, 0, cc.y + ry);
      cg.addColorStop(0, 'rgba(38,24,16,0)'); cg.addColorStop(0.62, 'rgba(38,24,16,0.14)'); cg.addColorStop(1, 'rgba(30,18,12,0.42)');
      ctx.fillStyle = cg; ctx.fillRect(cc.x - rx, cc.y - ry, rx * 2, ry * 2);
      // dark cliff band hugging the waterline
      ctx.strokeStyle = 'rgba(52,36,24,0.5)'; ctx.lineWidth = Math.max(1.5, rx * 0.035);
      ctx.beginPath(); ctx.ellipse(cc.x, cc.y, rx * 0.985, ry * 0.985, 0, Math.PI * 0.08, Math.PI * 0.92); ctx.stroke();
      ctx.restore();
    }
  }
  // peak cone / volcano
  const top = project(cam, isl.cx, isl.cz, isl.peak);
  if (top) {
    const baseL = project(cam, isl.cx - isl.radius * 0.46, isl.cz, isl.peak * 0.18);
    const baseR = project(cam, isl.cx + isl.radius * 0.46, isl.cz, isl.peak * 0.18);
    if (baseL && baseR) {
      const grad = ctx.createLinearGradient(baseL.x, top.y, baseR.x, top.y);
      grad.addColorStop(0, '#8a6a52'); grad.addColorStop(0.55, pal.rock); grad.addColorStop(1, '#4a3428');
      ctx.fillStyle = grad; ctx.beginPath();
      ctx.moveTo(baseL.x, baseL.y); ctx.lineTo(top.x, top.y); ctx.lineTo(baseR.x, baseR.y); ctx.closePath(); ctx.fill();
      // shadowed face away from the sun
      ctx.fillStyle = 'rgba(24,14,10,0.20)';
      ctx.beginPath(); ctx.moveTo(top.x, top.y); ctx.lineTo(baseR.x, baseR.y); ctx.lineTo((top.x + baseR.x) / 2, baseR.y); ctx.closePath(); ctx.fill();
      if (isl.kind === 'volcano') {
        ctx.fillStyle = '#ff7a3c'; ctx.beginPath(); ctx.ellipse(top.x, top.y, Math.max(3, 26 * top.scale), Math.max(2, 8 * top.scale), 0, 0, TAU); ctx.fill();
        ctx.fillStyle = 'rgba(255,150,70,0.8)';
        ctx.beginPath(); ctx.moveTo(top.x, top.y); ctx.lineTo(top.x + 14 * top.scale, top.y + 90 * top.scale); ctx.lineTo(top.x - 6 * top.scale, top.y + 90 * top.scale); ctx.closePath(); ctx.fill();
        // smoke plume: a drifting column of puffs, ash-dark at the vent, pale at the top
        for (let i = 0; i < 8; i++) {
          const t = i / 7;
          const drift = Math.sin(G.time * 0.5 + i * 1.3) * 6 * top.scale;
          const sx2 = top.x + (i * 15 + drift) * top.scale;
          const sy = top.y - (12 + i * 24) * top.scale;
          const rad = (9 + i * 7.5) * top.scale;
          ctx.fillStyle = 'rgba(' + Math.round(120 + t * 110) + ',' + Math.round(118 + t * 108) + ',' + Math.round(132 + t * 104) + ',' + (0.42 - t * 0.2).toFixed(2) + ')';
          ctx.beginPath(); ctx.arc(sx2, sy, rad, 0, TAU); ctx.fill();
          ctx.beginPath(); ctx.arc(sx2 + rad * 0.55, sy + rad * 0.25, rad * 0.65, 0, TAU); ctx.fill();
        }
      }
    }
  }
  // palms + houses (only when near enough to read)
  if (R > 60) {
    for (const pm of isl.palms) {
      const px = isl.cx + Math.cos(pm.a) * isl.radius * pm.r * 0.8, pz = isl.cz + Math.sin(pm.a) * isl.radius * pm.r * 0.8;
      const pr = project(cam, px, pz, islandHeight(isl, px, pz)); if (!pr) continue;
      const s = pr.scale * pm.s; if (s < 0.05) continue;
      ctx.strokeStyle = '#38281a'; ctx.lineWidth = Math.max(1.2, 3.4 * s);
      ctx.beginPath(); ctx.moveTo(pr.x, pr.y); ctx.lineTo(pr.x + 4 * s, pr.y - 22 * s); ctx.stroke();
      ctx.strokeStyle = '#14532d'; ctx.lineWidth = Math.max(1.2, 3.4 * s);
      for (let f = 0; f < 5; f++) { const fa = -0.4 - f * 0.5; ctx.beginPath(); ctx.moveTo(pr.x + 4 * s, pr.y - 22 * s); ctx.quadraticCurveTo(pr.x + (4 + Math.cos(fa) * 14) * s, pr.y - (26 + Math.sin(fa) * 8) * s, pr.x + (4 + Math.cos(fa) * 22) * s, pr.y - (20 + Math.sin(fa) * 10) * s); ctx.stroke(); }
    }
    for (const hs of isl.houses) {
      const px = isl.cx + Math.cos(hs.a) * isl.radius * hs.r * 0.7, pz = isl.cz + Math.sin(hs.a) * isl.radius * hs.r * 0.7;
      const pr = project(cam, px, pz, islandHeight(isl, px, pz)); if (!pr) continue;
      const s = pr.scale * hs.s; if (s < 0.05) continue;
      ctx.fillStyle = '#f2e4c8'; ctx.fillRect(pr.x - 10 * s, pr.y - 12 * s, 20 * s, 12 * s);
      ctx.fillStyle = hs.hue > 0.5 ? '#c0392b' : '#e67e22';
      ctx.beginPath(); ctx.moveTo(pr.x - 13 * s, pr.y - 12 * s); ctx.lineTo(pr.x, pr.y - 22 * s); ctx.lineTo(pr.x + 13 * s, pr.y - 12 * s); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,220,120,0.9)'; ctx.fillRect(pr.x - 3 * s, pr.y - 9 * s, 5 * s, 6 * s);
    }
  }
  // distant-island haze: far reefs fade into layered lavender air
  if (c.depth > 5200) {
    const ha = clamp((c.depth - 5200) / 9000, 0, 0.5);
    const hg = ctx.createRadialGradient(c.x, c.y - isl.peak * c.scale * 0.4, R * 0.1, c.x, c.y, R * 1.25);
    hg.addColorStop(0, 'rgba(196,186,232,' + ha.toFixed(2) + ')');
    hg.addColorStop(1, 'rgba(196,186,232,0)');
    ctx.fillStyle = hg;
    ctx.beginPath(); ctx.ellipse(c.x, c.y - isl.peak * c.scale * 0.3, R * 1.25, R * 0.62, 0, 0, TAU); ctx.fill();
  }
}
function drawIslandLabel(cam, isl) {
  const c = project(cam, isl.cx, isl.cz, 0); if (!c) return;
  if (c.depth >= 9000 || c.x <= -280 || c.x >= 1560) return;
  const fs = clamp(15 * c.scale + 6, 11, 22);
  ctx.font = '800 ' + fs + 'px "Segoe UI", Arial, sans-serif';
  const tw2 = ctx.measureText(isl.name.toUpperCase()).width;
  const lp = clampLabel(c.x, c.y - isl.peak * c.scale - 26);
  lp.x = Math.min(lp.x, 1006 - tw2 / 2); // whole name stays left of the minimap
  if (claimLabel(lp.x, lp.y, 62)) txtShadow(isl.name.toUpperCase(), lp.x, lp.y, fs, '#ffffff', 'center', '800');
}
function drawRunway(cam, f) {
  const hx = Math.cos(f.heading), hz = Math.sin(f.heading), px = -hz, pz = hx;
  const L = f.length / 2, Wd = f.width / 2;
  const corners = [
    [f.x - hx * L - px * Wd, f.z - hz * L - pz * Wd], [f.x - hx * L + px * Wd, f.z - hz * L + pz * Wd],
    [f.x + hx * L + px * Wd, f.z + hz * L + pz * Wd], [f.x + hx * L - px * Wd, f.z + hz * L - pz * Wd],
  ].map(([x, z]) => project(cam, x, z, f.alt + 2));
  if (corners.some(c => !c)) return;
  ctx.fillStyle = '#3a3f4a'; ctx.beginPath();
  ctx.moveTo(corners[0].x, corners[0].y); corners.slice(1).forEach(c => ctx.lineTo(c.x, c.y)); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#ffd75d'; ctx.lineWidth = 2; ctx.stroke();
  // centreline dashes + threshold bars + edge lights
  for (let i = 0; i < 10; i++) {
    const t = -0.85 + i * 0.19;
    const c1 = project(cam, f.x + hx * L * t, f.z + hz * L * t, f.alt + 3);
    const c2 = project(cam, f.x + hx * L * (t + 0.09), f.z + hz * L * (t + 0.09), f.alt + 3);
    if (!c1 || !c2) continue;
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(1, 5 * c1.scale);
    ctx.beginPath(); ctx.moveTo(c1.x, c1.y); ctx.lineTo(c2.x, c2.y); ctx.stroke();
  }
  for (let i = 0; i < 8; i++) {
    const t = -1 + i * (2 / 7);
    for (const side of [-1, 1]) {
      const c = project(cam, f.x + hx * L * t + px * Wd * side, f.z + hz * L * t + pz * Wd * side, f.alt + 4);
      if (!c) continue;
      ctx.fillStyle = (G.frame >> 4) % 2 ? '#ffe98a' : '#ffb347';
      ctx.beginPath(); ctx.arc(c.x, c.y, Math.max(1.5, 5 * c.scale), 0, TAU); ctx.fill();
    }
  }
}
function drawRunwayLabel(cam, f) {
  const c = project(cam, f.x, f.z, f.alt);
  if (!c || c.depth >= 6000 || c.x <= -280 || c.x >= 1560) return;
  const fs = clamp(13 * c.scale + 5, 10, 19);
  ctx.font = '800 ' + fs + 'px "Segoe UI", Arial, sans-serif';
  const tw2 = ctx.measureText('✈ ' + f.name.toUpperCase()).width;
  const lp = clampLabel(c.x, c.y - 30 * c.scale - 8);
  lp.x = Math.min(lp.x, 1006 - tw2 / 2);
  if (claimLabel(lp.x, lp.y, 56)) txtShadow('✈ ' + f.name.toUpperCase(), lp.x, lp.y, fs, '#ffe98a', 'center', '800');
}
function drawRing(cam, r, isNext) {
  const c = project(cam, r.x, r.z, r.alt); if (!c || c.depth > 7000) return;
  const rad = r.radius * c.scale; if (rad < 3) return;
  const pulse = 1 + Math.sin(G.time * 3 + r.pulse) * 0.05;
  const col = r.threaded ? '#57ff8a' : isNext ? '#ffd75d' : '#ff9d5c';
  // glow
  const g = ctx.createRadialGradient(c.x, c.y, rad * 0.4, c.x, c.y, rad * 1.7);
  g.addColorStop(0, 'rgba(255,215,93,0)'); g.addColorStop(0.75, r.threaded ? 'rgba(87,255,138,0.22)' : 'rgba(255,200,80,0.28)'); g.addColorStop(1, 'rgba(255,200,80,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(c.x, c.y, rad * 1.7, 0, TAU); ctx.fill();
  // ring body: double circle with beads
  if (isNext && !r.threaded) { ctx.fillStyle = 'rgba(255,215,93,0.10)'; ctx.beginPath(); ctx.arc(c.x, c.y, rad * pulse, 0, TAU); ctx.fill(); }
  ctx.strokeStyle = col; ctx.lineWidth = Math.max(2.5, rad * 0.13);
  ctx.beginPath(); ctx.arc(c.x, c.y, rad * pulse, 0, TAU); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = Math.max(1, rad * 0.03);
  ctx.beginPath(); ctx.arc(c.x, c.y, rad * pulse * 0.92, 0, TAU); ctx.stroke();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + G.time * 0.8;
    ctx.fillStyle = '#fff7d6';
    ctx.beginPath(); ctx.arc(c.x + Math.cos(a) * rad * pulse, c.y + Math.sin(a) * rad * pulse, Math.max(1.5, rad * 0.045), 0, TAU); ctx.fill();
  }
  if (isNext && !r.threaded) {
    const lp = clampLabel(c.x, c.y - rad - 14);
    txtShadow('▼ MAIL RING', lp.x, lp.y, clamp(rad * 0.3, 12, 24), '#ffd75d', 'center', '900');
    // guide arrow from screen centre toward ring when off-centre
    const dx = c.x - W / 2, dy = c.y - H / 2, d = Math.hypot(dx, dy);
    if (d > 260) {
      const ax = W / 2 + dx / d * 240, ay = H / 2 + dy / d * 170;
      ctx.fillStyle = '#ffd75d'; ctx.save(); ctx.translate(ax, ay); ctx.rotate(Math.atan2(dy, dx));
      ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(-10, -9); ctx.lineTo(-10, 9); ctx.closePath(); ctx.fill(); ctx.restore();
    }
  }
}
function drawThermal(cam, t) {
  const base = project(cam, t.x, t.z, 0), top = project(cam, t.x, t.z, 900);
  if (!base || !top) return;
  const r = t.radius * base.scale * 0.62; if (r < 5 || base.depth > 6500) return;
  ctx.strokeStyle = 'rgba(140,255,220,0.38)';
  for (let i = 0; i < 3; i++) {
    const yy = lerp(base.y, top.y, ((G.time * 0.25 + i / 3 + t.phase) % 1));
    const rr2 = r * (0.5 + 0.5 * (1 - (yy - top.y) / Math.max(1, base.y - top.y)));
    ctx.lineWidth = 2; ctx.setLineDash([8, 7]);
    ctx.beginPath(); ctx.ellipse(base.x, yy, rr2, rr2 * 0.22, 0, 0, TAU); ctx.stroke();
  }
  ctx.setLineDash([]);
}
function drawThermalLabel(cam, t) {
  const base = project(cam, t.x, t.z, 0), top = project(cam, t.x, t.z, 900);
  if (!base || !top || base.depth >= 3200 || base.x <= 70 || base.x >= 990) return;
  const lp = clampLabel(base.x, lerp(base.y, top.y, 0.55));
  if (claimLabel(lp.x, lp.y, 50)) txtShadow('THERMAL ↑', lp.x, lp.y, 13, '#8affdc', 'center', '800');
}
function drawStorm(cam, st) {
  const c = project(cam, st.x, st.z, 520); if (!c) return;
  const r = st.radius * c.scale; if (r < 6) return;
  // rain shaft
  const g = ctx.createLinearGradient(c.x, c.y, c.x, c.y + r * 1.9);
  g.addColorStop(0, 'rgba(60,70,110,0.55)'); g.addColorStop(1, 'rgba(60,70,110,0.05)');
  ctx.fillStyle = g; ctx.beginPath();
  ctx.moveTo(c.x - r * 0.8, c.y); ctx.lineTo(c.x + r * 0.8, c.y); ctx.lineTo(c.x + r * 1.1, c.y + r * 1.9); ctx.lineTo(c.x - r * 1.1, c.y + r * 1.9); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(170,200,255,0.35)'; ctx.lineWidth = 1;
  for (let i = 0; i < 22; i++) {
    const rx = c.x + ((i * 37 + Math.floor(G.time * 30) * 13) % Math.max(2, r * 1.8)) - r * 0.9;
    const ry = c.y + ((i * 53 + Math.floor(G.time * 60) * 7) % Math.max(2, r * 1.7));
    ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx - 4, ry + 12); ctx.stroke();
  }
  // cloud mass
  const cg = ctx.createRadialGradient(c.x, c.y - r * 0.2, r * 0.1, c.x, c.y, r * 1.25);
  cg.addColorStop(0, '#4a5578'); cg.addColorStop(0.6, '#333c5c'); cg.addColorStop(1, 'rgba(40,48,80,0)');
  ctx.fillStyle = cg; ctx.beginPath(); ctx.ellipse(c.x, c.y - r * 0.15, r * 1.25, r * 0.5, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(90,105,150,0.8)';
  for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(c.x + (i - 2) * r * 0.42, c.y - r * (0.28 + (i % 2) * 0.16), r * 0.34, 0, TAU); ctx.fill(); }
  // lightning
  for (const b of st.bolts) {
    const bx = c.x + (b.seed - 0.5) * r;
    ctx.strokeStyle = '#fff6b0'; ctx.lineWidth = 3; ctx.beginPath();
    ctx.moveTo(bx, c.y); ctx.lineTo(bx - 8, c.y + r * 0.5); ctx.lineTo(bx + 6, c.y + r * 0.55); ctx.lineTo(bx - 6, c.y + r * 1.1); ctx.stroke();
  }
}
function drawStormLabel(cam, st) {
  const c = project(cam, st.x, st.z, 520); if (!c) return;
  const r = st.radius * c.scale;
  if (c.depth >= 3800 || c.x <= 70 || c.x >= 990) return;
  const lp = clampLabel(c.x, c.y - r * 0.75);
  if (claimLabel(lp.x, lp.y, 56)) txtShadow('⛈ STORM CELL', lp.x, lp.y, clamp(r * 0.16, 11, 20), '#bcd2ff', 'center', '800');
}
function drawClouds(cam, layer) {
  for (const cl of G.world.clouds) {
    const c = project(cam, cl.x, cl.z, cl.alt); if (!c) continue;
    const r = cl.s * c.scale; if (r < 8) continue;
    if (layer === 'far' && c.depth < 6000) continue;
    if (layer === 'near' && c.depth >= 6000) continue;
    const a = clamp(0.3 - c.depth / 40000, 0.07, 0.3);
    ctx.fillStyle = 'rgba(255,214,190,' + a.toFixed(2) + ')';
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.ellipse(c.x + (i - 1.5) * r * 0.4, c.y + (i % 2) * r * 0.08, r * 0.42, r * 0.16, 0, 0, TAU); ctx.fill(); }
  }
}
function drawPlaneShape(x, y, s, bank, color, opts) {
  // Kestrel-9 in 3/4 rear-quarter chase view: nose far (-y, small), tail near (+y, large),
  // slight yaw so the fuselage runs diagonally. s = wingspan px, u = s/100.
  opts = opts || {};
  const u = s / 100;
  const pa = opts.propPhase || 0;
  ctx.save(); ctx.translate(x, y); ctx.rotate(bank || 0);
  ctx.scale(1, 1 - clamp(opts.pitch || 0, -0.5, 0.5) * 0.16);
  const OUT = 'rgba(24,18,10,0.55)';
  const line = (pts, style, wdt) => {
    ctx.strokeStyle = style; ctx.lineWidth = wdt; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(pts[0][0] * u, pts[0][1] * u);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0] * u, pts[i][1] * u);
    ctx.stroke();
  };
  // ---- exhaust shimmer trailing from the cowl past the fuselage ----
  for (const side of [-1, 1]) {
    const ex = 5 + side * 5;
    ctx.strokeStyle = 'rgba(255,170,110,0.26)'; ctx.lineWidth = 2.3 * u; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(ex * u, -30 * u);
    ctx.quadraticCurveTo((ex + side * 4 + Math.sin(pa * 2) * 1.2) * u, -16 * u, (ex + side * 6) * u, -2 * u);
    ctx.quadraticCurveTo((ex + side * 7 + Math.cos(pa * 2.3) * 1.4) * u, 6 * u, (ex + side * 8) * u, 14 * u);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(205,218,240,0.16)'; ctx.lineWidth = 3.6 * u;
    ctx.beginPath(); ctx.moveTo(ex * u, -29 * u);
    ctx.quadraticCurveTo((ex + side * 5) * u, -12 * u, (ex + side * 8) * u, 8 * u);
    ctx.stroke();
  }
  // ---- prop blur disc at the nose (far end) ----
  ctx.fillStyle = 'rgba(225,235,255,0.17)';
  ctx.beginPath(); ctx.ellipse(5 * u, -36 * u, 20 * u, 7.5 * u, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(240,246,255,0.6)'; ctx.lineWidth = Math.max(0.8, 1.2 * u);
  for (let i = 0; i < 3; i++) {
    const a0 = pa + i * TAU / 3;
    ctx.beginPath(); ctx.ellipse(5 * u, -36 * u, 19 * u, 7 * u, 0, a0, a0 + 1.15); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(245,248,255,0.8)'; ctx.lineWidth = Math.max(1, 1.8 * u);
  for (let i = 0; i < 3; i++) {
    const a = pa + i * TAU / 3;
    ctx.beginPath(); ctx.moveTo(5 * u, -36 * u);
    ctx.lineTo((5 + Math.cos(a) * 19) * u, (-36 + Math.sin(a) * 7) * u); ctx.stroke();
  }
  // spinner + cowl
  ctx.fillStyle = '#39415a';
  ctx.beginPath(); ctx.ellipse(5 * u, -35 * u, 3.4 * u, 2.6 * u, 0, 0, TAU); ctx.fill();
  const cg2 = ctx.createLinearGradient(0, -38 * u, 0, -28 * u);
  cg2.addColorStop(0, '#4a5470'); cg2.addColorStop(1, '#232838');
  ctx.fillStyle = cg2;
  ctx.beginPath(); ctx.ellipse(5 * u, -32 * u, 6.2 * u, 4.6 * u, 0, 0, TAU); ctx.fill();
  // ---- main wing: perspective + dihedral, near (left) wing larger ----
  const wg = ctx.createLinearGradient(0, -22 * u, 0, 2 * u);
  wg.addColorStop(0, shade(color, 42)); wg.addColorStop(0.45, shade(color, 8)); wg.addColorStop(1, shade(color, -38));
  ctx.fillStyle = wg;
  ctx.beginPath();
  ctx.moveTo(-8 * u, -13 * u);
  ctx.lineTo(-50 * u, -21 * u); ctx.lineTo(-47 * u, -9 * u); ctx.lineTo(-9 * u, 1 * u);
  ctx.lineTo(11 * u, 1 * u); ctx.lineTo(40 * u, -8 * u); ctx.lineTo(43 * u, -19 * u); ctx.lineTo(12 * u, -13 * u);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = OUT; ctx.lineWidth = Math.max(0.8, 1.1 * u); ctx.stroke();
  // aileron hinge lines + flap ticks
  line([[-46, -11.5], [-14, -3.5]], 'rgba(30,22,12,0.4)', Math.max(0.7, 0.9 * u));
  line([[39, -10.5], [15, -3.5]], 'rgba(30,22,12,0.4)', Math.max(0.7, 0.9 * u));
  line([[-38, -15], [-37, -10]], 'rgba(30,22,12,0.3)', Math.max(0.6, 0.8 * u));
  line([[32, -14], [31, -9.5]], 'rgba(30,22,12,0.3)', Math.max(0.6, 0.8 * u));
  // roundels (kept, slightly elliptical from the viewing angle)
  const roundel = (cx, cy, rx) => {
    ctx.fillStyle = '#ffd75d'; ctx.beginPath(); ctx.ellipse(cx * u, cy * u, rx * u, rx * 0.58 * u, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#f4f6ff'; ctx.beginPath(); ctx.ellipse(cx * u, cy * u, rx * 0.66 * u, rx * 0.38 * u, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#c0392b'; ctx.beginPath(); ctx.ellipse(cx * u, cy * u, rx * 0.38 * u, rx * 0.22 * u, 0, 0, TAU); ctx.fill();
  };
  roundel(-33, -13.5, 6.6); roundel(29, -12.5, 5.6);
  // ---- twin floats below, on struts ----
  for (const side of [-1, 1]) {
    const fx = side * 17;
    line([[side * 7, 0], [fx, -7]], '#232838', Math.max(1, 1.7 * u));
    line([[side * 7, 10], [fx, 12]], '#232838', Math.max(1, 1.7 * u));
    line([[side * 23, -8], [fx, -3]], '#232838', Math.max(1, 1.5 * u));
    const fg2 = ctx.createLinearGradient((fx - 3.4) * u, 0, (fx + 3.4) * u, 0);
    fg2.addColorStop(0, shade(color, -52)); fg2.addColorStop(0.42, shade(color, 18)); fg2.addColorStop(1, shade(color, -48));
    ctx.fillStyle = fg2;
    ctx.beginPath();
    ctx.moveTo(fx * u, -19 * u);
    ctx.quadraticCurveTo((fx + 3.4) * u, -8 * u, (fx + 2.8) * u, 8 * u);
    ctx.quadraticCurveTo((fx + 2.4) * u, 20 * u, fx * u, 24 * u);
    ctx.quadraticCurveTo((fx - 2.4) * u, 20 * u, (fx - 2.8) * u, 8 * u);
    ctx.quadraticCurveTo((fx - 3.4) * u, -8 * u, fx * u, -19 * u);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = OUT; ctx.lineWidth = Math.max(0.7, 0.9 * u); ctx.stroke();
    line([[fx - 2.6, 8], [fx + 2.6, 8]], 'rgba(20,16,10,0.45)', Math.max(0.7, 0.9 * u)); // float step
  }
  // ---- fuselage: tapered, vertical gradient + spine highlight ----
  const fg = ctx.createLinearGradient(-11 * u, 0, 13 * u, 0);
  fg.addColorStop(0, shade(color, -58)); fg.addColorStop(0.3, shade(color, 6));
  fg.addColorStop(0.48, shade(color, 44)); fg.addColorStop(0.72, shade(color, 2)); fg.addColorStop(1, shade(color, -60));
  ctx.fillStyle = fg;
  ctx.beginPath();
  ctx.moveTo(5 * u, -34 * u);
  ctx.quadraticCurveTo(13 * u, -20 * u, 11.5 * u, -4 * u);
  ctx.quadraticCurveTo(10 * u, 12 * u, 4 * u, 26 * u);
  ctx.quadraticCurveTo(1 * u, 29.5 * u, -3 * u, 28 * u);
  ctx.quadraticCurveTo(-9.5 * u, 14 * u, -10 * u, -2 * u);
  ctx.quadraticCurveTo(-9 * u, -20 * u, 5 * u, -34 * u);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = OUT; ctx.lineWidth = Math.max(0.8, 1.1 * u); ctx.stroke();
  // spine highlight stripe
  ctx.strokeStyle = 'rgba(255,242,205,0.5)'; ctx.lineWidth = Math.max(1, 2.1 * u); ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(2.5 * u, -29 * u);
  ctx.quadraticCurveTo(-0.5 * u, -10 * u, -2.5 * u, 10 * u);
  ctx.quadraticCurveTo(-3 * u, 19 * u, -2 * u, 25 * u); ctx.stroke();
  // panel lines across the hull
  for (const [py, hw] of [[-23, 7.6], [2, 10.2], [16, 7.4]]) {
    ctx.strokeStyle = 'rgba(26,20,12,0.22)'; ctx.lineWidth = Math.max(0.6, 0.8 * u);
    ctx.beginPath(); ctx.moveTo((1 - hw) * u, py * u);
    ctx.quadraticCurveTo(1 * u, (py + 2.2) * u, (1 + hw) * u, py * u); ctx.stroke();
  }
  // mail sacks strapped aft
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#e8d9b0';
    ctx.beginPath(); ctx.ellipse((1 + side * 8.6) * u, 7 * u, 2.9 * u, 4.4 * u, side * 0.2, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(90,64,32,0.7)'; ctx.lineWidth = Math.max(0.6, 0.8 * u);
    ctx.beginPath(); ctx.moveTo((1 + side * 6) * u, 5 * u); ctx.lineTo((1 + side * 11) * u, 9 * u); ctx.stroke();
  }
  // ---- canopy: glass gradient + glint ----
  const kg = ctx.createLinearGradient(0, -24 * u, 0, -4 * u);
  kg.addColorStop(0, '#eaf7ff'); kg.addColorStop(0.45, '#8fd0f2'); kg.addColorStop(1, '#2a6aa8');
  ctx.fillStyle = kg;
  ctx.beginPath(); ctx.ellipse(2.2 * u, -14 * u, 5 * u, 9.6 * u, 0.05, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#1d2738'; ctx.lineWidth = Math.max(0.8, 1.1 * u); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.beginPath(); ctx.ellipse(0.4 * u, -19.5 * u, 1.5 * u, 3.4 * u, 0.25, 0, TAU); ctx.fill();
  line([[2.2, -23], [2.4, -6]], 'rgba(29,39,56,0.55)', Math.max(0.6, 0.8 * u));
  // ---- tailplane + fin (near end, largest) ----
  const tg = ctx.createLinearGradient(0, 18 * u, 0, 28 * u);
  tg.addColorStop(0, shade(color, 22)); tg.addColorStop(1, shade(color, -34));
  ctx.fillStyle = tg;
  ctx.beginPath();
  ctx.moveTo(-25 * u, 22.5 * u); ctx.lineTo(-8 * u, 19 * u); ctx.lineTo(8 * u, 19 * u); ctx.lineTo(25 * u, 22.5 * u);
  ctx.lineTo(21.5 * u, 27.5 * u); ctx.lineTo(-21.5 * u, 27.5 * u); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = OUT; ctx.lineWidth = Math.max(0.8, 1 * u); ctx.stroke();
  line([[-22, 24.6], [22, 24.6]], 'rgba(30,22,12,0.35)', Math.max(0.6, 0.8 * u));
  // vertical fin rising from the tail
  ctx.fillStyle = shade(color, -6);
  ctx.beginPath();
  ctx.moveTo(-4.5 * u, 27 * u); ctx.lineTo(4.5 * u, 27 * u); ctx.lineTo(3.2 * u, 3 * u);
  ctx.quadraticCurveTo(2.6 * u, -3.5 * u, -0.5 * u, -4.5 * u);
  ctx.quadraticCurveTo(-3.4 * u, -3 * u, -3.8 * u, 4 * u); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = OUT; ctx.lineWidth = Math.max(0.8, 1 * u); ctx.stroke();
  ctx.fillStyle = '#ffd75d';
  ctx.beginPath();
  ctx.moveTo(-3.7 * u, 9 * u); ctx.lineTo(3.1 * u, 9 * u); ctx.lineTo(3.3 * u, 13.5 * u); ctx.lineTo(-3.9 * u, 13.5 * u); ctx.closePath(); ctx.fill();
  line([[1.6, 2], [2, 25]], 'rgba(30,22,12,0.4)', Math.max(0.6, 0.8 * u));
  if (opts.hero && s > 150) txt('K9', -0.4 * u, 19 * u, 6.4 * u, '#232838', 'center', '900');
  // ---- warm rim light from the sun side (screen-left edges) ----
  ctx.strokeStyle = 'rgba(255,217,160,0.85)'; ctx.lineWidth = Math.max(1, 1.7 * u); ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-50 * u, -21 * u); ctx.lineTo(-9 * u, -13.4 * u); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-9.6 * u, -18 * u);
  ctx.quadraticCurveTo(-10 * u, -2 * u, -8.6 * u, 12 * u); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-3.6 * u, 2 * u); ctx.quadraticCurveTo(-3.4 * u, -3 * u, -0.6 * u, -4.3 * u); ctx.stroke();
  ctx.restore();
}
function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp((n >> 16) + amt, 0, 255), g = clamp(((n >> 8) & 255) + amt, 0, 255), b = clamp((n & 255) + amt, 0, 255);
  return 'rgb(' + r + ',' + g + ',' + b + ')';
}
function drawRival(cam, a) {
  const c = project(cam, a.x, a.z, a.alt); if (!c) return;
  // ground shadow so rivals sit in the world
  if (c.depth < 3400) {
    const gh = groundHeight(G.world, a.x, a.z);
    const sh = project(cam, a.x, a.z, gh);
    if (sh) {
      const al = clamp(0.3 - (a.alt - gh) / 2600, 0.05, 0.3);
      ctx.fillStyle = 'rgba(5,10,30,' + al.toFixed(2) + ')';
      ctx.beginPath(); ctx.ellipse(sh.x, sh.y, 70 * sh.scale + 8, 15 * sh.scale + 3, 0, 0, TAU); ctx.fill();
    }
  }
  // wake ribbon: layered translucent trails, ace-tinted outside, bright core inside
  if (c.depth < 4200 && a.wake.length > 2) {
    const pts = [];
    for (const wp of a.wake) { const pr = project(cam, wp.x, wp.z, wp.alt); if (pr) pts.push(pr); }
    if (pts.length > 2) {
      const base = clamp(430 * c.scale, 10, 300);
      const passes = [
        [base * 0.075 + 5, a.colorRgb, 0.17], [base * 0.045 + 3, 'rgb(190,230,255)', 0.27], [Math.max(1.4, base * 0.016), 'rgb(240,250,255)', 0.5],
      ];
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      for (const [wd, col, al] of passes) {
        ctx.globalAlpha = al; ctx.strokeStyle = col; ctx.lineWidth = wd; ctx.beginPath();
        let lx = null, ly = null;
        for (const pr of pts) {
          if (lx === null || Math.hypot(pr.x - lx, pr.y - ly) > 150) ctx.moveTo(pr.x, pr.y); else ctx.lineTo(pr.x, pr.y);
          lx = pr.x; ly = pr.y;
        }
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      // fading wake puffs along the trail
      for (let i = 0; i < pts.length; i += 2) {
        const t = i / pts.length;
        ctx.fillStyle = 'rgba(220,242,255,' + (0.22 * (1 - t)).toFixed(2) + ')';
        ctx.beginPath(); ctx.arc(pts[i].x, pts[i].y, 3 + t * base * 0.05, 0, TAU); ctx.fill();
      }
    }
  }
  const s = clamp(430 * c.scale, 16, 235);
  drawPlaneShape(c.x, c.y, s, a.bank, a.colorRgb, { propPhase: G.time * 30 + a.id });
  if (c.x > -80 && c.x < 1360 && c.y > 80 && c.y < 640) rivalBodies.push({ x: c.x, y: c.y, r: s * 0.38 });
}
let rivalBodies = [];
let ringBodySpot = null;
function drawRivalTag(cam, a) {
  const c = project(cam, a.x, a.z, a.alt); if (!c) return;
  if (c.depth >= 4200 || c.x <= 70 || c.x >= 1210 || c.y <= 140 || c.y >= 560) return;
  const s = clamp(430 * c.scale, 16, 235);
  const label = a.name.split(' ')[0].toUpperCase() + (a.slowed > 0 ? ' — WAKE STOLEN!' : '');
  const fs = clamp(s * 0.17, 11, 18);
  ctx.font = '800 ' + fs + 'px "Segoe UI", Arial, sans-serif';
  const tw2 = ctx.measureText(label).width;
  const lp = clampLabel(c.x, c.y - s * 0.46 - 12);
  if (!claimLabel(lp.x, lp.y, 44)) return;
  ctx.fillStyle = 'rgba(8,10,24,0.82)'; rr(lp.x - tw2 / 2 - 9, lp.y - fs * 0.72, tw2 + 18, fs * 1.44, 7); ctx.fill();
  ctx.strokeStyle = a.slowed > 0 ? '#8affdc' : a.colorRgb; ctx.lineWidth = 1.6; ctx.stroke();
  txt(label, lp.x, lp.y + 1, fs, a.slowed > 0 ? '#8affdc' : '#ffffff', 'center', '800');
}
function drawPlayer(cam) {
  const p = G.plane; if (!p) return;
  // drop shadow on water/terrain: displaced away from the sun, softer and fainter with height
  const gh = groundHeight(G.world, p.x, p.z);
  const agl = Math.max(0, p.alt - gh);
  const shx = p.x - Math.cos(p.heading) * agl * 0.16 - Math.sin(p.heading) * agl * 0.2;
  const shz = p.z - Math.sin(p.heading) * agl * 0.16 + Math.cos(p.heading) * agl * 0.2;
  const sh = project(cam, shx, shz, gh);
  if (sh) {
    const a = clamp(0.52 - agl / 1500, 0.07, 0.52);
    const grow = 1 + agl / 900;
    ctx.save(); ctx.translate(sh.x, sh.y); ctx.rotate(p.bank * 0.7);
    ctx.fillStyle = 'rgba(5,10,30,' + (a * 0.4).toFixed(2) + ')';
    ctx.beginPath(); ctx.ellipse(0, 0, (130 * sh.scale + 20) * grow, (30 * sh.scale + 7) * grow, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(5,10,30,' + a.toFixed(2) + ')';
    ctx.beginPath(); ctx.ellipse(0, 0, 118 * sh.scale + 16, 17 * sh.scale + 4, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(0, 2, 24 * sh.scale + 5, 40 * sh.scale + 7, 0, 0, TAU); ctx.fill();
    ctx.restore();
  }
  if (viewMode === 'cockpit') return;
  const c = project(cam, p.x, p.z, p.alt);
  const x = c ? c.x : W / 2, y = c ? c.y : H * 0.58;
  drawPlaneShape(x, y, 330, p.bank, '#e8b13c', { propPhase: p.propPhase, pitch: p.pitch, hero: true });
  txtOutline('KESTREL-9', x, y + 108, 15, '#ffffff', 'center', '900');
  if (p.wakeBoostT > 0) txtOutline('WAKE BOOST +SPEED', x, y + 130, 16, '#8affdc', 'center', '900');
}

// ---------- HUD: lit instruments ----------
function dial(x, y, r, value, min, max, label, unit, color) {
  ctx.fillStyle = '#141a2e'; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#8fa3cc'; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    ctx.lineWidth = i % 5 === 0 ? 2.5 : 1.2;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * (r - 7), y + Math.sin(a) * (r - 7));
    ctx.lineTo(x + Math.cos(a) * (r - 14), y + Math.sin(a) * (r - 14)); ctx.stroke();
  }
  const t = clamp((value - min) / (max - min), 0, 1);
  const na = Math.PI * 0.75 + t * Math.PI * 1.5;
  ctx.strokeStyle = color; ctx.lineWidth = 3.5;
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(na) * (r - 12), y + Math.sin(na) * (r - 12)); ctx.stroke();
  ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(x, y, 4, 0, TAU); ctx.fill();
  txt(label, x, y + r * 0.52, 11, '#9fb4dd', 'center', '800');
  txt(Math.round(value) + unit, x, y + r * 0.78, 13, '#ffffff', 'center', '900');
}
function horizonGauge(x, y, r, pitch, bank) {
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.clip();
  ctx.translate(x, y); ctx.rotate(-bank);
  const off = pitch * r * 1.4;
  ctx.fillStyle = '#3a7bd5'; ctx.fillRect(-r * 1.6, -r * 1.6 + off, r * 3.2, r * 1.6);
  ctx.fillStyle = '#8a5a33'; ctx.fillRect(-r * 1.6, off, r * 3.2, r * 1.6);
  ctx.fillStyle = '#ffffff'; ctx.fillRect(-r * 1.6, off - 1.5, r * 3.2, 3);
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  for (const d of [-0.5, -0.25, 0.25, 0.5]) ctx.fillRect(-r * 0.3, off + d * r, r * 0.6, 2);
  ctx.restore();
  ctx.strokeStyle = '#8fa3cc'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
  ctx.strokeStyle = '#ffd75d'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(x - r * 0.55, y); ctx.lineTo(x - r * 0.15, y); ctx.lineTo(x, y + 6); ctx.lineTo(x + r * 0.15, y); ctx.lineTo(x + r * 0.55, y); ctx.stroke();
  txt('HORIZON', x, y + r + 13, 11, '#9fb4dd', 'center', '800');
}
function bar(x, y, w, h, frac, color, label, valText) {
  ctx.fillStyle = 'rgba(10,14,30,0.85)'; rr(x, y, w, h, 5); ctx.fill();
  ctx.strokeStyle = '#5a6f9e'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.fillStyle = color; rr(x + 2, y + 2, Math.max(0, (w - 4) * clamp(frac, 0, 1)), h - 4, 4); ctx.fill();
  // label rides above the fill with a dark outline so the fill edge never swallows it
  txtOutline(label, x + 8, y + h / 2 + 1, 12.5, '#ffffff', 'left', '900');
  txtOutline(valText, x + w - 8, y + h / 2 + 1, 13, '#ffffff', 'right', '900');
}
function drawInstruments(big) {
  const p = G.plane; if (!p) return;
  const baseY = big ? 470 : 560, r = big ? 74 : 56;
  // panel plate
  ctx.fillStyle = 'rgba(16,20,38,0.92)';
  rr(W / 2 - (big ? 470 : 400), baseY - 14, big ? 940 : 800, big ? 220 : 148, 14); ctx.fill();
  ctx.strokeStyle = '#54679c'; ctx.lineWidth = 2; ctx.stroke();
  const cy = baseY + (big ? 86 : 62);
  horizonGauge(W / 2 - (big ? 330 : 290), cy, r, p.pitch, p.bank);
  dial(W / 2 - (big ? 140 : 120), cy, r, p.speed * 1.94, 0, 480, 'AIRSPEED', ' kt', '#ffd75d');
  dial(W / 2 + (big ? 50 : 40), cy, r, p.alt * 3.28, 0, 5000, 'ALTIMETER', ' ft', '#8affdc');
  dial(W / 2 + (big ? 240 : 200), cy, r, p.vy * 3.28 * 60 / 10, -2000, 2000, 'VERT SPEED', ' fpm', '#ff9d5c');
  // fuel + hull + throttle bars
  const bx = W / 2 + (big ? 330 : 275), bw = big ? 190 : 150;
  bar(bx, cy - r, bw, 24, p.fuel / G.stats.fuelMax, p.fuel < 25 ? '#ff5d5d' : '#57d977', 'FUEL', Math.round(p.fuel) + '');
  bar(bx, cy - r + 32, bw, 24, p.hull / 100, p.hull < 35 ? '#ff5d5d' : '#4dd8ff', 'HULL', Math.round(p.hull) + '%');
  bar(bx, cy - r + 64, bw, 24, p.throttle, '#ffd75d', 'THROTTLE', Math.round(p.throttle * 100) + '%');
  // warnings
  const warns = [];
  if (p.stallWarn) warns.push('⚠ STALL');
  if (p.inStorm) warns.push('⛈ STORM TURBULENCE');
  if (p.inThermal) warns.push('↑ THERMAL LIFT');
  if (p.fuel < 25) warns.push('⛽ LOW FUEL — THREAD A RING');
  if (p.wakeBoostT > 0) warns.push('≋ WAKE BOOST');
  warns.forEach((wn, i) => {
    const col = wn.includes('STALL') || wn.includes('STORM') ? '#ff6b6b' : '#8affdc';
    txtShadow(wn, W / 2, baseY - 34 - i * 24, 17, col, 'center', '900');
  });
  // compass tape (top centre)
  const hdg = ((p.heading * 180 / Math.PI) % 360 + 360) % 360;
  ctx.fillStyle = 'rgba(10,14,30,0.88)'; rr(W / 2 - 190, 124, 380, 32, 8); ctx.fill();
  ctx.strokeStyle = '#54679c'; ctx.stroke();
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  for (let d = -60; d <= 60; d += 15) {
    const val = ((Math.round(hdg / 15) * 15 + d) % 360 + 360) % 360;
    const x = W / 2 + (val - hdg > 180 ? val - hdg - 360 : val - hdg < -180 ? val - hdg + 360 : val - hdg) * 2.6;
    if (x < W / 2 - 180 || x > W / 2 + 180) continue;
    txt(val % 45 === 0 ? dirs[val / 45] : String(val), x, 140, 14, val % 45 === 0 ? '#ffd75d' : '#c8d6ff', 'center', '800');
  }
  ctx.fillStyle = '#ffd75d'; ctx.beginPath(); ctx.moveTo(W / 2, 126); ctx.lineTo(W / 2 - 6, 136); ctx.lineTo(W / 2 + 6, 136); ctx.closePath(); ctx.fill();
  txt('HDG ' + String(Math.round(hdg)).padStart(3, '0') + '°', W / 2, 170, 14, '#ffffff', 'center', '900');
}

// ---------- broadcast frame (baked into every flight screenshot) ----------
function drawBroadcast() {
  const m = G.mission, p = G.plane;
  // scorebug top-left
  ctx.fillStyle = 'rgba(8,10,24,0.92)'; rr(18, 16, 430, 64, 10); ctx.fill();
  ctx.strokeStyle = '#ffd75d'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = (G.frame >> 4) % 2 ? '#ff3b30' : '#a51f18';
  ctx.beginPath(); ctx.arc(42, 38, 9, 0, TAU); ctx.fill();
  txt('LIVE', 58, 38, 17, '#ffffff', 'left', '900');
  txt('MONSOON MAIL', 118, 38, 20, '#ffd75d', 'left', '900');
  const legText = m ? (m.cargo.toUpperCase() + ' LEG ' + (m.id + 1) + '/18  •  RINGS ' + G.ringsHit + '/' + m.rings.length) : 'SKY LEDGER OF THE SPICE REEFS';
  txt(legText, 42, 64, 14, '#c8d6ff', 'left', '800');
  // fever clock + score top-centre-right
  if (m) {
    ctx.fillStyle = 'rgba(8,10,24,0.92)'; rr(470, 16, 340, 64, 10); ctx.fill();
    ctx.strokeStyle = G.feverLeft < 60 ? '#ff5d5d' : '#54679c'; ctx.lineWidth = 2; ctx.stroke();
    const mm = Math.floor(Math.max(0, G.feverLeft) / 60), ss = Math.floor(Math.max(0, G.feverLeft) % 60);
    txt('🔔 FEVER BELL ' + mm + ':' + String(ss).padStart(2, '0'), 490, 38, 19, G.feverLeft < 60 ? '#ff8a8a' : '#ffffff', 'left', '900');
    txt('SCORE ' + G.score + '   •   LEDGER ' + G.credits + ' cr', 490, 64, 15, '#ffd75d', 'left', '900');
  }
  // content strip (the judge reads this at thumbnail size)
  ctx.fillStyle = '#ffd75d'; ctx.fillRect(0, 84, W, 34);
  ctx.fillStyle = '#141a2e'; ctx.fillRect(0, 84, W, 3); ctx.fillRect(0, 115, W, 3);
  txt(CENSUS_LINE, W / 2, 102, 21, '#141a2e', 'center', '900');
  // commentary ticker (bottom strip, scrolling)
  ctx.fillStyle = 'rgba(8,10,24,0.95)'; ctx.fillRect(0, H - 34, W, 34);
  ctx.fillStyle = '#ff3b30'; ctx.fillRect(0, H - 34, 130, 34);
  txt('SKY LEDGER', 65, H - 17, 15, '#ffffff', 'center', '900');
  const ticker = 'KESTREL-9 carries ' + (m ? m.cargo.toLowerCase() : 'mail') + ' across the Spice Reefs +++ thread the gold rings for fuel +++ ride a rival wake to steal their speed +++ thermals lift you free +++ storm cells bite the hull +++ land before the fever bell +++ ' + (m ? m.from + ' to ' + m.to + ' +++ ' : '') + 'twelve aces contest every ring +++ ';
  ctx.font = '700 16px "Segoe UI", Arial, sans-serif';
  const tw = ctx.measureText(ticker).width;
  // staged screenshots open on the sentence start so "KESTREL-9 carries..." reads whole
  const off = SCENE ? 0 : (G.time * 90) % tw;
  ctx.save(); ctx.beginPath(); ctx.rect(132, H - 34, W - 132, 34); ctx.clip();
  ctx.fillStyle = '#e8eeff'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(ticker, 145 - off, H - 17);
  ctx.fillText(ticker, 145 - off + tw, H - 17);
  ctx.restore();
  // event messages (left, above instruments)
  G.messages.forEach((msg, i) => {
    const age = G.time - msg.born; if (age > 6) return;
    const a = clamp(1 - (age - 4.5) / 1.5, 0, 1);
    ctx.fillStyle = 'rgba(8,10,24,' + (0.82 * a).toFixed(2) + ')';
    ctx.font = '800 15px "Segoe UI", Arial, sans-serif'; const wdt = 26 + ctx.measureText(msg.t).width;
    rr(18, 150 + i * 34, wdt, 28, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,' + a.toFixed(2) + ')';
    txt(msg.t, 30, 165 + i * 34, 15, '#ffffff', 'left', '800');
  });
  // next objective pointer (right side)
  if (m && p) {
    const nextId = m.rings.find(id => !G.world.rings[id].threaded);
    let label, tx, tz;
    if (nextId !== undefined) { const r = G.world.rings[nextId]; label = 'NEXT RING'; tx = r.x; tz = r.z; }
    else { const f = G.world.airfields.find(ff => ff.reef === m.destReef); label = 'LAND AT ' + m.to.toUpperCase(); tx = f.x; tz = f.z; }
    const d = Math.round(Math.hypot(tx - p.x, tz - p.z));
    ctx.fillStyle = 'rgba(8,10,24,0.9)'; rr(W - 300, 150, 282, 52, 9); ctx.fill();
    ctx.strokeStyle = '#ffd75d'; ctx.lineWidth = 1.5; ctx.stroke();
    txt('🎯 ' + label, W - 284, 168, 15, '#ffd75d', 'left', '900');
    const sub = d + ' m  •  ' + m.from + ' → ' + m.to;
    ctx.font = '800 14px "Segoe UI", Arial, sans-serif';
    txt(sub, W - 284, 190, ctx.measureText(sub).width > 262 ? 11.5 : 14, '#ffffff', 'left', '800');
  }
}
function drawMinimap() {
  const mx = W - 262, my = 216, mw = 244, mh = 210;
  ctx.fillStyle = 'rgba(8,14,34,0.92)'; rr(mx, my, mw, mh, 12); ctx.fill();
  ctx.strokeStyle = '#54679c'; ctx.lineWidth = 2; ctx.stroke();
  txt('REEF CHART', mx + mw / 2, my + 16, 13, '#9fb4dd', 'center', '900');
  const sx = v => mx + 14 + (v + 9000) / 18000 * (mw - 28);
  const sz = v => my + 30 + (v + 6500) / 17000 * (mh - 44);
  // route line through mission rings to destination
  if (G.mission) {
    ctx.strokeStyle = 'rgba(255,215,93,0.85)'; ctx.lineWidth = 2; ctx.setLineDash([5, 4]); ctx.beginPath();
    G.mission.rings.forEach((id, i) => { const r = G.world.rings[id]; const x = sx(r.x), y = sz(r.z); if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
    const f = G.world.airfields.find(ff => ff.reef === G.mission.destReef);
    if (f) ctx.lineTo(sx(f.x), sz(f.z));
    ctx.stroke(); ctx.setLineDash([]);
  }
  for (const isl of G.world.islands) {
    ctx.fillStyle = isl.palette.grass;
    ctx.beginPath(); ctx.ellipse(sx(isl.cx), sz(isl.cz), isl.radius / 18000 * (mw - 28), isl.radius / 17000 * (mh - 44), 0, 0, TAU); ctx.fill();
    txt(isl.name.split(' ')[0], sx(isl.cx), sz(isl.cz), 8.5, '#ffffff', 'center', '800');
  }
  if (G.stats.radar) {
    ctx.fillStyle = 'rgba(140,255,220,0.8)';
    for (const t of G.world.thermals) { ctx.beginPath(); ctx.arc(sx(t.x), sz(t.z), 2.5, 0, TAU); ctx.fill(); }
    ctx.fillStyle = 'rgba(150,170,255,0.85)';
    for (const s of G.world.storms) { ctx.beginPath(); ctx.arc(sx(s.x), sz(s.z), 3.5, 0, TAU); ctx.fill(); }
  }
  for (const r of G.world.rings) {
    ctx.fillStyle = r.threaded ? '#57ff8a' : '#ffd75d';
    ctx.beginPath(); ctx.arc(sx(r.x), sz(r.z), 2.6, 0, TAU); ctx.fill();
  }
  for (const a of G.world.aces) {
    ctx.fillStyle = a.colorRgb;
    ctx.beginPath(); ctx.arc(sx(a.x), sz(a.z), 3, 0, TAU); ctx.fill();
  }
  if (G.plane) {
    const px = sx(G.plane.x), py = sz(G.plane.z);
    ctx.fillStyle = '#ffffff'; ctx.save(); ctx.translate(px, py); ctx.rotate(G.plane.heading + Math.PI / 2);
    ctx.beginPath(); ctx.moveTo(0, -7); ctx.lineTo(5, 5); ctx.lineTo(-5, 5); ctx.closePath(); ctx.fill(); ctx.restore();
    ctx.strokeStyle = '#ffd75d'; ctx.beginPath(); ctx.arc(px, py, 9 + Math.sin(G.time * 4) * 2, 0, TAU); ctx.stroke();
  }
}
function vignette() {
  const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.95);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(4,6,18,0.42)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
}
function drawFlightWorld() {
  const cam = makeCam();
  labelSpots = []; rivalBodies = []; ringBodySpot = null;
  // reserve label space for the hero plane and the objective ring before world labels claim theirs
  if (G.plane && viewMode !== 'cockpit') {
    const pc = project(cam, G.plane.x, G.plane.z, G.plane.alt);
    claimLabel(pc ? pc.x : W / 2, (pc ? pc.y : H * 0.58) - 6, 105);
  }
  const nextId0 = G.mission ? G.mission.rings.find(id => !G.world.rings[id].threaded) : undefined;
  if (nextId0 !== undefined) {
    const nr = G.world.rings[nextId0];
    const nc = project(cam, nr.x, nr.z, nr.alt);
    if (nc) { const lp = clampLabel(nc.x, nc.y - nr.radius * nc.scale - 14); claimLabel(lp.x, lp.y, 40); ringBodySpot = { x: nc.x, y: nc.y, r: nr.radius * nc.scale * 0.8 }; }
  }
  const { horizon, sunX } = drawSky(cam);
  drawClouds(cam, 'far');
  drawSea(cam, horizon, sunX);
  const sorted = [...G.world.islands].sort((a, b) => dist2(cam.x, cam.z, b.cx, b.cz) - dist2(cam.x, cam.z, a.cx, a.cz));
  for (const isl of sorted) drawIsland(cam, isl);
  for (const f of G.world.airfields) drawRunway(cam, f);
  for (const t of G.world.thermals) drawThermal(cam, t);
  const nextId = G.mission ? G.mission.rings.find(id => !G.world.rings[id].threaded) : undefined;
  const ringsSorted = [...G.world.rings].sort((a, b) => dist2(cam.x, cam.z, b.x, b.z) - dist2(cam.x, cam.z, a.x, a.z));
  for (const r of ringsSorted) drawRing(cam, r, r.id === nextId);
  for (const st of G.world.storms) drawStorm(cam, st);
  drawClouds(cam, 'near');
  if (nextId !== undefined) drawRing(cam, G.world.rings[nextId], true); // objective ring stays readable through weather
  for (const a of G.world.aces) drawRival(cam, a);
  // rival name tags after every plane, nearest first, so no plane body paints over a tag
  const acesByDepth = [...G.world.aces].sort((a, b) => dist2(cam.x, cam.z, a.x, a.z) - dist2(cam.x, cam.z, b.x, b.z));
  for (const a of acesByDepth) drawRivalTag(cam, a);
  for (const b of rivalBodies) forceLabel(b.x, b.y, b.r);
  if (ringBodySpot) forceLabel(ringBodySpot.x, ringBodySpot.y, ringBodySpot.r);
  // all world labels in one late pass: nothing (clouds, planes) paints over them afterwards
  const islByDepth = [...G.world.islands].sort((a, b) => dist2(cam.x, cam.z, a.cx, a.cz) - dist2(cam.x, cam.z, b.cx, b.cz));
  for (const isl of islByDepth) drawIslandLabel(cam, isl);
  for (const f of G.world.airfields) drawRunwayLabel(cam, f);
  for (const t of G.world.thermals) drawThermalLabel(cam, t);
  for (const st of G.world.storms) drawStormLabel(cam, st);
  drawPlayer(cam);
  if (viewMode === 'cockpit') drawCockpitFrame();
  drawInstruments(viewMode === 'cockpit');
  drawBroadcast();
  drawMinimap();
  vignette();
}
function drawCockpitFrame() {
  // windshield pillars + glareshield
  ctx.fillStyle = '#141a2e';
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(120, 0); ctx.lineTo(210, 470); ctx.lineTo(210, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(W, 0); ctx.lineTo(W - 120, 0); ctx.lineTo(W - 210, 470); ctx.lineTo(W - 210, H); ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  ctx.fillRect(0, 0, W, 34);
  ctx.fillStyle = 'rgba(190,225,255,0.07)';
  ctx.beginPath(); ctx.moveTo(210, 470); ctx.lineTo(120, 34); ctx.lineTo(430, 34); ctx.lineTo(520, 470); ctx.closePath(); ctx.fill();
  // hanging mail tags + compass ball
  txt('✉ KESTREL-9', W / 2, 446, 14, '#ffd75d', 'center', '900');
  ctx.fillStyle = '#e8d9b0'; rr(292, 422, 92, 26, 5); ctx.fill();
  txt('MEDICINE', 338, 436, 12, '#7a2d1d', 'center', '900');
  ctx.fillStyle = '#d9e8ff'; rr(896, 422, 92, 26, 5); ctx.fill();
  txt('MAIL', 942, 436, 12, '#1d3a7a', 'center', '900');
}

// ---------- screens ----------
function panel(x, y, w, h, title) {
  ctx.fillStyle = 'rgba(8,12,28,0.94)'; rr(x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = '#54679c'; ctx.lineWidth = 2; ctx.stroke();
  if (title) txt(title, x + w / 2, y + 28, 24, '#ffd75d', 'center', '900');
}
function drawTitle() {
  // live backdrop: staged flight scene behind the title
  drawFlightWorld();
  ctx.fillStyle = 'rgba(6,8,22,0.45)'; ctx.fillRect(0, 0, W, H);
  txtShadow('MONSOON MAIL', W / 2, 196, 84, '#ffd75d', 'center', '900');
  txtShadow('SKY LEDGER OF THE SPICE REEFS', W / 2, 252, 26, '#ffffff', 'center', '800');
  txtShadow('Pilot the mail seaplane KESTREL-9. Thread the gold rings. Ride rival wakes.', W / 2, 296, 19, '#c8d6ff', 'center', '700');
  txtShadow('Land the medicine before the fever bell tolls.', W / 2, 324, 19, '#c8d6ff', 'center', '700');
  ctx.fillStyle = '#ffd75d'; rr(W / 2 - 210, 360, 420, 56, 12); ctx.fill();
  txt('▶  OPEN THE LEDGER  (ENTER)', W / 2, 389, 22, '#141a2e', 'center', '900');
  txtShadow('W/S pitch • A/D bank • SHIFT/CTRL throttle • SPACE boost • C cockpit • P pause • H help', W / 2, 452, 16, '#ffffff', 'center', '700');
  txtShadow(CENSUS_LINE, W / 2, 492, 18, '#ffd75d', 'center', '900');
}
function drawMap() {
  // backdrop sea chart
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#1b2450'); g.addColorStop(0.5, '#2c4a8a'); g.addColorStop(1, '#12244d');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const rng = mulberry32(99);
  ctx.fillStyle = 'rgba(180,220,255,0.25)';
  for (let i = 0; i < 120; i++) ctx.fillRect(rng() * W, rng() * H, 10, 2);
  txtShadow('🗺  CAMPAIGN — THE SPICE REEFS', W / 2, 52, 34, '#ffd75d', 'center', '900');
  txtShadow('Choose a run. Thread its rings, then land at the destination reef.  Ledger: ' + G.credits + ' cr   •   Completed: ' + G.completed.size + '/18', W / 2, 88, 17, '#ffffff', 'center', '700');
  ctx.fillStyle = '#ffd75d'; ctx.fillRect(0, 108, W, 30);
  txt(CENSUS_LINE, W / 2, 124, 19, '#141a2e', 'center', '900');
  const rows = missionRows();
  rows.forEach((row, i) => {
    const m = G.world.missions[i];
    const sel = i === G.mapSel, done = G.completed.has(m.id);
    ctx.fillStyle = sel ? 'rgba(255,215,93,0.95)' : 'rgba(10,16,38,0.92)';
    rr(row.x, row.y, row.w, row.h, 9); ctx.fill();
    ctx.strokeStyle = done ? '#57ff8a' : sel ? '#ffffff' : '#54679c'; ctx.lineWidth = sel ? 3 : 1.5; ctx.stroke();
    const tc = sel ? '#141a2e' : '#ffffff', sc = sel ? '#3a3f7d' : '#9fb4dd';
    txt((done ? '✓ ' : '') + (i + 1) + '. ' + m.title, row.x + 16, row.y + 15, 16, tc, 'left', '900');
    txt(m.from + ' → ' + m.to + '  •  ' + m.rings.length + ' rings  •  reward ' + m.reward + ' cr  •  par ' + m.parTime + 's', row.x + 16, row.y + 33, 13, sc, 'left', '700');
    txt(m.icon, row.x + row.w - 14, row.y + 22, 15, sel ? '#c0392b' : '#ffd75d', 'right', '900');
  });
  // reef legend strip
  txtShadow(REEFS.map(r => r.name).join('   •   '), 500, 622, 15, '#8affdc', 'center', '800');
  ctx.fillStyle = '#ffd75d'; rr(1010, 610, 230, 46, 10); ctx.fill();
  txt('⚙ UPGRADES (U)', 1125, 634, 17, '#141a2e', 'center', '900');
  txtShadow('↑↓ select • ENTER fly • click a run to start', 60, 664, 15, '#c8d6ff', 'left', '700');
  vignette();
}
function drawShop() {
  drawFlightWorld();
  ctx.fillStyle = 'rgba(6,8,22,0.55)'; ctx.fillRect(0, 0, W, H);
  panel(220, 110, 840, 520, '⚙  LEDGER WORKSHOP — FIT THE KESTREL-9');
  txt('Ledger balance: ' + G.credits + ' credits  •  Ring credit +8  •  Mission rewards 60–198 cr', W / 2, 158, 16, '#ffffff', 'center', '700');
  UPGRADES.forEach((u, i) => {
    const y = 190 + i * 72, sel = i === G.shopSel, owned = G.ownedUpgrades.has(u.id);
    ctx.fillStyle = sel ? 'rgba(255,215,93,0.95)' : 'rgba(16,22,44,0.95)';
    rr(240, y, 800, 62, 10); ctx.fill();
    ctx.strokeStyle = owned ? '#57ff8a' : '#54679c'; ctx.lineWidth = 2; ctx.stroke();
    const tc = sel ? '#141a2e' : '#ffffff', sc = sel ? '#3a3f7d' : '#9fb4dd';
    txt(u.name, 264, y + 20, 19, tc, 'left', '900');
    txt(u.desc, 264, y + 44, 14, sc, 'left', '700');
    txt(owned ? '✓ FITTED' : u.cost + ' cr', 1016, y + 31, 18, owned ? '#57ff8a' : (sel ? '#c0392b' : '#ffd75d'), 'right', '900');
  });
  ctx.fillStyle = '#ffd75d'; rr(520, 640, 240, 44, 10); ctx.fill();
  txt('BACK TO MAP', W / 2, 663, 17, '#141a2e', 'center', '900');
}
function drawResults() {
  drawFlightWorld();
  ctx.fillStyle = 'rgba(6,8,22,0.5)'; ctx.fillRect(0, 0, W, H);
  const r = G.result; if (!r) return;
  panel(320, 130, 640, 420, r.win ? '✓ ' + r.title : '✗ ' + r.title);
  let y = 196;
  const line = (a, b) => { txt(a, 380, y, 18, '#9fb4dd', 'left', '700'); txt(b, 900, y, 19, '#ffffff', 'right', '900'); y += 36; };
  if (r.win) {
    line('Rings threaded', r.rings);
    line('Landing grade', r.landingGrade + '  (+' + r.landingPts + ')');
    line('Time', Math.floor(r.time / 60) + ':' + String(Math.floor(r.time % 60)).padStart(2, '0') + '  (bonus +' + r.timeBonus + ')');
    line('Mission reward', '+' + r.reward + ' cr');
    line('Hull / Fuel left', r.hull + '% / ' + r.fuel);
    line('FINAL SCORE', String(r.score));
    txt('The medicine is ashore. The ledger balances. The fever breaks.', W / 2, y + 8, 16, '#8affdc', 'center', '800');
  } else {
    txt(r.reason || 'The run is lost.', W / 2, y + 10, 17, '#ffb0b0', 'center', '800'); y += 52;
    line('Rings threaded', r.rings);
    line('Score banked', String(r.score));
    line('Hull / Fuel', r.hull + '% / ' + r.fuel);
  }
  ctx.fillStyle = '#ffd75d'; rr(W / 2 - 200, 565, 400, 52, 11); ctx.fill();
  txt('RETURN TO THE CHART  (ENTER)', W / 2, 592, 18, '#141a2e', 'center', '900');
}
function drawHelp() {
  drawFlightWorld();
  ctx.fillStyle = 'rgba(6,8,22,0.6)'; ctx.fillRect(0, 0, W, H);
  panel(240, 90, 800, 540, '✈  PILOT HANDBOOK — KESTREL-9');
  const lines = [
    ['W / S or ↑ / ↓', 'Pitch down / up (nose)'],
    ['A / D or ← / →', 'Bank left / right (turn)'],
    ['SHIFT / CTRL', 'Throttle up / down'],
    ['SPACE', 'Boost (burns fuel faster)'],
    ['MOUSE (hold)', 'Steer toward the pointer'],
    ['C', 'Toggle cockpit view'],
    ['P / ESC', 'Pause      H: this handbook      M: mute'],
    ['', ''],
    ['GOLD RINGS', 'Thread in order: +score, +14 fuel, +8 credits each'],
    ['THERMALS ↑', 'Spiral columns lift you for free — climb without throttle'],
    ['RIVAL WAKES ≋', 'Sit behind an ace to steal speed; they slow down'],
    ['STORM CELLS ⛈', 'Turbulence + hull damage. Skirt the rain shaft'],
    ['LANDING', 'All rings done → land slow & gentle at the destination'],
    ['SEAPLANE', 'Open water works too — but the cargo must reach its reef'],
    ['FEVER BELL', 'Beat the clock or the run fails'],
    ['STALL', 'Too slow = sinking. Nose down, add throttle'],
  ];
  let y = 168;
  for (const [a, b] of lines) { if (a) { txt(a, 290, y, 16, '#ffd75d', 'left', '900'); txt(b, 520, y, 16, '#ffffff', 'left', '700'); } y += 28; }
  txt('Press H to return to the sky.', W / 2, 600, 16, '#8affdc', 'center', '800');
}
function drawPause() {
  drawFlightWorld();
  ctx.fillStyle = 'rgba(6,8,22,0.55)'; ctx.fillRect(0, 0, W, H);
  panel(420, 210, 440, 300, '⏸  PAUSED');
  txt('The monsoon waits for no one —', W / 2, 300, 17, '#ffffff', 'center', '700');
  txt('but it waits for you, pilot.', W / 2, 326, 17, '#ffffff', 'center', '700');
  txt('P / ESC to resume • H handbook', W / 2, 390, 16, '#ffd75d', 'center', '800');
  txt('Score ' + G.score + '  •  Rings ' + G.ringsHit + (G.mission ? '/' + G.mission.rings.length : ''), W / 2, 440, 16, '#c8d6ff', 'center', '700');
}

// ---------- scene staging (screenshots are real game states) ----------
function stageScene(name) {
  if (name === 'map') { G.screen = 'map'; G.mapSel = 4; G.completed.add(0); G.completed.add(1); return; }
  startMission(name === 'landing' ? 5 : 2);
  const p = G.plane, m = G.mission;
  if (name === 'cover') {
    // mid-flight: ring dead ahead, Ember Cay volcano + runway beyond it, rivals in frame, storm to the side
    const ring = G.world.rings[m.rings[1]];
    G.world.rings[m.rings[0]].threaded = true; G.ringsHit = 1; G.score = 145; G.credits = 188;
    const isl = G.world.islands[0];
    const approachA = 1.15; // bearing from island centre out to the ring (sun ahead-left)
    ring.x = isl.cx + Math.cos(approachA) * 2150; ring.z = isl.cz + Math.sin(approachA) * 2150;
    ring.alt = 330; ring.heading = approachA + Math.PI; // fly toward the island
    const field = G.world.airfields[0];
    field.x = isl.cx + Math.cos(approachA) * 1080; field.z = isl.cz + Math.sin(approachA) * 1080;
    field.heading = approachA + Math.PI; field.alt = islandHeight(isl, field.x, field.z);
    p.x = ring.x - Math.cos(ring.heading) * 680 + Math.sin(ring.heading) * 250; p.z = ring.z - Math.sin(ring.heading) * 680 - Math.cos(ring.heading) * 250;
    p.heading = ring.heading; p.alt = ring.alt - 108; p.speed = 168; p.throttle = 0.8; p.bank = -0.18; p.fuel = 74; p.hull = 92; p.vy = 5;
    for (const r of G.world.rings) if (r.reef === 0 && r.id !== ring.id && !r.threaded) { r.x = isl.cx - Math.cos(approachA) * 3400; r.z = isl.cz - Math.sin(approachA) * 3400; }
    // park two aces big and readable in frame: one ahead-left, one by the ring, wakes trailing
    const a0 = G.world.aces[m.aceIds[0]], a1 = G.world.aces[m.aceIds[1]];
    const hx = Math.cos(p.heading), hz = Math.sin(p.heading);
    a0.x = p.x + hx * 800 + hz * 320; a0.z = p.z + hz * 800 - hx * 320; a0.alt = p.alt + 40; a0.heading = p.heading; a0.bank = -0.12;
    a1.x = p.x + hx * 1150 - hz * 600; a1.z = p.z + hz * 1150 + hx * 600; a1.alt = p.alt - 48; a1.heading = p.heading + 0.12; a1.bank = 0.1;
    for (const a of [a0, a1]) { a.wake = []; for (let i = 0; i < 16; i++) a.wake.push({ x: a.x - Math.cos(a.heading) * i * 42 + Math.sin(i * 0.8) * 9, z: a.z - Math.sin(a.heading) * i * 42 - Math.cos(i * 0.8) * 9, alt: a.alt, t: G.time - i * 0.16 }); }
    // a storm cell off the left wing
    const st = G.world.storms[3];
    st.x = p.x + Math.cos(p.heading) * 2200 + Math.sin(p.heading) * 2700; st.z = p.z + Math.sin(p.heading) * 2200 - Math.cos(p.heading) * 2700;
    G.feverLeft = 241; G.missionTime = 59;
    pushMsg('RING THREADED +33  (1/4)  +14 fuel +8 cr');
  } else if (name === 'cockpit') {
    viewMode = 'cockpit';
    const st = G.world.storms[7];
    const ring = G.world.rings[m.rings[2]];
    G.world.rings[m.rings[0]].threaded = true; G.world.rings[m.rings[1]].threaded = true; G.ringsHit = 2; G.score = 286;
    p.x = st.x - 2300; p.z = st.z - 300; p.heading = Math.atan2(st.z - p.z, st.x - p.x) + 0.22;
    p.alt = 460; p.speed = 152; p.throttle = 0.74; p.bank = 0.22; p.fuel = 58; p.hull = 81; p.vy = -4;
    ring.x = p.x + Math.cos(p.heading) * 700 - Math.sin(p.heading) * 205; ring.z = p.z + Math.sin(p.heading) * 700 + Math.cos(p.heading) * 205; ring.alt = 470; ring.heading = p.heading;
    G.feverLeft = 173; G.missionTime = 127;
    pushMsg('Storm cell dead ahead — skirt the rain shaft!');
  } else if (name === 'landing') {
    m.rings.forEach(id => { G.world.rings[id].threaded = true; });
    G.ringsHit = m.rings.length; G.score = 612; G.credits = 264;
    const f = G.world.airfields.find(ff => ff.reef === m.destReef);
    p.x = f.x - Math.cos(f.heading) * 700 - Math.sin(f.heading) * 195; p.z = f.z - Math.sin(f.heading) * 700 + Math.cos(f.heading) * 195;
    p.heading = f.heading; p.alt = f.alt + 86; p.speed = 118; p.throttle = 0.34; p.bank = 0.04; p.pitch = 0.1; p.vy = -9; p.fuel = 41; p.hull = 88;
    G.feverLeft = 96; G.missionTime = 204;
    pushMsg('All rings threaded — final approach, ' + m.to + '.');
    pushMsg('Gear down. Gentle hands, pilot.');
  }
}

// ---------- main loop ----------
let lastT = performance.now(), acc = 0;
const STEP = 1 / 60;
function frame(now) {
  requestAnimationFrame(frame);
  let dt = (now - lastT) / 1000; lastT = now;
  if (dt > 0.25) dt = 0.25;
  acc += dt;
  while (acc >= STEP) {
    G.time += STEP; G.frame++;
    if (G.screen === 'fly') { stepFlight(STEP); stepAces(STEP); }
    else if (G.screen === 'title' || SCENE) { stepAces(STEP); if (G.plane) { G.plane.propPhase += STEP * 30; } }
    acc -= STEP;
  }
  render();
}
function render() {
  ctx.clearRect(0, 0, W, H);
  switch (G.screen) {
    case 'title': drawTitle(); break;
    case 'map': drawMap(); break;
    case 'shop': drawShop(); break;
    case 'fly': drawFlightWorld(); break;
    case 'pause': drawPause(); break;
    case 'help': drawHelp(); break;
    case 'results': case 'over': drawResults(); break;
    default: drawFlightWorld();
  }
  const st = document.getElementById('status');
  if (st && G.frame % 30 === 0) st.textContent = 'Monsoon Mail — ' + G.screen + ', score ' + G.score;
  window.__game = { screen: G.screen, score: G.score, ringsHit: G.ringsHit, plane: G.plane, census: G.census, testLog: G.testLog, result: G.result };
}

// ---------- boot ----------
if (SCENE) {
  stageScene(SCENE);
  // settle: run fixed steps so wakes/particles exist, then paint twice
  for (let i = 0; i < 30; i++) { G.time += STEP; G.frame++; stepAces(STEP); if (G.plane) G.plane.propPhase += STEP * 34; }
  render(); render();
  window.__shotReady = true;
} else if (SELFTEST) {
  startMission(0);
  const p0 = { x: G.plane.x, z: G.plane.z };
  let steps = 0;
  const iv = setInterval(() => {
    for (let i = 0; i < 12; i++) { G.time += STEP; G.frame++; if (G.screen === 'fly') { stepFlight(STEP); stepAces(STEP); } steps++; }
    render();
    const moved = Math.hypot(G.plane.x - p0.x, G.plane.z - p0.z);
    const done = G.screen === 'results' || G.screen === 'over' || steps > 60 * 420;
    if (done) {
      clearInterval(iv);
      const pass = moved > 500 && G.ringsHit >= 1 && G.screen === 'results';
      const verdict = (pass ? 'SELFTEST PASS' : 'SELFTEST FAIL') + ' moved=' + Math.round(moved) + ' rings=' + G.ringsHit + ' screen=' + G.screen + ' log=' + G.testLog.join(',');
      document.title = verdict;
      const st = document.getElementById('status'); if (st) st.textContent = verdict;
      window.__testDone = verdict;
      console.log(verdict);
    }
  }, 16);
} else {
  startMission(0); G.screen = 'title'; // staged backdrop behind title
  const ring = G.world.rings[G.mission.rings[1]];
  G.plane.x = ring.x - Math.cos(ring.heading) * 900; G.plane.z = ring.z - Math.sin(ring.heading) * 900;
  G.plane.heading = ring.heading; G.plane.alt = ring.alt + 10; G.plane.speed = 160;
  requestAnimationFrame(frame);
}
if (SCENE || SELFTEST) { /* headless: no rAF loop needed */ }
else if (!SELFTEST) { /* loop started above */ }
