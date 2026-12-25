/* fetch.mjs — GenRank.com API v2 에서 이번 주 답변을 받아 data/ 에 저장한다.

   실행:  GENRANK_API_KEY=grk_… node fetch.mjs      (Node 22, 외부 패키지 없음)
   - 키는 환경변수에서만 읽는다. 파일·화면·기록 어디에도 쓰지 않는다.
   - 저장하는 것은 이름, 나온 답변 수, 측정 주뿐이다. 답변 원문은 이 컴퓨터의 .cache/ 에만 두고 저장소에는 올리지 않는다.
   - 이미 받아 둔 주는 다시 부르지 않는다. 새 주가 '완료'로 바뀌었을 때만 새로 받는다.
   - 분당 한도는 응답 머리글을 보고 맞춘다. 429·503 이면 Retry-After 만큼 기다리고, 하루·한 달 한도가 차면 거기서 멈춘다.
   - 실패해도 지난 자료는 그대로 남는다.

   쓰는 경로 (모두 GET, language=ko)
     /runs                          새 주 측정이 끝났는지
     /categories/{key}/questions    과제와 이어진 질문 원문
     /categories/{key}/rankings     그 분야에서 이름이 몇 개나 불렸는지
     /questions/{slug}/results      질문마다 AI 답변 원문과 거기서 뽑힌 이름 (week= 로 지난주도) */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ROOT, at, readJson, save, topics, loadList, extract, genrankKey, WINDOW } from "./match.mjs";

const BASE = "https://www.genrank.com/api/v2";
const sleep = ms => new Promise(r => setTimeout(r, ms));
class Quota extends Error {}
class Stop extends Error {}

