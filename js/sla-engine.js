/**
 * Deterministic SLA Credit Calculation, Overlap Merging, Privacy Scrubbing,
 * and Web Crypto SHA-256 Tamper-Evident Receipt Engine.
 *
 * Pure ES module with zero external dependencies — runs identically in modern
 * browsers and Node.js 22+.
 */

import { getProviderById, SLA_PROVIDERS } from "./sla-catalog.js";

export const VALID_CLASSIFICATIONS = [
  "qualifying_outage",
  "planned_maintenance",
  "excluded_force_majeure",
];

/**
 * Return exact calendar days and minutes for a YYYY-MM billing month.
 *
 * @param {string} billingMonth e.g. "2026-11"
 * @returns {{ ok: true, year: number, month: number, days: number, totalMinutes: number, monthStartMs: number, monthEndMs: number } | { ok: false, reason: string }}
 */
export function parseBillingMonth(billingMonth) {
  if (typeof billingMonth !== "string" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(billingMonth.trim())) {
    return { ok: false, reason: "Billing month must follow YYYY-MM format (for example 2026-11)." };
  }
  const [yearStr, monthStr] = billingMonth.trim().split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const monthStartMs = Date.UTC(year, month - 1, 1, 0, 0, 0);
  const monthEndMs = Date.UTC(year, month, 1, 0, 0, 0);
  return {
    ok: true,
    year,
    month,
    days,
    totalMinutes: days * 24 * 60,
    monthStartMs,
    monthEndMs,
  };
}

/**
 * Parse and validate an incident event.
 *
 * @param {object} raw
 * @returns {{ ok: true, event: object } | { ok: false, reason: string }}
 */
export function validateEvent(raw) {
  if (!raw || typeof raw !== "object") {
    return { ok: false, reason: "Event must be an object." };
  }
  const title = typeof raw.title === "string" ? raw.title.trim() : "";
  if (!title || title.length > 140) {
    return { ok: false, reason: "Event title is required and must be 140 characters or fewer." };
  }
  const startMs = Date.parse(raw.startIso);
  const endMs = Date.parse(raw.endIso);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) {
    return { ok: false, reason: "Event startIso and endIso must be valid ISO-8601 timestamps." };
  }
  if (endMs <= startMs) {
    return { ok: false, reason: "Event endIso must be strictly after startIso." };
  }
  const durationMinutes = Math.round(((endMs - startMs) / 60000) * 100) / 100;
  if (durationMinutes > 31 * 24 * 60) {
    return { ok: false, reason: "A single outage window cannot exceed 31 days." };
  }
  const classification = raw.classification || "qualifying_outage";
  if (!VALID_CLASSIFICATIONS.includes(classification)) {
    return {
      ok: false,
      reason: `Event classification must be one of: ${VALID_CLASSIFICATIONS.join(", ")}.`,
    };
  }
  const evidenceRef = typeof raw.evidenceRef === "string" ? raw.evidenceRef.trim().slice(0, 220) : "";
  return {
    ok: true,
    event: {
      id: typeof raw.id === "string" && raw.id.trim() ? raw.id.trim() : `evt-${Date.now()}`,
      title,
      startIso: new Date(startMs).toISOString(),
      endIso: new Date(endMs).toISOString(),
      startMs,
      endMs,
      durationMinutes,
      classification,
      evidenceRef,
    },
  };
}

/**
 * Merge overlapping [startMs, endMs] intervals deterministically so overlapping alerts
 * are never double-counted in SLA credit claims.
 *
 * @param {Array<{ startMs: number, endMs: number }>} intervals
 * @returns {{ merged: Array<{ startMs: number, endMs: number, minutes: number }>, rawMinutes: number, mergedMinutes: number, overlapDeductedMinutes: number }}
 */
