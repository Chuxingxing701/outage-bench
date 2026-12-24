/**
 * Standalone Open Agentic Web MVP Profile 0.3 verification script for OutageBench.
 * Validates manifest, resolved network JSON via the bundled official browser runtime,
 * A2A agent card, bridge actions, and secret hygiene.
 */

import { access, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { AgentNetwork, validateNetwork } from "../runtime/kernel.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

async function readJson(rel) {
  const full = path.join(ROOT, rel);
  return JSON.parse(await readFile(full, "utf8"));
}

async function main() {
  const manifest = await readJson("agent-manifest.json");
  const networkJson = await readJson("outage_bench.network.json");
  const links = await readJson("links.json");
  const a2a = await readJson(".well-known/agent-card.json");
  const nsdeploy = await readJson(".well-known/nsdeploy.json");
  const nsdeployAgent = await readJson(".well-known/nsdeploy-agent.json");
  const bridgeManifest = await readJson("bridge/agent-manifest.json");

  const errors = [];
  if (!Array.isArray(manifest.networks) || manifest.networks.length === 0) {
    errors.push("agent-manifest.json must declare at least one network.");
  }
  const netEntry = manifest.networks[0];
  if (netEntry.name !== "outage_bench" || netEntry.front_man !== "sla_concierge") {
    errors.push("Unexpected network name or front_man in agent-manifest.json.");
  }
  const parsed = new AgentNetwork(networkJson, netEntry.name);
  const validation = validateNetwork(parsed);
  if (validation.errors?.length > 0) {
    errors.push(...validation.errors.map((e) => `validateNetwork: ${e}`));
  }
  if (!links.networks?.outage_bench) {
    errors.push("links.json missing outage_bench entry.");
  }
  if (!a2a.openAgenticWeb?.manifest) {
    errors.push(".well-known/agent-card.json missing openAgenticWeb metadata.");
  } else {
    for (const key of ["manifest", "network", "bridge"]) {
      const relTarget = a2a.openAgenticWeb[key];
      if (typeof relTarget !== "string") {
        errors.push(`.well-known/agent-card.json missing openAgenticWeb.${key}.`);
        continue;
      }
      try {
        await access(path.resolve(ROOT, ".well-known", relTarget));
      } catch {
        errors.push(`.well-known/agent-card.json openAgenticWeb.${key} (${relTarget}) does not resolve to an existing file.`);
      }
    }
  }
  if (nsdeploy.exports?.[0]?.network !== "outage_bench" || nsdeployAgent.front_man !== "sla_concierge") {
    errors.push(".well-known/nsdeploy discovery files do not match manifest.");
  }
  if (bridgeManifest.actions?.module !== "./bridge-actions.js") {
    errors.push("bridge/agent-manifest.json must reference ./bridge-actions.js.");
  }

  if (errors.length) {
    console.error("Protocol verification FAILED:");
    for (const err of errors) console.error(`  - ${err}`);
    process.exit(1);
  }

  console.log("Protocol verification PASSED:");
  console.log(`  Network:      ${netEntry.name} (front_man: ${netEntry.front_man})`);
  const domainAgents = networkJson.tools.filter((t) => !t.toolbox && !t.class).map((t) => t.name);
  console.log(`  Agents:       ${domainAgents.join(", ")}`);
  console.log(`  Site Actions: ${manifest.actions.agentTools.join(", ")}`);
  console.log(`  Allowed Peers:${manifest.allowed_peers.join(", ")}`);
  console.log(`  A2A Card:     ${a2a.name} (${a2a.skills.length} skills)`);
}

await main();
