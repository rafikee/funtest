/* funtest — a generative pastel poster maker.
   Everything is deterministic from a seed string, so a poster can be shared by URL. */

const W = 1600;
const H = 2200;

const canvas = document.getElementById('poster');
const ctx = canvas.getContext('2d');
const metaEl = document.getElementById('meta');

/* ---------- deterministic randomness ---------- */

function hashSeed(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(a) {
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeRng(seed) {
  const next = mulberry32(hashSeed(seed));
  const r = {
    next,
    range: (a, b) => a + next() * (b - a),
    int: (a, b) => Math.floor(a + next() * (b - a + 1)),
    pick: (arr) => arr[Math.floor(next() * arr.length)],
    chance: (p) => next() < p,
    sign: () => (next() < 0.5 ? -1 : 1),
  };
  r.shuffle = (arr) => {
    const out = arr.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(next() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  };
  return r;
}

function newSeed() {
  const alphabet = 'abcdefghijkmnpqrstuvwxyz23456789';
  let s = '';
  const bytes = new Uint8Array(7);
  (window.crypto || window.msCrypto).getRandomValues(bytes);
  for (const b of bytes) s += alphabet[b % alphabet.length];
  return s;
}

/* ---------- color ---------- */

const PALETTES = [
  { name: 'Peach Sorbet', bg: '#fdf2e9', ink: '#5a463c', colors: ['#f7c6a3', '#f4a896', '#e8827c', '#f2ddc1', '#c9a5a0', '#e6b98f'] },
  { name: 'Sea Glass',    bg: '#eaf4f2', ink: '#37514e', colors: ['#a8d5cb', '#7fbfb4', '#cde8df', '#f2d6c4', '#8fb3c9', '#b9dfd2'] },
  { name: 'Lilac Hour',   bg: '#f3eff9', ink: '#493d5c', colors: ['#c9b8e8', '#e2cff0', '#a99bd4', '#f5d3e0', '#9dbbe0', '#d8c6ee'] },
  { name: 'Buttermilk',   bg: '#fbf6e6', ink: '#4f4834', colors: ['#f2dfa0', '#e9c97f', '#f7ebc6', '#bfd2a4', '#e5a97e', '#dcd39a'] },
  { name: 'Dawn Blush',   bg: '#fcf1f0', ink: '#563f43', colors: ['#f5c2c7', '#efa8b4', '#f9dcd6', '#c7c0e8', '#f0cfa3', '#e9b6bd'] },
  { name: 'Mint Paper',   bg: '#f0f6ec', ink: '#414f3d', colors: ['#bfdca8', '#9cc98d', '#ddebcd', '#f0d7b0', '#a9c9d8', '#cfe3bb'] },
  { name: 'Sky Wash',     bg: '#eef4fa', ink: '#3a4a5e', colors: ['#b4cfe8', '#8fb6da', '#d8e7f3', '#f3cfc6', '#c3bfe3', '#a6c5e0'] },
  { name: 'Clay Garden',  bg: '#f8f1ec', ink: '#54423a', colors: ['#e0b5a0', '#cf9880', '#f1ddd0', '#adc2ac', '#e8cfa5', '#d6a793'] },
];

function parseColor(c) {
  if (c[0] === '#') {
    const n = parseInt(c.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  const m = c.match(/-?\d+(?:\.\d+)?/g);
  return [Number(m[0]), Number(m[1]), Number(m[2])];
}

function rgba(color, a) {
  const [r, g, b] = parseColor(color);
  return `rgba(${r},${g},${b},${a})`;
}

function mix(colorA, colorB, t) {
  const a = parseColor(colorA);
  const b = parseColor(colorB);
  const u = Math.max(0, Math.min(1, t));
  const c = a.map((v, i) => Math.round(v + (b[i] - v) * u));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

/* ---------- titles ---------- */

const ADJECTIVES = ['Soft', 'Quiet', 'Slow', 'Warm', 'Pale', 'Faint', 'Sweet', 'Idle', 'Hushed', 'Drifting',
  'Folded', 'Sunlit', 'Paper', 'Velvet', 'Muted', 'Gentle', 'Low', 'Distant', 'Open', 'Second'];
const NOUNS = ['Meridian', 'Harbor', 'Orchard', 'Meadow', 'Lantern', 'Terrace', 'Current', 'Awning', 'Alcove',
  'Garden', 'Signal', 'Window', 'Passage', 'Tide', 'Canopy', 'Prairie', 'Cove', 'Atrium', 'Basin', 'Veranda'];

/* ---------- geometry helpers ---------- */

function mid(a, b) {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

function blobPath(c, pts) {
  const n = pts.length;
  const start = mid(pts[n - 1], pts[0]);
  c.beginPath();
  c.moveTo(start.x, start.y);
  for (let i = 0; i < n; i++) {
    const cur = pts[i];
    const m = mid(cur, pts[(i + 1) % n]);
    c.quadraticCurveTo(cur.x, cur.y, m.x, m.y);
  }
  c.closePath();
}

function scratch(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.ceil(w);
  c.height = Math.ceil(h);
  return c;
}

function wedge(c, cx, cy, r, from, to) {
  c.beginPath();
  c.moveTo(cx, cy);
  c.arc(cx, cy, r, from, to);
  c.closePath();
  c.fill();
}

/* ---------- compositions ---------- */

function drawTruchet(c, R, rng, p) {
  const cols = rng.int(4, 8);
  const cell = R.w / cols;
  const rows = Math.ceil(R.h / cell);
  const pool = rng.shuffle(p.colors);
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const x = R.x + col * cell;
      const y = R.y + row * cell;
      c.fillStyle = mix(rng.pick(pool), '#ffffff', rng.range(0.35, 0.7));
      c.fillRect(x, y, cell + 1, cell + 1);
      const corner = rng.int(0, 3);
      const cx = x + (corner === 1 || corner === 2 ? cell : 0);
      const cy = y + (corner >= 2 ? cell : 0);
      c.fillStyle = rng.pick(pool);
      c.save();
      c.beginPath();
      c.rect(x, y, cell, cell);
      c.clip();
      c.beginPath();
      c.arc(cx, cy, cell * rng.pick([1, 1, 0.62]), 0, Math.PI * 2);
      c.fill();
      if (rng.chance(0.45)) {
        c.fillStyle = rgba(rng.pick(pool), 0.85);
        c.beginPath();
        c.arc(x + cell - (cx - x), y + cell - (cy - y), cell * 0.34, 0, Math.PI * 2);
        c.fill();
      }
      c.restore();
    }
  }
}

const ARC_ANCHORS = [
  { x: 0.5, y: 1.0, rot: Math.PI },      // sits on the bottom edge, opens upward
  { x: 0.0, y: 0.5, rot: -Math.PI / 2 }, // left edge, opens right
  { x: 1.0, y: 0.5, rot: Math.PI / 2 },  // right edge, opens left
  { x: 0.5, y: 0.0, rot: 0 },            // top edge, opens down
  { x: 0.5, y: 0.55, rot: null },        // free-floating in the middle
];

function drawArcs(c, R, rng, p) {
  const groups = rng.int(2, 3);
  const anchors = rng.shuffle(ARC_ANCHORS).slice(0, groups);
  for (const a of anchors) {
    const cx = R.x + (a.x + rng.range(-0.12, 0.12)) * R.w;
    const cy = R.y + (a.y + rng.range(-0.1, 0.1)) * R.h;
    const maxR = rng.range(0.42, 0.85) * R.w;
    const rings = rng.int(3, 7);
    const rot = a.rot === null ? rng.pick([0, Math.PI / 2, Math.PI, -Math.PI / 2]) : a.rot;
    const pool = rng.shuffle(p.colors);
    // Each group is flattened on its own buffer first. A group of 7 rings drawn straight
    // onto the sheet would multiply seven deep at the centre and come out near-black; this
    // way the rings sit beside each other and only whole groups blend where they cross.
    const buf = scratch(R.w, R.h);
    const bc = buf.getContext('2d');
    for (let i = rings; i >= 1; i--) {
      bc.fillStyle = pool[i % pool.length];
      wedge(bc, cx - R.x, cy - R.y, (maxR * i) / rings, rot, rot + Math.PI);
    }
    c.drawImage(buf, R.x, R.y);
  }
}

function drawBlobs(c, R, rng, p) {
  const n = rng.int(4, 8);
  for (let i = 0; i < n; i++) {
    const cx = R.x + rng.range(0.1, 0.9) * R.w;
    const cy = R.y + rng.range(0.1, 0.9) * R.h;
    const base = rng.range(0.13, 0.32) * R.w;
    const steps = rng.int(6, 11);
    const wobble = rng.range(0.12, 0.4);
    const pts = [];
    for (let s = 0; s < steps; s++) {
      const a = (s / steps) * Math.PI * 2;
      const r = base * (1 + rng.range(-wobble, wobble));
      pts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r * rng.range(0.85, 1.15) });
    }
    c.fillStyle = rng.pick(p.colors);
    blobPath(c, pts);
    c.fill();
  }
}

function drawHills(c, R, rng, p) {
  const sky = c.createLinearGradient(0, R.y, 0, R.y + R.h);
  const top = rng.pick(p.colors);
  sky.addColorStop(0, mix(top, '#ffffff', 0.55));
  sky.addColorStop(1, mix(top, '#ffffff', 0.85));
  c.fillStyle = sky;
  c.fillRect(R.x, R.y, R.w, R.h);

  c.fillStyle = mix(rng.pick(p.colors), '#ffffff', 0.15);
  c.beginPath();
  c.arc(R.x + rng.range(0.2, 0.8) * R.w, R.y + rng.range(0.12, 0.3) * R.h, R.w * rng.range(0.08, 0.16), 0, Math.PI * 2);
  c.fill();

  const layers = rng.int(4, 8);
  const pool = rng.shuffle(p.colors);
  for (let i = 0; i < layers; i++) {
    const t = i / (layers - 1);
    const baseY = R.y + R.h * (0.32 + 0.68 * t);
    const amp = R.h * rng.range(0.02, 0.075);
    const freq = rng.range(1.2, 3.4);
    const phase = rng.range(0, Math.PI * 2);
    c.fillStyle = mix(pool[i % pool.length], '#ffffff', Math.max(0, 0.45 - t * 0.5));
    c.beginPath();
    c.moveTo(R.x, R.y + R.h);
    for (let x = 0; x <= R.w; x += 8) {
      const u = x / R.w;
      const y = baseY + Math.sin(u * freq * Math.PI * 2 + phase) * amp + Math.sin(u * freq * 3.7 + phase) * amp * 0.3;
      c.lineTo(R.x + x, y);
    }
    c.lineTo(R.x + R.w, R.y + R.h);
    c.closePath();
    c.fill();
  }
}

function drawBauhaus(c, R, rng, p) {
  const cols = rng.int(3, 5);
  const rows = rng.int(4, 6);
  const cw = R.w / cols;
  const ch = R.h / rows;
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const x = R.x + col * cw;
      const y = R.y + row * ch;
      const s = Math.min(cw, ch) * rng.range(0.6, 0.98);
      const cx = x + cw / 2;
      const cy = y + ch / 2;
      c.fillStyle = rng.pick(p.colors);
      const motif = rng.int(0, 4);
      const rot = rng.pick([0, Math.PI / 2, Math.PI, -Math.PI / 2]);
      c.save();
      c.translate(cx, cy);
      c.rotate(rot);
      if (motif === 0) {
        c.beginPath();
        c.arc(0, 0, s / 2, 0, Math.PI * 2);
        c.fill();
      } else if (motif === 1) {
        wedge(c, 0, s / 2, s, Math.PI, Math.PI * 2);
      } else if (motif === 2) {
        wedge(c, -s / 2, -s / 2, s, 0, Math.PI / 2);
      } else if (motif === 3) {
        c.fillRect(-s / 2, -s / 6, s, s / 3);
      } else {
        c.beginPath();
        c.moveTo(-s / 2, s / 2);
        c.lineTo(s / 2, s / 2);
        c.lineTo(0, -s / 2);
        c.closePath();
        c.fill();
      }
      c.restore();
    }
  }
}

function drawRibbons(c, R, rng, p) {
  const n = rng.int(3, 7);
  c.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const y0 = R.y + rng.range(0.05, 0.95) * R.h;
    const y1 = R.y + rng.range(0.05, 0.95) * R.h;
    c.strokeStyle = rng.pick(p.colors);
    c.lineWidth = R.w * rng.range(0.05, 0.15);
    c.beginPath();
    c.moveTo(R.x - R.w * 0.05, y0);
    c.bezierCurveTo(
      R.x + R.w * 0.3, R.y + rng.range(0, 1) * R.h,
      R.x + R.w * 0.7, R.y + rng.range(0, 1) * R.h,
      R.x + R.w * 1.05, y1
    );
    c.stroke();
  }
}

