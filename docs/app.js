/* core.js — 번호 줄을 나누는 규칙. 브라우저와 build.mjs 가 같은 파일을 쓴다.
   같은 주·같은 과제·같은 인원이면 언제 어디서 열어도 같은 줄이 나온다 (QR 로 연 아이 휴대폰에서도). */
(function (root) {
  "use strict";
  const NV = root.NV || (root.NV = {});
  NV.data = NV.data || {};
  NV.MAX_PER = 5;          // 번호마다 많아야 5개
  NV.MAX_N = 36;           // A4 한 장에 읽을 수 있는 크기로 들어가는 줄 수

  // ---------- 빈 결과 · 느린 응답 · API 오류 때 화면에 나오는 말 ----------
  // empty 답변이 비어 있음 / slow 1.5초 넘음 / fail 8초 넘거나 파일을 못 읽음(다시 불러오기 단추) / error GenRank.com 에서 못 받음 / quota 하루 한도.
  // 첫 화면은 build.mjs 가 HTML 에 넣고(.tell), 찜판과 아이 화면은 app.js 의 talker 가 #stopsay 에 띄운다. 모아 보기: /status/
  NV.SAY = {
    measuring: w => `이번 주 이름을 받는 중입니다. 지금 종이는 ${w} 주 이름으로 지웠습니다.`,
    error: w => `GenRank.com에서 이번 주 이름을 받지 못했습니다. 마지막으로 받은 주는 ${w}입니다.`,
    quota: () => "하루에 부를 수 있는 횟수를 다 써서 새 이름은 다음 날 새벽에 바뀝니다. 지금 종이는 그대로 인쇄해도 됩니다.",
    slow: () => "번호 줄을 불러오는 중입니다. 학교 와이파이가 느리면 조금 걸립니다.",
    fail: () => "불러오지 못했습니다. 종이에 적힌 이름에서 골라도 됩니다.",
    many: () => `A4 한 장에는 ${NV.MAX_N}번까지 들어갑니다. 더 많으면 두 장으로 나눠 만들어 주세요.`,
    range: (n, u) => u === "m" ? `모둠은 ${n}모둠까지입니다.` : `이 반은 ${n}번까지입니다.`,
    short: (n, k, u) => `${NV.josa(n + (u === "m" ? "모둠" : "명"), "이", "가")} 5개씩 나누면 ${n * 5}개가 필요합니다. ${k ? k + "개씩 나눴습니다." : "이름이 모자라 나누지 못했습니다. 인원을 줄이거나 모둠으로 바꿔 주세요."}`,
    unknown: name => `'${name}'${/[가-힣]/.test(name.slice(-1)) ? NV.josa(name, "은", "는").slice(name.length) : "는"} 목록에도 답변에도 없는 이름입니다. 그래도 넣을 수 있습니다.`,
    code: () => "그 번호의 안내문을 찾지 못했습니다. 종이 맨 아래에 적힌 번호를 처음부터 다시 넣어 주세요.",
    lost: () => "그런 숙제는 없습니다. 지금 열려 있는 과제에서 골라 주세요.",
    empty: () => "이번 주에는 셀 답변이 없습니다. 지난주 이름으로 지운 종이를 보여 줍니다.",
  };

  // ---------- 늘 같은 순서로 섞기 ----------
  NV.hash = s => { let h = 2166136261; for (const c of String(s)) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
  NV.rng = seed => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  NV.shuffle = (list, rand) => { const a = list.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  /* 나누기
     pool: [{i, g}]  i 목록 번호, g 분류
     - 번호마다 k개. k 는 이름 수를 인원으로 나눈 몫이고 5를 넘지 않는다.
     - 분류를 돌아가며 준다. 한 번호에 조개만 가는 일을 막는다.
     - easy 분류(포유류·새처럼 자료가 많은 것)가 있으면 줄마다 첫 이름은 거기서 준다. */
  NV.deal = (pool, n, seed, easy) => {
    const rand = NV.rng(NV.hash(seed)), k = Math.max(0, Math.min(NV.MAX_PER, Math.floor(pool.length / n)));
    const groups = new Map();
    for (const x of NV.shuffle(pool, rand)) { if (!groups.has(x.g)) groups.set(x.g, []); groups.get(x.g).push(x.i); }
    const keys = [...groups.keys()].sort(), rows = Array.from({ length: n }, () => []), had = rows.map(() => ({}));
    const need = n * k, share = {};
    // 분류마다 몇 개를 쓸지: 목록에서 차지하는 만큼
    let left = need;
    for (const g of keys) { share[g] = Math.floor(groups.get(g).length * need / Math.max(1, pool.length)); left -= share[g]; }
    for (const g of keys.slice().sort((a, b) => (groups.get(b).length * need / pool.length % 1) - (groups.get(a).length * need / pool.length % 1))) if (left > 0 && share[g] < groups.get(g).length) { share[g]++; left--; }
    const soft = keys.filter(g => (easy || []).includes(g));
    let softHave = soft.reduce((s, g) => s + share[g], 0);
    while (k > 0 && soft.length && softHave < n) {            // 첫 칸을 채울 만큼은 쉬운 분류에서
      const up = soft.find(g => share[g] < groups.get(g).length), down = keys.filter(g => !soft.includes(g) && share[g] > 0).sort((a, b) => share[b] - share[a])[0];
      if (!up || !down) break;
      share[up]++; share[down]--; softHave++;
    }
    const give = (r, g) => { rows[r].push(groups.get(g).shift()); share[g]--; had[r][g] = (had[r][g] || 0) + 1; };
    for (let slot = 0; slot < k; slot++) for (let q = 0; q < n; q++) {
      const r = slot % 2 ? n - 1 - q : q;
      const open = keys.filter(g => share[g] > 0), from = slot === 0 && soft.some(g => share[g] > 0) ? open.filter(g => soft.includes(g)) : open;
      from.sort((a, b) => ((had[r][a] || 0) - (had[r][b] || 0)) || (share[b] - share[a]) || (a < b ? -1 : 1));
      if (from.length) give(r, from[0]);
    }
    const spare = []; for (const g of keys) for (const i of groups.get(g)) spare.push({ i, g });
    return { k, rows, spare: NV.shuffle(spare, rand) };
  };

  /* 안내문 한 장의 번호 줄
     d: 과제 자료 {id, week, list:[[이름, 분류, …, 상태]], easy}
     o: {n 인원, drop:[뺄 목록 번호], add:[선생님이 적은 이름]} */
  NV.plan = (d, o) => {
    const n = Math.max(1, Math.min(NV.MAX_N, Math.round(Number(o.n)) || 24)), drop = (o.drop || []).filter(i => d.list[i]), add = o.add || [];
    const pool = d.list.map((x, i) => ({ i, g: x[1] })).filter(x => d.list[x.i][3] === 0);
    const fit = pool.length - drop.length >= n ? pool : pool.filter(x => !drop.includes(x.i));
    const r = NV.deal(fit, n, d.id + d.week, d.easy);
    const rows = r.rows.map(a => a.map(i => ({ i, name: d.list[i][0] })));
    for (const i of drop) {                                   // 뺀 이름 자리에는 같은 분류의 남은 이름을 넣는다
      const s = r.spare.findIndex(x => x.i === i); if (s >= 0) { r.spare.splice(s, 1); continue; }
      for (const row of rows) { const p = row.findIndex(x => x.i === i); if (p < 0) continue; let q = r.spare.findIndex(x => x.g === d.list[i][1] && !drop.includes(x.i)); if (q < 0) q = r.spare.findIndex(x => !drop.includes(x.i)); if (q < 0) row.splice(p, 1); else { const [y] = r.spare.splice(q, 1); row[p] = { i: y.i, name: d.list[y.i][0] }; } }
    }
    add.forEach((name, j) => { const row = rows[(j * 5) % n]; if (row.length >= NV.MAX_PER) row[row.length - 1] = { i: -1, name }; else row.push({ i: -1, name }); });
    return { n, k: r.k, rows, pool: pool.length, spare: r.spare.length };
  };

  // ---------- 주소에 담기 ----------
  const b36 = i => i.toString(36).padStart(2, "0");
  NV.toQuery = o => {
    const q = [["t", o.t], ["w", o.w], ["n", o.n]];
    if (o.u === "m") q.push(["u", "m"]);
    if (o.d) q.push(["d", o.d]);
    if (o.drop && o.drop.length) q.push(["x", o.drop.map(b36).join("")]);
    if (o.add && o.add.length) q.push(["a", o.add.join("|")]);
    return "?" + q.map(([k, v]) => k + "=" + encodeURIComponent(v)).join("&");
  };
  NV.fromQuery = s => {
    const p = new URLSearchParams(s), o = {};
    if (p.get("t")) o.t = p.get("t").replace(/[^a-z0-9-]/g, "");
    if (/^\d{4}-\d\d-\d\d$/.test(p.get("w") || "")) o.w = p.get("w");
    if (Number(p.get("n")) > 0) o.n = Math.min(NV.MAX_N, Math.floor(Number(p.get("n"))));
    if (p.get("u") === "m") o.u = "m";
    if (/^\d{4}-\d\d-\d\d$/.test(p.get("d") || "")) o.d = p.get("d");
    if (p.get("x")) o.drop = (p.get("x").match(/../g) || []).map(x => parseInt(x, 36)).filter(x => x >= 0);
    if (p.get("a")) o.add = p.get("a").split("|").map(x => x.trim().slice(0, 16)).filter(Boolean).slice(0, 8);
    return o;
  };

  /* 안내문 번호 — 카메라가 없는 교실 컴퓨터에서 손으로 치는 짧은 주소.
     1-1220-24-0104 = 첫째 과제, 12월 20일 주, 24명, 1월 4일 발표. 바꾼 이름은 여섯 개까지 뒤에 붙인다.
     더 많이 바꿨거나 선생님이 이름을 보탠 종이는 번호로 줄일 수 없어 빈 글자를 돌려준다 (QR 로 연다) */
  NV.toCode = (o, no) => {
    const drop = o.drop || [], md = s => s.slice(5, 7) + s.slice(8, 10); if (!no || no > 9 || !o.d || drop.length > 6 || (o.add || []).length) return "";
    return [no, md(o.w), String(o.n).padStart(2, "0") + (o.u === "m" ? "m" : ""), md(o.d), ...(drop.length ? [drop.map(b36).join("")] : [])].join("-");
  };
  NV.fromCode = (s, topics, weeks) => {
    const c = String(s).toLowerCase().replace(/[^0-9a-z]/g, "").match(/^(\d)(\d{4})(\d\d)(m?)(\d{4})((?:[0-9a-z]{2}){0,6})$/); if (!c) return null;
    const t = topics[c[1] - 1], w = weeks.find(x => x.slice(5, 7) + x.slice(8, 10) === c[2]), n = Number(c[3]), md = c[5].slice(0, 2) + "-" + c[5].slice(2);
    if (!t || !w || !(n >= 1 && n <= NV.MAX_N) || !/^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(md)) return null;
    const y = Number(w.slice(0, 4)), d = `${y}-${md}` < w ? `${y + 1}-${md}` : `${y}-${md}`, drop = (c[6].match(/../g) || []).map(x => parseInt(x, 36));   // 새해를 넘긴 발표 날
    return { t, w, n, u: c[4], d, ...(drop.length ? { drop } : {}) };
  };

  // ---------- 우리말 다듬기 ----------
  NV.josa = (w, a, b) => { const c = String(w).replace(/[^가-힣0-9A-Za-z]+$/, "").slice(-1), n = c.charCodeAt(0); if (n >= 0xac00 && n <= 0xd7a3) return w + ((n - 0xac00) % 28 ? a : b); if (/[0-9]/.test(c)) return w + ("013678".includes(c) ? a : b); return w + b; };
  NV.ro = w => { const n = String(w).slice(-1).charCodeAt(0) - 0xac00, f = n >= 0 && n < 11172 ? n % 28 : 0; return w + (f && f !== 8 ? "으로" : "로"); };
  const DAY = "일월화수목금토";
  NV.day = (s, short) => { const [y, m, d] = s.split("-").map(Number), w = DAY[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]; return `${m}월 ${d}일` + (short ? `(${w})` : ` ${w}요일`); };
  NV.addDays = (s, n) => { const [y, m, d] = s.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };
  // 다음 주 월요일에 나눠 주면 발표는 그다음 월요일
  NV.nextDue = today => { const [y, m, d] = today.split("-").map(Number), w = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); return NV.addDays(today, ((8 - w) % 7 || 7) + 7); };
  // 번호 줄 한 덩어리 — 처음 HTML(build.mjs)과 고친 뒤 화면(app.js)이 같은 모양이 되게 여기서 만든다
  NV.esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  NV.nameTag = s => { const l = [...s].length; return `<i${l > 10 ? ' class="xl"' : l > 8 ? ' class="lg"' : ""}>${NV.esc(s)}</i>`; };
  NV.rowsHtml = (p, u) => p.rows.map((r, i) => `<li><button type="button" class="line" data-r="${i}"><b>${i + 1}${NV.unit(u)}</b><span>${r.map(x => NV.nameTag(x.name)).join(" ")}</span></button></li>`).join("\n");
  // 번호판 — 휴대폰에서는 스물네 줄을 늘어놓지 않고 번호를 눌러 한 줄씩 본다 (안내문과 찜판이 함께 쓴다)
  NV.jumpHtml = (n, cur, u, done) => Array.from({ length: n }, (_, r) => `<button type="button" data-j="${r}" aria-label="${r + 1}${NV.unit(u)}"${r === cur ? ' aria-current="true"' : ""}${done && done(r) ? ' class="done"' : ""}>${r + 1}</button>`).join("");
  // 한 줄의 이름을 하나씩: 이름을 누르면 공식 페이지, 오른쪽 단추로 바꾸기. items: [{name, kind, href}]
  NV.swapHtml = items => items.map(x => `<li><a href="${NV.esc(x.href)}" target="_blank" rel="noopener"><b>${NV.esc(x.name)}</b><small>${NV.esc(x.kind)} · 알아보기</small></a><button type="button" data-out="${NV.esc(x.name)}">바꾸기</button></li>`).join("");
  // 종이 맨 아래에 찍는 선생님용 한 줄과, 인쇄한 뒤에 나오는 말
  NV.teachHtml = (code, addr) => `<b>선생님</b> QR을 찍으면 찜판도 열립니다. ` + (code ? `교실 컴퓨터에서는 ${addr ? NV.esc(addr) + "에" : "찜판 화면에"} 안내문 번호 <b class="code">${code}</b> 넣기` : "교실 컴퓨터에는 휴대폰에서 '찜판 주소 보내기'로 보내기");
  NV.afterHtml = code => code ? `교실 컴퓨터의 찜판 화면에 안내문 번호 <b class="code">${code}</b>를 넣으면 이 종이와 같은 번호 줄이 나옵니다. 번호는 종이 맨 아래에도 찍혀 있습니다. 휴대폰으로 종이의 QR을 찍어도 열립니다.` : "휴대폰으로 종이의 QR을 찍으면 이 종이와 같은 번호 줄의 찜판이 열립니다. 이름을 많이 바꾼 종이라 안내문 번호는 없습니다. 교실 컴퓨터에는 주소를 보내 두세요.";
  NV.fontSize = n => n <= 12 ? 4 : n <= 25 ? 3.75 : n <= 30 ? 3.4 : 2.95;

  NV.unit = u => u === "m" ? "모둠" : "번";
  NV.norm = s => String(s).normalize("NFC").replace(/\s+/g, "").toLowerCase();

  if (typeof module !== "undefined" && module.exports) module.exports = NV;
})(typeof globalThis !== "undefined" ? globalThis : this);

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

/* app.js — 고치기, 인쇄, 찜판, 아이 화면. GenRank API 는 부르지 않고 저장해 둔 자료만 읽는다.
   이름을 받지 않고, 고른 것은 이 기기(localStorage)와 주소 안에만 남긴다.
   자료를 못 불러오면 화면에 알린다: 1.5초가 넘으면 NV.SAY.slow, 8초가 넘거나 파일이 없으면 NV.SAY.fail 과 '다시 불러오기' 단추(load, talker). */
(function () {
  "use strict";
  const NV = window.NV, $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => [...(r || document).querySelectorAll(s)], esc = NV.esc;
  const base = document.documentElement.dataset.base || "./";
  // 한 파일로 묶은 판(내려받아 더블클릭)에서는 주소를 옮기지 않고 # 뒤만 바꿔 화면을 갈아 끼운다
  const one = window.NV_ONE, here = k => one ? one[k] : location[k], go = u => { if (one) location.hash = u.slice(u.indexOf("#")); else location.href = u; };
  const mine = (() => { try { return JSON.parse(localStorage.getItem("no-vaquita")) || {}; } catch { return {}; } })();
  mine.topics = mine.topics || {}; mine.board = mine.board || {};
  const keep = () => { try { localStorage.setItem("no-vaquita", JSON.stringify(mine)); } catch { /* 저장이 막힌 브라우저에서도 인쇄는 된다 */ } };
  const url = (p, q) => one ? location.href.split("#")[0] + "#/" + p + (q || "") : new URL(base + p + (q || ""), location.href.split(/[?#]/)[0]).href;

  // ---------- 자료: 화면에 담겨 온 것이 먼저, 다른 주·다른 과제면 저장본을 불러온다 ----------
  function carried() { const s = $("#d"); if (s) { const d = JSON.parse(s.textContent); NV.data[d.week + "/" + d.id] = d; NV.home = d; } }
  function load(t, w, talk) {
    const k = w + "/" + t; if (NV.data[k]) return Promise.resolve(NV.data[k]);
    return new Promise((ok, no) => {
      const s = document.createElement("script"), slow = setTimeout(() => talk && talk("slow"), 1500), end = setTimeout(() => { s.remove(); no(new Error("fail")); }, 8000);
      const stop = () => { clearTimeout(slow); clearTimeout(end); };
      s.src = base + "data/" + k + ".js"; s.onload = () => { stop(); NV.data[k] ? ok(NV.data[k]) : no(new Error("fail")); }; s.onerror = () => { stop(); s.remove(); no(new Error("fail")); };
      document.head.append(s);
    });
  }
  const official = (d, name) => { const x = d.list.find(r => r[0] === name), o = d.official; return x && x[4] && o.page ? o.page.replace("{번호}", x[4]) : o.search; };
  const kind = (d, name) => { const x = d.list.find(r => r[0] === name); return x ? [x[1], x[2]].filter(Boolean).join(" · ") : "선생님이 넣은 이름"; };
  async function copy(text, btn) {
    let ok = true; try { await navigator.clipboard.writeText(text); } catch { const t = document.createElement("textarea"); t.value = text; document.body.append(t); t.select(); ok = document.execCommand("copy"); t.remove(); }
    const was = btn.dataset.was = btn.dataset.was || btn.textContent; btn.textContent = ok ? "복사했습니다" : "복사하지 못했습니다"; setTimeout(() => { btn.textContent = was; }, 1800);
  }
  // 휴대폰에서는 보내기 창(카카오톡·문자)을 열고, 보내기가 없는 브라우저에서는 주소를 복사한다
  async function send(u, title, btn) {
    if (navigator.share && matchMedia("(pointer:coarse)").matches) { try { await navigator.share({ title, url: u }); return; } catch (e) { if (e.name === "AbortError") return; } }
    copy(u, btn);
  }

  // ---------- 이어 하기: 이 기기에서 인쇄했거나 찜판으로 연 안내문을 발표 날까지 기억한다 ----------
  const today = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  const made = () => (mine.made || []).filter(x => x.d >= today());
  const remember = (o, title) => { if (!o.d) return; const q = NV.toQuery(o); mine.made = [{ q, title, n: o.n, u: o.u || "", d: o.d }, ...(mine.made || []).filter(x => x.q !== q)].slice(0, 3); keep(); };
  const boardKey = o => [o.t, o.w, o.n, o.u || ""].join("|");
  // 종이에 찍는 찜판 주소. 이 컴퓨터에서만 열리는 주소면 적지 않는다
  const typed = () => !one && location.protocol === "https:" ? url("board/").replace("https://", "") : "";

  // ---------- 빨간 색연필: 지운 이름이 놓인 자리를 재서 그 위에 긋는다 ----------
  function rub() {
    const w = $("#wongo"); if (!w || w.dataset.mark === "box") return;
    $$(".wax", w).forEach(x => x.remove());
    const box = w.getBoundingClientRect(), c = parseFloat(getComputedStyle(w, "::before").width) / Math.round(parseFloat(getComputedStyle(w, "::before").width) / parseFloat(getComputedStyle(w).lineHeight) * 1.18); if (!(c > 0)) return;
    let k = 0, h = "";
    for (const del of $$("del", w)) for (const r of del.getClientRects()) {
      const n = r.width / c, x = r.left - box.left - c * .24, y = r.top - box.top + r.height / 2, t = c * .62, size = n < 1.6 ? 1 : n < 3.6 ? 3 : n < 6.6 ? 5 : 9;
      h += `<i class="wax" aria-hidden="true" style="--k:${k++};left:${x.toFixed(1)}px;top:${(y - t / 2).toFixed(1)}px;width:${(r.width + c * .1).toFixed(1)}px;height:${t.toFixed(1)}px;background-image:url(${one ? one.wax[size] : `${base}wax-${size}.png`})"></i>`;
    }
    w.insertAdjacentHTML("beforeend", h); w.classList.add("waxed");
  }

  // ==================== 안내문 ====================
  function sheet() {
    const d = NV.home, f = $("#say"), my = mine.topics[d.id] = mine.topics[d.id] || {}, q = NV.fromQuery(here("search"));
    const idx = names => (names || []).map(n => d.list.findIndex(r => r[0] === n && r[3] === 0)).filter(i => i >= 0);
    const now = today(), again = made()[0];
    if (again) {                                              // 월요일에 다시 열면 맨 위에서 지난번 안내문으로 이어진다
      const s = $("#again"), a = NV.fromQuery(again.q), k = Object.keys((mine.board[boardKey(a)] || { pick: {} }).pick).length, U = again.u === "m" ? "모둠" : "명";
      s.href = url("board/", again.q); s.hidden = false;
      s.innerHTML = `<span>${esc(again.title)} ${again.n}${U} · 발표 ${NV.day(again.d, 1)}</span><b>${again.d === now ? "오늘 발표, 순서표 열기" : k ? `${again.n}${U} 가운데 ${k}${U} 정함, 찜판 이어 하기` : "인쇄한 안내문의 찜판 열기"}</b>`;
    }
    const o = { t: d.id, w: d.week, n: d.open === "group" ? 6 : q.n || mine.n || 24, u: d.open === "group" ? "m" : q.u || mine.u || "", d: q.d || (mine.d > now ? mine.d : NV.nextDue(now)), add: q.add || my.add || [], top: my.top || 10 };
    // 새 주가 시작됐는데 아직 지난주 자료면 알린다 (일요일 새벽에는 받는 중, 이틀이 넘으면 못 받은 것)
    const old = (Date.parse(now) - Date.parse(d.week)) / 864e5; if (!d.sample && old >= 7) { $("#late").textContent = old < 9 ? NV.SAY.measuring(d.week) : NV.SAY.error(d.week); $("#late").hidden = false; }
    let useLast = !!(my.last && my.last.length);
    const drop = () => [...new Set([...idx(my.drop), ...(useLast ? idx(my.last) : [])])];
    let p, at = 0; const part = $("#rowbox"); part.classList.add("fold");
    const all = () => ({ ...o, drop: drop() }), query = () => NV.toQuery(all());
    // 휴대폰의 번호판: 고른 번호 한 줄만 크게 보여 주고 그 자리에서 바꾼다
    const items = r => p.rows[r].map(x => ({ name: x.name, kind: kind(d, x.name), href: official(d, x.name) }));
    function showRow(r) {
      at = Math.min(r, o.n - 1); const j = $("#jump");
      if (j.children.length !== o.n) j.innerHTML = NV.jumpHtml(o.n, at, o.u); else [...j.children].forEach((b, i) => i === at ? b.setAttribute("aria-current", "true") : b.removeAttribute("aria-current"));
      $("#oneh").textContent = `${at + 1}${NV.unit(o.u)} 줄`; $("#onelist").innerHTML = NV.swapHtml(items(at));
    }
    function change(r, n) {
      const was = p.rows[r].map(x => x.name), old = { add: o.add.slice(), drop: (my.drop || []).slice() };
      if (o.add.includes(n)) o.add = my.add = o.add.filter(x => x !== n); else my.drop = [...new Set([...(my.drop || []), n])];
      keep(); draw(); const now = p.rows[r].map(x => x.name).find(x => !was.includes(x));
      $$(".swapsay").forEach(e => { e.innerHTML = `${now ? `'${esc(n)}' 대신 ${esc(NV.josa(now, "을", "를"))} 넣었습니다.` : `'${esc(n)}' 이름을 뺐습니다.`} <button type="button" class="undo">되돌리기</button>`; e.lastChild.onclick = () => { o.add = my.add = old.add; my.drop = old.drop; keep(); draw(); $$(".swapsay").forEach(x => { x.textContent = "되돌렸습니다."; }); if (dlg.open) openRow(r); }; });
    }
    function draw(first) {
      p = NV.plan(d, { n: o.n, drop: drop(), add: o.add });
      const ol = $("#rows"), html = NV.rowsHtml(p, o.u);
      if (!first || ol.dataset.n !== String(o.n) + o.u || drop().length || o.add.length) ol.innerHTML = html;
      ol.style.setProperty("--k", Math.max(1, ...p.rows.map(r => r.length))); ol.style.setProperty("--fs", NV.fontSize(o.n));
      $("#mine").textContent = o.u === "m" ? "우리 모둠 줄에서 하나 고르기" : "내 번호 줄에서 하나 고르기";
      $$(".due").forEach(e => { e.textContent = NV.day(o.d, e.classList.contains("short")); });
      f.n.value = o.n; f.d.value = o.d; $("#count").textContent = o.u === "m" ? "모둠" : "명";
      const m = $("#tell"); m.textContent = p.k < NV.MAX_PER ? NV.SAY.short(o.n, p.k, o.u) : ""; m.hidden = !m.textContent;
      showRow(at); foldSay();
      const code = NV.toCode(all(), d.no); $("#teach").innerHTML = NV.teachHtml(code, typed()); $("#aftersay").innerHTML = NV.afterHtml(code);
      $("#qr").innerHTML = NV.qrSvg(one ? one.site + "pick/" + query() : url("pick/", query()), "학생은 내 번호를 고르고 선생님은 찜판을 여는 QR 코드");
      $("#toBoard").href = url("board/", query());
      $$("[data-u]").forEach(b => b.setAttribute("aria-pressed", String((b.dataset.u === "m") === (o.u === "m"))));
      $$("[data-top]").forEach(b => b.setAttribute("aria-pressed", String(Number(b.dataset.top) === o.top)));
      const lb = $("#last"); lb.hidden = !(my.last && my.last.length); if (!lb.hidden) lb.querySelector("span").textContent = useLast ? `지난번에 맡은 이름 ${idx(my.last).length}개를 뺐습니다.` : "지난번에 맡은 이름도 다시 넣었습니다.";
      $("#added").innerHTML = o.add.map(n => `<li>${esc(n)} <button type="button" class="undo" data-n="${esc(n)}">지우기</button></li>`).join("");
      strike();
    }
    function strike() {
      // '모두'는 이름이 예순 개를 넘기도 한다. 반 인원까지 많으면 원고지에는 셋만 크게 쓰고 나머지는 작은 글씨로 돌려 번호 줄 자리를 남긴다
      const big = o.top !== 99 ? o.top : d.said.length > 30 && o.n > 25 ? 3 : 10, w = $("#wongo"), list = d.said.slice(0, big), tag = d.mark === "box" ? "mark" : "del";
      if (w.dataset.top !== String(big)) { w.innerHTML = list.map(([n, s]) => `<${tag}>${s ? `<a href="https://www.genrank.com/ko-kr/e/${encodeURIComponent(s)}">${esc(n)}</a>` : esc(n)}</${tag}>`).join(" "); w.dataset.top = big; }
      const rest = $("#rest"); rest.hidden = o.top !== 99 || d.said.length <= big; if (!rest.hidden) rest.innerHTML = d.said.slice(big).map(([n]) => `<${tag}>${esc(n)}</${tag}>`).join(", ");
      w.classList.toggle("clip", !w.dataset.open && list.length > 4); $("#allcut").hidden = !w.classList.contains("clip"); rub();
    }
    f.t.onchange = () => go(url("c/" + f.t.value + "/"));
    // 두 자리 수의 첫 글자(2·3·4)를 치는 동안에는 기다리고, 같은 수면 다시 그리지 않는다 (누르던 줄이 사라지지 않게)
    f.n.onchange = f.n.oninput = e => { const v = Math.floor(Number(f.n.value)), done = e.type === "change"; if (!(v > 0) || !done && v < 5) { if (done) f.n.value = o.n; return; } const n = Math.min(NV.MAX_N, v); if (done && v !== n) f.n.value = n; if (n !== o.n) { o.n = mine.n = n; keep(); draw(); } if (v > n) { $("#tell").textContent = NV.SAY.many(); $("#tell").hidden = false; } };
    f.d.onchange = () => { if (f.d.value) { o.d = mine.d = f.d.value; keep(); draw(); } };
    f.d.onclick = () => { try { f.d.showPicker(); } catch { /* 달력을 못 여는 브라우저는 기본 동작 */ } };
    f.onsubmit = e => e.preventDefault();
    $$("[data-u]").forEach(b => b.onclick = () => { const m = b.dataset.u === "m"; if (m === (o.u === "m")) return; o.u = m ? "m" : ""; o.n = m ? 6 : mine.n > 12 ? mine.n : 24; mine.u = o.u; mine.n = o.n; keep(); draw(); });
    $$("[data-top]").forEach(b => b.onclick = () => { o.top = my.top = Number(b.dataset.top); keep(); draw(); });
    $("#last button").onclick = e => { useLast = !useLast; e.target.textContent = useLast ? "다시 넣기" : "빼기"; draw(); };
    const foldSay = () => { $("#allrows").textContent = part.classList.contains("fold") ? `${o.n}줄 모두 펼치기` : "번호로 한 줄씩 보기"; };
    $("#allrows").onclick = () => { part.classList.toggle("fold"); foldSay(); if (part.classList.contains("fold")) part.scrollIntoView(); };
    $("#jump").onclick = e => { const b = e.target.closest("[data-j]"); if (b) { $$(".swapsay").forEach(x => { x.textContent = ""; }); showRow(Number(b.dataset.j)); } };
    $("#onelist").onclick = e => { const n = e.target.dataset.out; if (n) change(at, n); };
    $("#allcut").onclick = () => { $("#wongo").dataset.open = 1; $("#allcut").hidden = true; $("#wongo").classList.remove("clip"); rub(); };
    // 이름 보태기
    const say = $("#addsay"), box = $("#addname"); let hold = "";
    const put = n => { o.add = [...o.add.filter(x => x !== n), n].slice(-8); my.add = o.add; keep(); box.value = ""; say.textContent = `'${n}' 이름을 번호 줄에 넣었습니다.`; $("#addyes").hidden = true; draw(); };
    $("#addgo").onclick = () => {
      const n = box.value.trim().slice(0, 16), k = NV.norm(n); $("#addyes").hidden = true; if (!n) { say.textContent = "넣을 이름을 적어 주세요."; return; }
      const cut = d.said.find(x => NV.norm(x[0]) === k), row = d.list.find(x => NV.norm(x[0]) === k), at = p.rows.findIndex(r => r.some(x => NV.norm(x.name) === k));
      if (cut || row && row[3] === 1) say.textContent = `'${n}' 이름은 AI 답변${cut ? ` ${d.answers}개 가운데 ${cut[2]}개` : ""}에 나와서 줄을 그은 이름입니다. 번호 줄에는 넣지 않습니다.`;
      else if (at >= 0) say.textContent = `'${n}' 이름은 이미 ${at + 1}${NV.unit(o.u)} 줄에 있습니다.`;
      else if (row && row[3] === 0) put(row[0]);
      else { hold = n; say.textContent = row ? `'${n}' 이름은 답변에 비슷한 말이 있어 싣지 않고 둔 이름입니다. 그래도 넣을 수 있습니다.` : NV.SAY.unknown(n); $("#addyes").hidden = false; }
    };
    $("#addyes").onclick = () => put(hold);
    box.onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); $("#addgo").click(); } };
    $("#added").onclick = e => { const n = e.target.dataset.n; if (n) { o.add = my.add = o.add.filter(x => x !== n); keep(); draw(); } };
    // 번호 줄을 누르면: 이름 빼기 · 공식 페이지
    const dlg = $("#rowdlg");
    function openRow(r) {
      $("#rowh").textContent = `${r + 1}${NV.unit(o.u)} 줄`;
      $("#rowlist").innerHTML = NV.swapHtml(items(r));
      $("#rowlist").onclick = e => { const n = e.target.dataset.out; if (n) { change(r, n); openRow(r); } };
      if (!dlg.open) dlg.showModal();
    }
    $("#rows").onclick = e => { const b = e.target.closest("[data-r]"); if (b) { $$(".swapsay").forEach(x => { x.textContent = ""; }); openRow(Number(b.dataset.r)); } };
    // 인쇄, 이어서 할 일
    const after = $("#after"); let printed = false;
    $("#print").onclick = () => { printed = true; remember(all(), d.title); window.print(); };
    $("#toBoard").addEventListener("click", () => remember(all(), d.title));
    window.addEventListener("afterprint", () => { if (printed && !after.open) { printed = false; after.showModal(); } });
    $("#copyBoard").onclick = e => send(url("board/", query()), `${d.title} 찜판`, e.target);
    $("#goBoard").onclick = () => { after.close(); go(url("board/", query())); };
    $("#copyText").onclick = e => copy([`${d.title} ${d.ask}`, `발표 ${NV.day(o.d)}`, "", `${NV.josa(d.cut || "AI가 많이 말한 이름", "이라", "라")} 뺐습니다: ${d.said.slice(0, 10).map(x => x[0]).join(", ")}`, "내 줄에서 하나를 고릅니다.", ...p.rows.map((r, i) => `${i + 1}${NV.unit(o.u)}: ${r.map(x => x.name).join(", ")}`), "", `휴대폰으로 고르기: ${url("pick/", query())}`, `출처: GenRank.com ${d.week} 주 측정, ${d.listSource}`].join("\n"), e.target);
    $$("dialog").forEach(x => x.addEventListener("click", e => { if (e.target === x || e.target.dataset.close !== undefined) x.close(); }));
    document.body.classList.add("draw"); draw(true); setTimeout(() => document.body.classList.remove("draw"), 4500);
    let wide = innerWidth; addEventListener("resize", () => { if (innerWidth !== wide) { wide = innerWidth; rub(); } });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(rub);
  }

  // ==================== 찜판과 발표 순서표 ====================
  const task = (d, o) => esc(`${d.title} ${d.ask}`) + (o.d ? `, <span class="nb">발표 ${NV.day(o.d, 1)}</span>` : "");
  async function open(q, bad) {
    const o = { n: mine.n || 24, u: mine.u || "", ...q }; o.t = o.t || NV.home.id; o.w = o.w || (o.t === NV.home.id ? NV.home.week : $("#weeks").dataset.latest);
    if (!$("#weeks").textContent.split(" ").includes(o.t)) { bad("lost"); throw new Error("lost"); }
    try { const d = await load(o.t, o.w, bad); bad(""); return [d, o, NV.plan(d, o)]; } catch (e) { bad("fail"); throw e; }
  }
  const talker = again => k => { const s = $("#stop"); s.hidden = !k; if (!k) return; $("#stopsay").textContent = NV.SAY[k](); $("#retry").hidden = k !== "fail"; $("#retry").onclick = again; $("#lostlist").hidden = k !== "lost"; };
  async function board() {
    // 주소에 안내문이 없으면 이 기기에서 마지막으로 만든 안내문을 연다. 처음 온 교실 컴퓨터에서는 종이의 번호를 넣는다
    const asked = NV.fromQuery(here("search")), last = made()[0], w = $("#weeks").dataset, f = $("#codeform"); f.hidden = !!asked.t;
    f.onsubmit = e => { e.preventDefault(); const c = NV.fromCode($("#code").value, w.all.split(" "), w.saved.split(" ")); $("#codesay").hidden = !!c; if (c) go(url("board/", NV.toQuery(c))); else $("#codesay").textContent = NV.SAY.code(); };
    let d, o, p; try { [d, o, p] = await open(asked.t || !last ? asked : NV.fromQuery(last.q), talker(board)); } catch { return; }
    if (asked.t) remember(o, d.title);
    const key = boardKey(o), b = mine.board[key] = mine.board[key] || { pick: {}, done: [], order: [] };
    const code = new URLSearchParams(here("hash").slice(1)).get("p"); if (code) [...code].forEach((c, r) => { const x = p.rows[r] && p.rows[r][parseInt(c, 36)]; if (x) b.pick[r] = x.name; });
    let cur = Math.max(0, p.rows.findIndex((_, r) => !b.pick[r])), fresh = -1;
    const left = () => p.rows.filter((_, r) => !b.pick[r]).length, U = NV.unit(o.u);
    $("#what").innerHTML = task(d, o); $("#src").innerHTML = `이름은 <b>${d.week} 주</b> 측정으로 골랐습니다. <a href="https://www.genrank.com/ko-kr/c/${d.key}">GenRank.com ${esc(d.category)}</a>`;
    function draw() {
      const row = p.rows[cur] || [];
      $("#who").textContent = `${cur + 1}${U}${o.u === "m" ? "이" : "이"} 고를 차례`;
      $("#opts").innerHTML = row.map(x => `<li><button type="button" class="opt" aria-pressed="${b.pick[cur] === x.name}" data-n="${esc(x.name)}">${esc(x.name)}<small>${esc(kind(d, x.name))}</small></button></li>`).join("") + `<li><button type="button" class="opt" id="other" aria-pressed="${!!b.pick[cur] && !row.some(x => x.name === b.pick[cur])}">지운 이름으로 하기<small>${b.pick[cur] && !row.some(x => x.name === b.pick[cur]) ? esc(b.pick[cur]) : "까닭을 한 줄 더 씁니다"}</small></button></li>`;
      const j = $("#jump"), had = j.contains(document.activeElement); j.innerHTML = NV.jumpHtml(p.n, cur, o.u, r => !!b.pick[r]); if (had) j.children[cur].focus({ preventScroll: true });
      $("#roll").innerHTML = p.rows.map((_, r) => `<li${b.pick[r] ? "" : ' class="none"'}><button type="button" data-r="${r}"${r === cur ? ' aria-current="true"' : ""}${r === fresh ? ' class="fresh"' : ""}><b>${r + 1}${U}</b><span class="nm">${b.pick[r] ? `<span class="hi">${esc(b.pick[r])}</span>` : ""}</span></button></li>`).join("");
      const l = left(); $("#left").textContent = l ? `아직 못 정한 번호 ${l}개` : "모두 정했습니다. 발표 순서표를 만들 수 있습니다.";
      fresh = -1; keep();
    }
    const said = $("#picked"), stage = $("#who"), choose = n => {
      const same = b.pick[cur] === n; if (same) delete b.pick[cur]; else b.pick[cur] = n;
      const twin = !same && p.rows.findIndex((_, r) => r !== cur && b.pick[r] === n);
      said.textContent = same ? `${cur + 1}${U}, 다시 고릅니다.` : twin >= 0 ? `'${n}' 이름은 ${twin + 1}${U}도 골랐습니다. 한 사람은 다른 이름으로 바꿔 주세요.` : `${cur + 1}${U}, ${NV.ro(n)} 정했습니다.`;
      fresh = same ? -1 : cur; draw();
      if (!same) { const nx = p.rows.findIndex((_, r) => r > cur && !b.pick[r]), any = nx >= 0 ? nx : p.rows.findIndex((_, r) => !b.pick[r]); if (any >= 0) setTimeout(() => { if (stage.isConnected) { cur = any; draw(); } }, 900); }
    };
    $("#opts").onclick = e => { const t = e.target.closest("button"); if (!t) return; if (t.id === "other") { $("#cutlist").innerHTML = d.said.slice(0, 20).map(([n]) => `<li><button type="button" class="btn sm" data-n="${esc(n)}">${esc(n)}</button></li>`).join(""); $("#cutdlg").showModal(); } else choose(t.dataset.n); };
    $("#cutdlg").onclick = e => { const n = e.target.dataset.n; if (n) { $("#cutdlg").close(); if (b.pick[cur] !== n) choose(n); } else if (e.target === $("#cutdlg") || e.target.dataset.close !== undefined) $("#cutdlg").close(); };
    $("#roll").onclick = e => { const t = e.target.closest("[data-r]"); if (t) { cur = Number(t.dataset.r); said.textContent = ""; draw(); scrollTo({ top: 0, behavior: "smooth" }); } };
    $("#jump").onclick = e => { const t = e.target.closest("[data-j]"); if (t) { cur = Number(t.dataset.j); said.textContent = ""; draw(); scrollTo({ top: 0, behavior: "smooth" }); } };
    $("#copyBoard").onclick = e => send(url("board/", NV.toQuery(o)) + "#p=" + p.rows.map((r, i) => { const k = r.findIndex(x => x.name === b.pick[i]); return k < 0 ? "-" : k.toString(36); }).join(""), `${d.title} 찜판`, e.target);
    // 발표 날
    function order() {
      const who = p.rows.map((_, r) => r); if (b.order.length !== who.length) b.order = who;
      $("#orderrows").innerHTML = b.order.map((r, i) => `<tr class="${b.done.includes(r) ? "done" : ""}"><td>${i + 1}</td><td>${r + 1}${U}</td><td class="nm">${esc(b.pick[r] || "")}</td><td>${b.pick[r] ? esc(kind(d, b.pick[r])) : "아직 못 정함"}</td><td class="noprint"><button type="button" class="btn sm" data-r="${r}">${b.done.includes(r) ? "되돌리기" : "발표 끝"}</button></td></tr>`).join("");
      $("#ordersum").textContent = `${o.d ? NV.day(o.d) + " · " : ""}발표 끝 ${b.done.length} · 남은 번호 ${who.length - b.done.length}`; keep();
    }
    $("#makeOrder").onclick = () => { $("#order").hidden = false; order(); $("#order").scrollIntoView({ behavior: "smooth" }); };
    $("#orderrows").onclick = e => { const r = e.target.dataset.r; if (r === undefined) return; b.done = b.done.includes(+r) ? b.done.filter(x => x !== +r) : [...b.done, +r]; order(); };
    $("#mix").onclick = () => { b.order = NV.shuffle(b.order, Math.random); order(); }; $("#byno").onclick = () => { b.order = b.order.slice().sort((x, y) => x - y); order(); };
    $("#printOrder").onclick = () => window.print();
    $("#next").onclick = () => { const my = mine.topics[d.id] = mine.topics[d.id] || {}; my.last = [...new Set([...Object.values(b.pick), ...(my.last || [])])].slice(0, 90); keep(); go(url(d.id === NV.home.id ? "" : "c/" + d.id + "/")); };
    draw(); if (b.done.length || o.d === today() && Object.keys(b.pick).length) { $("#order").hidden = false; order(); }      // 발표 날에는 순서표까지 펴 둔다
  }

  // ==================== 아이 화면 ====================
  async function pick() {
    let d, o, p; try { [d, o, p] = await open(NV.fromQuery(here("search")), talker(pick)); } catch { return; }
    const U = NV.unit(o.u), inp = $("#no"), out = $("#mineRow"), key = "pick|" + [o.t, o.w, o.n, o.u || ""].join("|");
    $("#q").textContent = o.u === "m" ? "몇 모둠인가요?" : "몇 번인가요?"; $("#u").textContent = U; $("#task").innerHTML = task(d, o);
    $("#src").innerHTML = `<b>${d.week} 주</b> 측정 AI 답변 ${d.answers}개에 나오지 않은 이름입니다. <a href="https://www.genrank.com/ko-kr/c/${d.key}">출처: GenRank.com</a>`;
    // 같은 QR 을 선생님이 찍으면 종이와 같은 번호 줄의 찜판으로 간다. 아이가 번호를 넣으면 이 칸은 사라진다
    const board = url("board/", NV.toQuery(o)), T = $("#teacher"); $("#toBoard").href = board; $("#sendBoard").onclick = e => send(board, `${d.title} 찜판`, e.target);
    const show = () => {
      const v = Math.floor(Number(inp.value)), bad = $("#badno"); bad.hidden = true; T.hidden = v >= 1 && v <= p.n; if (!inp.value) return;
      if (!(v >= 1 && v <= p.n)) { bad.textContent = NV.SAY.range(p.n, o.u); bad.hidden = false; out.innerHTML = ""; return; }
      out.innerHTML = `<h2>${NV.josa(v + U, "이", "가")} 고를 수 있는 이름입니다</h2>` + p.rows[v - 1].map(x => `<button type="button" class="opt" data-n="${esc(x.name)}">${esc(x.name)}<small>${esc(kind(d, x.name))}</small></button>`).join("") + `<p class="note">지운 이름으로 하고 싶으면 종이에 까닭을 한 줄 더 쓰고 선생님께 말해요.</p>`;
    };
    $("#noform").onsubmit = e => { e.preventDefault(); inp.blur(); show(); }; inp.oninput = () => { if (inp.value.length >= String(p.n).length) show(); };
    const big = (no, n) => {
      const s = $("#picked"); s.hidden = false; $("#pno").textContent = no + U; $("#pname").textContent = n; $(".big", s).style.setProperty("--len", Math.max(4, [...n].length)); $("#pkind").textContent = kind(d, n);
      const a = $("#start"); a.href = official(d, n); a.textContent = d.official.button; $("#typed").textContent = a.href === d.official.search || !/\d/.test(a.href.split("=").pop()) ? `열린 화면의 검색 칸에 '${n}'${/[가-힣]/.test(n.slice(-1)) ? NV.josa(n, "을", "를").slice(n.length) : "를"} 넣으세요.` : "";
      $("#again").onclick = () => { s.hidden = true; mine[key] = null; keep(); }; scrollTo(0, 0);
    };
    out.onclick = e => { const t = e.target.closest("[data-n]"); if (!t) return; mine[key] = [Number(inp.value), t.dataset.n]; keep(); big(...mine[key]); };
    if (mine[key]) { inp.value = mine[key][0]; show(); big(...mine[key]); } else if (inp.value) show();
  }

  function start() { carried(); const p = document.body.dataset.page; if (p === "sheet") sheet(); else if (p === "board") board(); else if (p === "pick") pick(); }
  if (one) one.start = start; else start();
})();
