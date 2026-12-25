/* qr.js — 안내문에 찍을 QR 코드. ISO/IEC 18004 규격을 보고 직접 쓴 것으로 외부 라이브러리를 쓰지 않는다.
   바이트 모드, 오류 복원 M, 1~20판. NV.qr("글") → 0/1 이차원 배열 */
(function (root) {
  "use strict";
  const NV = root.NV || (root.NV = {});
  const EC = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26];   // 묶음마다 붙는 복원 바이트
  const BL = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16];                 // 묶음 수
  const raw = v => { let r = (16 * v + 128) * v + 64; if (v > 1) { const a = Math.floor(v / 7) + 2; r -= (25 * a - 10) * a - 55; if (v > 6) r -= 36; } return r; };
  const cap = v => Math.floor(raw(v) / 8) - EC[v] * BL[v];

  // 갈루아체 GF(256)
  const E = new Uint8Array(512), L = new Uint8Array(256);
  for (let i = 0, x = 1; i < 255; i++) { E[i] = x; L[x] = i; x = x << 1 ^ (x > 127 ? 0x11d : 0); }
  for (let i = 255; i < 512; i++) E[i] = E[i - 255];
  const mul = (a, b) => a && b ? E[L[a] + L[b]] : 0;
  const gen = n => { let g = [1]; for (let i = 0; i < n; i++) { const h = new Array(g.length + 1).fill(0); g.forEach((c, j) => { h[j] ^= c; h[j + 1] ^= mul(c, E[i]); }); g = h; } return g; };
  const remainder = (data, n) => { const g = gen(n), r = new Array(n).fill(0); for (const d of data) { const f = d ^ r.shift(); r.push(0); for (let i = 0; i < n; i++) r[i] ^= mul(g[i + 1], f); } return r; };

  NV.qr = text => {
    const bytes = [...new TextEncoder().encode(text)];
    let v = 1; while (v <= 20 && 4 + (v < 10 ? 8 : 16) + bytes.length * 8 > cap(v) * 8) v++;
    if (v > 20) throw new Error("QR 에 담기에는 주소가 너무 깁니다");
    // 글 → 비트 → 바이트
    const bits = []; const put = (x, n) => { for (let i = n - 1; i >= 0; i--) bits.push(x >> i & 1); };
    put(4, 4); put(bytes.length, v < 10 ? 8 : 16); bytes.forEach(b => put(b, 8));
    const room = cap(v) * 8; put(0, Math.min(4, room - bits.length)); while (bits.length % 8) bits.push(0);
    const data = []; for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(""), 2));
    for (let p = 0xec; data.length < cap(v); p ^= 0xec ^ 0x11) data.push(p);
    // 묶음으로 나누고 섞기
    const nb = BL[v], total = Math.floor(raw(v) / 8), short = nb - total % nb, len = Math.floor(total / nb), blocks = [];
    for (let i = 0, k = 0; i < nb; i++) { const d = data.slice(k, k + len - EC[v] + (i < short ? 0 : 1)); k += d.length; blocks.push({ d, e: remainder(d, EC[v]) }); }
    const out = [];
    for (let i = 0; i <= len - EC[v]; i++) for (const b of blocks) if (i < b.d.length) out.push(b.d[i]);
    for (let i = 0; i < EC[v]; i++) for (const b of blocks) out.push(b.e[i]);
    // 판 그리기
    const S = v * 4 + 17, M = Array.from({ length: S }, () => new Array(S).fill(0)), F = Array.from({ length: S }, () => new Array(S).fill(false));
    const set = (x, y, d) => { M[y][x] = d ? 1 : 0; F[y][x] = true; };
    for (let i = 0; i < S; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
    const finder = (cx, cy) => { for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const x = cx + dx, y = cy + dy, r = Math.max(Math.abs(dx), Math.abs(dy)); if (x >= 0 && x < S && y >= 0 && y < S) set(x, y, r !== 2 && r !== 4); } };
    finder(3, 3); finder(S - 4, 3); finder(3, S - 4);
    const pos = []; if (v > 1) { const a = Math.floor(v / 7) + 2, step = Math.ceil((v * 4 + 4) / (a * 2 - 2)) * 2; for (let i = 0, p = S - 7; i < a - 1; i++, p -= step) pos.unshift(p); pos.unshift(6); }
    pos.forEach((x, i) => pos.forEach((y, j) => { if ((i === 0 && j === 0) || (i === 0 && j === pos.length - 1) || (i === pos.length - 1 && j === 0)) return; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(x + dx, y + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1); }));
    const format = mask => {
      const d = 0 << 3 | mask; let r = d; for (let i = 0; i < 10; i++) r = r << 1 ^ (r >> 9) * 0x537; const b = (d << 10 | r) ^ 0x5412, g = i => b >> i & 1;
      for (let i = 0; i <= 5; i++) set(8, i, g(i)); set(8, 7, g(6)); set(8, 8, g(7)); set(7, 8, g(8)); for (let i = 9; i < 15; i++) set(14 - i, 8, g(i));
      for (let i = 0; i < 8; i++) set(S - 1 - i, 8, g(i)); for (let i = 8; i < 15; i++) set(8, S - 15 + i, g(i)); set(8, S - 8, 1);
    };
    format(0);
    if (v > 6) { let r = v; for (let i = 0; i < 12; i++) r = r << 1 ^ (r >> 11) * 0x1f25; const b = v << 12 | r; for (let i = 0; i < 18; i++) { const x = S - 11 + i % 3, y = Math.floor(i / 3); set(x, y, b >> i & 1); set(y, x, b >> i & 1); } }
    let k = 0;
    for (let right = S - 1; right >= 1; right -= 2) { if (right === 6) right = 5; for (let t = 0; t < S; t++) for (let j = 0; j < 2; j++) { const x = right - j, y = (right + 1 & 2) === 0 ? S - 1 - t : t; if (!F[y][x] && k < out.length * 8) { M[y][x] = out[k >> 3] >> (7 - (k & 7)) & 1; k++; } } }
    const RULE = [(x, y) => (x + y) % 2, (x, y) => y % 2, x => x % 3, (x, y) => (x + y) % 3, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2, (x, y) => x * y % 2 + x * y % 3, (x, y) => (x * y % 2 + x * y % 3) % 2, (x, y) => ((x + y) % 2 + x * y % 3) % 2];
    const flip = m => { for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) if (!F[y][x] && RULE[m](x, y) === 0) M[y][x] ^= 1; };
    const penalty = () => {
      let p = 0;
      for (const at of [(a, b) => M[a][b], (a, b) => M[b][a]]) for (let a = 0; a < S; a++) {
        let run = 0, last = -1, line = "";
        for (let b = 0; b < S; b++) { const c = at(a, b); line += c; if (c === last) { run++; if (run === 5) p += 3; else if (run > 5) p++; } else { run = 1; last = c; } }
        for (let i = 0; i + 11 <= S; i++) { const s = line.substr(i, 11); if (s === "10111010000" || s === "00001011101") p += 40; }
      }
      for (let y = 0; y < S - 1; y++) for (let x = 0; x < S - 1; x++) { const c = M[y][x]; if (c === M[y][x + 1] && c === M[y + 1][x] && c === M[y + 1][x + 1]) p += 3; }
      const dark = M.reduce((s, r) => s + r.reduce((a, b) => a + b, 0), 0);
      return p + Math.floor(Math.abs(dark * 20 - S * S * 10) / (S * S)) * 10;
    };
    let best = 0, low = Infinity;
    for (let m = 0; m < 8; m++) { flip(m); format(m); const p = penalty(); if (p < low) { low = p; best = m; } flip(m); }
    flip(best); format(best);
    return M;
  };
  // 한 줄짜리 SVG 길로 (둘레 여백 2칸)
  NV.qrSvg = (text, label) => {
    const M = NV.qr(text), S = M.length; let d = "";
    M.forEach((row, y) => { for (let x = 0; x < S; x++) if (row[x]) { let w = 1; while (x + w < S && row[x + w]) w++; d += `M${x + 2} ${y + 2}h${w}v1h-${w}z`; x += w; } });
    return `<svg viewBox="0 0 ${S + 4} ${S + 4}" role="img" aria-label="${label || "QR 코드"}" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h${S + 4}v${S + 4}H0z"/><path d="${d}"/></svg>`;
  };
  if (typeof module !== "undefined" && module.exports) module.exports = NV;
})(typeof globalThis !== "undefined" ? globalThis : this);
