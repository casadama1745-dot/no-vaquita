/* check.mjs — 배포 전 검사. 하나라도 어긋나면 0 이 아닌 값으로 끝나 배포가 멈춘다. API 키 없이 돈다.
   실행: node check.mjs */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import NV from "./core.js";
import { ROOT, at, readJson, dataDir, topics, loadList, loadTopic, look, clean, OPEN_GROUP } from "./match.mjs";

const bad = [], good = []; const ok = (name, pass, why = "") => { (pass ? good : bad).push(pass ? name : `${name}${why ? " — " + why : ""}`); };
const DIR = dataDir(), idx = readJson(at(DIR, "index.json")), DOCS = at("docs");

// ---------- 1. 저장한 자료 ----------
ok("자료 색인", !!idx && idx.source === "GenRank.com" && /^\d{4}-\d\d-\d\d$/.test(idx.latest) && typeof idx.calls === "number", DIR + "/index.json");
ok("부른 횟수가 하루 한도 안", idx.calls <= 1000, String(idx.calls));
const got = topics.map(t => [t, loadTopic(t)]).filter(x => x[1]);
ok("받은 과제가 있음", got.length > 0);
for (const [t, m] of got) {
  const { rows } = loadList(t);
  for (const w of Object.keys(m.weeks)) {
    const f = readJson(at(DIR, w, t.id + ".json"), readJson(at(DIR, w, t.from + ".json"))), own = f.topic === t.id;      // from 으로 남의 답변을 빌린 과제는 목록 번호를 보지 않는다
    ok(`${t.title} ${w} 모양`, f.week === w && new Date(w + "T00:00:00Z").getUTCDay() === 0 && f.questions.every(q => q.slug && q.text && q.answers.every(a => a.m && [0, 1].includes(a.ok) && a.names.every(i => f.names[i]) && (!own || [...a.hit, ...a.hold].every(i => i >= 0 && i < rows.length)))));
    ok(`${t.title} ${w} 답변 원문을 담지 않음`, !JSON.stringify(f).includes("response_text"));
    ok(`${t.title} ${w} 견본 표시`, !!f.sample === !!idx.sample);
  }
  ok(`${t.title} 합계`, m.count[0] + m.count[1] + m.count[2] === rows.length && new Set(rows.map(r => r.name)).size === rows.length, m.count.join("+"));
  ok(`${t.title} 답변 수`, m.answers > 0 && m.said.every(s => s.n > 0 && s.n <= m.answers));
  ok(`${t.title} 지운 이름은 번호 줄에 없음`, m.said.every(s => !m.table.some(r => r.s === 0 && NV.norm(r.name) === NV.norm(s.name))));
  ok(`${t.title} 화면과 대조표의 횟수가 같음`, m.said.every(s => s.i < 0 || s.n === m.table[s.i].n) && m.table.every(r => r.s !== 1 || m.said.some(s => s.i === r.i)), m.said.filter(s => s.i >= 0 && s.n !== m.table[s.i].n).map(s => `${s.name} ${s.n}/${m.table[s.i].n}`).join(", "));
}
ok("법정 멸종위기 동물 187종", loadList(topics[0]).rows.length === 187);

