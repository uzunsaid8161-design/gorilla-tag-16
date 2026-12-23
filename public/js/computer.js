// Der Computer: Tasten mit der Hand drücken (VR) oder anklicken (PC)
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { height } from './world.js';

const TABS = ['NAME', 'FARBE', 'RAUM', 'DREHEN', 'MAP', 'BOTS'];
const MAPIDS = ['forest', 'mine', 'frost', 'swamp', 'deep'], BOTIDS = ['off', 'infect', 'shift'];
const ROWS = [TABS, [...'1234567890'], [...'QWERTZUIOP'], [...'ASDFGHJKL'], [...'YXCVBNM', '⌫'], ['ENTER']];
const W = 1000, H = 600, PW = 0.9, PH = 0.54;

function panel(w, h, pw, ph) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, fog: false }));
  return { mesh, tex, g: c.getContext('2d') };
}

// api: get() liefert {name,color,turn,room}; setName, setColor([r,g,b]), join(code), setTurn(art), press()
export function buildComputer(scene, api) {
  const root = new THREE.Group(); scene.add(root);
  const screen = panel(800, 500, 0.8, 0.5), board = panel(W, H, PW, PH);
  screen.mesh.position.set(0, 1.18, -0.3);
  board.mesh.position.set(0, 0.68, 0.05); board.mesh.rotation.x = -1;
  const plastic = new THREE.MeshStandardMaterial({ color: 0xb9ae94, roughness: 0.55 }), dark = new THREE.MeshStandardMaterial({ color: 0x18181a, roughness: 0.4, metalness: 0.3 });
  const wood = new THREE.MeshStandardMaterial({ color: 0x4a3020, roughness: 0.7 });
  const block = (w, h, d, x, y, z, m = plastic, r = 0.02) => { const o = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, r), m); o.position.set(x, y, z); root.add(o); return o; };
  block(0.94, 0.66, 0.12, 0, 1.18, -0.37, plastic, 0.05); block(0.7, 0.48, 0.2, 0, 1.18, -0.5, plastic, 0.08);   // Röhrenmonitor
  block(0.84, 0.54, 0.02, 0, 1.19, -0.313, dark, 0.008); block(0.18, 0.1, 0.16, 0, 0.83, -0.4); block(0.4, 0.035, 0.26, 0, 0.77, -0.4);
  block(1.5, 0.06, 0.55, 0.14, 0.5, -0.37, wood); for (const x of [-0.55, 0.83]) for (const z of [-0.6, -0.14]) block(0.06, 0.48, 0.06, x, 0.24, z, dark);
  block(0.2, 0.46, 0.4, 0.71, 0.76, -0.4);                                     // Rechner
  for (let i = 0; i < 6; i++) block(0.14, 0.008, 0.005, 0.71, 0.68 + i * 0.022, -0.197, dark, 0.002);
  const leds = [0x30ff60, 0xffa020].map((c, i) => { const l = new THREE.Mesh(new THREE.SphereGeometry(0.01), new THREE.MeshBasicMaterial({ color: c })); l.position.set(0.66 + i * 0.05, 0.92, -0.195); root.add(l); return l; });
  const cable = new THREE.CatmullRomCurve3([[0.3, 0.72, -0.5], [0.5, 0.56, -0.62], [0.66, 0.66, -0.6]].map(p => new THREE.Vector3(...p)));
  root.add(new THREE.Mesh(new THREE.TubeGeometry(cable, 20, 0.012, 8), dark));
  const glow = new THREE.PointLight(0x40ff80, 0.8, 2.5); glow.position.set(0, 1.15, -0.05); root.add(glow, screen.mesh, board.mesh);
  board.mesh.material = dark;
  const tray = new THREE.Mesh(new RoundedBoxGeometry(PW + 0.06, PH + 0.06, 0.05, 3, 0.02), plastic); tray.position.z = -0.028; board.mesh.add(tray);

  const keys = ROWS.flatMap((row, r) => {
    const w = (W - 20) / (r === 0 ? 6 : r === 5 ? 1 : 10);
    const x0 = 10 + (r > 0 && r < 5 ? (10 - row.length) * w / 2 : 0);
    return row.map((k, i) => ({ k, x: x0 + i * w, y: 10 + r * 97, w: w - 8, h: 88 }));
  });
  for (const key of keys) {
    const cw = Math.round(key.w / key.h * 96), c = panel(cw, 96, key.w / W * PW, key.h / H * PH), side = new THREE.Mesh(new RoundedBoxGeometry(key.w / W * PW, key.h / H * PH, 0.024, 2, 0.006), plastic);
    c.mesh.position.set(((key.x + key.w / 2) / W - 0.5) * PW, (0.5 - (key.y + key.h / 2) / H) * PH, 0.016); side.position.z = -0.0125; c.mesh.add(side); board.mesh.add(c.mesh);
    key.cap = { ...c, w: cw };
  }
  setInterval(() => leds[1].visible = Math.random() > 0.4, 180);
  let tab = 'NAME', text = '', channel = 0, rgb = [5, 3, 2], info = '', flash = null;

  function draw() {
    const b = board.g; b.fillStyle = '#1b1b20'; b.fillRect(0, 0, W, H);
    b.textAlign = 'center'; b.textBaseline = 'middle';
    for (const key of keys) {
      const c = key.cap, g = c.g, down = key === flash;
      g.fillStyle = down ? '#ffd35a' : key.k === tab ? '#2f7ad0' : '#d8d0bc'; g.fillRect(0, 0, c.w, 96);
      g.fillStyle = down || key.k !== tab ? '#222' : '#fff'; g.font = `bold ${key.k.length > 1 ? 30 : 52}px monospace`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(key.k, c.w / 2, 50); c.tex.needsUpdate = true; c.mesh.position.z = down ? 0.006 : 0.016;
    }
    const me = api.get(), g = screen.g; g.fillStyle = '#031a08'; g.fillRect(0, 0, 800, 500);
    g.fillStyle = '#4dff7a'; g.font = 'bold 38px monospace';
    const lines = {
      NAME: ['NAME', `Jetzt: ${me.name || '-'}`, `Neu: ${text}_`, 'Tippen, dann ENTER'],
      FARBE: ['FARBE', ...['R = Rot', 'G = Grün', 'B = Blau'].map((n, i) => `${i === channel ? '>' : ' '} ${n}: ${rgb[i]}`), 'Buchstabe, dann Zahl 0-9'],
      RAUM: ['RAUM', `Jetzt: ${me.room || 'keiner'}`, `Code: ${text}_`, 'Code tippen, dann ENTER'],
      MAP: ['MAP', `Jetzt: ${api.info().map}`, '1 Wald  2 Mine', '3 Frost  4 Sumpf', '5 Erzmine'],
      BOTS: ['BOTS', `Jetzt: ${api.info().bots}`, '1 = aus', '2 = Infektion', '3 = Gestaltwandler'],
      DREHEN: ['DREHEN', `Jetzt: ${me.turn}`, '1 = in Schritten', '2 = fließend', '3 = aus']
    }[tab];
    [...lines, info].forEach((l, i) => g.fillText(l, 30, 60 + i * 70, 640));
    g.fillStyle = 'rgba(0,0,0,0.3)'; for (let y = 0; y < 500; y += 6) g.fillRect(0, y, 800, 2);   // Bildzeilen
    if (tab === 'FARBE') { g.fillStyle = `rgb(${rgb.map(v => v * 28)})`; g.fillRect(660, 40, 110, 110); }
    screen.tex.needsUpdate = true;
  }
  function press(key) {
    const k = key.k; info = ''; flash = key;
    if (TABS.includes(k)) { tab = k; text = ''; }
    else if (tab === 'FARBE') {
      if ('RGB'.includes(k) && k.length === 1) channel = 'RGB'.indexOf(k);
      else if (/^\d$/.test(k)) { rgb[channel] = +k; api.setColor(rgb); info = 'Gespeichert'; }
    } else if (tab === 'MAP') { if (MAPIDS[k - 1]) api.setMap(MAPIDS[k - 1]); }
    else if (tab === 'BOTS') { if (BOTIDS[k - 1]) api.setBots(BOTIDS[k - 1]); }
    else if (tab === 'DREHEN') {
      const t = { 1: 'snap', 2: 'smooth', 3: 'off' }[k]; if (t) api.setTurn(t);
    } else if (k === '⌫') text = text.slice(0, -1);
    else if (k === 'ENTER') {
      if (text) { tab === 'NAME' ? api.setName(text) : api.join(text); info = tab === 'NAME' ? 'Gespeichert' : 'Verbinde…'; text = ''; }
    } else if (text.length < (tab === 'NAME' ? 16 : 8)) text += k;
    api.press(); draw();
    setTimeout(() => { if (flash === key) { flash = null; draw(); } }, 180);
  }
  const keyAt = (x, y) => keys.find(k => x >= k.x && x <= k.x + k.w && y >= k.y && y <= k.y + k.h);
  const local = new THREE.Vector3(), was = [false, false], ray = new THREE.Raycaster();
  let wait = 0;
  draw();
  return {
    draw,
    place() { root.position.set(-2.4, height(-2.4, -2.4), -2.4); root.rotation.y = Math.PI / 4; },
    // hands: Weltpositionen; eine Taste zählt erst wieder, wenn die Hand angehoben wurde
    touch(dt, hands) {
      wait -= dt;
      hands.forEach((h, i) => {
        board.mesh.worldToLocal(local.copy(h.p));
        const inside = Math.abs(local.x) < PW / 2 && Math.abs(local.y) < PH / 2;
        const down = inside && local.z < 0.04 && local.z > -0.1;
        if (down && !was[i] && wait <= 0) {
          const key = keyAt((local.x / PW + 0.5) * W, (0.5 - local.y / PH) * H);
          if (key) { press(key); wait = 0.2; }
        }
        was[i] = down || (was[i] && inside && local.z < 0.08);
      });
    },
    click(camera) {
      ray.setFromCamera(new THREE.Vector2(), camera); ray.far = 3;
      const hit = ray.intersectObject(board.mesh, false)[0]; if (!hit) return;
      const key = keyAt(hit.uv.x * W, (1 - hit.uv.y) * H); if (key) press(key);
    }
  };
}
