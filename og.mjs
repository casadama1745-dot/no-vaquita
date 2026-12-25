/* og.mjs — 페이지마다 다른 공유 그림(1200×630 png)을 그린다.
   브라우저도 외부 패키지도 쓰지 않는다: 저장소의 글꼴 파일에서 글자 테두리를 읽어 직접 칠하고 png 로 싼다.
   원고지에 그 페이지의 이름을 적고, 지운 이름이면 빨간 색연필로 긋는다. */
import fs from "node:fs";
import zlib from "node:zlib";
import { at } from "./match.mjs";
import NV from "./core.js";

const W = 1200, H = 630;
const RGB = { sheet: [255, 255, 255], desk: [221, 227, 220], line: [156, 195, 165], ink: [31, 36, 33], soft: [86, 96, 90], red: [212, 50, 43] };

// ---------- 글꼴 (woff 1.0, 트루타입 테두리) ----------
class Font {
  constructor(...files) { this.parts = files.map(f => this.open(at(f))); this.cache = new Map(); }
  open(f) {
    const b = fs.readFileSync(f), t = {}; for (let i = 0; i < b.readUInt16BE(12); i++) { const o = 44 + i * 20, raw = b.subarray(b.readUInt32BE(o + 4), b.readUInt32BE(o + 4) + b.readUInt32BE(o + 8)); t[b.toString("latin1", o, o + 4)] = raw.length < b.readUInt32BE(o + 12) ? zlib.inflateSync(raw) : raw; }
    const c = t.cmap, off = c.readUInt32BE(8), n = c.readUInt16BE(off + 6) / 2, map = new Map();
    for (let s = 0; s < n; s++) { const e = c.readUInt16BE(off + 14 + s * 2), a = c.readUInt16BE(off + 16 + n * 2 + s * 2), d = c.readUInt16BE(off + 16 + n * 4 + s * 2); for (let k = a; k <= e && k < 0xffff; k++) map.set(k, (k + d) & 0xffff); }
    return { t, map };
  }
  glyph(ch) {
    if (this.cache.has(ch)) return this.cache.get(ch);
    const p = this.parts.find(x => x.map.has(ch.codePointAt(0))); let out = { adv: .5, lines: [] };
    if (p) {
      const g = p.map.get(ch.codePointAt(0)), a = p.t.loca.readUInt32BE(g * 4), z = p.t.loca.readUInt32BE(g * 4 + 4), d = p.t.glyf.subarray(a, z); out = { adv: p.t.hmtx.readUInt16BE(g * 4) / 1000, lines: [] };
      if (d.length) {
        const nc = d.readInt16BE(0), ends = []; let q = 10; for (let i = 0; i < nc; i++, q += 2) ends.push(d.readUInt16BE(q)); q += 2 + d.readUInt16BE(q);
        const np = ends[nc - 1] + 1, fl = []; while (fl.length < np) { const x = d[q++]; fl.push(x); if (x & 8) { let r = d[q++]; while (r--) fl.push(x); } }
        const read = (s, m) => { const o = []; let v = 0; for (const f of fl) { if (f & s) { const k = d[q++]; v += f & m ? k : -k; } else if (!(f & m)) { v += d.readInt16BE(q); q += 2; } o.push(v / 1000); } return o; };
        const xs = read(2, 16), ys = read(4, 32); let s = 0;
        for (const e of ends) { // 2차 곡선을 짧은 직선으로
          const pt = []; for (let i = s; i <= e; i++) { const j = i === e ? s : i + 1; pt.push([xs[i], ys[i], fl[i] & 1]); if (!(fl[i] & 1) && !(fl[j] & 1)) pt.push([(xs[i] + xs[j]) / 2, (ys[i] + ys[j]) / 2, 1]); } s = e + 1;
          const k0 = pt.findIndex(v => v[2]); if (k0 < 0) continue; const r = [...pt.slice(k0), ...pt.slice(0, k0), pt[k0]]; let c = r[0];
          for (let i = 1; i < r.length; i++) { if (r[i][2]) { out.lines.push([c[0], c[1], r[i][0], r[i][1]]); c = r[i]; } else { const m = r[i], z2 = r[++i]; let px = c[0], py = c[1]; for (let k = 1; k <= 6; k++) { const u = k / 6, x = (1 - u) ** 2 * c[0] + 2 * u * (1 - u) * m[0] + u * u * z2[0], y = (1 - u) ** 2 * c[1] + 2 * u * (1 - u) * m[1] + u * u * z2[1]; out.lines.push([px, py, x, y]); px = x; py = y; } c = z2; } }
        }
      }
    }
    this.cache.set(ch, out); return out;
  }
  width(s, size, ls = 0) { return [...s].reduce((a, c) => a + this.glyph(c).adv * size + ls, 0); }
}
let names, text, bold; const fonts = () => { names = names || new Font("names-1.woff", "names-2.woff"); text = text || new Font("text-1.woff", "text-2.woff"); bold = bold || new Font("bold-1.woff", "bold-2.woff"); };