// ---------- 2. 이름 찾기 규칙 ----------
{
  const A = loadList(topics.find(t => t.id === "animals-wildlife")).rows, C = loadList(topics.find(t => t.id === "places-travel-countries")).rows, one = (L, n, s, e) => look(L.find(r => r.name === n), clean(s), e)[0];
  for (const [L, n, s, want] of [[A, "호랑이", "호랑이가 줄고 있습니다", 2], [A, "호랑이", "**호랑이**: 서식지 감소", 2], [A, "표범", "눈표범은 고산에 삽니다", 1], [A, "표범", "아무르표범(Amur leopard)", 2], [A, "매", "매년 줄고 있습니다", 1], [A, "여우", "마다가스카르 여우원숭이", 1], [A, "따오기", "학명은 Nipponia nippon 입니다", 2], [A, "섬개개비", "바키타와 사올라", 0], [A, "두루미", "재두루미와 흑두루미", 1], [A, "금개구리", "파나마 황금개구리", 1], [A, "반달가슴곰", "지리산 반달곰", 2], [A, "느시", "인도 큰느시", 1], [A, "수달", "자이언트 수달", 1], [A, "독수리", "필리핀 독수리는 희귀합니다", 1], [C, "가나", "어디로 가나요", 1], [C, "인도", "인도네시아 발리", 1], [C, "튀르키예", "터키 카파도키아", 2], [C, "일본", "일본(Japan)", 2], [C, "수단", "이동 수단이 편한 곳", 1], [C, "부탄", "몰디브를 추천합니다", 0], [C, "아랍에미리트", "두바이 여행", 1],
    // 2026-12-20 주까지의 실제 답변에서 잘못 갈랐던 것
    [C, "벨기에", "좋았던 나라는 벨기에랑 스페인", 2], [C, "카타르", "싸우지 않고 효도하는 지름길", 0], [C, "프랑스", "웰니스 여행과 사파리 투어", 0], [C, "아일랜드", "원 아일랜드 원 리조트", 1], [A, "산양", "사올라(베트남·라오스 산양류)", 1], [A, "산양", "Korean goral", 2]]) ok(`찾기: ${n} ← ${s}`, one(L, n, s) === want, `${one(L, n, s)} (바른 값 ${want})`);
  ok("찾기: GenRank 가 뽑은 이름이면 나옴", one(A, "매", "글에는 없음", ["매"]) === 2);
  ok("찾기: 호칭이 붙어도 같은 분", one(loadList(topics.find(t => t.id === "people-historical")).rows, "유관순", "글에는 없음", ["유관순 열사"]) === 2);
}

// ---------- 3. 번호 줄 나누기 ----------
for (const [t, m] of got.filter(x => x[1].open)) {
  const d = { id: t.id, week: m.week, easy: t.easy || [], list: m.table.map(r => [r.name, r.group, r.note, r.s]) }, soft = m.table.filter(r => r.s === 0 && d.easy.includes(r.group)).length; let twin = 0, wrong = 0, first = 0, few = 0, same = 0;
  for (let n = 1; n <= NV.MAX_N; n++) for (const drop of [[], m.table.filter(r => r.s === 0).slice(3, 9).map(r => r.i)]) {
    const p = NV.plan(d, { n, drop }), all = p.rows.flat().map(x => x.name), kinds = new Set(m.table.filter(r => r.s === 0).map(r => r.group)).size;
    if (new Set(all).size !== all.length) twin++; if (all.some(x => m.table.find(r => r.name === x).s !== 0) || drop.some(i => all.includes(d.list[i][0]))) wrong++;
    if (!drop.length && d.easy.length && soft >= n && p.k && p.rows.some(r => !d.easy.includes(m.table[r[0].i].group))) first++;
    if (p.k > NV.MAX_PER || p.k !== Math.min(5, Math.floor(p.pool / n))) few++; if (JSON.stringify(NV.plan(d, { n, drop }).rows) !== JSON.stringify(p.rows)) same++;
    if (!drop.length && p.k === 5 && kinds >= 5 && n >= 12 && p.rows.some(r => new Set(r.map(x => m.table[x.i].group)).size < 3)) first += 1000;
  }
  ok(`${t.title} 1~${NV.MAX_N}명: 겹치는 이름 없음`, !twin, twin + "번"); ok(`${t.title}: 나오지 않은 이름만 실음`, !wrong, wrong + "번"); ok(`${t.title}: 첫 이름은 자료가 많은 분류, 한 줄에 분류 셋 이상`, !first, String(first)); ok(`${t.title}: 번호마다 5개 이하`, !few); ok(`${t.title}: 다시 열어도 같은 줄`, !same);
  const q = NV.toQuery({ t: t.id, w: m.week, n: 24, d: "2027-01-04", drop: [3, 40], add: ["뿔도마뱀", "a&b"] }), b = NV.fromQuery(q); ok(`${t.title}: 주소에 담았다가 그대로 꺼냄`, b.t === t.id && b.w === m.week && b.n === 24 && b.drop.join() === "3,40" && b.add.join() === "뿔도마뱀,a&b");
  // 종이에 찍히는 안내문 번호: 교실 컴퓨터에서 넣으면 종이와 같은 줄이 나와야 한다
  const ids = topics.map(x => x.id), no = ids.indexOf(t.id) + 1, tries = [{ n: 24, u: "", d: "2027-01-04" }, { n: 6, u: "m", d: "2026-12-28" }, { n: 36, u: "", d: "2027-02-15", drop: [3, 40, 100] }].map(x => ({ t: t.id, w: m.week, ...x }));
  ok(`${t.title}: 안내문 번호를 넣으면 종이와 같은 줄`, tries.every(o => { const c = NV.toCode(o, no), r = c && NV.fromCode(` ${c.toUpperCase()} `, ids, idx.weeks); return r && r.t === o.t && r.d === o.d && JSON.stringify(NV.plan(d, r).rows) === JSON.stringify(NV.plan(d, o).rows); }) && !NV.fromCode("1-9999-24-0104", ids, idx.weeks) && !NV.fromCode("바키타", ids, idx.weeks) && NV.toCode({ ...tries[0], add: ["뿔도마뱀"] }, no) === "");
}