export async function run({ key = process.env.GENRANK_API_KEY || "", out = "data", sample = false, call = fetch, wait = sleep, log = console.log } = {}) {
  const old = readJson(at(out, "index.json"), {}), started = new Date();
  // 측정하는 일요일(한국 시각)에는 한도가 분당 10·하루 100건으로 줄어든다
  const sunday = new Date(started.getTime() + 9 * 3600e3).getUTCDay() === 0;
  let calls = 0, gap = sunday ? 6200 : 2150, last = 0, budget = sunday ? 95 : 700;
  const quota = { day: null, month: null };

  async function get(p, params = {}) {
    if (calls >= budget) throw new Quota("이번 실행에서 부를 수 있는 횟수를 다 씀");
    const url = new URL(BASE + p); url.searchParams.set("language", "ko");
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
    for (let tryNo = 0; tryNo < 5; tryNo++) {
      const rest = last + gap - Date.now(); if (rest > 0) await wait(rest); last = Date.now();
      let r;
      try { r = await call(url, { headers: { Authorization: `Bearer ${key}`, Accept: "application/json" }, signal: AbortSignal.timeout(30000) }); }
      catch (e) { log(`  연결 실패 (${e.name}) — 다시 부름`); await wait(4000 * (tryNo + 1)); continue; }
      calls++;
      const h = n => r.headers.get(n), per = Number(h("x-ratelimit-limit"));
      quota.day = h("x-quota-remaining") ?? quota.day; quota.month = h("x-quota-month-remaining") ?? quota.month;
      if (per > 0 && !sample) gap = Math.ceil(60000 / per) + 150;
      if (r.status === 429 || r.status === 503) {
        const b = await r.json().catch(() => ({}));
        if (b.code === "QUOTA_EXCEEDED") throw new Quota("하루 또는 한 달 한도를 다 씀");
        const s = Math.min(Number(h("retry-after")) || 30, 90); log(`  ${r.status} ${b.code || ""} — ${s}초 기다림`); await wait(s * 1000 + 500); continue;
      }
      const b = await r.json().catch(() => ({}));
      if (r.status === 404) return { missing: b.code || "NOT_FOUND" };
      if (!r.ok) throw new Stop(`${r.status} ${b.code || ""} ${p}`);
      return b;
    }
    throw new Stop(`여러 번 불러도 답이 없음 ${p}`);
  }

  const idx = { source: "GenRank.com", site: "https://www.genrank.com/ko-kr", sample, checked_at: started.toISOString(), fetched_at: old.fetched_at || "", latest: old.latest || "", weeks: old.weeks || [], measuring: "", state: "ok", note: "", calls: 0, quota_left: quota, topics: old.topics || {}, runs: old.runs || [] };
  const done = msg => { idx.calls = calls; idx.runs = [{ at: started.toISOString(), calls, state: idx.state, note: idx.note }, ...idx.runs].slice(0, 12); save(at(out, "index.json"), JSON.stringify(idx, null, 1) + "\n"); log(msg); return idx; };
  if (!key) { log("GENRANK_API_KEY 가 없어 아무것도 부르지 않았습니다. 저장해 둔 자료를 그대로 씁니다."); return old.latest ? old : null; }

  try {
    const runs = ((await get("/runs", { weeks: 8 })).runs || []).filter(r => r.scope === "national" && (!r.language || r.language === "ko"));
    const ready = runs.filter(r => r.status === "completed").map(r => r.week_start).sort().reverse(), going = runs.find(r => r.status === "running");
    if (!ready.length) throw new Stop("끝난 측정이 없음");
    const weeks = [...new Set(ready)].slice(0, WINDOW); idx.measuring = going && going.week_start > weeks[0] ? going.week_start : "";
    let got = 0;
    for (const t of topics) {
      const { hash } = loadList(t), f = w => at(out, w, t.id + ".json");
      const have = w => { const x = readJson(f(w)); return x && !!x.sample === sample && (x.rules === hash || x.kept); };
      // 맨 새 주부터 받는다. 한도에 걸려도 이번 주 이름은 바뀌게
      const need = weeks.filter(w => !have(w)); if (!need.length) { log(`${t.title}: 새로 받을 주가 없음`); continue; }
      const key = genrankKey(t), q = await get(`/categories/${key}/questions`, { limit: 200 });
      if (q.missing) { log(`${t.title}: 이 분야가 없음 (${key})`); continue; }
      const qs = (q.questions || []).filter(x => x.status === "active" && !x.region_id).filter(x => !t.questions || t.questions.includes(x.slug));
      const rk = await get(`/categories/${key}/rankings`, { limit: 100 });
      log(`${t.title}: 질문 ${qs.length}개, ${need.length}주 (${need.join(", ")})`);
      for (const w of need) {
        const answers = [];
        for (const x of qs) {
          const cached = sample ? null : readJson(at(".cache", w, x.slug + ".json"));
          if (cached) { answers.push(cached); continue; }
          const r = await get(`/questions/${encodeURIComponent(x.slug)}/results`, { week: w });
          if (r.missing || r.week_start && r.week_start !== w) continue;              // 그 주에는 묻지 않은 질문
          const one = { slug: x.slug, text: r.question?.text || x.text, methodology: r.methodology_version || "", rows: (r.responses || []).map(a => ({ model_id: a.model_id, status: a.status, measured_at: a.measured_at, response_text: a.response_text, entities: (a.entities || []).map(e => ({ id: e.id, slug: e.slug, name: e.name, rank: e.rank })) })) };
          answers.push(one); if (!sample) save(at(".cache", w, x.slug + ".json"), JSON.stringify(one));
        }
        if (!answers.length) { log(`  ${w}: 받은 답변이 없음`); continue; }
        const meta = { sample: sample || undefined, fetched_at: new Date().toISOString(), methodology: answers[0].methodology, category: q.category?.name_ko || t.title, ranked: rk.total ?? null, rankings: (rk.rankings || []).map(e => [e.id, e.rank]) };
        save(f(w), JSON.stringify(extract(t, w, answers, meta)) + "\n"); got++;
        log(`  ${w}: 답변 ${answers.reduce((s, a) => s + a.rows.length, 0)}개 저장`);
      }
      idx.topics[t.id] = { week: weeks[0], questions: qs.length, ranked: rk.total ?? null };
    }
    idx.latest = weeks[0]; idx.weeks = [...new Set([...weeks, ...idx.weeks])].sort().reverse();
    if (got) idx.fetched_at = new Date().toISOString();
    return done(`끝: API ${calls}건, 새로 저장한 주 자료 ${got}개, 오늘 남은 호출 ${quota.day ?? "?"}`);
  } catch (e) {
    idx.state = e instanceof Quota ? "quota" : "error"; idx.note = String(e.message || e).slice(0, 160);
    // 이번 실행에서 저장까지 끝난 자료가 있으면 그것으로 화면을 만들 수 있다
    const saved = fs.existsSync(at(out)) ? fs.readdirSync(at(out)).filter(w => /^\d{4}-/.test(w) && fs.existsSync(at(out, w, topics[0].id + ".json"))).sort().reverse() : [];
    if (saved.length) { idx.latest = saved[0]; idx.weeks = saved; if (!old.latest) idx.fetched_at = new Date().toISOString(); done(`멈춤 (${idx.note}). 마지막으로 받은 주 ${idx.latest} 자료를 씁니다. API ${calls}건`); return idx; }
    log(`멈춤: ${idx.note}. 저장된 자료도 없습니다. API ${calls}건`); return null;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const r = await run(); if (!r && process.env.GENRANK_API_KEY) process.exit(1);
}
export { ROOT };
