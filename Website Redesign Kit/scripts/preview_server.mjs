// Local end-to-end preview for testing: serves the site's public/ folder and the
// real form handler (src/), with the network replaced by a stub so that nothing
// can really be sent to anyone.
//
// usage: node preview_server.mjs <site folder> [port]
//
// Open the site at http://<anything>.localhost:<port>/ so that the page does not
// treat it as a plain local preview (the page refuses to post from localhost and
// 127.0.0.1). Browsers resolve *.localhost to this computer.
//
// Test control: /__mode?failCopy=1 makes the sending service refuse the second
// email (the visitor's copy); failCopy=0 restores normal answers.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const site = path.resolve(process.argv[2]);
const port = Number(process.argv[3] || 4190);
const pub = path.join(site, "public");
const worker = (await import(pathToFileURL(path.join(site, "src", "index.js")).href)).default;

let failCopy = false;
let calls = 0;
globalThis.fetch = async (url) => {
  calls += 1;
  if (String(url) !== "https://api.resend.com/emails") throw new Error("this preview only expects calls to Resend, got " + url);
  return new Response("stub", { status: failCopy && calls === 2 ? 500 : 200 });
};

const TYPES = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".webp": "image/webp", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".svg": "image/svg+xml",
  ".woff2": "font/woff2", ".txt": "text/plain; charset=utf-8", ".xml": "application/xml", ".ico": "image/x-icon",
};

http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://preview.localhost");
  try {
    if (url.pathname === "/__mode") {
      failCopy = url.searchParams.get("failCopy") === "1";
      res.writeHead(200, { "cache-control": "no-store" });
      res.end("failCopy=" + failCopy);
      return;
    }
    if (url.pathname.startsWith("/api/")) {
      calls = 0;
      const body = await new Promise((ok) => {
        const chunks = [];
        req.on("data", (c) => chunks.push(c));
        req.on("end", () => ok(Buffer.concat(chunks)));
      });
      const out = await worker.fetch(
        new Request("https://preview.example" + url.pathname, { method: req.method, headers: req.headers, body: body.length ? body : undefined }),
        { RESEND_API_KEY: "dummy_key_that_cannot_send_anything" },
        {}
      );
      res.writeHead(out.status, Object.fromEntries(out.headers));
      res.end(Buffer.from(await out.arrayBuffer()));
      return;
    }
    const file = url.pathname === "/" ? path.join(pub, "index.html") : path.join(pub, decodeURIComponent(url.pathname));
    if (!file.startsWith(pub) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404, { "content-type": "text/plain" });
      res.end("not found");
      return;
    }
    res.writeHead(200, { "content-type": TYPES[path.extname(file).toLowerCase()] || "application/octet-stream", "cache-control": "no-store" });
    fs.createReadStream(file).pipe(res);
  } catch (err) {
    res.writeHead(500, { "content-type": "text/plain" });
    res.end("preview server error: " + err.message);
  }
}).listen(port, "127.0.0.1", () => console.log("end-to-end preview on http://preview.localhost:" + port + "/  (network stubbed)"));
