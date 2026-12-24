import test from "node:test";
import assert from "node:assert/strict";
import { App } from "../js/app.js";
import { registerActions as registerSiteActions } from "../site-actions.js";
import { registerActions as registerBridgeActions } from "../bridge/bridge-actions.js";
import { AssistantMount } from "../site.js";

function createRegistry() {
  const map = new Map();
  return {
    register(def) {
      map.set(def.name, def);
    },
    get(name) {
      return map.get(name);
    },
    names() {
      return [...map.keys()];
    },
  };
}

test("site-actions.js registers all 6 actions with exact effects and executes end-to-end flow", async () => {
  const reg = createRegistry();
  registerSiteActions(reg);

  assert.deepEqual(reg.names(), [
    "get_workbench_state",
    "calculate_sla_credit",
    "compare_provider_slas",
    "load_preset_scenario",
    "add_incident_event",
    "seal_claim_dossier",
  ]);

  assert.equal(reg.get("get_workbench_state").effect, "read");
  assert.equal(reg.get("calculate_sla_credit").effect, "read");
  assert.equal(reg.get("compare_provider_slas").effect, "read");
  assert.equal(reg.get("load_preset_scenario").effect, "write");
  assert.equal(reg.get("add_incident_event").effect, "write");
  assert.equal(reg.get("seal_claim_dossier").effect, "irreversible");

  // 1. Load Cloudflare scenario via write action
  const loaded = reg.get("load_preset_scenario").execute({ scenarioId: "cloudflare-edge-drop" });
  assert.equal(loaded.ok, true);
  assert.equal(loaded.audit.providerId, "cloudflare-ent");
  assert.equal(loaded.audit.effectiveDowntimeMinutes, 58);
  assert.equal(loaded.audit.creditPct, 25);

  // 2. Add a qualifying outage event via write action
  const added = reg.get("add_incident_event").execute({
    title: "Secondary DNS Edge Drop",
    startIso: "2026-11-20T12:00:00Z",
    endIso: "2026-11-20T12:35:00Z",
    classification: "qualifying_outage",
    evidenceRef: "https://www.cloudflarestatus.com/incidents/test-2",
  });
  assert.equal(added.ok, true);
  assert.equal(added.audit.effectiveDowntimeMinutes, 93);

  // 3. Stale expectedVersion MUST be refused without sealing
  const staleCheck = await reg.get("seal_claim_dossier").execute({
    claimantName: "Jordan Kim",
    claimantEmail: "jordan@example.invalid",
    expectedVersion: added.version - 1,
  });
  assert.equal(staleCheck.ok, false);
  assert.match(staleCheck.reason, /changed since it was last read/i);

  // 4. Confirmation dialog details reflect real state and refuse invalid emails before opening dialog
  const badDialog = AssistantMount.dialogContent({
    action: "seal_claim_dossier",
    origin: "https://outagebench.example",
    effect: "irreversible",
    arguments: {
      claimantName: "Jordan Kim",
      claimantEmail: "not-an-email",
      expectedVersion: added.version,
    },
  });
  assert.ok(badDialog.refusal);

  const goodDialog = AssistantMount.dialogContent({
    action: "seal_claim_dossier",
    origin: "https://outagebench.example",
    effect: "irreversible",
    arguments: {
      claimantName: "Jordan Kim",
      claimantEmail: "jordan@example.invalid",
      expectedVersion: added.version,
    },
  });
  assert.equal(goodDialog.refusal, undefined);
  assert.equal(goodDialog.details.Provider, "Cloudflare Enterprise");
  assert.match(goodDialog.details["Applicable Credit"], /25%/);

  // 5. Execute irreversible seal with fresh version and verify SHA-256 chain
  const sealed = await reg.get("seal_claim_dossier").execute({
    claimantName: "Jordan Kim",
    claimantEmail: "jordan@example.invalid",
    expectedVersion: added.version,
    expectedCreditUsd: added.audit.estimatedCreditUsd,
  });
  assert.equal(sealed.ok, true);
  assert.match(sealed.sha256, /^[a-f0-9]{64}$/);

  const verified = await App.page.verifyLatestDossier();
  assert.equal(verified.ok, true);
  assert.equal(verified.valid, true);
});

test("bridge-actions.js shares only public read-only SLA actions with callerOrigins=['*'] and leaks zero private vault data", () => {
  const reg = createRegistry();
  registerBridgeActions(reg);

  assert.deepEqual(reg.names(), [
    "get_workbench_state",
    "calculate_sla_credit",
    "compare_provider_slas",
  ]);

  for (const name of reg.names()) {
    const def = reg.get(name);
    assert.equal(def.effect, "read");
    assert.equal(def.availability, "bridge");
    assert.deepEqual(def.callerOrigins, ["*"]);
  }

  // Ensure private spend/accountMask never appear in bridge state snapshot
  App.page.setPrivateVault({
    monthlySpendUsd: 98765,
    accountMask: "SECRET-ACCT-9999",
    internalNotes: "SUPER-SECRET-INTERNAL-NOTE",
  });
  const bridgeState = reg.get("get_workbench_state").execute();
  const raw = JSON.stringify(bridgeState);
  assert.equal(raw.includes("98765"), false);
  assert.equal(raw.includes("SECRET-ACCT-9999"), false);
  assert.equal(raw.includes("SUPER-SECRET-INTERNAL-NOTE"), false);
  assert.equal(bridgeState.supportedProviders.length, 10);

  // Stateless bridge calculation works for external peer agents
  const calc = reg.get("calculate_sla_credit").execute({
    providerId: "stripe-api",
    billingMonth: "2026-11",
    events: [
      {
        title: "Payments API 500s",
        startIso: "2026-11-10T08:00:00Z",
        endIso: "2026-11-10T09:00:00Z",
      },
    ],
  });
  assert.equal(calc.ok, true);
  assert.equal(calc.effectiveDowntimeMinutes, 60);
  assert.equal(calc.creditPct, 25);
});
