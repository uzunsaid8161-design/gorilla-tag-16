// Erzmine: Abbau, Rucksack, Zerleger, Shop. Erze sind pro Spieler (nicht online geteilt).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { height, addCollider } from './world.js';
import { ORES, PICKS, BAGS, LAMPS, MAGNET_PRICE, LEVELS } from './mining-config.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const std = (color, o) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, flatShading: true, ...o });
const shiny = c => std(c, { emissive: c, emissiveIntensity: 0.45, roughness: 0.25, metalness: 0.4 });
const mesh = (parent, geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; };
const box = (p, w, h, d, mat, x, y, z) => mesh(p, new THREE.BoxGeometry(w, h, d), mat, x, y, z);
const HOLE = V(6, 1.15, 3), GATES = [-40, -67];

// api: save(), sound(k), pulse(i,ms), changed()
export function createMining(scene, me, api) {
  const s = me.mine ||= { coins: 0, total: 0, pick: 0, picks: [0], bag: 0, lamp: 0, magnet: false, ores: [] };
  const level = () => LEVELS.filter(v => s.total >= v).length;
  let barriers = [], nodes = [], chunks = [], bits = [], gears = [], board = null, group = null, message = '', feed = 0, cool = 0;
  const held = [null, null], was = [false, false], prev = [V(), V()], vel = [V(), V()], prevHead = V(), tip = V(), lastTip = V();
  let prevTipY = 0;

  // ---------- Spitzhacke, Rucksack, Lampe ----------
  const pick = new THREE.Group(), wood = std(0x6b4226), metal = std(0x888888, { metalness: 0.7, roughness: 0.3 });
  const blade = new THREE.Shape(); blade.moveTo(-0.26, 0.07); blade.quadraticCurveTo(0, -0.12, 0.26, 0.07); blade.quadraticCurveTo(0, -0.005, -0.26, 0.07);
  const bladeGeo = new THREE.ExtrudeGeometry(blade, { depth: 0.035, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2 }).translate(0, 0, -0.0175).rotateZ(Math.PI / 2).rotateY(Math.PI / 2);
  function makePick(i) {
    const g = new THREE.Group(), c = PICKS[i][4], head = std(c, { metalness: i ? 0.7 : 0, roughness: 0.28, emissive: i > 3 ? c : 0, emissiveIntensity: 0.6 }), grip = std(0x2a1a10);
    const rod = (r0, r1, len, z, m) => mesh(g, new THREE.CylinderGeometry(r0, r1, len, 10).rotateX(Math.PI / 2), m, 0, 0, z);
    rod(0.022, 0.028, 0.6, -0.2, wood); for (let k = 0; k < 5; k++) rod(0.034, 0.034, 0.022, 0.06 - k * 0.035, grip);
    rod(0.04, 0.04, 0.04, 0.11, head); rod(0.042, 0.042, 0.1, -0.47, metal);
    mesh(g, bladeGeo, head, 0, 0, -0.47);
    if (i > 2) for (const x of [-0.045, 0.045]) mesh(g, new THREE.OctahedronGeometry(0.03), shiny(i === 3 ? 0xff2040 : 0x60e0ff), x, 0, -0.47);
    return g;
  }
  const pack = new THREE.Group(), leather = std(0x7a4a22);
  box(pack, 0.34, 0.4, 0.2, leather, 0, 0, 0); box(pack, 0.36, 0.09, 0.22, std(0x4a2c14), 0, 0.2, 0);
  const lamp = new THREE.SpotLight(0xfff0c8, 0, 30, 0.55, 0.5, 1.2); scene.add(pick, pack, lamp, lamp.target);
  function equip() {
    pick.clear(); pick.add(makePick(s.pick));
    pack.scale.setScalar([0, 0.75, 1, 1.35][s.bag]); lamp.intensity = LAMPS[s.lamp][2];
  }
  const done = () => { api.save(); api.changed(); drawBoard(); };

  // ---------- Shop-Tafel ----------
  const items = () => [
    ...PICKS.map((p, i) => ({ label: p[0], price: s.picks.includes(i) ? 0 : p[1], on: s.pick === i, buy: () => { if (!s.picks.includes(i)) s.picks.push(i); s.pick = i; } })),
    ...BAGS.slice(1).map((b, i) => ({ label: `${b[0]} (${b[2]})`, price: s.bag >= i + 1 ? 0 : b[1], on: s.bag === i + 1, buy: () => s.bag = Math.max(s.bag, i + 1) })),
    ...LAMPS.slice(1).map((l, i) => ({ label: l[0], price: s.lamp >= i + 1 ? 0 : l[1], on: s.lamp === i + 1, buy: () => s.lamp = Math.max(s.lamp, i + 1) })),
    { label: 'Magnet-Handschuh', price: s.magnet ? 0 : MAGNET_PRICE, on: s.magnet, buy: () => s.magnet = true }];
  function drawBoard() {
    if (!board) return;
    const g = board.g; g.fillStyle = '#241a12'; g.fillRect(0, 0, 800, 600); g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#ffd35a'; g.font = 'bold 38px sans-serif'; g.fillText(`SHOP · ${s.coins} Coins`, 400, 40);
    items().forEach((it, i) => {
      const x = 10 + (i % 3) * 263, y = 80 + (i / 3 | 0) * 128;
      g.fillStyle = it.on ? '#2f7ad0' : it.price > s.coins ? '#4a3a30' : '#2e7d46'; g.fillRect(x, y, 254, 118);
      g.fillStyle = '#fff'; g.font = 'bold 26px sans-serif'; g.fillText(it.label, x + 127, y + 40, 240); g.fillText(it.on ? 'aktiv' : it.price ? `${it.price} Coins` : 'gekauft', x + 127, y + 85);
    });
    board.tex.needsUpdate = true;
  }
  function shopPress(uv) {
    const i = (uv.x * 800 / 263 | 0) + 3 * Math.floor(((1 - uv.y) * 600 - 80) / 128), it = items()[i];
    if (!it || it.price > s.coins) return;
    s.coins -= it.price; it.buy(); equip(); api.sound('coin'); done();
  }

  // ---------- Erze ----------
  const crystal = new THREE.OctahedronGeometry(0.16), nugget = new THREE.DodecahedronGeometry(0.1), stone = new THREE.DodecahedronGeometry(1);
  const mats = {}, oreMat = k => mats[k] ||= shiny(ORES[k][2]);
  const cluster = mergeGeometries(Array.from({ length: 7 }, (_, i) => new THREE.OctahedronGeometry(0.1 + (i % 3) * 0.03).scale(0.7, 1.6, 0.7).rotateZ(Math.sin(i * 2.4) * 0.9).rotateX(Math.cos(i * 1.7) * 0.9).translate(Math.cos(i * 0.9) * 0.2, Math.sin(i * 2) * 0.15 + 0.12, Math.sin(i * 0.9) * 0.2)));
  const bed = std(0x2e2824);
  function node(kind, x, y, z) {
    const g = new THREE.Group(); g.position.set(x, height(x, z) + y, z); group.add(g);
    mesh(g, stone, bed).scale.setScalar(0.3); mesh(g, cluster, oreMat(kind));
    nodes.push({ kind, g, hp: ORES[kind][3], wait: 0 });
  }
  function chunk(kind, pos, v) {
    const m = mesh(group, ORES[kind][3] > 4 ? crystal : nugget, oreMat(kind)); m.position.copy(pos); m.scale.setScalar(0.75);
    const c = { kind, m, v, held: false }; chunks.push(c); return c;
  }
  const remove = c => { group.remove(c.m); chunks.splice(chunks.indexOf(c), 1); };
  function burst(pos, color, n) {
    const mat = new THREE.MeshBasicMaterial({ color });
    for (let i = 0; i < n; i++) { const m = mesh(group, nugget, mat); m.position.copy(pos); m.scale.setScalar(0.25); bits.push({ m, life: 0.7, v: V(Math.random() - 0.5, Math.random(), Math.random() - 0.5).multiplyScalar(3) }); }
  }
  function hit(n) {
    n.hp -= PICKS[s.pick][2]; n.g.scale.setScalar(0.85); burst(n.g.position, ORES[n.kind][2], 6); api.sound('slap'); api.pulse(0.8, 60);
    if (n.hp > 0) return;
    for (let i = 0; i < 3; i++) chunk(n.kind, n.g.position.clone(), V((Math.random() - 0.5) * 2, 2 + Math.random(), 1 + Math.random()));
    n.g.visible = false; n.wait = 40; api.sound('bounce');
  }
  function store(c) {
    if (s.ores.length >= BAGS[s.bag][2]) { message = s.bag ? 'Rucksack voll!' : 'Kauf zuerst einen Beutel im Shop'; api.changed(); return false; }
    s.ores.push(c.kind); remove(c); message = `+ ${ORES[c.kind][0]}`; api.sound('coin'); api.pulse(0.6, 80); pack.userData.pop = 0.25; done(); return true;
  }
  function sell(kind) {
    const value = ORES[kind][1], before = level(); s.coins += value; s.total += value; message = `${ORES[kind][0]}: +${value} Coins`;
    if (level() > before) message = `Ebene ${level()} freigeschaltet!`;
    burst(HOLE, ORES[kind][2], 14); feed = 1.2; api.sound('bounce'); api.sound('coin'); done();
  }

  // ---------- Welt ----------
  function build(g) {
    group = g; nodes = []; chunks = []; bits = []; gears = [];
    const floor = new THREE.PlaneGeometry(76, 108, 38, 108).rotateX(-Math.PI / 2).translate(0, 0, -34), p = floor.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, height(p.getX(i), p.getZ(i)));
    floor.computeVertexNormals(); mesh(g, floor, std(0x4a3d34));
    mesh(g, new THREE.PlaneGeometry(80, 112).rotateX(Math.PI / 2), std(0x17120f), 0, 12, -34);
    const rocks = [], walls = [];
    const wall = (x0, z0, x1, z1, ore = true) => {
      for (const h of [0.8, 2.9]) addCollider(V(x0, height(x0, z0) + h, z0), V(x1, height(x1, z1) + h, z1), 1.2);
      const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 1.5);
      for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * i / n; for (const h of [0.6, 2.2, 3.6]) rocks.push([x + Math.sin(i * 7 + h) * 0.2, height(x, z) + h, z, 1.3 - h * 0.08]); }
      if (ore) walls.push([x0, z0, x1, z1]);
    };
    // Basis
    wall(-21, 19, 21, 19, false); for (const x of [-21, 21]) wall(x, 19, x, -4, false);
    // Gänge: zufälliges Labyrinth, jedes Feld ist erreichbar
    const COLS = 8, ROWS = 9, seen = new Set([3]), open = new Set(), stack = [3];
    while (stack.length) {
      const c = stack.at(-1), x = c % COLS, y = c / COLS | 0;
      const next = [x > 0 && c - 1, x < COLS - 1 && c + 1, y > 0 && c - COLS, y < ROWS - 1 && c + COLS].filter(v => v !== false && !seen.has(v));
      if (!next.length) { stack.pop(); continue; }
      const n = next[Math.random() * next.length | 0]; seen.add(n); stack.push(n); open.add(`${Math.min(c, n)}-${Math.max(c, n)}`);
    }
    const shut = (a, b) => !open.has(`${a}-${b}`) && Math.random() < 0.75;   // ein paar Abkürzungen
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      const c = y * COLS + x, x0 = -36 + x * 9, z0 = -4 - y * 9;
      if (x === 0) wall(x0, z0, x0, z0 - 9);
      if (x === COLS - 1 || shut(c, c + 1)) wall(x0 + 9, z0, x0 + 9, z0 - 9);
      if (y === 0 && x !== 3 && x !== 4) wall(x0, z0, x0 + 9, z0);
      if (y === ROWS - 1 || shut(c, c + COLS)) wall(x0, z0 - 9, x0 + 9, z0 - 9);
    }
    const inst = new THREE.InstancedMesh(stone, std(0x5a4a40), rocks.length), d = new THREE.Object3D();
    rocks.forEach(([x, y, z, r], i) => { d.position.set(x, y, z); d.scale.setScalar(r); d.rotation.set(i, i * 2, 0); d.updateMatrix(); inst.setMatrixAt(i, d.matrix); }); g.add(inst);
    // Erze an den Wänden; tiefer = wertvoller
    const zones = [['copper', 'gold', 'gold', 'silver', 'iron', 'biggold', 'purple'], ['iron', 'silver', 'biggold', 'purple', 'blue', 'topaz', 'emerald'], ['blue', 'emerald', 'topaz', 'obsidian', 'diamond', 'ruby', 'mithril', 'star']];
    walls.sort(() => Math.random() - 0.5).slice(0, 100).forEach(([x0, z0, x1, z1], i) => {
      const t = 0.25 + Math.random() * 0.5, upright = x0 === x1;
      let x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t;
      if (upright) x += x0 >= 36 ? -1.45 : x0 <= -36 ? 1.45 : (i % 2 ? 1.45 : -1.45);
      else z += z0 >= -4 ? -1.45 : z0 <= -85 ? 1.45 : (i % 2 ? 1.45 : -1.45);
      const zone = zones[z > -31 ? 0 : z > -61 ? 1 : 2];
      node(zone[Math.random() * zone.length | 0], x, 0.5 + Math.random() * 1.4, z);
    });
    node('gold', -8, 0.5, -1); node('copper', 8, 0.5, -1);
    // Sperren der Ebenen
    barriers = GATES.map(z => mesh(g, new THREE.PlaneGeometry(72, 5), new THREE.MeshBasicMaterial({ color: 0xff3020, transparent: true, opacity: 0.25, side: THREE.DoubleSide, depthWrite: false }), 0, height(0, z) + 2.5, z));
    for (const [x, z, c] of [[0, 8, 0xffc070], [0, -18, 0xffa040], [-22, -48, 0x40a0ff], [22, -48, 0x9060ff], [-18, -76, 0x40ffc0], [18, -76, 0xff4050]]) { const l = new THREE.PointLight(c, 45, 30, 1.6); l.position.set(x, height(x, z) + 5, z); g.add(l); }
    // Zerleger
    const iron = std(0x596068, { metalness: 0.6, roughness: 0.4 });
    box(g, 2, 0.9, 1.6, iron, HOLE.x, 0.45, HOLE.z); addCollider(V(HOLE.x - 0.4, 0.45, HOLE.z), V(HOLE.x + 0.4, 0.45, HOLE.z), 0.6);
    mesh(g, new THREE.CylinderGeometry(0.75, 0.45, 0.4, 16, 1, true), std(0xd08820, { side: THREE.DoubleSide }), HOLE.x, 1.1, HOLE.z);
    mesh(g, new THREE.CircleGeometry(0.45, 16).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x000000 }), HOLE.x, 0.92, HOLE.z);
    for (const dx of [-0.5, 0.5]) { const w = new THREE.Group(); w.position.set(HOLE.x + dx, 0.5, HOLE.z - 0.85); g.add(w); mesh(w, new THREE.CylinderGeometry(0.32, 0.32, 0.1, 16).rotateX(Math.PI / 2), metal); for (let i = 0; i < 8; i++) box(w, 0.12, 0.12, 0.1, metal, Math.cos(i * 0.785) * 0.37, Math.sin(i * 0.785) * 0.37, 0).rotation.z = i * 0.785; gears.push(w); }
    // Shop
    const cv = document.createElement('canvas'); cv.width = 800; cv.height = 600; const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    board = { g: cv.getContext('2d'), tex, mesh: mesh(g, new THREE.PlaneGeometry(2, 1.5), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }), -6, 1.3, 2) };
    const stall = new THREE.Group(); stall.position.set(-6, 0, 2); stall.rotation.y = Math.PI / 4; g.add(stall);
    stall.add(board.mesh); board.mesh.position.set(0, 1.35, 0);
    const dark = std(0x4a2c18), red = std(0x9a2a20);
    for (const x of [-1.25, 1.25]) for (const z of [-0.3, 0.8]) box(stall, 0.14, 2.6, 0.14, dark, x, 1.3, z);
    for (let i = 0; i < 9; i++) box(stall, 0.31, 0.07, 1.5, i % 2 ? red : std(0xe8d8b0), -1.24 + i * 0.31, 2.65, 0.25).rotation.x = 0.15;
    PICKS.forEach((_, i) => { const m = makePick(i); m.position.set(1.65, 0.45 + i * 0.36, 0); m.rotation.y = Math.PI / 2; stall.add(m); });
    for (const x of [-1.1, 1.1]) mesh(stall, new THREE.SphereGeometry(0.09), shiny(0xffb040), x, 2.3, 0.85);
    equip(); drawBoard();
  }

  // ---------- jedes Bild ----------
  const local = V(), ray = new THREE.Raycaster(), inv = new THREE.Quaternion();
  const overHole = p => Math.hypot(p.x - HOLE.x, p.z - HOLE.z) < 0.7 && p.y > 0.85 && p.y < 2;
  function update(active, dt, head, headQ, hands, grips, xr, rig, loco) {
    pick.visible = active; pack.visible = active && s.bag > 0; lamp.visible = active && s.lamp > 0;
    if (!active) { held.fill(null); return; }
    GATES.forEach((z, i) => { if (level() < i + 2 && head.z < z + 3 && head.z > z - 4) { rig.position.z += z + 3 - head.z; message = `Ebene ${i + 2} ab ${LEVELS[i + 1]} verdienten Coins`; api.changed(); } });
    const fwd = V(0, 0, -1).applyQuaternion(headQ).setY(0).normalize(), back = head.clone().addScaledVector(fwd, -0.28); back.y -= 0.35;
    const moved = head.clone().sub(prevHead); prevHead.copy(head);
    cool -= dt; pick.position.copy(hands[1].p); pick.quaternion.copy(hands[1].q);
    pick.visible = held[1] === null;
    tip.set(0, 0, -0.5).applyQuaternion(pick.quaternion).add(pick.position);
    const swing = tip.clone().sub(lastTip).sub(moved).length() / dt; lastTip.copy(tip);
    if (xr && pick.visible && cool <= 0 && swing > 1.4 && swing < 40) { const n = nodes.find(n => n.g.visible && n.g.position.distanceTo(tip) < 0.5); if (n) { hit(n); cool = PICKS[s.pick][3]; } }
    // Hacke auf den Boden schlagen: du fliegst hoch
    const down = (prevTipY - tip.y + moved.y) / dt; prevTipY = tip.y;
    if (xr && pick.visible && cool <= 0 && down > 1.5 && down < 30 && tip.y < height(tip.x, tip.z) + 0.12) {
      loco.vel.y = Math.min(9, 3.5 + down); loco.vel.x -= fwd.x * 0.5; loco.vel.z -= fwd.z * 0.5; loco.hist = []; loco.anchored = false; loco.hands.forEach(h => h.touching = h.ready = false);
      cool = 0.45; burst(tip, 0xb09070, 8); api.sound('bounce'); api.pulse(1, 90);
    }
    barriers.forEach((b, i) => b.visible = level() < i + 2);
    hands.forEach((h, i) => {
      vel[i].copy(h.p).sub(prev[i]).divideScalar(dt).clampLength(0, 8); prev[i].copy(h.p);
      const grab = grips[i] && !was[i], drop = !grips[i] && was[i]; was[i] = grips[i];
      const behind = h.p.distanceTo(back) < 0.38 && h.p.clone().sub(head).dot(fwd) < -0.05;
      if (grab) {
        let c = chunks.find(c => !c.held && c.m.position.distanceTo(h.p) < 0.35);
        if (!c && behind && s.ores.length) {
          if (Math.hypot(head.x - HOLE.x, head.z - HOLE.z) < 3) held[i] = 'bag';
          else { c = chunk(s.ores.pop(), h.p, V()); done(); }
        }
        if (c) { c.held = true; held[i] = c; }
      }
      const c = held[i];
      if (c === 'bag') { if (overHole(h.p) && s.ores.length && cool <= 0) { sell(s.ores.pop()); cool = 0.25; } }
      else if (c) c.m.position.copy(h.p);
      if (drop && c) { held[i] = null; if (c !== 'bag') { c.held = false; c.v.copy(vel[i]); if (behind) store(c); } }
    });
    // Rucksack: auf dem Rücken oder in der Hand
    const bagHand = held.indexOf('bag');
    pack.position.copy(bagHand < 0 ? back : hands[bagHand].p); pack.rotation.set(0, Math.atan2(-fwd.x, -fwd.z), 0); if (bagHand >= 0 && overHole(pack.position)) pack.rotation.x = 2.6;
    pack.userData.pop = Math.max(0, (pack.userData.pop || 0) - dt); pack.scale.setScalar([0, 0.75, 1, 1.35][s.bag] * (1 + pack.userData.pop));
    lamp.position.copy(head); lamp.target.position.set(0, 0, -5).applyQuaternion(headQ).add(head);
    for (const c of [...chunks]) {
      if (c.held) continue;
      c.v.y -= 9.81 * dt; c.m.position.addScaledVector(c.v, dt);
      const p = c.m.position, floor = height(p.x, p.z) + 0.1;
      p.x = Math.max(-34.6, Math.min(34.6, p.x));
      if (overHole(p) && c.v.y < 0) { remove(c); sell(c.kind); continue; }
      if (p.y < floor) { p.y = floor; c.v.set(c.v.x * 0.6, c.v.y < -1 ? -c.v.y * 0.3 : 0, c.v.z * 0.6); }
      if (s.magnet && s.ores.length < BAGS[s.bag][2] && p.distanceTo(head) < 2) store(c);
    }
    for (const n of nodes) { if (!n.g.visible && (n.wait -= dt) <= 0) { n.g.visible = true; n.hp = ORES[n.kind][3]; } n.g.scale.lerp(local.set(1, 1, 1), Math.min(1, dt * 8)); }
    feed = Math.max(0, feed - dt); gears.forEach((w, i) => w.rotation.z += dt * (i ? -1 : 1) * (0.5 + feed * 9));
    for (const b of [...bits]) { b.life -= dt; b.v.y -= 6 * dt; b.m.position.addScaledVector(b.v, dt); if (b.life <= 0) { group.remove(b.m); bits.splice(bits.indexOf(b), 1); } }
    // Shop mit der Hand antippen
    hands.forEach((h, i) => {
      board.mesh.worldToLocal(local.copy(h.p));
      const inside = Math.abs(local.x) < 1 && Math.abs(local.y) < 0.75 && Math.abs(local.z) < 0.07;
      if (xr && inside && !h.shop && cool <= 0) { shopPress({ x: local.x / 2 + 0.5, y: local.y / 1.5 + 0.5 }); cool = 0.5; }
      h.shop = inside;
    });
  }
  // PC: Klick = hacken, Erz einstecken, im Shop kaufen, Rucksack in den Zerleger leeren
  function click(camera) {
    ray.setFromCamera(new THREE.Vector2(), camera); ray.far = 3.5;
    const c = chunks.find(c => ray.ray.distanceToPoint(c.m.position) < 0.25 && ray.ray.origin.distanceTo(c.m.position) < 3);
    if (c) return void store(c);
    const n = nodes.find(n => n.g.visible && ray.ray.distanceToPoint(n.g.position) < 0.45 && ray.ray.origin.distanceTo(n.g.position) < 3);
    if (n) { if (cool <= 0) { hit(n); cool = PICKS[s.pick][3]; } return; }
    const shop = ray.intersectObject(board.mesh)[0]; if (shop) return shopPress(shop.uv);
    if (ray.ray.distanceToPoint(HOLE) < 1) while (s.ores.length) sell(s.ores.pop());
  }
  equip();
  return { build, update, click, info: () => `🪙 ${s.coins} · Ebene ${level()} · 🎒 ${s.ores.length}/${BAGS[s.bag][2]}${message ? ' · ' + message : ''}` };
}