// ---------- 칠하기 ----------
class Paper {
  constructor(bg) { this.p = new Uint8Array(W * H * 3); for (let i = 0; i < W * H; i++) this.p.set(bg, i * 3); }
  dot(x, y, c, a) { if (x < 0 || y < 0 || x >= W || y >= H || a <= 0) return; const i = (y * W + x) * 3; a = Math.min(1, a); for (let k = 0; k < 3; k++) this.p[i + k] += (c[k] - this.p[i + k]) * a; }
  rub(x, y, c, a) { if (x < 0 || y < 0 || x >= W || y >= H || a <= 0) return; const i = (y * W + x) * 3; for (let k = 0; k < 3; k++) this.p[i + k] += (this.p[i + k] * c[k] / 255 - this.p[i + k]) * a; }   // 색연필은 밑의 글씨가 비친다
  rect(x, y, w, h, c, a = 1) { for (let v = Math.max(0, y); v < Math.min(H, y + h); v++) for (let u = Math.max(0, x); u < Math.min(W, x + w); u++) this.dot(u, v, c, a); }
  glyph(f, ch, x, y, size, c, a = 1) { // 덮인 넓이를 쌓아 부드럽게 칠한다
    const { lines } = f.glyph(ch); if (!lines.length) return; let x0 = 9, x1 = -9, y0 = 9, y1 = -9; for (const l of lines) { x0 = Math.min(x0, l[0], l[2]); x1 = Math.max(x1, l[0], l[2]); y0 = Math.min(y0, l[1], l[3]); y1 = Math.max(y1, l[1], l[3]); }
    const ox = Math.floor(x + x0 * size) - 1, oy = Math.floor(y - y1 * size) - 1, w = Math.ceil((x1 - x0) * size) + 4, h = Math.ceil((y1 - y0) * size) + 4, acc = new Float32Array(w * h + 2);
    for (const l of lines) {
      let ax = x + l[0] * size - ox, ay = y - l[1] * size - oy, bx = x + l[2] * size - ox, by = y - l[3] * size - oy, dir = 1; if (ay === by) continue; if (ay > by) { [ax, ay, bx, by] = [bx, by, ax, ay]; dir = -1; }
      const s = (bx - ax) / (by - ay); let cx = ax;
      for (let v = Math.floor(ay); v < Math.min(h, Math.ceil(by)); v++) {
        const dy = Math.min(v + 1, by) - Math.max(v, ay), nx = cx + s * dy, d = dy * dir, lo = Math.min(cx, nx), hi = Math.max(cx, nx), li = Math.floor(lo), hc = Math.ceil(hi), o = v * w;
        if (hc <= li + 1) { const m = (cx + nx) / 2 - li; acc[o + li] += d - d * m; acc[o + li + 1] += d * m; }
        else { const r = 1 / (hi - lo), f0 = lo - li, a0 = .5 * r * (1 - f0) ** 2, f1 = hi - hc + 1, am = .5 * r * f1 * f1; acc[o + li] += d * a0; if (hc === li + 2) acc[o + li + 1] += d * (1 - a0 - am); else { const a1 = r * (1.5 - f0); acc[o + li + 1] += d * (a1 - a0); for (let q = li + 2; q < hc - 1; q++) acc[o + q] += d * r; acc[o + hc - 1] += d * (1 - (a1 + (hc - li - 3) * r) - am); } acc[o + hc] += d * am; }
        cx = nx;
      }
    }
    for (let v = 0; v < h; v++) { let sum = 0; for (let u = 0; u < w; u++) { sum += acc[v * w + u]; const k = Math.min(1, Math.abs(sum)); if (k > .02) this.dot(ox + u, oy + v, c, k * a); } }
  }
  write(f, s, x, y, size, c, ls = 0) { for (const ch of s) { this.glyph(f, ch, x, y, size, c); x += f.glyph(ch).adv * size + ls; } return x; }
  // 색연필: 가운데는 진하고 종이 결을 따라 드문드문 비는 띠
  wax(x0, x1, y, half, seed) { stroke(x0, x1, y, half, seed, (x, v, a) => this.rub(x, v, RGB.red, a)); }
  png() { // 색 수를 줄여 팔레트 png 로 (한 장 20KB 안팎)
    // 바탕·선·글씨의 바탕색은 그대로 두고, 가장자리의 중간색만 뭉뚱그린다
    const out = new Uint8Array((W + 1) * H), base = Object.values(RGB).map(c => c[0] << 16 | c[1] << 8 | c[2]), P = this.p; let idx, pal;
    for (let bits = 5; ; bits--) {
      const m = 255 / ((1 << bits) - 1), near = v => Math.round(Math.round(v / m) * m), map = new Map(base.map((c, i) => [c, i])); idx = new Uint8Array(W * H); let ok = true;
      for (let i = 0; i < W * H; i++) { const r = P[i * 3], g = P[i * 3 + 1], b = P[i * 3 + 2]; let n = map.get(r << 16 | g << 8 | b); if (n === undefined || n >= base.length) { const key = near(r) << 16 | near(g) << 8 | near(b); n = map.get(key); if (n === undefined) { if (map.size === 256) { ok = false; break; } n = map.size; map.set(key, n); } } idx[i] = n; }
      if (ok) { pal = [...map.keys()].flatMap(k => [k >> 16, k >> 8 & 255, k & 255]); break; }
    }
    for (let y = 0; y < H; y++) out.set(idx.subarray(y * W, y * W + W), y * (W + 1) + 1);
    return pack(W, H, pal, out);
  }
}
function pack(w, h, pal, raw, alpha) {
  const chunk = (t, d) => { const b = Buffer.alloc(d.length + 12); b.writeUInt32BE(d.length, 0); b.write(t, 4, "latin1"); Buffer.from(d).copy(b, 8); b.writeUInt32BE(zlib.crc32(b.subarray(4, d.length + 8)), d.length + 8); return b; };
  const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 3;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("PLTE", Uint8Array.from(pal)), ...(alpha ? [chunk("tRNS", Uint8Array.from(alpha))] : []), chunk("IDAT", zlib.deflateSync(raw, { level: 9 })), chunk("IEND", [])]);
}
function stroke(x0, x1, y, half, seed, put) {
  const r = NV.rng(seed), tilt = -(half * .5 + r() * half * .4), wob = Array.from({ length: 24 }, () => (r() - .5) * half * .35), G = 64, grain = Array.from({ length: G * G }, () => r()), streak = Array.from({ length: 90 }, () => r());
  const noise = (u, v) => { const i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j, g = (a, b) => grain[((b % G + G) % G) * G + (a % G + G) % G]; return (g(i, j) * (1 - fu) + g(i + 1, j) * fu) * (1 - fv) + (g(i, j + 1) * (1 - fu) + g(i + 1, j + 1) * fu) * fv; };
  for (let x = Math.floor(x0 - half); x < x1 + half; x++) {
    const t = (x - x0) / (x1 - x0), k = Math.max(0, Math.min(22.99, t * 23)), i = Math.floor(k), mid = y + tilt * (t - .5) * 2 + wob[i] + (wob[i + 1] - wob[i]) * (k - i), end = Math.min(1, (x - x0 + half) / half, (x1 + half - x) / half);
    for (let v = Math.floor(mid - half * 1.2); v < mid + half * 1.2; v++) { const e = (v - mid) / half, edge = Math.max(0, 1 - Math.abs(e) ** 3); if (!edge) continue; const s = streak[Math.floor((e + 1.2) * 34)] || 0, n = noise(x / 2.1, v / 1.7) * .62 + noise(x / 9 + 31, v / 1.3) * .38; put(x, v, Math.max(0, Math.min(.96, (edge * .8 + s * .25 + n * .9 - .62) * 1.9)) * Math.max(0, end)); }
  }
}
/* 화면의 이름 위에 얹을 색연필 줄 (바탕이 비치는 png). 칸 수가 비슷한 것을 골라 쓴다 */
export function wax(cells, seed) {
  const w = Math.round(cells * 96 + 24), h = 60, L = 16, raw = new Uint8Array((w + 1) * h);
  stroke(20, w - 20, h / 2, 13, seed, (x, v, a) => { if (x >= 0 && x < w && v >= 0 && v < h) raw[v * (w + 1) + 1 + x] = Math.round(a * L); });
  return pack(w, h, Array.from({ length: L + 1 }, () => RGB.red).flat(), raw, Array.from({ length: L + 1 }, (_, i) => Math.round(i / L * 255)));
}

