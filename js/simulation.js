/**
 * Interactive Protocol Observatory & Guided Zero-Key Simulation Deck.
 *
 * Lets judges and visitors inspect live Open Agentic Web protocol artifacts
 * (agent-manifest.json, outage_bench.network.json, .well-known/agent-card.json,
 * bridge/bridge-actions.js) and step through a transparent, clearly labeled local
 * simulation of the 4-agent workflow without requiring an LLM API key.
 */

import { App } from "./app.js";
import { renderTopologySvg } from "./telemetry-viz.js";

const ARTIFACT_PATHS = {
  manifest: { label: "./agent-manifest.json", url: new URL("../agent-manifest.json", import.meta.url).href },
  network: { label: "./outage_bench.network.json", url: new URL("../outage_bench.network.json", import.meta.url).href },
  a2a: { label: "./.well-known/agent-card.json", url: new URL("../.well-known/agent-card.json", import.meta.url).href },
  bridge: { label: "./bridge/bridge-actions.js", url: new URL("../bridge/bridge-actions.js", import.meta.url).href },
};

class ProtocolObservatory {
  static running = false;

  static mount() {
    if (typeof document === "undefined") {
      return;
    }
    const topoMount = document.querySelector("#topology-svg-mount");
    const simLog = document.querySelector("#sim-log");
    const simBtn = document.querySelector("#btn-guided-sim");
    const tabButtons = document.querySelectorAll("[data-artifact-tab]");
    const codeBox = document.querySelector("#artifact-viewer-code");
    const copyNetBtn = document.querySelector("#btn-copy-network-url");

    if (topoMount) {
      topoMount.innerHTML = renderTopologySvg("sla_concierge", "4-Agent Neuro SAN Graph · Ready");
    }

    async function loadArtifact(key) {
      const entry = ARTIFACT_PATHS[key];
      if (!codeBox || !entry) return;
      for (const btn of tabButtons) {
        btn.classList.toggle("active", btn.dataset.artifactTab === key);
      }
      codeBox.textContent = `Loading ${entry.label}…`;
      try {
        const res = await fetch(entry.url);
        const text = await res.text();
        codeBox.textContent = text;
      } catch (err) {
        codeBox.textContent = `Could not load ${entry.label}: ${err.message}`;
      }
    }

    for (const btn of tabButtons) {
      btn.addEventListener("click", () => loadArtifact(btn.dataset.artifactTab));
    }
    if (tabButtons.length) {
      loadArtifact("manifest");
    }

    copyNetBtn?.addEventListener("click", async () => {
      const netUrl = new URL("../outage_bench", import.meta.url).href;
      try {
        await navigator.clipboard.writeText(netUrl);
        copyNetBtn.textContent = "Copied Network URL";
        setTimeout(() => {
          copyNetBtn.textContent = "Copy Peer Network URL";
        }, 1600);
      } catch {
        copyNetBtn.textContent = netUrl;
      }
    });

    simBtn?.addEventListener("click", async () => {
      if (ProtocolObservatory.running) return;
      ProtocolObservatory.running = true;
      simBtn.disabled = true;
      simBtn.textContent = "Playing Walkthrough…";
      if (simLog) simLog.innerHTML = "";

      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      const appendStep = (badge, actor, text, kind = "info") => {
        if (!simLog) return;
        const safeKind = ["info", "ok", "warn"].includes(kind) ? kind : "info";
        const li = document.createElement("li");
        li.className = `sim-step sim-${safeKind}`;
        const badgeEl = document.createElement("span");
        badgeEl.className = "sim-badge mono";
        badgeEl.textContent = String(badge ?? "");
        const actorEl = document.createElement("strong");
        actorEl.textContent = String(actor ?? "");
        const textEl = document.createElement("span");
        textEl.textContent = String(text ?? "");
        li.append(badgeEl, actorEl, textEl);
        simLog.append(li);
        simLog.scrollTop = simLog.scrollHeight;
      };

      try {
        // Step 1: Front agent receives request
        if (topoMount) topoMount.innerHTML = renderTopologySvg("sla_concierge", "Step 1/5 · Front agent routing request");
        appendStep("INTENT", "sla_concierge", "Visitor asked: Audit AWS us-east-1 November outage, verify public pricing benchmark, and prepare a sealed SLA claim dossier.");
        await wait(450);

        // Step 2: Specialist reads state & merges overlapping windows
        const state = App.page.getState();
        const audit = state.activeWorkbench.audit;
        if (topoMount) topoMount.innerHTML = renderTopologySvg("uptime_auditor", "Step 2/5 · Deterministic overlap merge & SLA tier math");
        appendStep(
          "READ TOOL",
          "uptime_auditor → website_get_workbench_state",
          `Merged ${audit.eventCounts.qualifying} qualifying windows (-${audit.overlapDeductedMinutes}m overlap, -${audit.excludedMaintenanceMinutes}m maintenance) → ${audit.effectiveDowntimeMinutes}m effective downtime (${audit.uptimePct.toFixed(4)}% uptime → ${audit.creditPct}% credit tier).`,
          "ok"
        );
        await wait(550);

        // Step 3: Privacy egress firewall + Cross-origin Consent Card preview
        const safePeerQuery = `What are the current public compute hourly rates for ${audit.providerName}?`;
        const leakyAttempt = `Check rates for ${state.privateVaultSummary.accountMask} spending $${state.privateVaultSummary.monthlySpendUsd}`;
        const blockedCheck = App.page.checkPeerEgress(leakyAttempt);
        const safeCheck = App.page.checkPeerEgress(safePeerQuery);
        if (topoMount) topoMount.innerHTML = renderTopologySvg("pricing_beacon", "Step 3/5 · sly_data boundary & Consent Card gate");
        appendStep(
          "SLY_DATA GUARD",
          "Privacy Firewall",
          `Blocked private fields [${blockedCheck.blockedPatterns.join(", ")}] from leaving browser. Approved scrubbed peer query (${safeCheck.safe ? "0 PII leaks" : "blocked"}): "${safePeerQuery}"`,
          "warn"
        );
        await wait(550);

        appendStep(
          "PEER CONSENT",
          "pricing-beacon-hub.github.io/pricing_beacon",
          "Live BYOK runtime shows visitor Consent Card before fetching peer manifest; visitor's LLM key stays strictly on the visitor's router.",
          "info"
        );
        await wait(500);

        // Step 4: Irreversible seal preview
        if (topoMount) topoMount.innerHTML = renderTopologySvg("claim_sealer", "Step 4/5 · Irreversible confirmation gate + SHA-256 seal");
        const preflight = App.page.checkClaimDossier({
          claimantName: "Alex Rivera (Demo Walkthrough)",
          claimantEmail: "sre-demo@example.invalid",
          expectedVersion: state.version,
        });
        appendStep(
          "CONFIRM GATE",
          "claim_sealer → website_seal_claim_dossier (irreversible)",
          preflight.ok
            ? `Preflight passed on state v${preflight.version}. In live chat, browser opens native <dialog> requiring explicit approval before sealing $${Number(audit.estimatedCreditUsd || 0).toFixed(2)} credit dossier.`
            : `Preflight blocked safely: ${preflight.reason}`,
          "ok"
        );
        await wait(500);

        // Step 5: Seal locally for walkthrough visibility
        if (preflight.ok) {
          const sealed = await App.page.sealClaimDossier({
            claimantName: "Alex Rivera (Demo Walkthrough)",
            claimantEmail: "sre-demo@example.invalid",
            expectedVersion: state.version,
          });
          if (sealed.ok) {
            appendStep(
              "SHA-256 SEALED",
              sealed.claimId,
              `Digest ${sealed.sha256.slice(0, 20)}… anchored in local receipt chain. Try "Simulate 1-Byte Tamper" on the left to verify tamper detection.`,
              "ok"
            );
          }
        }
        if (topoMount) topoMount.innerHTML = renderTopologySvg("sla_concierge", "Walkthrough complete · Live BYOK assistant ready below");
      } finally {
        ProtocolObservatory.running = false;
        simBtn.disabled = false;
        simBtn.textContent = "Replay Guided Walkthrough";
      }
    });
  }
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => ProtocolObservatory.mount());
  } else {
    ProtocolObservatory.mount();
  }
}
