/* build.mjs — data/ 의 자료로 docs/ 의 모든 페이지를 만든다. 내용은 전부 첫 HTML 에 글로 들어간다.
   쪽마다 제목·설명·공유 그림을 따로 만든다: page({ file, title, desc, og, body }) 가 <title>, meta description, og:title, og:description, og:image(og/이름.png, 1200×630)를 쓴다.
     첫 화면   바키타 금지 — AI의 뻔한 답을 미리 지운 숙제 안내문   og/home.png
     질문      AI에게 이렇게 물었습니다: 질문 글                     og/q-질문.png
     이름      그 이름과 대신 고를 이름                              og/ 이름마다 한 장
     check.mjs 가 모든 쪽을 열어 제목이 겹치거나 설명·공유 그림이 빠지면 배포를 멈춘다.
   실행: node build.mjs            (GitHub Actions 가 배포 주소를 SITE_URL 로 넘기면 절대 주소·QR·사이트맵까지 채운다) */
import fs from "node:fs";
import path from "node:path";
import NV from "./core.js";
import "./qr.js";
import { at, readJson, save, dataDir, topics, site, loadTopic, toCsv, genrankKey } from "./match.mjs";
import { card, wax } from "./og.mjs";

const DIR = dataDir(), OUT = "docs", index = readJson(at(DIR, "index.json"), {}), SAMPLE = !!index.sample;
const SITE = (process.env.SITE_URL || site.url || "").replace(/\/*$/, m => process.env.SITE_URL || site.url ? "/" : ""), REPO = process.env.GITHUB_REPOSITORY ? "https://github.com/" + process.env.GITHUB_REPOSITORY : site.repo || "";
const G = "https://www.genrank.com/ko-kr", e = NV.esc, j = NV.josa, today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10), DUE = NV.nextDue(today), N = 24;
const all = topics.map(t => ({ t, m: loadTopic(t, DIR) })).filter(x => x.m && x.m.answers), live = all.filter(x => x.m.open && x.m.said.length), shut = topics.filter(t => !live.some(x => x.t === t));
if (!live.length) { console.log("열 수 있는 과제가 없어 화면을 바꾸지 않습니다. 지난 화면이 그대로 남습니다."); process.exit(0); }
const main = live[0], safe = s => s.replace(/[<>:"/\\|?*%#]+/g, "-").replace(/\s+/g, "-"), enc = s => s.split("/").map(encodeURIComponent).join("/");
const gc = t => `${G}/c/${genrankKey(t)}`, gq = s => `${G}/q/${encodeURIComponent(s)}`, ge = s => `${G}/e/${encodeURIComponent(s)}`;
const PHONE_AT = /\/\*PHONE[\s\S]*?\/\*\/PHONE\*\/\n?/, PHONE = (fs.readFileSync(at("style.css"), "utf8").match(PHONE_AT) || [""])[0].replace(/\/\*PHONE[^\n]*\n/, "/* 휴대폰 먼저, 360px부터 */\n").replace(/\/\*\/PHONE\*\/\n?/, "").trim();      // 휴대폰 규칙은 HTML 안에 넣어 첫 화면과 함께 읽힌다
// 색·글꼴·원고지 칸 크기도 HTML 안에 넣는다. style.css 를 기다리지 않고 첫 화면이 제 색으로 뜬다
const LOOK = (fs.readFileSync(at("style.css"), "utf8").match(/\/\*LOOK[^\n]*\n([\s\S]*?)\/\*\/LOOK\*\//) || ["", ""])[1].trim();
const pages = [], ogs = [], metas = new Map();
const top = m => m.said.slice(0, 3).map(s => s.name), list3 = a => a.join("·"), wk = m => `${m.week} 주 측정`;
const cutName = t => t.cut || "AI가 많이 말한 이름", gone = t => t.cut || "지운 이름", five = t => t.counter === "분" ? "다섯 분" : "5가지", tag = t => t.mark === "box" ? "mark" : "del";
// 받은 시각은 한국 시각으로 적는다
const when = s => s ? new Date(new Date(s).getTime() + 9 * 3600e3).toISOString().slice(0, 16).replace("T", " ") : "";
const KO = ["", "한", "두", "세", "네", "다섯", "여섯", "일곱", "여덟", "아홉", "열"], spots = n => `${KO[n] || n} 곳`, asking = t => t.asked ? `AI에게 ${t.asked} 물은` : "AI에게 받은";
// 답한 AI 수. 주마다 다르면 그 주를 함께 적는다: 'AI 여섯 곳(11월 29일 주는 여덟 곳)'
const nowAi = m => m.ais[m.week] || Math.max(...Object.values(m.ais)), panel = m => { const odd = Object.entries(m.ais).filter(([w, n]) => m.weeks[w] && n !== nowAi(m)); return `AI ${spots(nowAi(m))}${odd.length ? `(${odd.map(([w, n]) => `${NV.day(w).replace(/ \S+$/, "")} 주는 ${spots(n)}`).join(", ")})` : ""}`; };
// check-links.mjs 가 열어 보고 '그 이름의 페이지가 아님'으로 표시한 번호는 검색 화면으로 보낸다
const dead = Object.entries(readJson(at("data", "links.json"), {}).pages || {}).filter(([, v]) => v === 0).map(([k]) => Number(k));
for (const { m } of all) for (const r of m.table) if (r.extra && dead.includes(Number(r.extra))) r.extra = "";
const official = (t, r) => r.extra && t.official.page ? t.official.page.replace("{번호}", r.extra) : t.official.search;
// 사람은 분류 대신 '1992년 1월 이달의 독립운동가'처럼 적는다
const kind = (r, t) => t && t.mark === "box" ? `${r.note} ${t.listShort}` : [r.group, r.note].filter(Boolean).join(" · ");
// 이름마다 주소 하나: 답변에 나와 지운 이름은 e/, 나오지 않은 이름과 보류한 이름은 n/. 빠진 이름이 있으면 check.mjs 가 배포를 멈춘다
const nHref = (t, r) => `n/${safe(r.name)}/`, eHref = s => `e/${safe(s.slug || s.name)}/`;
const eSet = new Map(); for (const { t, m } of live) for (const s of m.said) if (!eSet.has(eHref(s))) eSet.set(eHref(s), { t, m, s });
// 글에서만 찾고 GenRank 가 따로 뽑지 않은 이름은 GenRank 이름 페이지가 없어, 그 이름이 나온 질문 페이지로 잇는다
const askedIn = (m, s) => m.questions.find(q => q.names[s.id]) || m.questions[0], geA = (m, s) => s.slug ? ge(s.slug) : gq(askedIn(m, s).slug);
const nameA = (s, m) => `<a href="${m ? geA(m, s) : "~" + eHref(s)}">${e(s.name)}</a>`;
const free = m => m.table.filter(r => r.s === 0), held = m => m.table.filter(r => r.s === 2);
const rowA = (t, r) => `<a href="~${nHref(t, r)}">${e(r.name)}</a>`;
// 표: 휴대폰에서는 한 줄을 한 덩어리로 쌓아 옆으로 밀지 않고 읽는다 (칸 이름은 data-th)
const tbl = (head, rows) => `<div class="scroll"><table class="stack"><thead><tr>${head.map(h => `<th>${h}</th>`).join("")}</tr></thead><tbody>\n${rows.map(r => `<tr>${r.map((c, i) => `<td data-th="${head[i]}">${c}</td>`).join("")}</tr>`).join("\n")}\n</tbody></table></div>`;
const srcLine = (t, m) => `${wk(m)} · 출처: <a href="${gc(t)}">GenRank.com ${e(m.category)}</a>${m.stale ? " (답변에서 뽑은 이름하고만 맞댐)" : ""}`;

// 브라우저에 넘기는 자료 (이름·분류·결과·공식 페이지 번호만)
const pack = (t, m) => ({ id: t.id, no: topics.indexOf(t) + 1, key: genrankKey(t), week: m.week, sample: m.sample || undefined, title: t.title, ask: t.ask, mark: t.mark, cut: cutName(t), category: m.category, listSource: t.listSource, official: t.official, easy: t.easy || [], open: m.open, answers: m.answers, said: m.said.map(s => [s.name, s.slug, s.n]), list: m.table.map(r => [r.name, r.group, r.note, r.s, r.extra ? Number(r.extra) : 0]) });
const inline = o => JSON.stringify(o).replace(/</g, "\\u003c");

// ---------- 페이지 틀 ----------
function page({ file, title, desc, body, data, kind: k = "", nav = "", og, cls = "", robots = true, abs = false }) {
  const depth = file.split("/").length - 1, base = abs && SITE ? SITE : "../".repeat(depth) || "./", clean = file.replace(/index\.html$/, ""), url = SITE + enc(clean), img = `og/${og.name}.png`;
  ogs.push(og); metas.set(clean, { title, desc, img });
  const link = (h, s, id) => `<a href="${base}${h}"${nav === id ? ' aria-current="page"' : ""}>${s}</a>`;
  save(at(OUT, file), `<!doctype html>
<html lang="ko" data-base="${base}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${e(title)}</title>
<meta name="description" content="${e(desc)}">${SITE && robots ? `\n<link rel="canonical" href="${url}">` : ""}
<meta property="og:type" content="website"><meta property="og:site_name" content="바키타 금지"><meta property="og:locale" content="ko_KR">
<meta property="og:title" content="${e(title)}"><meta property="og:description" content="${e(desc)}">
<meta property="og:image" content="${SITE || base}${enc(img)}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="${e(og.words.map(w => w[0]).join(" "))}">${SITE ? `<meta property="og:url" content="${url}">` : ""}
<meta name="twitter:card" content="summary_large_image"><meta name="theme-color" content="#DDE3DC">
<link rel="icon" href="${base}icon.svg" type="image/svg+xml">
<link rel="preload" href="${base}names-1.woff" as="font" type="font/woff" crossorigin>
<style>${LOOK}</style>
<link rel="stylesheet" href="${base}style.css">
<style>${PHONE}</style>
</head>
<body class="${cls}" data-page="${k}">
${SAMPLE ? '<p class="sample">견본 데이터 — 실제 데이터 아님</p>\n' : ""}<header class="top"><a class="logo" href="${base}"><del>바키타</del> 금지</a><nav aria-label="둘러보기">${link("board/", "찜판", "board")}${link("status/", "이번 주", "status")}${link("how/", "지우는 방법", "how")}</nav></header>
${body.replace(/href="~/g, `href="${base}`)}
<footer class="foot"><p>지운 이름의 출처: <a href="${G}">GenRank.com</a> (${wk(main.m)}${index.fetched_at ? `, ${when(index.fetched_at)} 받음` : ""}). AI가 자주 말한 이름이라는 뜻이고, 더 좋거나 더 중요한 이름이라는 뜻이 아닙니다.</p><p>이름·연락처를 받지 않습니다. 고른 결과는 이 기기와 주소 안에만 남습니다.${REPO ? ` <a href="${REPO}">만든 코드와 과제 더하는 법</a>` : ""}</p></footer>
${data ? `<script type="application/json" id="d">${inline(data)}</script>\n` : ""}${k ? `<script src="${base}app.js"></script>` : ""}
</body>
</html>
`);
  if (robots && !pages.includes(clean)) pages.push(clean);
}

// ---------- 답변에서 찾은 것 ----------
const groups = m => { const g = new Map(); for (const r of m.table) { const x = g.get(r.group) || { all: 0, no: 0 }; x.all++; if (r.s === 0) x.no++; g.set(r.group, x); } return [...g]; };
function facts(t, m) {
  const c = t.counter, out = [`${t.listShort} ${m.table.length}${c} 가운데 <b>${m.count[0]}${c}</b>${j(c, "은", "는").slice(c.length)} ${Object.keys(m.weeks).length}주 동안 ${asking(t)} 답변 ${m.answers}개에 한 번도 나오지 않았습니다.`];
  const first = m.said.slice(0, 3), away = first.filter(s => s.i < 0).map(s => s.name);
  if (t.show === "all" && first.length === 3) out.push(`AI가 가장 많이 말한 셋은 ${first.map(s => `${s.name}(${s.n}번)`).join(", ")}입니다.${away.length ? ` ${away.length === 3 ? "모두" : `이 가운데 ${away.length === 2 ? j(away[0], "과", "와") + " " + j(away[1], "은", "는") : j(away[0], "은", "는")}`} 우리나라 ${t.listShort} 목록에 없는 ${t.what}입니다.` : ""}`);
  if (t.show === "list") out.push(`${t.domain}${j(t.domain, "은", "는").slice(t.domain.length)} ${m.said.length}${c}${m.said.length < 12 ? "뿐입니다" : "입니다"}: ${m.said.slice(0, 6).map(s => s.name).join(", ")}${m.said.length > 6 ? " 등" : ""}.`);
  if (m.apart.length) out.push(`${m.apart.map(([k, n]) => `${k}(${n}번)`).join(", ")}도 답변에 나왔지만 ${t.listSource}에 없어 세지 않았습니다.`);
  if (t.id === "people-historical") return out;
  const zero = groups(m).filter(([, x]) => x.no === x.all && x.all > 3).map(([g, x]) => `${g} ${x.all}${c}`); if (zero.length) out.push(`${zero.join(", ")}${j(c, "은", "는").slice(c.length)} 이름이 하나도 나오지 않았습니다.`);
  const g = groups(m).filter(([, x]) => x.all > 9 && x.no < x.all).sort((a, b) => b[1].no / b[1].all - a[1].no / a[1].all)[0]; if (g && !zero.length) out.push(`가장 드물게 나온 갈래는 ${g[0]}입니다. ${g[1].all}${c} 가운데 ${g[1].no}${j(c, "이", "가").slice(c.length)} 한 번도 나오지 않았습니다.`.replace(`${g[1].no}${j(c, "이", "가").slice(c.length)}`, `${g[1].no}${j(c, "이", "가")}`));
  return out;
}
// 첫 화면의 한 줄: 가장 뜻밖인 사실 하나. 숫자는 자료에서 센다
const lead = (t, m) => { const n = t.what === "나라" ? "나라" : t.listShort; return `AI 답변 ${m.answers}개에 한 번도 나오지 않은 ${j(n, "이", "가")} ${m.table.length}${t.counter} 가운데 <b>${m.count[0]}${t.counter}</b>입니다.`; };
const example = (t, m) => {
  const hit = m.table.filter(r => r.s === 1).sort((a, b) => b.n - a.n)[0], within = r => r.w !== r.name && NV.norm(r.w).includes(NV.norm(r.name)), hold = m.table.find(r => r.s === 2 && within(r)) || m.table.find(r => r.s === 2), no = free(m).find(r => r.same.length && (t.easy || []).includes(r.group)) || free(m)[0];
  const row = (r, res, why) => [`<a href="~${r.s === 1 ? eHref(m.said.find(s => s.i === r.i)) : nHref(t, r)}">${e(r.name)}</a>`, e([r.name, ...r.same.slice(0, 2), r.latin].filter(Boolean).join(", ")), res, why];
  return tbl(["이름", "답변에서 찾은 말", "결과", "까닭"], [hit && row(hit, "나옴", `답변 ${m.answers}개 가운데 ${hit.n}개. 싣지 않음`), hold && row(hold, "보류", hold.w === hold.name ? "흔한 낱말과 같아 가릴 수 없음. 싣지 않음" : within(hold) ? `'${e(hold.w)}' 속에 글자가 들어 있어 가릴 수 없음. 싣지 않음` : `이름 대신 '${e(hold.w)}'만 나옴. 싣지 않음`), no && row(no, "나오지 않음", `답변 ${m.answers}개 가운데 0개. 번호 줄에 실음`)].filter(Boolean));
};
const asked = m => m.questions.map(q => `<li><a href="~q/${safe(q.slug)}/"><b>“${e(q.text)}”</b>답변 ${q.answers}개, 나온 이름 ${m.said.filter(s => q.names[s.id]).length}개</a></li>`).join("");
const others = t => live.filter(x => x.t !== t).map(({ t: o, m }) => `<li><a href="~c/${o.id}/"><b>${e(o.title)} ${e(o.ask)}</b>${e(list3(top(m)))} 빼고, 남은 ${o.what} ${m.count[0]}${o.counter}에서 고르기 (${wk(m)})</a></li>`).join("");

// ---------- 안내문 ----------
function sheet(t, m, home) {
  const d = pack(t, m), u = m.open === "group" ? "m" : "", n = u ? 6 : N, p = NV.plan(d, { n }), T = tag(t), cut10 = m.said.slice(0, 10), o = { t: t.id, w: m.week, n, u, d: DUE }, q = NV.toQuery(o), code = NV.toCode(o, d.no);
  const f = facts(t, m), fresh = m.said.filter(s => s.fresh).slice(0, 8).map(s => s.name);
  const body = `<main class="desk">
<section class="ask wrap">
<a class="again" id="again" href="~board/" hidden></a>
<h1>AI의 뻔한 답을 미리 지운 조사 숙제 안내문을 만듭니다.</h1>
<p class="forwhat">온 반이 같은 답을 써 오지 않게, 선생님이 번호마다 다른 이름을 나눠 줍니다.</p>
<p class="fact">${lead(t, m)}</p>
<form class="say" id="say">
<p><label class="blank pick"><span class="vh">과제</span><select name="t">${live.map(x => `<option value="${x.t.id}"${x.t === t ? " selected" : ""}>${e(x.t.title)}</option>`).join("")}</select></label> ${e(t.ask)}</p>
<p>우리 반 <label class="blank num"><span class="vh">인원</span><input name="n" type="number" inputmode="numeric" min="1" max="${NV.MAX_N}" value="${n}"></label><span id="count">${u ? "모둠" : "명"}</span><span class="gap">발표</span> <label class="blank"><span class="vh">발표 날짜</span><span class="due short">${NV.day(DUE, 1)}</span><input name="d" type="date" value="${DUE}"></label></p>
</form>
<p class="tell" id="tell"${p.k < NV.MAX_PER ? "" : " hidden"}>${p.k < NV.MAX_PER ? NV.SAY.short(n, p.k, u) : ""}</p>${index.state === "error" ? `<p class="tell">${NV.SAY.error(m.week)}</p>` : index.state === "quota" ? `<p class="tell">${NV.SAY.quota()}</p>` : index.measuring ? `<p class="tell">${NV.SAY.measuring(m.week)}</p>` : ""}${m.weeks[m.week] ? "" : `<p class="tell">${NV.SAY.empty()}</p>`}
<p class="tell" id="late" hidden></p>
<p class="tell" id="last" hidden><span></span> <button type="button" class="undo">다시 넣기</button></p>
<div class="bar"><button type="button" class="btn go" id="print">이대로 인쇄</button><a class="btn" id="toBoard" href="~board/${q}">찜판 띄우기</a></div>
<details class="more-set"><summary>이름 보태기, 모둠으로 바꾸기</summary>
<div class="set">
<div class="row">나누는 단위 <span class="seg"><button type="button" data-u="" aria-pressed="${!u}">번호마다</button><button type="button" data-u="m" aria-pressed="${!!u}">모둠마다</button></span></div>
<div class="row">종이에 크게 지울 이름 <span class="seg"><button type="button" data-top="3" aria-pressed="false">3개</button><button type="button" data-top="10" aria-pressed="true">10개</button><button type="button" data-top="99" aria-pressed="false">모두</button></span></div>
<label for="addname">번호 줄에 넣고 싶은 이름</label>
<div class="row"><input type="text" id="addname" maxlength="16" autocomplete="off"><button type="button" class="btn sm" id="addgo">넣기</button><button type="button" class="btn sm" id="addyes" hidden>그래도 넣기</button></div>
<p class="note" id="addsay" aria-live="polite"></p><ul id="added" class="names"></ul>
<div class="row"><button type="button" class="btn sm" id="copyText">알림장에 붙일 글 복사</button></div>
</div></details>
</section>
<article class="paper" aria-label="인쇄할 안내문">
<header class="p-head"><h2 class="p-title">${e(t.title)} ${e(t.ask)}</h2><p class="p-due">발표 <b class="due">${NV.day(DUE)}</b></p><p class="p-who"><i></i>학년<i></i>반<i></i>번 이름<i></i></p></header>
<section class="cut"><h3>${e(cutName(t))} <small>고르려면 까닭 한 줄 더</small></h3>
<p class="wongo" id="wongo" data-mark="${t.mark}" data-top="10">${cut10.map(s => `<${T}>${nameA(s, m)}</${T}>`).join(" ")}</p>
<p class="src" id="rest" hidden></p>
<p class="src">${srcLine(t, m)}</p>
<button type="button" class="more" id="allcut" hidden>${e(gone(t))} ${cut10.length}개 모두 보기</button>
<p class="oneline">그래도 이 가운데서 고르고 싶은 까닭 <i></i></p></section>
<section class="rows" id="rowbox"><h3><span id="mine">${u ? "우리 모둠 줄에서 하나 고르기" : "내 번호 줄에서 하나 고르기"}</span> <small>AI 답변 ${m.answers}개에 나오지 않은 이름 · ${wk(m)}</small></h3>
<div class="byno"><p class="hint" id="hint">번호로 이동 <small>누른 번호의 줄을 읽고 이름을 바꿉니다</small></p><div class="jump" id="jump" role="group" aria-labelledby="hint">${NV.jumpHtml(n, 0, u)}</div>
<h4 id="oneh">1${NV.unit(u)} 줄</h4><ul class="swap" id="onelist">${NV.swapHtml(p.rows[0].map(x => ({ name: x.name, kind: kind(m.table[x.i]), href: official(t, m.table[x.i]) })))}</ul><p class="note swapsay" aria-live="polite"></p></div>
<ol id="rows" data-n="${n}${u}" style="--k:${p.k};--fs:${NV.fontSize(n)}">
${NV.rowsHtml(p, u)}
</ol><button type="button" class="more" id="allrows">${n}줄 모두 펼치기</button></section>
<section class="write"><dl><dt>고른 이름</dt><dd></dd>${t.write.map(w => `<dt>${e(w)}</dt><dd></dd>`).join("")}</dl><div class="qr"><div id="qr">${NV.qrSvg((SITE || "https://example.com/") + "pick/" + q, "학생은 내 번호를 고르고 선생님은 찜판을 여는 QR 코드")}</div><p><b>학생</b> 내 번호 고르기<br><b>선생님</b> 찜판 열기</p></div></section>
<p class="stamp"${SAMPLE ? "" : " hidden"}>${SAMPLE ? "견본 데이터 — 실제 데이터 아님" : ""}</p>
<footer class="p-foot"><p id="teach">${NV.teachHtml(code, SITE ? SITE.replace("https://", "") + "board/" : "")}</p><b>AI를 쓰지 말라는 종이가 아닙니다. 모두가 같은 이름을 가져오지 않게 하려는 종이입니다.</b><br>지운 이름: GenRank.com ${wk(m)} (www.genrank.com/ko-kr/c/${genrankKey(t)}) · 번호 줄 이름: ${e(t.listSource)}, ${e(t.listDate)}</footer>
</article>
<section class="why wrap">
<h2>AI 답변에서 찾은 것</h2>
${f.map(x => `<p class="found">${x}</p>`).join("\n")}
<p class="src">${srcLine(t, m)}${m.ranked ? `. 이 분야 순위에 오른 이름은 ${m.ranked}개입니다.` : ""}</p>
<h3>AI ${spots(nowAi(m))}에 이렇게 물었습니다</h3>
<ul class="links">${asked(m)}</ul>
<p class="src">${Object.keys(m.weeks).sort()[0]} 주부터 ${m.week} 주까지 GenRank.com이 ${panel(m)}에 물어 받은 답변 ${m.answers}개를 이름마다 찾아보았습니다.</p>
<h3>이름 하나를 가르는 방법</h3>
${example(t, m)}
<p>나옴 ${m.count[1]} + 보류 ${m.count[2]} + 나오지 않음 ${m.count[0]} = ${m.table.length}${t.counter}. 헷갈리면 싣지 않습니다. <a href="~data/${m.week}/${t.id}.csv">${m.table.length}${t.counter} 대조표 받기</a></p>
<h3>일요일 밤부터 발표 날까지</h3>
<p>초등 5학년 담임 선생님이 일요일 밤, 월요일에 나눠 줄 조사 숙제를 만들 때 엽니다. ${j(t.title, "을", "를")} 숙제로 내면 여러 명이 AI가 먼저 말한 같은 이름을 들고 옵니다. 지금은 숙제를 걷고 나서야 알게 됩니다. 이 안내문은 나눠 주기 전에 그 이름을 지우고 번호마다 다른 이름을 줍니다.</p>
<ul class="links"><li><a href="#say"><b>일요일 밤, 안내문 인쇄</b>과제와 인원이 채워져 있어 한 번 누르면 A4 한 장이 나옵니다.</a></li><li><a href="~board/${q}"><b>월요일 아침, 찜판</b>선생님이 종이의 QR을 찍거나, 교실 컴퓨터에 종이 맨 아래 안내문 번호(${code})를 넣으면 종이와 같은 번호 줄이 열립니다. 주소를 적어 두거나 반 인원을 다시 고르지 않습니다.</a></li><li><a href="~pick/${q}"><b>월요일 오후, 아이 휴대폰</b>같은 QR을 찍고 번호를 넣으면 내 이름 줄만 크게 나옵니다.</a></li><li><a href="~board/${q}"><b>발표 날, 순서표</b>찜판이 발표 순서표로 바뀝니다. 끝난 번호에는 줄을 긋습니다.</a></li></ul>
${fresh.length ? `<h3>지난주에는 없다가 이번 주에 지운 이름</h3><p class="names">${fresh.map(x => `<span>${e(x)}</span>`).join("")}</p><p class="src">${srcLine(t, m)}. 일요일마다 새로 받습니다.</p>` : ""}
<h3>${e(gone(t))} 모두</h3>
<ul class="names">${m.said.slice(0, 12).map(s => `<li>${nameA(s)} <small>${s.n}번</small></li>`).join("")}</ul>
${m.said.length > 12 ? `<details><summary>나머지 ${m.said.length - 12}개 보기</summary><ul class="names">${m.said.slice(12).map(s => `<li>${nameA(s)} <small>${s.n}번</small></li>`).join("")}</ul></details>\n` : ""}<p class="src">숫자는 답변 ${m.answers}개 가운데 그 이름이 나온 답변 수입니다. 이름을 누르면 대신 고를 이름이 나옵니다. ${srcLine(t, m)}</p>
<details><summary>답변에 나오지 않은 이름 ${m.count[0]}${t.counter} 모두 보기</summary><ul class="names">${free(m).map(r => `<li>${rowA(t, r)}</li>`).join("")}</ul></details>
${held(m).length ? `<details><summary>가릴 수 없어 싣지 않은 이름 ${m.count[2]}${t.counter} 보기</summary><ul class="names">${held(m).map(r => `<li>${rowA(t, r)}</li>`).join("")}</ul></details>` : ""}
<h3>인터넷이 느리거나 새 이름을 못 받은 날</h3>
${tbl(["상황", "화면에 나오는 말"], [["느릴 때 (1.5초 넘음)", e(NV.SAY.slow())], ["못 불러왔을 때 (8초 넘음)", e(NV.SAY.fail()) + " 다시 불러오기 단추가 함께 나옵니다."], ["GenRank.com에서 못 받았을 때", e(NV.SAY.error(m.week))], ["이번 주 답변이 비어 있을 때", e(NV.SAY.empty())]])}
<p class="src">막히는 경우를 모두 적은 곳: <a href="~status/">이번 주 이름과 안내 문구</a></p>
<h3>다른 과제</h3>
<ul class="links">${others(t)}</ul>${shut.length ? `<p class="src">아직 열지 않은 과제: ${shut.map(x => e(x.title)).join(", ")}. 남는 이름이 모자라거나 아직 답변을 받지 못했습니다.</p>` : ""}
</section>
</main>
<dialog id="rowdlg" aria-labelledby="rowh"><h2 id="rowh"></h2><ul class="swap" id="rowlist"></ul><p class="note swapsay" aria-live="polite"></p><p class="src">바꾸기를 누르면 같은 분류의 다른 이름이 들어옵니다.</p><div class="acts"><button type="button" class="btn sm" data-close>닫기</button></div></dialog>
<dialog id="after" aria-labelledby="afterh"><h2 id="afterh">월요일 아침에는 찜판을 띄우세요</h2><p id="aftersay">${NV.afterHtml(code)}</p><p class="src">이 기기에서 다시 열면 첫 화면 맨 위에서 이어집니다.</p><div class="acts"><button type="button" class="btn go" id="goBoard">찜판 띄우기</button><button type="button" class="btn" id="copyBoard">찜판 주소 보내기</button><button type="button" class="btn" data-close>닫기</button></div>${REPO ? `<p class="src">새 과제가 열리면 알고 싶다면 <a href="${REPO}">GitHub 저장소</a>에 별 표시를 해 두세요.</p>` : ""}</dialog>`;
  const og = { name: home ? "home" : "c-" + t.id, words: home ? [["바키타", 1], ["금지", 0]] : cut10.slice(0, 4).map(s => [s.name, t.mark === "strike" ? 1 : 0]), line: home ? "AI가 많이 말한 이름을 지운 조사 숙제 안내문" : `${t.title} ${t.ask}`, src: `출처: GenRank.com · ${wk(m)}` };
  page({ file: home ? "index.html" : `c/${t.id}/index.html`, k: "sheet", kind: "sheet", data: d, og, body, title: home ? "바키타 금지 — AI의 뻔한 답을 미리 지운 숙제 안내문" : `${t.title} 조사 숙제 안내문 — ${cutName(t)} 뺀 번호표`,
    desc: `${j(list3(top(m)), "처럼", "처럼")} AI가 많이 말한 이름을 지우고, ${t.listShort}에서 번호마다 다른 이름을 나눠 줍니다. A4 한 장으로 인쇄합니다. ${wk(m)}, 출처 GenRank.com.` });
}

// ---------- 질문 ----------
function question(t, m, q) {
  const names = m.said.filter(s => q.names[s.id]).sort((a, b) => q.names[b.id] - q.names[a.id]), alt = NV.deal(free(m).map(r => ({ i: r.i, g: r.group })), 3, q.slug, t.easy).rows.flat().map(i => m.table[i]);
  page({ file: `q/${safe(q.slug)}/index.html`, title: `AI에게 이렇게 물었습니다: ${q.text}`, desc: `AI에게 “${q.text}” 하고 물어 받은 답변 ${q.answers}개에서 ${names.length ? `많이 나온 이름은 ${list3(names.slice(0, 3).map(s => s.name))}입니다. ${t.title} 조사 숙제에서 뺄 이름의 근거입니다` : `${t.listShort} 이름은 나오지 않았습니다`}. ${wk(m)}, 출처 GenRank.com.`,
    og: { name: "q-" + safe(q.slug), words: [[q.text, 0]], line: "AI에게 이렇게 물었습니다", src: `바키타 금지 · 출처: GenRank.com · ${wk(m)}` }, cls: "plain",
    body: `<main class="wrap wide why"><h1>“${e(q.text)}”</h1>
<p>GenRank.com이 ${panel(m)}에 ${Object.keys(m.weeks).length}주 동안 이 질문을 그대로 물어 받은 답변 ${q.answers}개입니다. 여기 나온 이름은 <a href="~c/${t.id}/">${e(t.title)} 조사 숙제</a>에서 ${t.mark === "box" ? "이미 나온 이름으로 묶습니다" : "줄을 긋습니다"}.</p>
<p class="src">${wk(m)} · 출처: <a href="${gq(q.slug)}">GenRank.com 질문 페이지에서 답변 원문 읽기</a></p>
<h3>나온 이름</h3>${names.length ? `<ul class="names">${names.map(s => `<li>${nameA(s)} <small>${q.names[s.id]}번</small></li>`).join("")}</ul>` : `<p>${e(t.listShort)} 이름은 나오지 않았습니다.</p>`}
<h3>대신 고를 이름</h3><ul class="names">${alt.map(r => `<li>${rowA(t, r)} <small>${e(t.mark === "box" ? r.note : r.group)}</small></li>`).join("")}</ul>
<p class="src">답변 ${m.answers}개에 나오지 않은 이름입니다. 이름 출처: <a href="${t.listUrl}">${e(t.listSource)}</a></p>
<div class="acts"><a class="btn go" href="~c/${t.id}/">이 이름들로 안내문 만들기</a></div></main>` });
}

// ---------- 지운 이름 ----------
function erased({ t, m, s }) {
  const id = safe(s.slug || s.name), r = s.i >= 0 ? m.table[s.i] : null, pool = NV.shuffle(free(m), NV.rng(NV.hash((s.slug || s.name) + t.id))), alt = [], seen = {}, q = askedIn(m, s);
  for (const x of [...pool.filter(x => r && x.group === r.group).slice(0, 2), ...pool]) if (alt.length < 5 && !alt.includes(x) && (seen[x.group] || 0) < (r && x.group === r.group ? 2 : t.easy.length ? 1 : 5)) { alt.push(x); seen[x.group] = (seen[x.group] || 0) + 1; }
  const T = tag(t), what = t.show === "all" ? "멸종위기 동물" : t.title;
  page({ file: `e/${id}/index.html`, title: `${s.name} 대신 조사할 만한 ${what} ${five(t)}`, desc: `${j(s.name, "은", "는")} AI 답변 ${m.answers}개 가운데 ${s.n}개에 나온 이름입니다. 대신 ${list3(alt.map(x => x.name))}${/[가-힣]/.test(alt.at(-1).name.slice(-1)) ? j(alt.at(-1).name, "을", "를").slice(alt.at(-1).name.length) : "를"} 조사해 보세요. ${wk(m)}, 출처 GenRank.com.`, cls: "plain",
    og: { name: "e-" + id, words: [[s.name, t.mark === "strike" ? 1 : 0]], line: `${s.name} 대신 조사할 만한 ${what} ${five(t)}`, src: `바키타 금지 · 출처: GenRank.com · ${wk(m)}` },
    body: `<main class="wrap wide why"><h1><${T}>${e(s.name)}</${T}> 대신 조사할 만한 ${e(what)} ${five(t)}</h1>
<p>${e(asking(t))} 답변 ${m.answers}개 가운데 ${s.n}개에 ${e(j(s.name, "이", "가"))} 나왔습니다. ${s.n > m.answers / 10 ? "반 친구들도 같은 이름을 들고 오기 쉽습니다" : "적게 나왔지만 한 번이라도 나온 이름은 번호 줄에 싣지 않습니다"}.</p>
<p class="src">${wk(m)} · 출처: ${s.slug ? `<a href="${ge(s.slug)}">GenRank.com ${e(s.name)}</a>` : `<a href="${gq(q.slug)}">GenRank.com “${e(q.text)}” 답변</a>`}, <a href="${gc(t)}">${e(m.category)}</a></p>
<ul class="links">${alt.map(x => `<li><a href="~${nHref(t, x)}"><b>${e(x.name)}</b>${e(kind(x, t))}. AI 답변 ${m.answers}개에 나오지 않았습니다.</a></li>`).join("")}</ul>
<p class="src">이름 출처: <a href="${t.listUrl}">${e(t.listSource)}</a> (${e(t.listDate)})</p>
<div class="acts"><a class="btn go" href="~c/${t.id}/">${e(t.title)} 안내문 만들기</a></div></main>` });
}

// ---------- 나오지 않은 이름, 가릴 수 없어 보류한 이름 ----------
function unsaid(t, m, r) {
  const near = free(m).filter(x => x.group === r.group && x !== r), more = NV.shuffle(near, NV.rng(NV.hash(r.name))).slice(0, 8), what = t.id === "animals-wildlife" ? "우리나라 멸종위기 동물" : t.title.replace("세계 여러 ", "세계의 "), hold = r.s === 2, k = kind(r, t);
  page({ file: `n/${safe(r.name)}/index.html`, title: `${r.name} — AI 답변에 ${hold ? "있는지 가릴 수 없던" : "없던"} ${what}`, desc: `${j(r.name, "은", "는")} ${k}입니다. ${asking(t)} 답변 ${m.answers}개에 ${hold ? `비슷한 말('${r.w}')이 있어 안내문에 싣지 않았습니다` : "이름이 나오지 않았습니다"}. 조사할 공식 페이지로 이어집니다. ${wk(m)}.`, cls: "plain",
    og: { name: "n-" + safe(r.name), words: [[r.name, 0]], line: `AI 답변에 ${hold ? "있는지 가릴 수 없던" : "없던"} ${what}`, src: `${k} · 바키타 금지 · 출처: GenRank.com` },   // 주가 바뀌어도 그림은 그대로 두어 저장소가 불지 않게
    body: `<main class="wrap wide why"><p class="wongo" data-mark="none">${e(r.name)}</p>
<h1 class="vh">${e(r.name)}</h1>
<p>${e(k)}${r.latin ? ` · ${e(r.latin)}` : ""}</p>
<p>${hold ? `${e(asking(t))} 답변 ${m.answers}개에 '${e(r.w)}'${/[가-힣]/.test(r.w.slice(-1)) ? j(r.w, "이", "가").slice(r.w.length) : "가"} 나왔습니다. ${e(j(r.name, "을", "를"))} 말한 것인지 가릴 수 없어 번호 줄에 싣지 않았습니다.` : `${e(asking(t))} 답변 ${m.answers}개에서 ${[r.name, ...r.same, r.latin].filter(Boolean).map(x => `'${e(x)}'`).join(", ")}${/[가-힣]/.test((r.latin || r.same.at(-1) || r.name).slice(-1)) ? j(r.latin || r.same.at(-1) || r.name, "을", "를").slice((r.latin || r.same.at(-1) || r.name).length) : "를"} 찾았지만 한 번도 나오지 않았습니다.`}</p>
<p class="src">${wk(m)} · 물은 말: ${m.questions.slice(0, 7).map(q => `<a href="${gq(q.slug)}">“${e(q.text)}”</a>`).join(", ")} · 출처: <a href="${gc(t)}">GenRank.com ${e(m.category)}</a></p>
<div class="acts"><a class="btn go" href="${e(official(t, r))}">${e(t.official.button)}</a><a class="btn" href="~c/${t.id}/">${hold ? `${e(t.title)} 안내문 만들기` : "이 이름이 든 안내문 만들기"}</a></div>
${r.extra ? "" : `<p class="src">열린 화면의 검색 칸에 '${e(r.name)}'${j(r.name, "을", "를").slice(r.name.length)} 넣으세요.</p>\n`}<h3>조사할 것</h3><ul class="write-list">${t.write.map(w => `<li>${e(w)}</li>`).join("")}</ul>
${more.length ? `<h3>${e(t.mark === "box" ? r.group.replace(/ 분$/, " 다른 분") : r.group + "의 다른 이름")}</h3><ul class="names">${more.map(x => `<li>${rowA(t, x)}</li>`).join("")}</ul>` : ""}
<p class="src">이름 출처: <a href="${t.listUrl}">${e(t.listSource)}</a> (${e(t.listDate)})</p></main>` });
}

// ---------- 찜판 · 아이 화면 ----------
const helper = `<p id="weeks" hidden data-latest="${main.m.week}" data-all="${topics.map(t => t.id).join(" ")}" data-saved="${(index.weeks || [main.m.week]).join(" ")}">${live.map(x => x.t.id).join(" ")}</p><section class="stop" id="stop" hidden><p id="stopsay"></p><div class="acts"><button type="button" class="btn sm" id="retry">다시 불러오기</button></div><ul class="links" id="lostlist">${live.map(x => `<li><a href="~c/${x.t.id}/"><b>${e(x.t.title)} ${e(x.t.ask)}</b></a></li>`).join("")}</ul></section>`;
function tools() {
  const { t, m } = main, d = pack(t, m), u = m.open === "group" ? "m" : "", n = u ? 6 : N, p = NV.plan(d, { n }), U = NV.unit(u);
  page({ file: "board/index.html", kind: "board", nav: "board", data: d, title: "찜판 — 번호마다 고른 이름에 형광펜을 칠하는 교실 화면", desc: `안내문의 번호 줄을 교실 화면에 띄우고 1번부터 ${n}번까지 고른 이름을 칠합니다. 발표 날에는 순서표로 바뀝니다. ${wk(m)}.`,
    og: { name: "board", words: p.rows.slice(0, 3).map(r => [r[0].name, 0]), line: "찜판 — 번호마다 고른 이름에 형광펜을", src: `바키타 금지 · 출처: GenRank.com · ${wk(m)}` }, cls: "plain",
    body: `<main class="board">${helper}
<form class="codeform" id="codeform"><label for="code">종이 맨 아래에 적힌 안내문 번호</label><input type="text" id="code" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="40"><button class="btn sm">그 찜판 열기</button><p class="tell" id="codesay" role="alert" hidden></p></form>
<section class="turn"><p id="what">${e(t.title)} ${e(t.ask)}</p><h1 id="who">1${U}이 고를 차례</h1><ul class="opts" id="opts">${p.rows[0].map(x => `<li><button type="button" class="opt">${e(x.name)}<small>${e(kind(m.table[x.i]))}</small></button></li>`).join("")}</ul><p id="picked" class="note" aria-live="polite"></p></section>
<p class="tell"><b id="left">아직 못 정한 번호 ${n}개</b></p>
<div class="jump" id="jump" role="group" aria-label="번호로 이동">${NV.jumpHtml(n, 0, u)}</div>
<ol class="roll" id="roll">${p.rows.map((r, i) => `<li class="none"><button type="button"><b>${i + 1}${U}</b><span class="nm"></span></button></li>`).join("")}</ol>
<div class="acts"><button type="button" class="btn go" id="makeOrder">발표 순서표 만들기</button><button type="button" class="btn" id="copyBoard">찜판 주소 보내기</button></div>
<p class="src" id="src">이름은 <b>${m.week} 주</b> 측정으로 골랐습니다. <a href="${gc(t)}">GenRank.com ${e(m.category)}</a></p>
<section class="order" id="order" hidden><h2>발표 순서표</h2><p id="ordersum"></p><div class="scroll"><table><thead><tr><th>순서</th><th>번호</th><th>맡은 이름</th><th>분류</th><th class="noprint"></th></tr></thead><tbody id="orderrows"></tbody></table></div><p class="src">이름 출처: ${e(t.listSource)} · GenRank.com ${wk(m)}</p>
<div class="acts"><button type="button" class="btn sm" id="mix">순서 섞기</button><button type="button" class="btn sm" id="byno">번호 순으로</button><button type="button" class="btn sm" id="printOrder">순서표 인쇄</button><button type="button" class="btn sm go" id="next">다음 숙제 만들기</button></div></section></main>
<dialog id="cutdlg"><h2>지운 이름으로 하기</h2><p>종이에 까닭을 한 줄 더 쓰고 맡습니다.</p><ul class="acts" id="cutlist"></ul><div class="acts"><button type="button" class="btn sm" data-close>닫기</button></div></dialog>` });
  page({ file: "pick/index.html", kind: "pick", data: d, title: "몇 번인가요? — 번호를 넣으면 내 이름 줄만 나오는 화면", desc: `안내문의 QR로 여는 화면입니다. 번호를 넣으면 그 번호만 고를 수 있는 이름이 크게 나오고, 고르면 ${t.official.name} 조사로 이어집니다. ${wk(m)}.`, cls: "plain",
    og: { name: "pick", words: [["몇 번인가요?", 0]], line: "번호를 넣으면 나만 고를 수 있는 이름이 나옵니다", src: `바키타 금지 · 출처: GenRank.com · ${wk(m)}` },
    body: `<main class="kid">${helper}<p id="task">${e(t.title)} ${e(t.ask)}</p><h1 id="q">${u ? "몇 모둠인가요?" : "몇 번인가요?"}</h1>
<form class="no" id="noform"><label for="no" class="vh">번호</label><input id="no" type="number" inputmode="numeric" min="1" max="${NV.MAX_N}" autocomplete="off"><b id="u">${U}</b><button class="btn go">내 이름 보기</button></form>
<p class="tell" id="badno" hidden></p><section id="mineRow" aria-live="polite"></section>
<section class="teacher" id="teacher"><h2>선생님이세요?</h2><p>찍은 종이와 같은 번호 줄로 찜판이 열립니다. 과제와 반 인원을 다시 고르지 않습니다.</p><div class="acts"><a class="btn sm" id="toBoard" href="~board/">이 안내문의 찜판 열기</a><button type="button" class="btn sm" id="sendBoard">찜판 주소 보내기</button></div></section>
<p class="src" id="src"><b>${m.week} 주</b> 측정 AI 답변 ${m.answers}개에 나오지 않은 이름입니다. <a href="${gc(t)}">출처: GenRank.com</a></p>
<details><summary>1번부터 ${n}번까지 이름 줄 모두 보기</summary><ol class="links">${p.rows.map((r, i) => `<li>${i + 1}${U}: ${r.map(x => e(x.name)).join(", ")}</li>`).join("")}</ol></details></main>
<section class="show" id="picked" hidden><p>선생님께 이 화면을 보여 주세요.</p><p class="big"><span id="pno"></span><br><span id="pname"></span></p><p id="pkind"></p><div class="acts"><a class="btn go" id="start" href="${t.official.search}" target="_blank" rel="noopener">${e(t.official.button)}</a><button type="button" class="btn" id="again">다시 고르기</button></div><p id="typed"></p></section>` });
}

// ---------- 이번 주 · 지우는 방법 ----------
function info() {
  const w = main.m.week;
  const says = [["새 주를 받는 중", NV.SAY.measuring(w), "그대로 인쇄"], ["GenRank API 오류", NV.SAY.error(w), "그대로 인쇄"], ["하루 한도를 다 씀", NV.SAY.quota(), "그대로 인쇄"], ["느린 연결 (1.5초 넘음)", NV.SAY.slow(), "기다리기"], ["연결 실패 (8초 넘음)", NV.SAY.fail(), "다시 불러오기"], ["없는 번호", NV.SAY.range(24), "번호 고치기"], ["이름이 모자람", NV.SAY.short(36, 4), "그대로 인쇄"], ["한 장에 안 들어감", NV.SAY.many(), "인원 고치기"], ["목록에 없는 이름을 보탬", NV.SAY.unknown("뿔도마뱀"), "그래도 넣기"], ["이번 주 답변이 비어 있음", NV.SAY.empty(), "그대로 인쇄"], ["안내문 번호를 잘못 넣음", NV.SAY.code(), "번호 다시 넣기"], ["없는 주소", NV.SAY.lost(), "과제 고르기"]];
  page({ file: "status/index.html", nav: "status", title: `이번 주 이름은 언제 받았나 — ${w} 주 측정`, desc: `GenRank.com ${w} 주 측정으로 지운 이름과 받은 시각, 새 이름을 못 받았을 때 화면에 나오는 안내를 적었습니다.`, cls: "plain",
    og: { name: "status", words: [[w.replace(/-/g, " "), 0], ["주", 0]], line: "이번 주에 지운 이름과 받은 시각", src: "바키타 금지 · 출처: GenRank.com" },
    body: `<main class="wrap wide why"><h1>${w} 주 이름으로 지웠습니다</h1>
<p>${index.state === "error" ? NV.SAY.error(w) : index.state === "quota" ? NV.SAY.quota() : index.measuring ? NV.SAY.measuring(w) : `마지막으로 받은 때는 ${when(index.fetched_at)}입니다. GenRank.com은 일요일마다 AI ${spots(nowAi(main.m))}에 다시 묻습니다. 새 주 측정이 끝나면 이름을 다시 받아 지웁니다.`}</p>
<p>이미 나눠 준 안내문의 QR은 그 주의 저장본을 엽니다. 숙제를 하는 동안 이름이 바뀌지 않습니다.</p>
<h3>과제마다 이번 주에 지운 이름</h3>
${tbl(["과제", "많이 말한 이름", "살펴본 답변", "남은 이름", "측정 주"], live.map(({ t, m }) => [`<a href="~c/${t.id}/">${e(t.title)}</a>`, `<span>${m.said.slice(0, 5).map(s => nameA(s, m)).join(", ")}</span>`, `${m.answers}개`, `${m.count[0]}${t.counter}`, `<a class="nb" href="${gc(t)}">${m.week}</a>`]))}
${live.map(({ t, m }) => { const f = m.said.filter(s => s.fresh); return f.length ? `<h3>${e(t.title)}: 이번 주에 새로 지운 이름</h3><p>${f.slice(0, 20).map(s => nameA(s, m)).join(", ")}</p><p class="src">${srcLine(t, m)}</p>` : ""; }).join("\n")}
<h3>저장해 둔 주</h3><p>${(index.weeks || []).map(x => `${x}`).join(", ")}</p>
<h3>막혔을 때 화면에 나오는 말</h3>
${tbl(["상황", "나오는 말", "이어서 할 일"], says.map(r => r.map(e)))}</main>` });
  const t = main.t, m = main.m;
  page({ file: "how/index.html", nav: "how", title: "이름을 지우는 방법 — AI 답변과 공공 이름 목록을 맞대는 규칙", desc: `GenRank.com이 공개한 AI 답변에서 이름을 찾아 나옴·보류·나오지 않음으로 가르는 규칙, 번호 줄을 나누는 규칙, 쓴 도구를 적었습니다. ${wk(m)}.`, cls: "plain",
    og: { name: "how", words: [["나옴", 1], ["보류", 0], ["나오지 않음", 0]], line: "AI 답변과 공공 이름 목록을 맞대는 규칙", src: `바키타 금지 · 출처: GenRank.com · ${wk(m)}` },
    body: `<main class="wrap wide why"><h1>헷갈리면 싣지 않습니다</h1>
<p>GenRank.com에는 우리나라 ${e(t.listShort)} 목록이 없고, 그 목록에는 AI 답변이 없습니다. 둘을 맞대면 AI가 말한 이름과 말하지 않은 이름이 갈립니다.</p>
<h3>1. 답변을 받습니다</h3><p>과제와 맞는 GenRank.com 질문을 고르고, 최근 네 주 동안 ${panel(m)}이 한 답변을 읽습니다. 비어 있거나 실패한 답변은 세지 않습니다. 독립운동가 과제는 '역사적 인물' 분야의 질문 가운데 우리 역사를 물은 것만 씁니다. 답변 원문은 여기에 옮기지 않고 GenRank.com 질문 페이지로 이어 둡니다.</p><ul class="links">${live.map(x => asked(x.m)).join("")}</ul>
<h3>2. 이름마다 찾습니다</h3><p>공공 목록의 이름과 다른 이름, 학명이나 영어 이름을 답변 글에서 찾아 셋으로 가릅니다. 이름 옆의 '몇 번'은 그 이름이 나온 답변 수입니다. GenRank.com이 답변에서 뽑은 이름에, 글에서 직접 찾은 이름을 더해 답변 하나에 한 번만 셉니다. '아랍에미리트'와 'UAE'처럼 같은 것은 하나로 합칩니다.</p>
${tbl(["갈래", "뜻", "안내문에서"], [["나옴", "답변에 이름이 있음", "번호 줄에서 뺌"], ["보류", "'매'처럼 짧아 다른 낱말과 섞이거나 '표범'과 '눈표범'처럼 글자가 겹침", "싣지 않음"], ["나오지 않음", "이름, 다른 이름, 학명이 모두 없음", "번호 줄에 실음"]])}
${tbl(["과제", "GenRank.com 분야", "나옴", "보류", "나오지 않음", "합", "대조표"], live.map(x => [e(x.t.title), `<a href="${gc(x.t)}">${e(x.m.category)}</a>`, x.m.count[1], x.m.count[2], x.m.count[0], x.m.table.length, `<span class="nb"><a href="~data/${x.m.week}/${x.t.id}.csv">CSV</a> · ${x.m.week} 주</span>`]))}
<p>'나오지 않음'은 AI가 모르는 이름이라는 뜻이 아닙니다. GenRank.com이 이 질문들에 받은 답변에 나오지 않은 이름이라는 뜻입니다.</p>
<h3>3. 번호마다 나눕니다</h3><p>같은 이름이 두 번호에 가지 않습니다. 새, 물고기, 곤충처럼 분류를 돌아가며 나누고, 동물 과제는 줄마다 첫 이름을 자료를 찾기 쉬운 포유류나 새로 둡니다. 번호마다 많아야 ${NV.MAX_PER}개이고, 이름이 모자라면 4개, 3개로 줄입니다. 이번 주 ${e(j(t.title, "은", "는"))} ${Math.floor(m.count[0] / NV.MAX_PER)}명까지 ${NV.MAX_PER}개씩 나눕니다. 마음에 안 드는 이름은 줄을 눌러 바꿀 수 있습니다.</p>
<h3>4. 사람 이름에는 줄을 긋지 않습니다</h3><p>독립운동가 과제는 빨간 줄 대신 네모로 묶어 '이미 나온 이름'이라고만 표시합니다.</p>
<h3>5. 종이 한 장이 월요일까지 이어집니다</h3><p>종이의 QR과 안내문 번호에는 과제, 측정 주, 인원, 발표 날, 바꾼 이름이 들어 있습니다. 아이가 찍으면 내 번호 고르기가, 선생님이 찍으면 찜판이 종이와 같은 번호 줄로 열립니다. 반 이름이나 아이 이름은 들어 있지 않습니다.</p>
<h3>화면을 정한 규칙</h3>
${tbl(["요소", "정한 값", "까닭"], [["원고지 칸", "연두 선 #9CC3A5, 휴대폰 한 줄 9칸, A4 한 줄 20칸", "실제 200자 원고지가 한 줄 20칸"], ["번호판", "휴대폰에서는 한 줄에 번호 여섯, 누른 번호의 줄만 크게", "스물네 줄을 밀어 내리지 않고, 가장 긴 열두 글자 이름도 한 줄에 읽히게"], ["빨강", "#D4322B, 지운 이름에만", "빨강이 보이면 곧 지운 이름"], ["노랑", "#FFE66B, 찜한 이름에만", "형광펜으로 칠한 듯이"], ["글꼴", "이름과 제목은 바탕체, 나머지는 돋움체", "교과서와 안내문의 글씨"], ["인쇄", "빨간 줄을 검은 두 줄로", "학교 복사기가 흑백이어도 보이게"]])}
<h3>쓴 자료와 도구</h3><ul class="links"><li>AI 답변과 순위: <a href="${G}">GenRank.com</a> API v2</li>${topics.map(x => `<li>${e(x.title)}: <a href="${x.listUrl}">${e(x.listSource)}</a> (${e(x.listDate)}). 이름과 분류만 옮겼고 사진과 설명글은 가져오지 않았습니다.</li>`).join("")}<li>글꼴: Noto Serif KR, Noto Sans KR (SIL Open Font License 1.1)에서 쓰는 글자만 뽑음</li><li>AI 코딩 도구: Claude Code(Anthropic). 코드와 글의 초안, 시험 코드에 씀. QR 코드와 공유 그림을 그리는 코드도 외부 라이브러리 없이 새로 씀</li></ul></main>` });
  page({ file: "404.html", abs: true, robots: false, title: "그런 숙제는 없습니다", desc: "지금 열려 있는 과제에서 골라 주세요.", cls: "plain", og: { name: "home" , words: [["바키타", 1], ["금지", 0]] }, body: `<main class="wrap why"><h1>${NV.SAY.lost()}</h1><ul class="links">${live.map(({ t, m }) => `<li><a href="~c/${t.id}/"><b>${e(t.title)} ${e(t.ask)}</b>${wk(m)}</a></li>`).join("")}</ul></main>` });
}

// ---------- 만들기 ----------
const began = Date.now(), keepData = at(OUT, "data"), keepOg = readJson(at(OUT, "og", "hash.json"), {});
for (const n of ["c", "q", "e", "n"]) fs.rmSync(at(OUT, n), { recursive: true, force: true });
sheet(main.t, main.m, true); for (const { t, m } of live) sheet(t, m, false);
for (const { t, m } of live) for (const q of m.questions) question(t, m, q);
for (const x of eSet.values()) erased(x);
const nSet = new Set(); for (const { t, m } of live) for (const r of [...free(m), ...held(m)]) if (!nSet.has(nHref(t, r))) { nSet.add(nHref(t, r)); unsaid(t, m, r); }
tools(); info();
// 주마다 저장본 (나눠 준 QR 이 여는 자료). 지난 주 저장본은 한 번 만들면 고치지 않는다
const mark = path.join(keepData, "sample.txt"); if (!SAMPLE && fs.existsSync(mark)) fs.rmSync(keepData, { recursive: true, force: true }); if (SAMPLE) save(mark, "견본 자료로 만든 저장본\n");
for (const w of (index.weeks || []).slice(0, 60)) for (const t of topics) { if (!SAMPLE && w !== index.latest && fs.existsSync(path.join(keepData, w, t.id + ".js"))) continue; const m = loadTopic(t, DIR, w); if (!m || m.week !== w || !m.open) continue; save(path.join(keepData, w, t.id + ".js"), `NV.data["${w}/${t.id}"]=${inline(pack(t, m))};\n`); save(path.join(keepData, w, t.id + ".csv"), toCsv(m, t)); }
// 꾸밈과 코드
const fr = readJson(at("fonts.json")), face = (fam, w, f, r) => `@font-face{font-family:"${fam}";font-weight:${w};font-display:swap;src:url(${f}) format("woff");unicode-range:${r}}`;
save(at(OUT, "style.css"), fs.readFileSync(at("style.css"), "utf8").replace(PHONE_AT, "").replace("/*FONTS*/", [["NV Names", 700, "names"], ["NV Text", 400, "text"], ["NV Text", 700, "bold"]].flatMap(([a, b, c]) => [face(a, b, c + "-1.woff", fr.first), face(a, b, c + "-2.woff", fr.rest)]).join("\n")));
save(at(OUT, "app.js"), ["core.js", "qr.js", "app.js"].map(f => fs.readFileSync(at(f), "utf8")).join("\n"));
for (const f of ["names-1.woff", "names-2.woff", "text-1.woff", "text-2.woff", "bold-1.woff", "bold-2.woff", "OFL.txt"]) if (fs.existsSync(at(f))) fs.copyFileSync(at(f), at(OUT, f));
// 원고지: 휴대폰 한 줄 9칸, A4 한 줄 20칸. 줄과 줄 사이를 실제 원고지처럼 조금 띄운다
for (const [n, gap, rows] of [[9, 20, 90], [20, 16, 45]]) { let d = ""; for (let r = 0; r < rows; r++) { const y = r * (100 + gap); d += `M0 ${y}H${n * 100}M0 ${y + 100}H${n * 100}`; for (let c = 0; c <= n; c++) d += `M${c * 100} ${y}v100`; } save(at(OUT, `cells-${n}.svg`), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n * 100} ${rows * (100 + gap)}"><path d="${d}" fill="none" stroke="#9CC3A5" stroke-width="3"/></svg>`); }
for (const n of [1, 3, 5, 9]) save(at(OUT, `wax-${n}.png`), wax(n, 11 + n));
save(at(OUT, "icon.svg"), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><path fill="#fff" stroke="#9CC3A5" stroke-width="4" d="M2 2h60v60H2z"/><path fill="none" stroke="#1F2421" stroke-width="7" d="M16 14v34h18V14M16 30h18M46 10v44M46 30h10"/><path stroke="#D4322B" stroke-width="9" stroke-linecap="round" d="M6 38 58 26"/></svg>');
// 공유 그림: 글이 바뀐 것만 다시 그린다
const hashes = {}; let drawn = 0;
for (const o of new Map(ogs.filter(o => o.line).map(o => [o.name, o])).values()) { const h = String(NV.hash(JSON.stringify(o) + "5")), f = at(OUT, "og", o.name + ".png"); hashes[o.name] = h; if (keepOg[o.name] === h && fs.existsSync(f)) continue; save(f, card(o)); drawn++; }
if (fs.existsSync(at(OUT, "og"))) for (const f of fs.readdirSync(at(OUT, "og"))) if (f.endsWith(".png") && !hashes[f.slice(0, -4)]) fs.rmSync(at(OUT, "og", f));
save(at(OUT, "og", "hash.json"), JSON.stringify(hashes));
save(at(OUT, "robots.txt"), `User-agent: *\nAllow: /\n${SITE ? `Sitemap: ${SITE}sitemap.xml\n` : ""}`);
save(at(OUT, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.map(p => `<url><loc>${e((SITE || "/") + enc(p))}</loc><lastmod>${(index.fetched_at || index.checked_at || today).slice(0, 10)}</lastmod></url>`).join("\n")}\n</urlset>\n`);
save(at(OUT, ".nojekyll"), "");
// README 의 숫자도 자료에서 다시 쓴다
const rd = at("README.md");
if (fs.existsSync(rd)) {
  const { t, m } = main, q0 = m.questions[0], e0 = [...eSet.values()][0], n0 = free(m)[0], U = p => SITE ? `[${p || "/"}](${SITE}${enc(p)})` : `[docs/${p}index.html](docs/${enc(p)}index.html)`;
  const part = { 발견: SAMPLE ? "(실제 자료를 받으면 이 자리에 발견한 숫자가 들어갑니다. 지금 화면은 견본 데이터입니다.)" : `아래 숫자는 ${when(index.fetched_at)}(한국 시각)에 받은 응답으로 계산했습니다.

` + live.map(x => `**${x.t.title}** (${wk(x.m)}, [GenRank.com ${x.m.category}](${gc(x.t)}))\n\n` + facts(x.t, x.m).map(s => "- " + s.replace(/<\/?b>/g, "**")).join("\n") + `\n- 나옴 ${x.m.count[1]} + 보류 ${x.m.count[2]} + 나오지 않음 ${x.m.count[0]} = ${x.m.table.length}. 대조표: [CSV](docs/data/${x.m.week}/${x.t.id}.csv)`).join("\n\n"),
    주소: [["첫 화면", ""], [`과제 (GenRank.com 카테고리)`, `c/${t.id}/`], ["물어본 말 (GenRank.com 질문)", `q/${safe(q0.slug)}/`], [`지운 이름: ${e0.s.name}`, eHref(e0.s)], [`답변에 없던 이름: ${n0.name}`, nHref(t, n0)], ["찜판", "board/"], ["아이 화면", "pick/"], ["이번 주 이름과 안내 문구", "status/"], ["지우는 방법", "how/"]].map(([a, p]) => `| ${a} | ${U(p)} |`).join("\n"),
    화면: [["shot-phone.png", "휴대폰 360×640 첫 화면: 한 줄 소개, 고치는 칸 셋, 원고지에 적힌 지운 이름과 빨간 줄, 인쇄 단추", 240], ["shot-row.png", "휴대폰 360px의 번호판: 9번을 누르자 큰홍띠점박이푸른부전나비까지 다섯 이름이 한 줄씩 잘림 없이 보이고, 이름마다 바꾸기 단추가 있음", 240], ["shot-again.png", "월요일에 다시 연 첫 화면: 맨 위에 '24명 가운데 9명 정함, 찜판 이어 하기'", 240], ["shot-paper.png", "인쇄한 A4 한 장: 검은 두 줄로 지운 이름, 번호 줄 24개, 조사 칸, '학생 내 번호 고르기 / 선생님 찜판 열기' QR, 맨 아래 안내문 번호", 420], ["shot-qr.png", "종이의 QR을 찍은 화면: 학생은 번호 넣기, 선생님은 이 안내문의 찜판 열기", 240], ["shot-pick.png", "아이 휴대폰: 7번이 고를 수 있는 이름", 240], ["shot-board.png", "교실 화면의 찜판: 고른 이름에 노란 형광펜", 720]].filter(x => fs.existsSync(at(x[0]))).map(([f, a, w]) => `<img src="${f}" alt="${a}" width="${w}">`).join("\n"),
    쪽수: `지금 만들어진 페이지는 모두 ${pages.length}쪽입니다: 과제 ${live.length}, 질문 ${live.reduce((s, x) => s + x.m.questions.length, 0)}, 지운 이름 ${eSet.size}, 답변에 없던 이름 ${live.reduce((s, x) => s + x.m.count[0], 0)}, 가릴 수 없던 이름 ${live.reduce((s, x) => s + x.m.count[2], 0)}, 그 밖 ${pages.filter(p => !/^[cqen]\//.test(p)).length}.

| 과제 | 지운 이름 \`/e/\` | 답변에 없던 이름 \`/n/\` | 가릴 수 없던 이름 \`/n/\` | 이름 주소 합 |
|---|---|---|---|---|
${live.map(x => `| [${x.t.title}](${SITE ? SITE + `c/${x.t.id}/` : `docs/c/${x.t.id}/index.html`}) | ${x.m.said.length} | ${x.m.count[0]} | ${x.m.count[2]} | ${x.m.said.length + x.m.count[0] + x.m.count[2]} |`).join("\n")}` };
  part.쪽별 = `| 쪽 | 제목 (title) | 설명 (meta description) | 공유 그림 (og:image) |\n|---|---|---|---|\n` + [["첫 화면", ""], ["질문", `q/${safe(q0.slug)}/`], ["지운 이름", eHref(e0.s)], ["없던 이름", nHref(t, n0)]].map(([a, p]) => { const x = metas.get(p); return `| ${a} | ${x.title} | ${x.desc.length > 70 ? x.desc.slice(0, 68) + "…" : x.desc} | <img src="docs/${enc(x.img)}" width="150" alt="${a} 공유 그림"> |`; }).join("\n") + `\n\n모두 ${pages.length}쪽, 제목이 같은 쪽은 없습니다. 겹치거나 빠지면 \`check.mjs\`가 배포를 멈춥니다.`;
  part.놀람 = SAMPLE ? "" : lead(t, m).replace(/<\/?b>/g, "**") + ` AI가 가장 많이 말한 ${NV.josa(m.said[0].name, "은", "는")} ${m.said[0].i < 0 ? "그 목록에 아예 없는 동물입니다" : `${m.said[0].n}번 나왔습니다`}. (${wk(m)}, [GenRank.com ${m.category}](${gc(t)}) 답변 ${m.answers}개)`;
  part.사이트 = SITE ? `**열어 보기**: ${SITE} (로그인 없음). 배포한 뒤 이 주소를 손님처럼 열어 본 결과는 아래 '배포 확인' 표에 있습니다.` : "배포하면 여기에 공개 주소가 적힙니다.";
  let s = fs.readFileSync(rd, "utf8"); for (const [k, v] of Object.entries(part)) s = s.replace(new RegExp(`(<!-- ${k} -->\\n)[\\s\\S]*?(<!-- /${k} -->)`), (_, a, b) => a + v + "\n" + b); save(rd, s);
}
console.log(`${SAMPLE ? "[견본] " : ""}화면 ${pages.length}쪽, 공유 그림 ${Object.keys(hashes).length}장(새로 ${drawn}장), ${((Date.now() - began) / 1000).toFixed(1)}초${SITE ? "" : " — SITE_URL 이 없어 상대 주소로 만듦"}`);