/* 그림 한 장. words: [[글자, 지움?]] 원고지에 이어 적는다 · line: 아래 띠의 굵은 글 · src: 출처와 측정 주 */
export function card({ words, line, src }) {
  fonts();
  const p = new Paper(RGB.sheet), cells = []; words.forEach(([w, cut], i) => { if (i) cells.push([" ", 0]); for (const c of w) cells.push([c, cut ? i + 1 : 0]); });
  // 칸 크기: 넉 줄 안에 들어가는 가장 큰 칸
  let col, c, gap, room = 452; for (col of [6, 8, 10, 12, 15, 20]) { c = W / col; gap = c * .16; let n = 0, r = 1; for (const [ch] of cells) { if (n === col) { n = 0; r++; if (ch === " ") continue; } n++; } if (r * (c + gap) <= room) break; }
  const pitch = c + gap, rows = Math.max(1, Math.floor(room / pitch)), top = Math.round((room - rows * pitch + gap) / 2) || 0;
  for (let r = -1; r <= rows; r++) { const y = Math.round(top + r * pitch); p.rect(0, y, W, 2, RGB.line); p.rect(0, Math.round(y + c), W, 2, RGB.line); for (let i = 0; i <= col; i++) p.rect(Math.min(W - 2, Math.round(i * c)), y, 2, Math.round(c), RGB.line); }
  const size = c * .7, runs = {}; let x = 0, y = 0, lines = 1; { let n = 0; for (const [ch] of cells) { if (n === col) { n = 0; lines++; if (ch === " ") continue; } n++; } }
  y = Math.max(0, Math.floor((rows - lines) / 2));
  for (const [ch, cut] of cells) { if (x === col) { x = 0; y++; if (ch === " ") continue; } const g = names.glyph(ch), px = x * c + (c - g.adv * size) / 2, py = top + y * pitch + c * .5 + size * .37; if (ch !== " ") p.glyph(names, ch, px, py, size, RGB.ink); if (cut) { const k = cut + "|" + y; runs[k] = runs[k] || [x, x]; runs[k][1] = x; } x++; }
  for (const [k, [a, b]] of Object.entries(runs)) p.wax(a * c + c * .06, (b + 1) * c - c * .06, top + Number(k.split("|")[1]) * pitch + c * .53, Math.max(7, c * .085), NV.hash(k + words[0][0]));
  p.rect(0, room, W, H - room, RGB.desk);
  let fs1 = 42; while (fs1 > 24 && bold.width(line, fs1) > W - 96) fs1 -= 1;
  p.write(bold, line, 48, room + 78, fs1, RGB.ink); p.write(text, src, 48, room + 134, 27, RGB.soft);
  return p.png();
}