/* `lift` is how far the palette is mixed toward white before drawing. Compositions that
   stack many translucent layers need a bigger lift, or multiply blending walks the
   overlaps out of pastel and into mud. */
const COMPOSITIONS = [
  { name: 'Truchet', draw: drawTruchet, blend: 'multiply', lift: 0.1 },
  { name: 'Arcs', draw: drawArcs, blend: 'multiply', lift: 0.22 },
  { name: 'Blobs', draw: drawBlobs, blend: 'multiply', lift: 0.28 },
  { name: 'Horizon', draw: drawHills, blend: 'source-over', lift: 0 },
  { name: 'Grid', draw: drawBauhaus, blend: 'multiply', lift: 0.18 },
  { name: 'Ribbons', draw: drawRibbons, blend: 'multiply', lift: 0.22 },
];

/* ---------- texture ---------- */

let grainPattern = null;

function getGrain() {
  if (grainPattern) return grainPattern;
  const size = 220;
  const g = document.createElement('canvas');
  g.width = g.height = size;
  const gc = g.getContext('2d');
  const img = gc.createImageData(size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = Math.random() < 0.5 ? 0 : 255;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = Math.random() * 26;
  }
  gc.putImageData(img, 0, 0);
  grainPattern = ctx.createPattern(g, 'repeat');
  return grainPattern;
}

