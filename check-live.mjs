/* check-live.mjs — 배포한 주소를 로그인하지 않은 손님처럼 열어 보고 결과를 README 의 '배포 확인'에 적는다.
   실행: node check-live.mjs https://배포한-주소/     GitHub Actions 가 배포를 마칠 때마다 저절로 돌린다
         node check-live.mjs --local                배포하기 전에 이 컴퓨터에서 같은 검사를 해 본다. 공개 주소가 아니라고 README 에 밝혀 적는다 */
import fs from "node:fs";
import { spawn } from "node:child_process";
import { at, readJson, save, topics } from "./match.mjs";

const local = process.argv[2] === "--local", port = 8091, base = local ? `http://localhost:${port}/` : (process.argv[2] || process.env.SITE_URL || "").replace(/\/*$/, "/");
if (!local && !/^https:\/\//.test(base)) { console.log("배포 주소를 적어 주세요: node check-live.mjs https://…/"); process.exit(1); }
const server = local ? spawn(process.execPath, [at("serve.mjs")], { env: { ...process.env, PORT: String(port) }, stdio: "ignore" }) : null;
const idx = readJson(at("data", "index.json"), readJson(at("data-sample", "index.json"), {})), rows = [], wait = ms => new Promise(x => setTimeout(x, ms));
const first = d => fs.existsSync(at("docs", d)) ? fs.readdirSync(at("docs", d))[0] : "";
// 갈래마다 한 쪽씩, 과제는 모두 연다
const paths = [["첫 화면", ""], ...topics.filter(t => fs.existsSync(at("docs", "c", t.id))).map(t => [`과제: ${t.title}`, `c/${t.id}/`]), ...[["질문", "q"], ["지운 이름", "e"], ["답변에 없던 이름", "n"]].filter(x => first(x[1])).map(([k, d]) => [k, `${d}/${first(d)}/`]), ["찜판", "board/"], ["아이 화면", "pick/"], ["이번 주", "status/"], ["지우는 방법", "how/"]];
const url = p => base + p.split("/").map(encodeURIComponent).join("/");

// robots.txt 는 도메인 맨 위의 것만 효력이 있다 (이름.github.io/robots.txt). 없으면(404) 모두 열어 준 것과 같다
const root = await (async () => { for (let i = 0; i < 20; i++) { try { const r = await fetch(new URL("/robots.txt", base)); return { status: r.status, text: r.ok ? await r.text() : "" }; } catch { await wait(300); } } return { status: 0, text: "" }; })();
const ours = await fetch(base + "robots.txt").then(r => r.ok ? r.text() : "").catch(() => "");
const banned = (robots, p) => { let mine = false; for (const l of robots.split(/\r?\n/)) { const [k, v = ""] = l.split("#")[0].split(/:(.*)/).map(x => x.trim()); if (/^user-agent$/i.test(k)) mine = v === "*"; else if (mine && /^disallow$/i.test(k) && v && new URL(url(p)).pathname.startsWith(v.replace(/\*.*$/, ""))) return true; } return false; };

let bad = 0;
for (const [name, p] of paths) {
  let r, html = ""; for (let i = 0; i < 5; i++) { try { r = await fetch(url(p), { redirect: "follow" }); html = await r.text(); if (r.ok) break; } catch { /* 배포 직후에는 잠깐 안 열릴 수 있다 */ } await wait(local ? 300 : 6000); }
  const text = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, "").replace(/<[^>]+>/g, " "), week = text.match(/(\d{4}-\d\d-\d\d) 주/)?.[1] || "없음", img = html.match(/og:image" content="([^"]+)"/)?.[1];
  const free = !/noindex/i.test(html) && !/noindex/i.test(r?.headers.get("x-robots-tag") || ""), open = !banned(root.text, p) && !banned(ours, p), pic = !!img && (await fetch(new URL(img, url(p)), { method: "HEAD" }).catch(() => ({}))).status === 200, words = text.replace(/\s+/g, "").length;
  if (r?.status !== 200 || week !== idx.latest || !free || !open || !pic || words < 300) bad++;
  rows.push(`| ${name} | \`/${p}\` | ${r?.status || "안 열림"} | ${week} | ${words.toLocaleString("en")}자 | ${free ? "없음" : "**있음**"} | ${open ? "안 막음" : "**막음**"} | ${pic ? "열림" : "**안 열림**"} |`);
}
const map = await fetch(base + "sitemap.xml").then(r => r.text()).catch(() => ""); server?.kill();
const when = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 16).replace("T", " "), rule = `robots.txt: 도메인 맨 위는 ${root.status === 404 ? "404(파일이 없어 모두 허용)" : `HTTP ${root.status}`}, 이 서비스의 파일은 ${/Allow: \//.test(ours) ? "모두 허용" : "확인 필요"}. sitemap.xml: ${(map.match(/<loc>/g) || []).length}쪽.`;
const note = `${local ? `**아직 공개 주소의 결과가 아닙니다.** ${when}(한국 시각)에 배포할 파일을 이 컴퓨터의 작은 서버로 열어 본 결과입니다. 배포가 끝나면 GitHub Actions가 공개 주소로 같은 검사를 하고 이 표를 바꿔 적습니다.` : `${when}(한국 시각)에 로그인하지 않고 <${base}> 를 열어 본 결과입니다.`} 자바스크립트를 돌리지 않은 첫 HTML만 봤습니다.\n\n| 쪽 | 경로 | HTTP | 첫 HTML의 측정 주 | 첫 HTML의 글 | noindex | robots.txt | 공유 그림 |\n|---|---|---|---|---|---|---|---|\n${rows.join("\n")}\n\n${rule}\n`;
const f = at("README.md"), s = fs.readFileSync(f, "utf8"); save(f, s.replace(/(<!-- 확인 -->\n)[\s\S]*?(<!-- \/확인 -->)/, (_, a, b) => a + note + b));
console.log(note); process.exit(bad ? 1 : 0);
