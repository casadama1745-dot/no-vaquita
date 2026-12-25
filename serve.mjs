/* serve.mjs — 만든 화면을 이 컴퓨터에서 열어 보기. 실행: node serve.mjs → http://localhost:8080 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { at } from "./match.mjs";

const TYPE = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".csv": "text/csv; charset=utf-8", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".woff": "font/woff", ".xml": "application/xml", ".txt": "text/plain; charset=utf-8" };
const root = at("docs"), port = Number(process.env.PORT) || 8080;
http.createServer((q, r) => {
  let f = path.join(root, decodeURIComponent(new URL(q.url, "http://x").pathname)); if (!f.startsWith(root)) f = root;
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, "index.html");
  const ok = fs.existsSync(f); if (!ok) f = path.join(root, "404.html");
  r.writeHead(ok ? 200 : 404, { "content-type": TYPE[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r);
}).listen(port, () => console.log(`http://localhost:${port} 에서 열어 보세요. 끝내려면 Ctrl+C`));
