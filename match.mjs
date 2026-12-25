/* match.mjs — AI 답변과 공공 이름 목록을 맞대 본다.

   이름마다 세 갈래 가운데 하나로 나눈다. 헷갈리면 안내문에 싣지 않는다.
     나옴        답변에 그 이름(국명·다른 이름·학명)이 있다
     보류        다른 낱말 속에 글자가 들어 있거나('눈표범' 속 '표범'), 흔한 낱말과 같다('매', '가나')
     나오지 않음  어느 답변에도 없다 → 번호 줄에 싣는다

   실행: node match.mjs      주마다 뽑아 둔 자료(data/주/과제.json) 네 주를 합쳐 대조표(data/주/과제.csv)를 만든다.
        .cache 에 답변 원문이 남아 있으면(가져오기를 돌린 그 컴퓨터) 규칙을 고친 뒤 원문부터 다시 맞대 본다. */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import NV from "./core.js";

export const ROOT = path.dirname(fileURLToPath(import.meta.url));
export const at = (...p) => path.join(ROOT, ...p);
export const readJson = (f, no = null) => { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch { return no; } };
// 쓰다가 끊겨도 옛 파일이 남도록 임시 파일에 쓰고 바꿔치기한다
export function save(f, text) { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f + ".tmp", text); fs.renameSync(f + ".tmp", f); }
export const dataDir = () => fs.existsSync(at("data", "index.json")) ? "data" : "data-sample";
export const { site, topics } = readJson(at("topics.json"));
export const WINDOW = 4;                                   // 최근 네 주를 함께 본다
export const OPEN = 72, OPEN_GROUP = 12;                   // 24명 × 3개, 6모둠 × 2개

// ---------- 이름 목록 ----------
export function parseCsv(text) {
  const rows = []; let row = [], cell = "", q = false; text = text.replace(/^﻿/, "");
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true; else if (c === ",") { row.push(cell); cell = ""; } else if (c === "\n") { row.push(cell.replace(/\r$/, "")); rows.push(row); row = []; cell = ""; } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const [head, ...body] = rows.filter(r => r.some(x => x.trim()));
  return body.map(r => Object.fromEntries(head.map((h, i) => [h.trim(), (r[i] || "").trim()])));
}
const lists = {};
export function loadList(t) {
  if (lists[t.id]) return lists[t.id];
  const text = fs.readFileSync(at(t.list), "utf8"), col = t.columns || {}, cut = s => (s || "").split("|").map(x => x.trim()).filter(Boolean);
  const rows = parseCsv(text).map((r, i) => ({ i, name: r["이름"], group: r["분류"] || "기타", note: r[col.note] || "", extra: r[col.extra] || "", latin: r[col.latin] || "", same: cut(r["같은이름"]), near: cut(r["헷갈리는말"]).filter(x => x !== "*"), word: cut(r["헷갈리는말"]).includes("*") || [...r["이름"]].length === 1 }));
  return lists[t.id] = { rows, hash: crypto.createHash("sha1").update(text + RULE).digest("hex").slice(0, 10) };
}