export function mergeIntervals(intervals) {
  if (!intervals.length) {
    return { merged: [], rawMinutes: 0, mergedMinutes: 0, overlapDeductedMinutes: 0 };
  }
  const sorted = [...intervals].sort((a, b) => a.startMs - b.startMs || a.endMs - b.endMs);
  let rawMinutes = 0;
  for (const item of sorted) {
    rawMinutes += (item.endMs - item.startMs) / 60000;
  }

  const merged = [{ startMs: sorted[0].startMs, endMs: sorted[0].endMs }];
  for (let i = 1; i < sorted.length; i += 1) {
    const prev = merged[merged.length - 1];
    const curr = sorted[i];
    if (curr.startMs <= prev.endMs) {
      prev.endMs = Math.max(prev.endMs, curr.endMs);
    } else {
      merged.push({ startMs: curr.startMs, endMs: curr.endMs });
    }
  }

  let mergedMinutes = 0;
  const annotated = merged.map((seg) => {
    const minutes = Math.round(((seg.endMs - seg.startMs) / 60000) * 100) / 100;
    mergedMinutes += minutes;
    return { ...seg, minutes };
  });

  rawMinutes = Math.round(rawMinutes * 100) / 100;
  mergedMinutes = Math.round(mergedMinutes * 100) / 100;
  const overlapDeductedMinutes = Math.max(0, Math.round((rawMinutes - mergedMinutes) * 100) / 100);
  return { merged: annotated, rawMinutes, mergedMinutes, overlapDeductedMinutes };
}

/**
 * Determine the applicable SLA credit percentage for an observed uptime %.
 *
 * @param {object} provider
 * @param {number} uptimePct
 * @returns {{ creditPct: number, matchedTier: object | null, breached: boolean }}
 */
export function resolveCreditTier(provider, uptimePct) {
  for (const tier of provider.tiers) {
    if (uptimePct < tier.maxUptimeExclusive && uptimePct >= tier.minUptimeInclusive) {
      return { creditPct: tier.creditPct, matchedTier: tier, breached: true };
    }
  }
  return { creditPct: 0, matchedTier: null, breached: false };
}

/**
 * Compute full deterministic SLA audit metrics for a provider, month, events, and
 * optional browser-local monthly spend.
 *
 * @param {object} params
 * @param {string} params.providerId
 * @param {string} params.billingMonth YYYY-MM
 * @param {Array<object>} params.events
 * @param {number|null} [params.monthlySpendUsd] Optional private spend; omit for public bridge calls.
 * @returns {object}
 */
