/**
 * Zero-dependency Node.js 22+ static host for OutageBench.
 *
 * Sends Access-Control-Allow-Origin: * on all public Open Agentic Web artifacts
 * (agent-manifest.json, *.network.json, links.json, agent-mcp.json, .well-known/*,
 * bridge/*, runtime/*) so cross-origin browsers, partner sites, and Stage 1
 * conformance checks can load them cleanly.
 */

import http from "node:http";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT_DIR = path.dirname(fileURLToPath(import.meta.url));

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".hocon": "text/plain; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".woff2": "font/woff2",
};

/**
 * Resolve a request URL path safely inside ROOT_DIR without allowing path traversal.
 *
 * @param {string} urlPath
 * @returns {string | null}
 */
function resolveSafePath(urlPath) {
  let decoded;
  try {
    decoded = decodeURIComponent(urlPath.split("?")[0]);
  } catch {
    return null;
  }
  if (decoded === "/" || decoded === "") {
    decoded = "/index.html";
  }
  if (decoded.includes("\\") || decoded.split("/").includes("..")) {
    return null;
  }
  const normalized = path.posix.normalize(decoded).replace(/^\/+/, "");
  const fullPath = path.resolve(ROOT_DIR, normalized);
  if (fullPath !== ROOT_DIR && !fullPath.startsWith(ROOT_DIR + path.sep)) {
    return null;
  }
  return fullPath;
}

/**
 * Build standard Open Agentic Web CORS and security response headers.
 *
 * @param {string} ext
 * @param {string} relPath
 * @returns {Record<string, string>}
 */
function buildHeaders(ext, relPath) {
  const headers = {
    "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Accept, Origin",
    "Vary": "Origin",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "Cache-Control": "no-cache",
  };
  // Allow cross-origin framing ONLY for the action bridge; protect the main app page.
  if (relPath.startsWith("bridge/")) {
    headers["Content-Security-Policy"] = "frame-ancestors *";
  } else if (ext === ".html") {
    headers["X-Frame-Options"] = "SAMEORIGIN";
  }
  return headers;
}

/**
 * Create the Node HTTP server instance.
 *
 * @returns {http.Server}
 */
export function createOutageBenchServer() {
  return http.createServer(async (req, res) => {
    const method = (req.method || "GET").toUpperCase();
    if (method === "OPTIONS") {
      res.writeHead(204, {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type, Accept, Origin",
        "Access-Control-Max-Age": "86400",
      });
      res.end();
      return;
    }
    if (method !== "GET" && method !== "HEAD") {
      res.writeHead(405, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Method Not Allowed");
      return;
    }

    let filePath = resolveSafePath(req.url || "/");
    if (!filePath) {
      res.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Bad Request");
      return;
    }

    try {
      const info = await stat(filePath);
      if (info.isDirectory()) {
        filePath = path.join(filePath, "index.html");
      }
      const data = await readFile(filePath);
      const ext = path.extname(filePath).toLowerCase();
      const relPath = path.relative(ROOT_DIR, filePath).replace(/\\/g, "/");
      const headers = buildHeaders(ext, relPath);
      headers["Content-Length"] = String(data.length);
      res.writeHead(200, headers);
      if (method === "HEAD") {
        res.end();
      } else {
        res.end(data);
      }
    } catch {
      res.writeHead(404, {
        "Content-Type": "text/plain; charset=utf-8",
        "Access-Control-Allow-Origin": "*",
      });
      res.end("Not Found");
    }
  });
}

/**
 * Start the HTTP server on the requested host and port.
 *
 * @param {{ host?: string, port?: number }} [options]
 * @returns {Promise<{ server: http.Server, url: string, port: number }>}
 */
export function startServer({ host = "127.0.0.1", port = 8080 } = {}) {
  return new Promise((resolve, reject) => {
    const server = createOutageBenchServer();
    server.once("error", reject);
    server.listen(port, host, () => {
      const addr = server.address();
      const actualPort = typeof addr === "object" && addr ? addr.port : port;
      const hostLabel = host.includes(":") ? `[${host}]` : host;
      resolve({ server, port: actualPort, url: `http://${hostLabel}:${actualPort}` });
    });
  });
}

function parseCliArgs(argv) {
  let host = process.env.HOST || "127.0.0.1";
  let port = Number(process.env.PORT || 8080);
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === "--host" && argv[i + 1]) {
      host = argv[i + 1];
      i += 1;
    } else if (argv[i] === "--port" && argv[i + 1]) {
      port = Number(argv[i + 1]);
      i += 1;
    }
  }
  return { host, port };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const { host, port } = parseCliArgs(process.argv.slice(2));
  const { url } = await startServer({ host, port });
  console.log(`OutageBench Open Agentic Website running at ${url}/`);
  console.log(`  Manifest:   ${url}/agent-manifest.json`);
  console.log(`  Network:    ${url}/outage_bench.network.json`);
  console.log(`  A2A Card:   ${url}/.well-known/agent-card.json`);
  console.log(`  Bridge:     ${url}/bridge/action-bridge.html`);
}