// ---------- 답변 글에서 찾기 ----------
const RULE = "규칙 5";
const HAN = /[가-힣]/;
// 이름 바로 뒤에 붙어도 같은 말로 치는 조사·꾸밈말
const TAIL = /^(?:은|는|이|가|을|를|의|와|과|랑|이랑|도|만|에|에서|에는|에도|에게|로|으로|라|라는|라고|란|이란|이나|나|이며|며|이고|고|이자|다|이다|입니다|이에요|예요|이라|까지|부터|처럼|보다|마다|등|들|들은|들이|들의|류|류는|씨|님|선생|의사|열사|장군|여사|목사|인|이죠|였다|이었다)(?![가-힣])/;
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
export const clean = s => String(s || "").normalize("NFC").replace(/\]\((?:https?:)?\/\/[^)\s]*\)/g, "] ").replace(/https?:\/\/\S+/g, " ").replace(/[*_`#>|~]+/g, " ").replace(/[ \t ]+/g, " ");
const loose = w => new RegExp([...w.replace(/\s+/g, "")].map(esc).join([...w.replace(/\s+/g, "")].length > 3 || /\s/.test(w) ? " ?" : ""), "g");
const reg = {}; const rx = w => reg[w] || (reg[w] = /[가-힣]/.test(w) ? loose(w) : new RegExp("(?<![A-Za-z])" + esc(w) + "(?![A-Za-z])", w.length < 4 ? "g" : "gi"));

// GenRank 가 뽑은 이름에서 풀이와 호칭을 뗀다: '조지아 (국가)' → '조지아', '유관순 열사' → '유관순'
const bare = s => s.replace(/\s*\([^)]*\)\s*$/, "").replace(/\s+(?:독립운동가|열사|의사|선생|장군|여사|목사|박사)$/, "").trim();

/* 답변 하나에서 이름 하나를 찾는다 → [2 나옴 | 1 보류 | 0 없음, 걸린 말] */
export function look(row, text, entities) {
  const own = [row.name, ...row.same, row.latin].filter(Boolean).map(NV.norm);
  if (entities && entities.some(e => own.includes(NV.norm(bare(e))))) return [2, row.name];
  let hold = "", t = text;
  // 헷갈리는 말부터 가린다. 도시 이름은 낱말 첫머리에 있을 때만 ('효도하는'의 '도하'는 카타르가 아니다)
  for (const w of row.near) { const inside = NV.norm(w).includes(NV.norm(row.name)); t = t.replace(rx(w), (m, i, all) => { if (!inside && HAN.test(all[i - 1] || " ")) return m; hold = hold || m; return "■".repeat(m.length); }); }
  for (const w of [row.name, ...row.same]) for (const m of t.matchAll(rx(w))) {
    const before = t[m.index - 1] || " ", after = t.slice(m.index + m[0].length, m.index + m[0].length + 6);
    if (!HAN.test(w)) { if (row.word) { hold = hold || m[0]; continue; } return [2, m[0]]; }
    const alone = !HAN.test(before) && (!HAN.test(after[0] || " ") || TAIL.test(after));
    if (alone && !row.word) return [2, m[0]];
    hold = hold || (t.slice(Math.max(0, m.index - 3), m.index).match(/[가-힣]*$/)[0] + m[0] + after.match(/^[가-힣]*/)[0].slice(0, 3));
  }
  // 학명은 앞 두 낱말(속명·종명)로, 영어 이름은 통째로 찾는다
  if (row.latin) { const w = /^[A-Z][a-z]+ [a-z]+/.test(row.latin) ? row.latin.split(" ").slice(0, 2).join(" ") : row.latin; if (w.length > 3 && t.search(rx(w)) >= 0) return [2, w]; }
  return hold ? [1, hold] : [0, ""];
}

/* 한 주 치 답변 → 저장할 자료. 답변 원문은 담지 않는다.
   answers: [{slug, text(질문), rows:[{model_id, status, measured_at, response_text, entities}]}] */
export function extract(topic, week, answers, meta = {}) {
  const { rows, hash } = loadList(topic), names = {}, saw = {}, why = {};
  const questions = answers.map(q => ({
    slug: q.slug, text: q.text,
    answers: q.rows.map(r => {
      const ok = r.status === "ok" && (r.response_text || "").trim().length > 0;
      const a = { m: r.model_id, ok: ok ? 1 : 0, len: (r.response_text || "").length, names: [], hit: [], hold: [] };
      if (!ok) return a;
      const t = clean(r.response_text), ents = (r.entities || []).filter(e => e && e.id && e.name);
      for (const e of ents) { names[e.id] = [e.name, e.slug || ""]; if (!a.names.includes(e.id)) a.names.push(e.id); }
      for (const row of rows) { const [s, w] = look(row, t, ents.map(e => e.name)); if (s === 2) { a.hit.push(row.i); saw[row.i] = saw[row.i] || w; } else if (s === 1) { a.hold.push(row.i); why[row.i] = why[row.i] || w; } }
      // 목록에 없는 곳(대만·바티칸)도 같은 셈법으로: GenRank 가 뽑지 않았어도 글에 있으면 센다
      const side = Object.entries(topic.apart || {}).filter(([, v]) => look({ name: v[0], same: v.slice(1), near: [] }, t, ents.map(e => e.name))[0] === 2).map(([k]) => k); if (side.length) a.side = side;
      return a;
    }),
  }));
  return { source: "GenRank.com", ...meta, topic: topic.id, week, rules: hash, questions, names, saw, why };
}

/* 이름 목록을 고쳤거나 새 과제를 더했는데 답변 원문이 없을 때(포크한 저장소):
   GenRank 가 답변에서 뽑아 준 이름하고만 맞대 본다. 화면에도 그렇게 적는다. */
function byNames(rows, f) {
  const hit = {}, hold = {}, why = {};
  for (const [id, [name]] of Object.entries(f.names)) { const n = NV.norm(bare(name)); for (const r of rows) { const own = [r.name, ...r.same, r.latin].filter(Boolean).map(NV.norm); if (own.includes(n)) (hit[id] = hit[id] || []).push(r.i); else if (own.some(o => o.length > 1 && /[가-힣]/.test(o) && n.includes(o))) { (hold[id] = hold[id] || []).push(r.i); why[r.i] = why[r.i] || name; } } }
  const pick = (m, a) => [...new Set(a.names.flatMap(id => m[id] || []))];
  return { ...f, saw: {}, why, questions: f.questions.map(q => ({ ...q, answers: q.answers.map(a => ({ ...a, hit: pick(hit, a), hold: pick(hold, a) })) })) };
}

// '양쯔강돌고래 (바이지)' → '양쯔강돌고래'. 원고지 칸에는 괄호 풀이를 빼고 적는다
const plain = s => s.replace(/\s*\([^)]*\)\s*$/, "").replace(/^[《〈「『](.+)[》〉」』]$/, "$1").trim() || s;

// ---------- 네 주 합치기 ----------
export function merge(topic, files) {
  if (!files.length) return null;
  const { rows, hash } = loadList(topic), stale = files.some(f => f.rules !== hash), use = files.slice().sort((a, b) => b.week < a.week ? -1 : 1).slice(0, WINDOW).map(f => stale ? byNames(rows, f) : f), now = use[0];
  // 같은 것을 두 번 세지 않게 이름을 목록 번호로 모은다: 'UAE'와 '아랍에미리트', '김구'와 '김구 독립운동가'
  const own = new Map(); for (const r of rows) for (const w of [r.name, ...r.same, r.latin]) if (w) own.set(NV.norm(w), r.i);
  const side = new Map(Object.entries(topic.apart || {}).flatMap(([k, v]) => v.map(w => [NV.norm(w), "x" + k])));   // 답변에는 많이 나왔지만 목록에 없는 곳
  const keyOf = (id, name) => { const n = NV.norm(bare(name)); return own.has(n) ? "r" + own.get(n) : side.get(n) || id; };
  const hits = new Map(), holds = new Map(), said = new Map(), saw = {}, why = {}; let answers = 0; const perQ = {}, weeks = {}, ais = {};
  const slot = k => said.get(k) || said.set(k, { id: k, i: k[0] === "r" ? Number(k.slice(1)) : -1, n: 0, now: 0, old: 0, as: new Map() }).get(k);
  for (const f of use) { weeks[f.week] = 0; const who = new Set(); for (const q of f.questions.filter(q => !topic.questions || topic.questions.includes(q.slug))) for (const a of q.answers) {
    if (!a.ok) continue; answers++; weeks[f.week]++; who.add(a.m); (perQ[q.slug] = perQ[q.slug] || { slug: q.slug, text: q.text, answers: 0, names: {} }).answers++;
    if (f === now) perQ[q.slug].text = q.text;
    const here = new Set(a.hit.map(i => "r" + i));           // 글에서 찾은 목록 이름에 GenRank 가 뽑은 이름을 더한다. 답변 하나에 한 번만 센다
    for (const id of a.names) { const [name, slug] = f.names[id], k = keyOf(id, name), as = slot(k).as; if (!as.has(id)) as.set(id, { name, slug, n: 0 }); as.get(id).n++; here.add(k); }
    for (const k of a.side || []) here.add("x" + k);
    for (const k of here) { const s = slot(k); s.n++; s[f === now ? "now" : "old"]++; perQ[q.slug].names[k] = (perQ[q.slug].names[k] || 0) + 1; }
    for (const i of a.hit) hits.set(i, (hits.get(i) || 0) + 1);
    for (const i of a.hold) holds.set(i, (holds.get(i) || 0) + 1);
  } ais[f.week] = who.size; for (const [k, w] of Object.entries(f.saw)) saw[k] = saw[k] || w; for (const [k, w] of Object.entries(f.why)) why[k] = why[k] || w; }
  const table = rows.map(r => hits.has(r.i) ? { ...r, s: 1, n: hits.get(r.i), w: saw[r.i] || r.name } : holds.has(r.i) ? { ...r, s: 2, n: holds.get(r.i), w: why[r.i] || r.name } : { ...r, s: 0, n: 0, w: "" });
  // 보여 줄 이름은 답변에 가장 자주 나온 한글 이름. GenRank 이름이 영어뿐이면 목록 이름을 쓴다 ('Korean goral' → '산양')
  const label = s => { const [a] = [...s.as.values()].sort((x, y) => HAN.test(y.name) - HAN.test(x.name) || y.n - x.n), r = rows[s.i]; return { ...s, full: a ? a.name : r.name, slug: a ? a.slug : "", name: !r ? topic.ko?.[a.name] || plain(a.name) : a && HAN.test(a.name) ? bare(plain(a.name)) : r.name, fresh: s.now > 0 && s.old === 0 && use.length > 1 }; };
  const rank = Object.fromEntries((now.rankings || []).map((x, i) => [x[0], i])), best = s => Math.min(9e9, ...[...s.as.keys()].map(id => rank[id] ?? 9e9));
  // 과제와 상관없는 이름은 거른다. show:"list" 는 목록에 있는 것만, skip 은 동물이 아닌 것(단체·식물)을 뺀다
  const all = [...said.values()].filter(s => topic.show !== "list" || s.i >= 0).map(label).filter(s => !(topic.skip || []).includes(s.full))
    .sort((a, b) => b.n - a.n || best(a) - best(b) || (a.name < b.name ? -1 : 1));
  const count = [0, 1, 2].map(s => table.filter(r => r.s === s).length), apart = Object.keys(topic.apart || {}).filter(k => said.has("x" + k)).map(k => [k, said.get("x" + k).n]);
  return { topic: topic.id, sample: !!now.sample, week: now.week, weeks, ais, answers, methodology: now.methodology || "", fetched_at: now.fetched_at || "", ranked: now.ranked ?? null, category: now.category || topic.title, questions: Object.values(perQ), said: all, apart, table, count, stale, open: count[0] >= OPEN ? "class" : count[0] >= OPEN_GROUP ? "group" : "" };
}
export function weekFiles(topic, dir = dataDir(), upTo = "9999") {
  const base = at(dir); if (!fs.existsSync(base)) return [];
  return fs.readdirSync(base).filter(w => /^\d{4}-\d\d-\d\d$/.test(w) && w <= upTo).map(w => readJson(path.join(base, w, topic.id + ".json")) || (topic.from ? readJson(path.join(base, w, topic.from + ".json")) : null)).filter(Boolean);
}
export const genrankKey = t => t.from || t.id;             // 과제가 기대는 GenRank.com 카테고리
export const loadTopic = (topic, dir, upTo) => merge(topic, weekFiles(topic, dir, upTo));

/* .cache 에 남은 원문으로 다시 뽑기 — 이름 목록이나 규칙을 고쳤을 때 API 를 다시 부르지 않으려고 */
export function fromCache(topic, dir) {
  let n = 0;
  for (const f of weekFiles(topic, dir)) {
    const raw = f.questions.map(q => readJson(at(".cache", f.week, q.slug + ".json")));
    if (f.rules === loadList(topic).hash || !raw.length || raw.some(x => !x) || f.sample) continue;
    const { questions, names, saw, why, rules, topic: _t, week, source, ...meta } = f;
    save(at(dir, f.week, topic.id + ".json"), JSON.stringify(extract(topic, f.week, raw, meta)) + "\n"); n++;
  }
  return n;
}
const STATE = ["나오지 않음", "나옴", "보류"];
export function toCsv(m, topic) {
  const q = v => /[",\n]/.test(v) ? `"${String(v).replace(/"/g, '""')}"` : v, col = topic.columns || {};
  const head = ["이름", "분류", ...(col.note ? [col.note] : []), ...(col.latin ? [col.latin] : []), "결과", "나온 답변 수", "살펴본 답변 수", "답변에서 걸린 말", "함께 찾은 말"];
  return "﻿" + [head, ...m.table.map(r => [r.name, r.group, ...(col.note ? [r.note] : []), ...(col.latin ? [r.latin] : []), STATE[r.s], r.n, m.answers, r.w, r.same.join(" ")])].map(r => r.map(q).join(",")).join("\n") + "\n";
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dir = dataDir();
  for (const t of topics) {
    const again = fromCache(t, dir), m = loadTopic(t, dir);
    if (!m) { console.log(`${t.title}: 아직 받은 답변이 없습니다`); continue; }
    save(at(dir, m.week, t.id + ".csv"), toCsv(m, t));
    console.log(`${t.title}${m.sample ? " (견본)" : ""}: ${m.week} 주, 답변 ${m.answers}개 → 나옴 ${m.count[1]} · 보류 ${m.count[2]} · 나오지 않음 ${m.count[0]} = ${m.table.length}${again ? ` (원문으로 ${again}주 다시 맞댐)` : ""}${m.stale ? " — 답변 원문이 없어 GenRank 가 뽑은 이름하고만 맞댐" : ""}${m.open === "class" ? "" : m.open ? " → 모둠 과제로만 엶" : " → 열지 않음"}`);
  }
}
