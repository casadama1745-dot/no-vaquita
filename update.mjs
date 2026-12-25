/* update.mjs — 한 번에: 받기 → 공식 페이지 확인 → 맞대기 → 화면 만들기
   실행: GENRANK_API_KEY=grk_… node update.mjs   (배포 주소 SITE_URL 은 GitHub Actions 가 넣는다)
   받기가 실패해도 저장된 자료가 있으면 그 자료로 화면을 만들고, 화면에 "마지막으로 받은 주"를 알린다. */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { at } from "./match.mjs";

const step = (f, must) => { const r = spawnSync(process.execPath, [at(f)], { stdio: "inherit", env: process.env }); if (r.status && must) process.exit(r.status); return r.status; };
const got = step("fetch.mjs");
if (got && !fs.existsSync(at("data", "index.json"))) process.exit(got);
if (!["data", "data-sample"].some(d => fs.existsSync(at(d, "index.json")))) { console.log("받아 둔 자료가 없습니다. 저장소 비밀값(Settings → Secrets → Actions)에 GENRANK_API_KEY 를 넣고 Actions 에서 다시 실행하세요. 키 없이 보려면 node sample.mjs 를 먼저 돌리세요."); process.exit(1); }
if (process.env.GENRANK_API_KEY) step("check-links.mjs");      // 키 없이 견본으로 볼 때는 바깥 주소를 열지 않는다
step("match.mjs", true);
step("build.mjs", true);
