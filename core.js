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