// ---------- 4. 만든 페이지 ----------
const files = []; (function walk(d) { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) walk(p); else files.push(p); } })(DOCS);
const html = files.filter(f => f.endsWith(".html")), titles = new Map(), text = s => s.replace(/<(script|style)[\s\S]*?<\/\1>/g, " ").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ");
const API = new Set(got.flatMap(([, m]) => m.said.map(s => s.name))), map = fs.readFileSync(path.join(DOCS, "sitemap.xml"), "utf8"); const probs = { 제목: [], 설명: [], "공유 그림": [], "측정 주": [], "GenRank 링크": [], "색인 막힘": [], "끊긴 링크": [], "빈 칸": [], 빈말: [], 그림글자: [], 사이트맵: [], "견본 띠": [], "외부 코드": [] };
// 배포 주소가 정해지면 404.html 은 꾸밈·코드를 절대 주소로 부른다. 우리 주소는 외부로 치지 않는다
const SITE = fs.readFileSync(path.join(DOCS, "index.html"), "utf8").match(/rel="canonical" href="([^"]+)/)?.[1] || "", mine = s => SITE ? s.replaceAll(SITE, "./") : s;
const EMO = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B50}\u{2B55}\u{FE0F}]/u, WORDS = /AI 기반|한눈에|인사이트|스마트한|혁신적|차별화된|손쉽게|원클릭/;
for (const f of html) {
  const s = fs.readFileSync(f, "utf8"), n = path.relative(DOCS, f).replace(/\\/g, "/"), body = text(s), title = s.match(/<title>([^<]+)/)?.[1], desc = s.match(/name="description" content="([^"]+)/)?.[1] || "", og = s.match(/og:image" content="([^"]+)/)?.[1] || "", lost = n === "404.html";
  if (!title || titles.has(title) && !(n.startsWith("c/") && titles.get(title) === "index.html")) probs.제목.push(n); titles.set(title, n);
  if (desc.length < 20 && !lost || desc.length > 200) probs.설명.push(n + ` ${desc.length}자`);
  const img = path.join(DOCS, "og", path.basename(decodeURIComponent(og))); if (!fs.existsSync(img) || fs.readFileSync(img).readUInt32BE(16) !== 1200) probs["공유 그림"].push(n);
  if (!body.includes(got[0][1].week)) probs["측정 주"].push(n); if (!lost && !/genrank\.com\/ko-kr\/[cqe]\//.test(s)) probs["GenRank 링크"].push(n);
  if (/이름은 입니다|undefined|NaN/.test(desc + body) || /<ul class="names"><\/ul>/.test(s)) probs["빈 칸"].push(n);
  if (/noindex/i.test(s)) probs["색인 막힘"].push(n); if (WORDS.test(body)) probs.빈말.push(n + " " + body.match(WORDS)[0]); if (EMO.test(s)) probs.그림글자.push(n + " " + s.match(EMO)[0]);
  if (!!idx.sample !== s.includes("견본 데이터 — 실제 데이터 아님")) probs["견본 띠"].push(n); if (/<script[^>]+src="https?:/.test(mine(s)) || /<link[^>]+stylesheet[^>]+https?:/.test(mine(s))) probs["외부 코드"].push(n);
  if (!lost && !map.includes(encodeURI(n.replace(/index\.html$/, "")).replace(/&/g, "&amp;") + "</loc>")) probs.사이트맵.push(n);
  for (const [, h] of s.matchAll(/(?:href|src)="([^"#?]+)[^"]*"/g)) { if (/^(https?:|data:|mailto:)/.test(h)) continue; let p = path.resolve(path.dirname(f), decodeURIComponent(h)); if (h.endsWith("/")) p = path.join(p, "index.html"); if (!fs.existsSync(p)) probs["끊긴 링크"].push(`${n} → ${h}`); }
}
for (const [k, v] of Object.entries(probs)) ok(`페이지 ${html.length}쪽: ${k}`, !v.length, `${v.length}곳 (${v.slice(0, 3).join(", ")})`);
// 이름마다 주소 하나: 과제 화면의 이름 목록에 있는 이름은 모두 서비스 안의 자기 페이지로 이어지고, 그 페이지에 그 이름이 있어야 한다
const called = new Map();                                 // 두 과제가 같은 GenRank 이름을 다르게 적으면(Korean goral 과 산양) 페이지는 하나를 함께 쓴다
for (const [, m] of got) for (const x of m.said) if (x.slug) called.set(x.slug, [...(called.get(x.slug) || []), x.name]);
const alias = n => [n, ...[...called.values()].filter(v => v.includes(n)).flat()];
for (const [t, m] of got.filter(x => x[1].open)) {
  const file = path.join(DOCS, "c", t.id, "index.html"), s = fs.readFileSync(file, "utf8"), links = new Map(), bare = [], lost = [];
  for (const [, ul] of s.matchAll(/<ul class="names">([\s\S]*?)<\/ul>/g)) for (const [, li] of ul.matchAll(/<li>([\s\S]*?)<\/li>/g)) { const a = li.match(/<a href="([^"]+)">([^<]+)<\/a>/); if (!a || /^https?:/.test(a[1])) bare.push(text(li).trim()); else links.set(a[2].replace(/&amp;/g, "&"), a[1]); }
  for (const [name, h] of links) { const p = path.join(path.resolve(path.dirname(file), decodeURIComponent(h)), "index.html"); const body = fs.existsSync(p) ? text(fs.readFileSync(p, "utf8")) : ""; if (!alias(name).some(n => body.includes(n))) lost.push(name); }
  const want = [...m.said.map(x => x.name), ...m.table.filter(r => r.s !== 1).map(r => r.name)], miss = want.filter(n => !links.has(n));
  ok(`${t.title}: 이름 ${want.length}개마다 따로 열리는 주소`, !bare.length && !lost.length && !miss.length, `주소 없음 ${bare.length} ${bare.slice(0, 3)} / 안 열림 ${lost.slice(0, 3)} / 목록에 빠짐 ${miss.slice(0, 3)}`);
}
const home = fs.readFileSync(path.join(DOCS, "index.html"), "utf8"), cut = [...home.match(/<p class="wongo"[\s\S]*?<\/p>/)[0].matchAll(/<(?:del|mark)><a href="([^"]+)">([^<]+)/g)];
ok("첫 화면의 지운 이름은 모두 API 응답에서 옴", cut.length > 0 && cut.every(x => API.has(x[2].replace(/&amp;/g, "&"))), cut.map(x => x[2]).join(", ")); ok("지운 이름마다 GenRank 이름 페이지 링크", cut.every(x => /genrank\.com\/ko-kr\/e\/.+/.test(x[1])));
ok("첫 화면 글에 단추와 한 줄 소개가 있음", /이대로 인쇄/.test(home) && /조사 숙제 안내문을 만듭니다/.test(home));
const status = text(fs.readFileSync(path.join(DOCS, "status", "index.html"), "utf8")); ok("막혔을 때 나오는 말이 글로 있음", [NV.SAY.code(), NV.SAY.slow(), NV.SAY.fail(), NV.SAY.quota(), NV.SAY.lost(), NV.SAY.empty(), NV.SAY.range(24), NV.SAY.error(got[0][1].week), NV.SAY.measuring(got[0][1].week)].every(x => status.includes(x)));
ok("robots.txt 모두 허용", /Allow: \//.test(fs.readFileSync(path.join(DOCS, "robots.txt"), "utf8")) && !/Disallow: *\S/.test(fs.readFileSync(path.join(DOCS, "robots.txt"), "utf8")));
ok("종이의 QR 하나에 학생과 선생님의 길이 함께 있음", /<b>학생<\/b> 내 번호 고르기<br><b>선생님<\/b> 찜판 열기/.test(home) && /id="teacher"[\s\S]*이 안내문의 찜판 열기/.test(fs.readFileSync(path.join(DOCS, "pick", "index.html"), "utf8")) && /id="codeform"/.test(fs.readFileSync(path.join(DOCS, "board", "index.html"), "utf8")));
ok("나눠 준 QR 이 여는 저장본", got.filter(x => x[1].open).every(([t, m]) => fs.existsSync(path.join(DOCS, "data", m.week, t.id + ".js"))));

// ---------- 5. 꾸밈 규칙: 흔한 모양을 쓰지 않는다 ----------
const css = fs.readFileSync(path.join(DOCS, "style.css"), "utf8").replace(/@font-face\{[^}]*\}/g, "");
ok("꾸밈 파일의 기본 규칙이 살아 있음", ((x) => /\*\{[^}]*margin:0/.test(x) && /:root\{[^}]*--desk/.test(x) && /<style>:root\{[^}]*--desk/.test(home))(css.replace(/\/\*[\s\S]*?\*\//g, "")));
ok("그라데이션 없음", !/gradient\(/.test(css + home)); ok("흐림 효과 없음", !/blur\(|backdrop-filter/.test(css)); ok("한쪽 색 띠 없음", !/border-(left|right)\s*:\s*[3-9]px/.test(css)); ok("둥근 카드 없음", !/border-radius/.test(css));
ok("빨강은 지운 이름에만", (css.match(/var\(--red\)/g) || []).length <= 3); ok("인쇄할 때 검은 두 줄", /@media print[\s\S]*line-through double #000/.test(css));

// ---------- 6. 비밀값 ----------
const leak = []; (function walk(d) { for (const f of fs.readdirSync(d, { withFileTypes: true })) { if ([".git", ".cache", "node_modules"].includes(f.name)) continue; const p = path.join(d, f.name); if (f.isDirectory()) walk(p); else if (/\.(mjs|js|json|html|css|md|csv|txt|yml|svg|xml)$/.test(f.name) && /grk_[A-Za-z0-9]{6,}|Bearer [A-Za-z0-9_-]{16,}/.test(fs.readFileSync(p, "utf8"))) leak.push(path.relative(ROOT, p)); } })(ROOT);
ok("API 키처럼 보이는 글자가 없음", !leak.length, leak.join(", ")); ok("브라우저 코드가 GenRank API 를 부르지 않음", !/genrank\.com\/api/.test(fs.readFileSync(path.join(DOCS, "app.js"), "utf8")));
if (fs.existsSync(at("README.md"))) { const r = fs.readFileSync(at("README.md"), "utf8"); ok("README 에 쓴 API 경로와 실행 방법", ["/runs", "/categories/{key}/questions", "/categories/{key}/rankings", "/questions/{slug}/results", "node fetch.mjs", "node build.mjs"].every(x => r.includes(x))); }

console.log(`${idx.sample ? "[견본 자료] " : ""}통과 ${good.length}, 어긋남 ${bad.length} (페이지 ${html.length}쪽)`); if (bad.length) { console.log(bad.map(b => "  - " + b).join("\n")); process.exit(1); }
// 배포를 막지는 않지만 사람이 볼 것: 종이에 영어로 찍히는 이름 → 목록 CSV 의 '같은이름'이나 topics.json 의 ko 에 적는다
const latin = got.flatMap(([t, m]) => m.said.slice(0, 10).filter(s => !/[가-힣]/.test(s.name)).map(s => `${t.title} ${s.name}`)); if (latin.length) console.log("살펴볼 것 — 한글 이름이 없는 지운 이름: " + latin.join(", "));
if (got.some(x => !x[1].open)) console.log("열지 않은 과제: " + got.filter(x => !x[1].open).map(([t, m]) => `${t.title} (남은 이름 ${m.count[0]}, 문턱 ${OPEN_GROUP})`).join(", "));
