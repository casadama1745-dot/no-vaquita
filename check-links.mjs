/* check-links.mjs — "국립생태원에서 조사 시작" 단추가 정말 그 동물의 페이지로 가는지 열어 본다.
   목록의 번호로 만든 주소를 하나씩 열어 제목·본문에 그 이름이 있는지 보고 data/links.json 에 적는다.
   이름이 없으면 0 으로 적고, build.mjs 가 그 이름은 검색 화면으로 보낸다. 못 연 것은 적지 않고 다음에 다시 본다.
   한 번 확인한 주소는 30일 동안 다시 열지 않는다. 다 해도 2분 30초를 넘기지 않는다. */
import { at, readJson, save, topics, loadList } from "./match.mjs";

const file = at("data", "links.json"), old = readJson(file, {}), pages = old.pages || {}, began = Date.now(), fresh = old.checked_at && began - Date.parse(old.checked_at) < 30 * 864e5;
const jobs = topics.filter(t => t.official.page).flatMap(t => loadList(t).rows.filter(r => r.extra && !(fresh && r.extra in pages)).map(r => ({ url: t.official.page.replace("{번호}", r.extra), names: [r.name, ...r.same], id: r.extra })));
let ok = 0, bad = [], miss = 0;
async function one(x) {
  try {
    const r = await fetch(x.url, { signal: AbortSignal.timeout(12000), headers: { "user-agent": "no-vaquita link check (monthly)" } }); if (!r.ok) { miss++; return; }
    const s = (await r.text()).replace(/<script[\s\S]*?<\/script>/g, " ").replace(/\s+/g, "");
    if (x.names.some(n => s.includes(n.replace(/\s+/g, "")))) { pages[x.id] = 1; ok++; } else if (s.length > 2000) { pages[x.id] = 0; bad.push(x.names[0]); } else miss++;
  } catch { miss++; }
}
if (jobs.length) {
  const probe = jobs.shift(); await one(probe);
  if (miss) { console.log("공식 페이지 확인: 첫 주소가 열리지 않아 이번에는 건너뜀"); process.exit(0); }
  await Promise.all(Array.from({ length: 4 }, async () => { while (jobs.length && Date.now() - began < 150e3 && miss < 25) { await one(jobs.shift()); await new Promise(r => setTimeout(r, 250)); } }));
  // 절반 넘게 이름이 안 보이면 페이지 모양이 바뀐 것이므로 판정을 쓰지 않는다
  if (bad.length > ok) { console.log("공식 페이지 확인: 페이지 모양이 달라진 듯해 결과를 쓰지 않음"); process.exit(0); }
  save(file, JSON.stringify({ checked_at: new Date().toISOString(), pages }) + "\n");
}
console.log(`공식 페이지 확인: 맞음 ${ok}, 다른 페이지 ${bad.length}${bad.length ? ` (${bad.join(", ")})` : ""}, 못 엶 ${miss}, 남음 ${jobs.length}`);
