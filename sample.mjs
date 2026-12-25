/* sample.mjs — API 키 없이 화면을 볼 때 쓰는 견본 만들기.
   API 문서의 응답 모양 그대로 지어낸 답을 돌려주는 가짜 서버를 끼우고 fetch.mjs 를 그대로 돌린다.
   결과는 data-sample/ 에만 저장하고 "sample": true 가 붙는다. data/ 에 실제 자료가 있으면 화면은 견본을 쓰지 않는다.
   실행: node sample.mjs */
import { run } from "./fetch.mjs";
import { topics, loadList } from "./match.mjs";
import NV from "./core.js";

const MODELS = ["openai/gpt-6-luna", "serpapi/naver-ai-overview", "anthropic/claude-haiku-5.5", "google/gemini-3.5-flash-lite", "serpapi/google-ai-overview", "serpapi/naver-ai-mode"];
const WEEKS = ["2026-12-20", "2026-12-13", "2026-12-06", "2026-11-29"];
const SAY = {
  "animals-wildlife": { q: [["sample-endangered-animals", "(견본 질문) 멸종 위기에 놓인 동물은 무엇이 있어?"]], first: ["바키타", "자바 코뿔소", "북부흰코뿔소"], more: ["수마트라 오랑우탄", "아무르표범", "산악고릴라", "수마트라 호랑이", "양쯔강돌고래", "매부리바다거북", "크로스강고릴라", "사올라", "카카포", "천산갑", "호랑이", "눈표범", "수마트라코끼리", "붉은늑대", "아프리카야생개", "검은코뿔소", "대왕판다", "필리핀독수리", "황제펭귄", "반달가슴곰", "두루미", "수달"] },
  "places-travel-countries": { q: [["sample-countries-trip", "(견본 질문) 해외여행 가기 좋은 나라 추천해 줘"], ["sample-countries-family", "(견본 질문) 가족과 가기 좋은 나라는 어디야?"]], first: ["일본", "베트남", "태국"], more: ["대만", "싱가포르", "프랑스", "이탈리아", "스페인", "스위스", "미국", "캐나다", "오스트레일리아", "뉴질랜드", "필리핀", "인도네시아", "말레이시아", "몽골", "튀르키예", "포르투갈", "체코", "독일", "영국", "그리스", "아이슬란드"] },
  "people-historical": { q: [["historical-best-general", "(견본 질문) 우리 역사에서 가장 존경받는 위인은 누구야?"]], first: ["이순신", "세종대왕", "안중근"], more: ["유관순", "김구", "정약용", "안창호", "신채호", "윤봉길", "광개토대왕", "장영실"] },
};
const id = s => { const h = n => NV.hash(n + s).toString(16).padStart(8, "0"); const x = h("a") + h("b") + h("c") + h("d"); return [x.slice(0, 8), x.slice(8, 12), x.slice(12, 16), x.slice(16, 20), x.slice(20, 32)].join("-"); };
const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "x-ratelimit-limit": "30", "x-quota-remaining": "900", "x-quota-month-remaining": "9900" } });
const names = (key, week, model) => { const s = SAY[key], r = NV.rng(NV.hash(key + week + model)); const more = NV.shuffle(s.more.slice(0, week === WEEKS[0] ? 99 : -2), r).slice(0, 5 + Math.floor(r() * 4)); return s.first.filter(() => r() < 0.9).concat(more); };

async function fake(url) {
  const u = new URL(url), p = u.pathname.replace("/api/v2", ""), meta = { language: "ko", methodology_version: "7.2", generated_at: new Date().toISOString() };
  if (p === "/runs") return reply({ meta, runs: WEEKS.map((w, i) => ({ id: id(w), week_start: w, scope: "national", language: "ko", trigger_type: "scheduled", status: "completed", questions_total: 4, questions_completed: 4, started_at: w + "T00:10:00+09:00", completed_at: w + "T01:32:00+09:00", routes: { batch: 0, direct: 20, openrouter: 4 } })) });
  let m = p.match(/^\/categories\/([^/]+)\/(questions|rankings)$/);
  if (m) {
    const t = topics.find(x => x.id === m[1]), s = SAY[m[1]]; if (!s) return reply({ error: "no category", code: "NOT_FOUND" }, 404);
    const category = { key: m[1], name_ko: t.title, name_en: m[1], level: 2, geo_mode: "country" };
    if (m[2] === "questions") return reply({ meta, category, questions: s.q.map(([slug, text]) => ({ id: id(slug), slug, text, intent: "best", topic: null, region_id: null, status: "active", retired_at: null, replaced_by: null })), total: s.q.length });
    const all = [...s.first, ...s.more]; return reply({ meta, category, week_start: WEEKS[0], previous_week: WEEKS[1], methodology_version: "7.2", total: all.length, offset: 0, rankings: all.map((n, i) => ({ id: id(n), slug: encodeURIComponent(n).replace(/%/g, "").toLowerCase().slice(0, 24), name: n, rank: i + 1, score: 100 - i, previous_rank: i + 1 })) });
  }
  m = p.match(/^\/questions\/([^/]+)\/results$/);
  if (m) {
    const slug = decodeURIComponent(m[1]), week = u.searchParams.get("week") || WEEKS[0], key = Object.keys(SAY).find(k => SAY[k].q.some(q => q[0] === slug));
    if (!key || !WEEKS.includes(week)) return reply({ error: "not measured", code: "WEEK_NOT_MEASURED" }, 404);
    return reply({ question: { id: id(slug), slug, text: SAY[key].q.find(q => q[0] === slug)[1], status: "active", region_id: null, intent: "best", categories: [key] }, week_start: week, methodology_version: "7.2", models: MODELS.map(x => ({ model_id: x, name: x, provider: x.split("/")[0], weight: 0.16, web_search: true, collection: x.startsWith("serpapi") ? "serp" : "api" })),
      responses: MODELS.map((model_id, i) => { const n = names(key, week + slug, model_id), empty = i === 1 && week === WEEKS[2]; return { model_id, measured_at: week + "T00:15:00+09:00", week_start: week, route: "direct", search_location: null, response_text: empty ? "" : `(견본 답변)\n\n${n.map((x, j) => `${j + 1}. **${x}**: 매년 줄고 있어 보호가 필요합니다.`).join("\n")}\n\n자세한 내용은 [자료](https://example.com/a)를 보세요.`, entities: empty ? [] : n.map((x, j) => ({ id: id(x), slug: encodeURIComponent(x).replace(/%/g, "").toLowerCase().slice(0, 24), name: x, rank: j + 1, role: "answer" })), citations: [], status: empty ? "empty" : "ok" }; }), cells_4w: { from_week: WEEKS[3], to_week: WEEKS[0], cells: [], entities: [] }, meta });
  }
  return reply({ error: "no route", code: "NOT_FOUND" }, 404);
}
for (const t of topics) loadList(t);
const r = await run({ key: "sample", out: "data-sample", sample: true, call: fake, wait: async () => {}, log: s => console.log("[견본]", s) });
if (!r) process.exit(1);
