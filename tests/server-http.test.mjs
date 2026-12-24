import test from "node:test";
import assert from "node:assert/strict";
import { startServer } from "../server.mjs";

test("HTTP server serves all Open Agentic Web endpoints with CORS and security headers", async () => {
  const { server, url } = await startServer({ host: "127.0.0.1", port: 0 });
  try {
    const endpoints = [
      { path: "/", expectType: "text/html" },
      { path: "/agent-manifest.json", expectType: "application/json" },
      { path: "/outage_bench.network.json", expectType: "application/json" },
      { path: "/links.json", expectType: "application/json" },
      { path: "/agent-mcp.json", expectType: "application/json" },
      { path: "/.well-known/nsdeploy.json", expectType: "application/json" },
      { path: "/.well-known/nsdeploy-agent.json", expectType: "application/json" },
      { path: "/.well-known/agent-card.json", expectType: "application/json" },
      { path: "/bridge/action-bridge.html", expectType: "text/html" },
      { path: "/bridge/agent-manifest.json", expectType: "application/json" },
      { path: "/bridge/bridge-actions.js", expectType: "application/javascript" },
      { path: "/runtime/index.js", expectType: "application/javascript" },
    ];

    for (const ep of endpoints) {
      const res = await fetch(`${url}${ep.path}`, {
        headers: { Origin: "https://caller.example" },
      });
      assert.equal(res.status, 200, `${ep.path} returned ${res.status}`);
      assert.equal(res.headers.get("access-control-allow-origin"), "*", `${ep.path} missing CORS *`);
      assert.ok(
        (res.headers.get("content-type") || "").includes(ep.expectType),
        `${ep.path} unexpected Content-Type: ${res.headers.get("content-type")}`
      );
    }

    // Bridge allows cross-origin framing; main page restricts framing
    const bridgeRes = await fetch(`${url}/bridge/action-bridge.html`);
    assert.equal(bridgeRes.headers.get("content-security-policy"), "frame-ancestors *");

    const homeRes = await fetch(`${url}/`);
    assert.equal(homeRes.headers.get("x-frame-options"), "SAMEORIGIN");

    // CORS preflight OPTIONS works cleanly
    const optRes = await fetch(`${url}/agent-manifest.json`, { method: "OPTIONS" });
    assert.equal(optRes.status, 204);
    assert.equal(optRes.headers.get("access-control-allow-origin"), "*");

    // Path traversal is rejected safely
    const badRes = await fetch(`${url}/..%2F..%2Fpackage.json`);
    assert.ok(badRes.status === 400 || badRes.status === 404);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