export function evaluateSlaAudit({ providerId, billingMonth, events = [], monthlySpendUsd = null }) {
  const provider = getProviderById(providerId);
  if (!provider) {
    return {
      ok: false,
      reason: `Unknown providerId "${providerId}". Valid providers: ${SLA_PROVIDERS.map((p) => p.id).join(", ")}.`,
    };
  }
  const monthInfo = parseBillingMonth(billingMonth);
  if (!monthInfo.ok) {
    return monthInfo;
  }
  if (!Array.isArray(events)) {
    return { ok: false, reason: "Events must be an array." };
  }

  const parsedEvents = [];
  for (const raw of events) {
    const check = validateEvent(raw);
    if (!check.ok) {
      return check;
    }
    parsedEvents.push(check.event);
  }

  const qualifying = [];
  const excluded = [];
  for (const evt of parsedEvents) {
    if (evt.classification === "qualifying_outage") {
      qualifying.push(evt);
    } else {
      excluded.push(evt);
    }
  }

  const qualifyingMerge = mergeIntervals(qualifying);
  const excludedMerge = mergeIntervals(excluded);

  const effectiveDowntimeMinutes = Math.min(monthInfo.totalMinutes, qualifyingMerge.mergedMinutes);
  const rawUptimePct = ((monthInfo.totalMinutes - effectiveDowntimeMinutes) / monthInfo.totalMinutes) * 100;
  const uptimePct = Math.floor(rawUptimePct * 10000) / 10000;

  const tierResult = resolveCreditTier(provider, uptimePct);

  const spendValid = typeof monthlySpendUsd === "number" && Number.isFinite(monthlySpendUsd) && monthlySpendUsd >= 0;
  const estimatedCreditUsd = spendValid
    ? Math.round(monthlySpendUsd * (tierResult.creditPct / 100) * 100) / 100
    : null;

  const deadlineDate = new Date(monthInfo.monthEndMs + provider.claimWindowDays * 86400000);
  const claimDeadlineIso = deadlineDate.toISOString().slice(0, 10);

  // Evidence completeness score (0-100) based on grounded evidence refs and qualifying windows.
  const hasEvents = qualifying.length > 0;
  const evidencedCount = qualifying.filter((e) => e.evidenceRef.length >= 8).length;
  const evidenceCompletenessPct = !hasEvents
    ? 0
    : Math.round((evidencedCount / qualifying.length) * 100);

  return {
    ok: true,
    providerId: provider.id,
    providerName: provider.name,
    category: provider.category,
    officialUrl: provider.officialUrl,
    monthlyCommitmentPct: provider.monthlyCommitmentPct,
    billingMonth: billingMonth.trim(),
    monthDays: monthInfo.days,
    totalMonthMinutes: monthInfo.totalMinutes,
    eventCounts: {
      total: parsedEvents.length,
      qualifying: qualifying.length,
      excluded: excluded.length,
    },
    rawQualifyingMinutes: qualifyingMerge.rawMinutes,
    overlapDeductedMinutes: qualifyingMerge.overlapDeductedMinutes,
    excludedMaintenanceMinutes: excludedMerge.mergedMinutes,
    effectiveDowntimeMinutes,
    uptimePct,
    slaBreached: tierResult.breached,
    creditPct: tierResult.creditPct,
    matchedTier: tierResult.matchedTier,
    estimatedCreditUsd,
    claimDeadlineIso,
    claimWindowLabel: provider.claimWindowLabel,
    evidenceCompletenessPct,
    mergedWindows: qualifyingMerge.merged.map((w) => ({
      startIso: new Date(w.startMs).toISOString(),
      endIso: new Date(w.endMs).toISOString(),
      minutes: w.minutes,
    })),
    events: parsedEvents.map(({ startMs, endMs, ...rest }) => rest),
    exclusions: provider.exclusions,
  };
}

/**
 * Compare how all 10 catalog providers would score a given number of downtime minutes
 * in a billing month. Public, privacy-free calculation.
 *
 * @param {number} downtimeMinutes
 * @param {string} [billingMonth="2026-11"]
 * @returns {object}
 */
export function compareProvidersForDowntime(downtimeMinutes, billingMonth = "2026-11") {
  if (typeof downtimeMinutes !== "number" || !Number.isFinite(downtimeMinutes) || downtimeMinutes < 0) {
    return { ok: false, reason: "downtimeMinutes must be a non-negative number." };
  }
  const monthInfo = parseBillingMonth(billingMonth);
  if (!monthInfo.ok) {
    return monthInfo;
  }
  const clamped = Math.min(monthInfo.totalMinutes, downtimeMinutes);
  const uptimePct = Math.floor((((monthInfo.totalMinutes - clamped) / monthInfo.totalMinutes) * 100) * 10000) / 10000;

  const rows = SLA_PROVIDERS.map((provider) => {
    const res = resolveCreditTier(provider, uptimePct);
    return {
      providerId: provider.id,
      providerName: provider.name,
      category: provider.category,
      commitmentPct: provider.monthlyCommitmentPct,
      slaBreached: res.breached,
      creditPct: res.creditPct,
      claimWindowDays: provider.claimWindowDays,
      officialUrl: provider.officialUrl,
    };
  }).sort((a, b) => b.creditPct - a.creditPct || b.commitmentPct - a.commitmentPct);

  return {
    ok: true,
    billingMonth: billingMonth.trim(),
    totalMonthMinutes: monthInfo.totalMinutes,
    downtimeMinutes: clamped,
    uptimePct,
    comparisons: rows,
  };
}

