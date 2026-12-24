import test from "node:test";
import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { AgentNetwork, validateNetwork } from "../runtime/kernel.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

async function readJson(rel) {
  return JSON.parse(await readFile(path.join(ROOT, rel), "utf8"));
}

test("agent-manifest.json satisfies Open Agentic Web MVP Profile 0.3 schema", async () => {
  const manifest = await readJson("agent-manifest.json");
  assert.equal(manifest.brand, "OutageBench SLA Assistant");
  assert.ok(Array.isArray(manifest.networks) && manifest.networks.length === 1);
  const net = manifest.networks[0];
  assert.equal(net.name, "outage_bench");
  assert.equal(net.front_man, "sla_concierge");
  assert.equal(net.hocon, "./outage_bench.network.json");

  assert.match(manifest.llm_router.base_url, /^https:\/\//);
  assert.equal(manifest.llm_router.mock, false);
  assert.equal(manifest.peer_policy.mode, "closed");
  assert.ok(manifest.allowed_peers.includes("https://pricing-beacon-hub.github.io"));
  assert.equal(manifest.actions.module, "./site-actions.js");
  assert.equal(manifest.actions.bridge, "./bridge/action-bridge.html");
  assert.deepEqual(manifest.actions.agentTools, [
    "get_workbench_state",
    "calculate_sla_credit",
    "compare_provider_slas",
    "load_preset_scenario",
    "add_incident_event",
    "seal_claim_dossier",
  ]);
});

test("outage_bench.network.json passes bundled Neuro SAN runtime validation with strict sly_data rules", async () => {
  const networkJson = await readJson("outage_bench.network.json");
  const parsed = new AgentNetwork(networkJson, "outage_bench");
  const validation = validateNetwork(parsed);
  assert.deepEqual(validation.errors, []);
  assert.deepEqual(validation.warnings, []);
  assert.deepEqual(validation.externals, ["https://pricing-beacon-hub.github.io/pricing_beacon"]);

  // Verify all 4 domain agents exist and deny sly_data by default
  for (const agentName of ["sla_concierge", "uptime_auditor", "incident_scribe", "claim_sealer"]) {
    const def = networkJson.tools.find((t) => t.name === agentName);
    assert.ok(def, `Missing agent ${agentName}`);
    assert.ok(def.function?.description?.length > 10);
    assert.ok(def.instructions?.length > 50);
    assert.equal(def.allow?.to_downstream?.sly_data, false);
  }

  // Ensure no unresolved HOCON substitutions or TODO markers remain
  const rawText = JSON.stringify(networkJson);
  assert.equal(/\$\{[^}]+\}/.test(rawText), false);
  assert.equal(/\bTODO\b/.test(rawText), false);
});

test("discovery artifacts (.well-known, agent-mcp.json, links.json, bridge) are consistent and secret-free", async () => {
  const nsdeploy = await readJson(".well-known/nsdeploy.json");
  const nsdeployAgent = await readJson(".well-known/nsdeploy-agent.json");
  const a2a = await readJson(".well-known/agent-card.json");
  const mcp = await readJson("agent-mcp.json");
  const links = await readJson("links.json");
  const bridgeManifest = await readJson("bridge/agent-manifest.json");

  assert.equal(nsdeploy.exports[0].network, "outage_bench");
  assert.equal(nsdeploy.exports[0].front_man, "sla_concierge");
  assert.equal(nsdeployAgent.front_man, "sla_concierge");
  assert.equal(a2a.openAgenticWeb.frontAgent, "sla_concierge");
  for (const key of ["manifest", "network", "bridge"]) {
    const resolved = path.resolve(ROOT, ".well-known", a2a.openAgenticWeb[key]);
    await access(resolved);
  }
  await access(path.join(ROOT, ".nojekyll"));
  assert.equal(mcp.network, "outage_bench");
  assert.equal(links.version, 1);
  assert.equal(bridgeManifest.actions.module, "./bridge-actions.js");

  // Secret hygiene check across all public artifacts
  const secretRe = /\b(sk-[A-Za-z0-9]{20,}|otk_[A-Za-z0-9]{16,}|AKIA[0-9A-Z]{16}|AIza[0-9A-Za-z_-]{20,})\b/;
  for (const rel of [
    "agent-manifest.json",
    "outage_bench.network.json",
    "links.json",
    "agent-mcp.json",
    ".well-known/agent-card.json",
    "site-actions.js",
    "bridge/bridge-actions.js",
    "site.js",
  ]) {
    const content = await readFile(path.join(ROOT, rel), "utf8");
    assert.equal(secretRe.test(content), false, `Potential secret pattern found in ${rel}`);
  }
});
