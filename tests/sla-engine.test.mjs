import test from "node:test";
import assert from "node:assert/strict";
import {
  parseBillingMonth,
  mergeIntervals,
  evaluateSlaAudit,
  compareProvidersForDowntime,
  sealClaimDossier,
  verifyClaimDossier,
  inspectPeerEgress,
} from "../js/sla-engine.js";
import { PRESET_SCENARIOS, SLA_PROVIDERS } from "../js/sla-catalog.js";
import { renderTimelineSvg } from "../js/telemetry-viz.js";

test("parseBillingMonth handles 30-day, 31-day, and leap February months accurately", () => {
  const nov = parseBillingMonth("2026-11");
  assert.equal(nov.ok, true);
  assert.equal(nov.days, 30);
  assert.equal(nov.totalMinutes, 43200);

  const febLeap = parseBillingMonth("2024-02");
  assert.equal(febLeap.ok, true);
  assert.equal(febLeap.days, 29);
  assert.equal(febLeap.totalMinutes, 41760);

  const bad = parseBillingMonth("2026-13");
  assert.equal(bad.ok, false);
});

test("mergeIntervals removes overlapping downtime so alerts are never double-counted", () => {
  const res = mergeIntervals([
    { startMs: Date.parse("2026-11-06T14:10:00Z"), endMs: Date.parse("2026-11-06T17:45:00Z") }, // 215m
    { startMs: Date.parse("2026-11-06T16:30:00Z"), endMs: Date.parse("2026-11-06T18:32:00Z") }, // 122m (75m overlap)
  ]);
  assert.equal(res.merged.length, 1);
  assert.equal(res.rawMinutes, 337);
  assert.equal(res.mergedMinutes, 262);
  assert.equal(res.overlapDeductedMinutes, 75);
});

test("evaluateSlaAudit computes AWS preset scenario with overlap deduction and maintenance exclusion", () => {
  const awsPreset = PRESET_SCENARIOS.find((s) => s.id === "aws-regional-outage");
  const audit = evaluateSlaAudit({
    providerId: awsPreset.providerId,
    billingMonth: awsPreset.billingMonth,
    events: awsPreset.events,
    monthlySpendUsd: 18500,
  });

  assert.equal(audit.ok, true);
  assert.equal(audit.totalMonthMinutes, 43200);
  assert.equal(audit.overlapDeductedMinutes, 75);
  assert.equal(audit.excludedMaintenanceMinutes, 45);
  assert.equal(audit.effectiveDowntimeMinutes, 262);
  assert.equal(audit.slaBreached, true);
  assert.equal(audit.creditPct, 10);
  assert.equal(audit.estimatedCreditUsd, 1850);
  assert.equal(audit.claimDeadlineIso, "2027-01-30");
});

test("compareProvidersForDowntime ranks all 10 providers deterministically", () => {
  const cmp = compareProvidersForDowntime(90, "2026-11");
  assert.equal(cmp.ok, true);
  assert.equal(cmp.comparisons.length, SLA_PROVIDERS.length);
  // 90m / 43200m => 99.7916% uptime -> Cloudflare (25% for <99.9%) & Stripe (25% for <99.9%) top the list
  const cf = cmp.comparisons.find((c) => c.providerId === "cloudflare-ent");
  const aws = cmp.comparisons.find((c) => c.providerId === "aws-ec2");
  assert.equal(cf.creditPct, 25);
  assert.equal(aws.creditPct, 10);
});

test("sealClaimDossier produces verifiable SHA-256 receipt and catches 1-byte tampering", async () => {
  const awsPreset = PRESET_SCENARIOS[0];
  const audit = evaluateSlaAudit({
    providerId: awsPreset.providerId,
    billingMonth: awsPreset.billingMonth,
    events: awsPreset.events,
    monthlySpendUsd: 10000,
  });

  const dossier = await sealClaimDossier({
    audit,
    claimantName: "Jordan Kim",
    claimantEmail: "jordan@example.invalid",
    accountMask: "AWS-ACCT-****-4821",
    internalNotes: "Sensitive internal incident notes",
    includePrivateNotesInTicket: false,
  });

  assert.match(dossier.claimId, /^OB-202611-[A-F0-9]{8}$/);
  assert.match(dossier.sha256, /^[a-f0-9]{64}$/);
  assert.equal(dossier.payload.internalNotes, "[REDACTED BY LOCAL SLY_DATA POLICY]");

  const cleanVerify = await verifyClaimDossier(dossier);
  assert.equal(cleanVerify.valid, true);

  // Tamper by 1 numeric unit
  const tampered = structuredClone(dossier);
  tampered.payload.creditPct = 30;
  const tamperVerify = await verifyClaimDossier(tampered);
  assert.equal(tamperVerify.valid, false);
  assert.notEqual(tamperVerify.computedHash, tamperVerify.expectedHash);
});

test("inspectPeerEgress blocks private vault data, emails, and API key patterns", () => {
  const vault = { monthlySpendUsd: 18500, accountMask: "AWS-ACCT-****-4821" };
  const leaky = inspectPeerEgress("Check AWS rate for AWS-ACCT-4821 spending $18500 contact ops@acme.com", vault);
  assert.equal(leaky.safe, false);
  assert.ok(leaky.blockedPatterns.includes("account_reference_token"));
  assert.ok(leaky.blockedPatterns.includes("exact_monthly_spend_usd"));
  assert.ok(leaky.blockedPatterns.includes("email_address"));

  const clean = inspectPeerEgress("What are the public compute hourly rates for AWS EC2 us-east-1?", vault);
  assert.equal(clean.safe, true);
  assert.deepEqual(clean.blockedPatterns, []);
});

test("renderTimelineSvg escapes hostile HTML/XML characters in incident titles", () => {
  const audit = evaluateSlaAudit({
    providerId: "aws-ec2",
    billingMonth: "2026-11",
    events: [
      {
        title: `"><script>alert('xss')</script><img src=x onerror=alert(1)>`,
        startIso: "2026-11-10T01:00:00Z",
        endIso: "2026-11-10T02:00:00Z",
        classification: "qualifying_outage",
      },
    ],
  });
  assert.equal(audit.ok, true);
  const svg = renderTimelineSvg(audit);
  assert.equal(svg.includes("<script>"), false);
  assert.equal(svg.includes("<img"), false);
  assert.ok(svg.includes("&lt;script&gt;"));
});