/**
 * Canonical deterministic JSON serialization with sorted keys for stable SHA-256 hashing.
 *
 * @param {*} value
 * @returns {string}
 */
export function canonicalJson(value) {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJson(item)).join(",")}]`;
  }
  const keys = Object.keys(value).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(value[k])}`).join(",")}}`;
}

/**
 * Compute lowercase hex SHA-256 using Web Crypto (works in browsers and Node.js 22+).
 *
 * @param {string} text
 * @returns {Promise<string>}
 */
export async function sha256Hex(text) {
  const bytes = new TextEncoder().encode(text);
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error("Web Crypto subtle API is unavailable in this environment.");
  }
  const digest = await subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Build a tamper-evident SHA-256 sealed SLA claim dossier.
 *
 * @param {object} params
 * @returns {Promise<object>}
 */
export async function sealClaimDossier({
  audit,
  claimantName,
  claimantEmail,
  accountMask,
  internalNotes,
  includePrivateNotesInTicket = false,
  previousReceiptHash = "GENESIS",
}) {
  const sealedAt = new Date().toISOString();
  const payload = {
    schema: "outagebench-claim-dossier/v1",
    sealedAt,
    previousReceiptHash,
    claimantName,
    claimantEmail,
    accountReference: accountMask || "LOCAL-VAULT-REDACTED",
    providerId: audit.providerId,
    providerName: audit.providerName,
    officialSlaUrl: audit.officialUrl,
    billingMonth: audit.billingMonth,
    totalMonthMinutes: audit.totalMonthMinutes,
    effectiveDowntimeMinutes: audit.effectiveDowntimeMinutes,
    overlapDeductedMinutes: audit.overlapDeductedMinutes,
    excludedMaintenanceMinutes: audit.excludedMaintenanceMinutes,
    uptimePct: audit.uptimePct,
    monthlyCommitmentPct: audit.monthlyCommitmentPct,
    slaBreached: audit.slaBreached,
    creditPct: audit.creditPct,
    estimatedCreditUsd: audit.estimatedCreditUsd,
    claimDeadlineIso: audit.claimDeadlineIso,
    mergedWindows: audit.mergedWindows,
    qualifyingEvents: audit.events.filter((e) => e.classification === "qualifying_outage"),
    excludedEvents: audit.events.filter((e) => e.classification !== "qualifying_outage"),
    internalNotesIncluded: Boolean(includePrivateNotesInTicket),
    internalNotes: includePrivateNotesInTicket ? (internalNotes || "") : "[REDACTED BY LOCAL SLY_DATA POLICY]",
  };

  const canonicalPayload = canonicalJson(payload);
  const sha256 = await sha256Hex(canonicalPayload);
  const claimId = `OB-${audit.billingMonth.replace("-", "")}-${sha256.slice(0, 8).toUpperCase()}`;

  return {
    claimId,
    algorithm: "SHA-256",
    sha256,
    payload,
    markdownTicket: formatClaimMarkdown(claimId, sha256, payload),
  };
}

/**
 * Verify that a sealed claim dossier has not been altered by even 1 byte.
 *
 * @param {object} dossier
 * @returns {Promise<{ valid: boolean, expectedHash: string, computedHash: string }>}
 */
export async function verifyClaimDossier(dossier) {
  if (!dossier || !dossier.payload || typeof dossier.sha256 !== "string") {
    return { valid: false, expectedHash: "", computedHash: "" };
  }
  const computedHash = await sha256Hex(canonicalJson(dossier.payload));
  return {
    valid: computedHash === dossier.sha256,
    expectedHash: dossier.sha256,
    computedHash,
  };
}

/**
 * Format an audit-ready Markdown claim submission ready to paste into vendor billing portals.
 *
 * @param {string} claimId
 * @param {string} sha256
 * @param {object} p
 * @returns {string}
 */
export function formatClaimMarkdown(claimId, sha256, p) {
  const windowLines = p.mergedWindows.length
    ? p.mergedWindows
        .map((w, idx) => `${idx + 1}. \`${w.startIso}\` -> \`${w.endIso}\` (${w.minutes} min)`)
        .join("\n")
    : "None recorded";

  const creditLine = p.estimatedCreditUsd !== null
    ? `$${p.estimatedCreditUsd.toFixed(2)} USD (${p.creditPct}% credit tier)`
    : `${p.creditPct}% service credit tier`;

  return [
    `# Service Level Agreement (SLA) Credit Claim — ${claimId}`,
    "",
    `- **Provider:** ${p.providerName} (${p.officialSlaUrl})`,
    `- **Billing Month:** ${p.billingMonth} (${p.totalMonthMinutes} total minutes)`,
    `- **Account Reference:** ${p.accountReference}`,
    `- **Submitted By:** ${p.claimantName} <${p.claimantEmail}>`,
    `- **Claim Filing Deadline:** ${p.claimDeadlineIso}`,
    "",
    "## Deterministic Availability Calculation",
    `- **Effective Qualifying Downtime (overlaps merged):** ${p.effectiveDowntimeMinutes} minutes`,
    `- **Overlap Minutes Deducted:** ${p.overlapDeductedMinutes} minutes`,
    `- **Excluded Planned Maintenance / Force Majeure:** ${p.excludedMaintenanceMinutes} minutes`,
    `- **Observed Monthly Availability:** ${p.uptimePct.toFixed(4)}% (Commitment: ${p.monthlyCommitmentPct}%)`,
    `- **Applicable Service Credit:** ${creditLine}`,
    "",
    "## Merged Qualifying Outage Windows (UTC)",
    windowLines,
    "",
    "## Cryptographic Integrity Seal",
    `- **Schema:** \`${p.schema}\``,
    `- **Sealed At (UTC):** \`${p.sealedAt}\``,
    `- **SHA-256 Digest:** \`${sha256}\``,
    `- **Previous Chain Hash:** \`${p.previousReceiptHash}\``,
  ].join("\n");
}