/* ---------- the poster ---------- */

function render(seed) {
  const rng = makeRng(seed);
  const palette = rng.pick(PALETTES);
  const comp = rng.pick(COMPOSITIONS);
  const title = `${rng.pick(ADJECTIVES)} ${rng.pick(NOUNS)}`;
  const edition = rng.int(1, 99);

  const margin = W * 0.075;
  const R = { x: margin, y: H * 0.065, w: W - margin * 2, h: H * 0.755 };

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;

  // paper
  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, W, H);

  // art region
  ctx.save();
  ctx.beginPath();
  ctx.rect(R.x, R.y, R.w, R.h);
  ctx.clip();

  ctx.fillStyle = mix(palette.bg, '#ffffff', 0.6);
  ctx.fillRect(R.x, R.y, R.w, R.h);

  for (let i = 0; i < 2; i++) {
    const grad = ctx.createRadialGradient(
      R.x + rng.range(0, 1) * R.w, R.y + rng.range(0, 1) * R.h, 0,
      R.x + rng.range(0, 1) * R.w, R.y + rng.range(0, 1) * R.h, R.w * rng.range(0.6, 1.2)
    );
    const wash = rng.pick(palette.colors);
    grad.addColorStop(0, rgba(wash, 0.5));
    grad.addColorStop(1, rgba(wash, 0));
    ctx.fillStyle = grad;
    ctx.fillRect(R.x, R.y, R.w, R.h);
  }

  const lifted = Object.assign({}, palette, {
    colors: palette.colors.map((col) => mix(col, '#ffffff', comp.lift)),
  });

  ctx.globalCompositeOperation = comp.blend;
  comp.draw(ctx, R, rng, lifted);

  ctx.globalCompositeOperation = 'multiply';
  if (rng.chance(0.35)) {
    const dots = rng.int(30, 110);
    for (let i = 0; i < dots; i++) {
      ctx.fillStyle = rgba(rng.pick(lifted.colors), rng.range(0.25, 0.6));
      ctx.beginPath();
      ctx.arc(R.x + rng.next() * R.w, R.y + rng.next() * R.h, R.w * rng.range(0.004, 0.014), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.globalCompositeOperation = 'source-over';

  // soft inner vignette so the art sits back from the edge
  const vig = ctx.createLinearGradient(R.x, R.y, R.x, R.y + R.h);
  vig.addColorStop(0, 'rgba(255,255,255,0.28)');
  vig.addColorStop(0.4, 'rgba(255,255,255,0)');
  ctx.fillStyle = vig;
  ctx.fillRect(R.x, R.y, R.w, R.h);
  ctx.restore();

  ctx.strokeStyle = rgba(palette.ink, 0.1);
  ctx.lineWidth = 2;
  ctx.strokeRect(R.x + 1, R.y + 1, R.w - 2, R.h - 2);

  // caption
  const capY = R.y + R.h;
  ctx.textAlign = 'center';
  ctx.fillStyle = palette.ink;
  ctx.font = `500 ${Math.round(W * 0.046)}px Georgia, "Times New Roman", serif`;
  ctx.fillText(title, W / 2, capY + H * 0.058);

  ctx.fillStyle = rgba(palette.ink, 0.62);
  ctx.font = `${Math.round(W * 0.019)}px ui-sans-serif, -apple-system, "Segoe UI", Helvetica, Arial, sans-serif`;
  const sub = `${palette.name.toUpperCase()} · ${comp.name.toUpperCase()} · NO. ${edition}`;
  if ('letterSpacing' in ctx) {
    ctx.letterSpacing = `${Math.round(W * 0.006)}px`;
    ctx.fillText(sub, W / 2, capY + H * 0.087);
    ctx.letterSpacing = '0px';
  } else {
    ctx.fillText(spaced(sub), W / 2, capY + H * 0.087);
  }

  ctx.fillStyle = rgba(palette.ink, 0.38);
  ctx.font = `${Math.round(W * 0.0155)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  ctx.fillText(`funtest.barada.dev / ${seed}`, W / 2, capY + H * 0.115);

  // grain over the whole sheet
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = getGrain();
  ctx.fillRect(0, 0, W, H);
  ctx.globalAlpha = 1;

  return { title, palette, comp, edition };
}

function spaced(s) {
  return s.split('').join(' ');
}

/* ---------- page wiring ---------- */

let current = null;

function show(seed, pushHash) {
  canvas.classList.add('swap');
  window.setTimeout(() => {
    current = render(seed);
    current.seed = seed;
    canvas.classList.remove('swap');
    metaEl.textContent = `${current.title} · ${current.palette.name} · seed ${seed}`;
    canvas.setAttribute('aria-label', `${current.title}, a generated pastel poster in the ${current.palette.name} palette`);
    document.body.style.background = mix(current.palette.bg, '#ffffff', 0.25);
    document.documentElement.style.setProperty('--accent', current.palette.colors[0]);
    document.documentElement.style.setProperty('--ink', current.palette.ink);
    if (pushHash) history.replaceState(null, '', '#' + seed);
  }, 140);
}

function reroll() {
  show(newSeed(), true);
}

document.getElementById('reroll').addEventListener('click', reroll);

document.getElementById('download').addEventListener('click', () => {
  canvas.toBlob((blob) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `funtest-${current.seed}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }, 'image/png');
});

const shareBtn = document.getElementById('share');
shareBtn.addEventListener('click', async () => {
  const url = location.origin + location.pathname + '#' + current.seed;
  try {
    await navigator.clipboard.writeText(url);
    flash(shareBtn, 'Copied');
  } catch (err) {
    prompt('Copy this link:', url);
  }
});

function flash(btn, text) {
  const original = btn.textContent;
  btn.textContent = text;
  btn.disabled = true;
  setTimeout(() => {
    btn.textContent = original;
    btn.disabled = false;
  }, 1300);
}

document.addEventListener('keydown', (e) => {
  if (e.code === 'Space' && !/^(BUTTON|INPUT|TEXTAREA)$/.test(document.activeElement.tagName)) {
    e.preventDefault();
    reroll();
  }
});

window.addEventListener('hashchange', () => {
  const seed = location.hash.slice(1);
  if (seed && current && seed !== current.seed) show(seed, false);
});

const initial = location.hash.slice(1) || newSeed();
show(initial, true);
