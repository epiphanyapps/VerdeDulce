// A static server that serves a built site the way Amplify Hosting's CDN does, so both builds are
// measured on equal terms: brotli (else gzip) for text, `index.html` for a directory, a path without
// its trailing slash answered as the directory, `404.html` with status 404 for anything else.
//
//   node bench/serve.mjs <dir> <port>
//
// Used by bench/run.mjs; runnable alone to look at what it serves.
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize, resolve } from "node:path";
import { brotliCompressSync, gzipSync, constants } from "node:zlib";

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json",
  ".xml": "application/xml; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".wasm": "application/wasm",
  ".plan": "application/octet-stream",
};
const COMPRESSIBLE = /^(text\/|application\/(json|javascript|manifest\+json|xml|wasm|octet-stream)|image\/svg)/;

async function file(path) {
  try {
    const s = await stat(path);
    return s.isFile() ? path : null;
  } catch {
    return null;
  }
}

// The file a request path names: the file itself, else the directory's index.html (with or without a
// trailing slash, as Amplify answers both), else null.
async function locate(root, urlPath) {
  const clean = normalize(decodeURIComponent(urlPath)).replace(/^(\.\.[/\\])+/, "");
  const at = join(root, clean);
  if (!at.startsWith(root)) return null;
  return (await file(at)) ?? (await file(join(at, "index.html"))) ?? (await file(`${at}.html`));
}

export function serve(dir, port) {
  const root = resolve(dir);
  const cache = new Map(); // compressed bodies, so compression time is not measured as server time
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost");
    let path = await locate(root, url.pathname);
    let status = 200;
    if (!path) {
      path = await file(join(root, "404.html"));
      status = 404;
      if (!path) {
        res.writeHead(404).end("not found");
        return;
      }
    }
    const type = TYPES[extname(path).toLowerCase()] ?? "application/octet-stream";
    const accept = String(req.headers["accept-encoding"] ?? "");
    const encoding = COMPRESSIBLE.test(type) ? (accept.includes("br") ? "br" : accept.includes("gzip") ? "gzip" : null) : null;
    const key = `${path}|${encoding}`;
    let body = cache.get(key);
    if (!body) {
      const raw = await readFile(path);
      body =
        encoding === "br"
          ? brotliCompressSync(raw, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } })
          : encoding === "gzip"
            ? gzipSync(raw, { level: 9 })
            : raw;
      cache.set(key, body);
    }
    const headers = { "content-type": type, "content-length": body.length, "cache-control": "no-cache", vary: "accept-encoding" };
    if (encoding) headers["content-encoding"] = encoding;
    res.writeHead(status, headers).end(req.method === "HEAD" ? undefined : body);
  });
  return new Promise((ok) => server.listen(port, "127.0.0.1", () => ok(server)));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [dir, port = "3100"] = process.argv.slice(2);
  if (!dir) {
    console.error("usage: node bench/serve.mjs <dir> <port>");
    process.exit(2);
  }
  await serve(dir, Number(port));
  console.log(`serving ${resolve(dir)} at http://127.0.0.1:${port}/`);
}