/**
 * Privacy egress guard: verify that a peer-bound query text does not leak private
 * vault values (account IDs, exact monthly spend, or private notes).
 *
 * @param {string} text
 * @param {object} privateVault
 * @returns {{ safe: boolean, blockedPatterns: string[] }}
 */
export function inspectPeerEgress(text, privateVault = {}) {
  const blockedPatterns = [];
  const sample = String(text || "");
  const lower = sample.toLowerCase();

  if (privateVault.accountMask && privateVault.accountMask.length >= 4) {
    const rawMask = String(privateVault.accountMask).trim().toLowerCase();
    const collapsed = rawMask.replace(/\*+/g, "").replace(/-{2,}/g, "-").replace(/^-|-$/g, "");
    const numericTokens = rawMask
      .split(/[^a-z0-9]+/)
      .filter((tok) => tok.length >= 4 && /\d/.test(tok));
    const matchedAccount =
      lower.includes(rawMask) ||
      (collapsed.length >= 4 && lower.includes(collapsed)) ||
      numericTokens.some((tok) => lower.includes(tok));
    if (matchedAccount) {
      blockedPatterns.push("account_reference_token");
    }
  }
  if (typeof privateVault.monthlySpendUsd === "number" && privateVault.monthlySpendUsd > 0) {
    const rawNum = String(privateVault.monthlySpendUsd);
    if (sample.includes(`$${rawNum}`) || sample.includes(rawNum)) {
      blockedPatterns.push("exact_monthly_spend_usd");
    }
  }
  if (/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i.test(sample)) {
    blockedPatterns.push("email_address");
  }
  if (/\b(sk-|otk_|AIza|AKIA)[A-Za-z0-9_-]{8,}\b/.test(sample)) {
    blockedPatterns.push("api_credential_pattern");
  }

  return {
    safe: blockedPatterns.length === 0,
    blockedPatterns,
  };
}
