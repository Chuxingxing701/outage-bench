/**
 * Public read-only actions that OutageBench shares with EVERY other Open Agentic Website
 * through its cross-origin action bridge (bridge/action-bridge.html).
 *
 * Runs inside a hidden iframe on OutageBench's origin when a peer calls this network.
 * Strictly returns ONLY public SLA catalog facts and stateless deterministic SLA math —
 * never reads or exposes any visitor's browser-local spend, account IDs, or private notes.
 */

import { SLA_PROVIDERS, PRESET_SCENARIOS } from "../js/sla-catalog.js";
import {
  evaluateSlaAudit,
  compareProvidersForDowntime,
  VALID_CLASSIFICATIONS,
} from "../js/sla-engine.js";

class BridgeActions {
  /**
   * All shared bridge actions are pure public SLA reads, safe to share with every
   * Open Agentic Website on the web.
   */
  static EVERY_SITE = ["*"];

  static registerActions(actions) {
    actions.register(BridgeActions.getWorkbenchStateAction());
    actions.register(BridgeActions.calculateSlaCreditAction());
    actions.register(BridgeActions.compareProviderSlasAction());
  }

  static getWorkbenchStateAction() {
    return {
      name: "get_workbench_state",
      description:
        "Read OutageBench's public SLA catalog (10 cloud and AI providers, commitments, credit tiers, exclusions, claim windows, and official terms URLs) and available sample scenarios. Bridge read only: exposes zero visitor-private billing data.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: () => ({
        mode: "public_bridge_readonly",
        today: new Date().toISOString().slice(0, 10),
        supportedProviders: SLA_PROVIDERS.map((p) => ({
          id: p.id,
          name: p.name,
          category: p.category,
          monthlyCommitmentPct: p.monthlyCommitmentPct,
          claimWindowDays: p.claimWindowDays,
          claimWindowLabel: p.claimWindowLabel,
          officialUrl: p.officialUrl,
          tiers: p.tiers,
          exclusions: p.exclusions,
        })),
        presetScenarios: PRESET_SCENARIOS.map((s) => ({
          id: s.id,
          title: s.title,
          providerId: s.providerId,
          billingMonth: s.billingMonth,
          summary: s.summary,
        })),
        note: "Private monthly spend, account references, and dossier sealing remain on OutageBench's own page.",
      }),
    };
  }

  static calculateSlaCreditAction() {
    return {
      name: "calculate_sla_credit",
      description:
        "Stateless deterministic SLA uptime and credit-tier calculator shared with any peer agent site. Merges overlapping outage windows and excludes planned maintenance.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["providerId", "billingMonth", "events"],
        properties: {
          providerId: {
            type: "string",
            enum: SLA_PROVIDERS.map((p) => p.id),
          },
          billingMonth: { type: "string" },
          monthlySpendUsd: { type: "number", minimum: 0 },
          events: {
            type: "array",
            minItems: 0,
            maxItems: 40,
            items: {
              type: "object",
              additionalProperties: false,
              required: ["title", "startIso", "endIso"],
              properties: {
                title: { type: "string", maxLength: 140 },
                startIso: { type: "string" },
                endIso: { type: "string" },
                classification: { type: "string", enum: VALID_CLASSIFICATIONS },
                evidenceRef: { type: "string", maxLength: 220 },
              },
            },
          },
        },
      },
      execute: (args) => evaluateSlaAudit(args),
    };
  }

  static compareProviderSlasAction() {
    return {
      name: "compare_provider_slas",
      description:
        "Compare SLA credit percentages across all 10 public cloud and AI providers for a given downtime duration in minutes.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["downtimeMinutes"],
        properties: {
          downtimeMinutes: { type: "number", minimum: 0, maximum: 44640 },
          billingMonth: { type: "string" },
        },
      },
      execute: (args) => compareProvidersForDowntime(args.downtimeMinutes, args.billingMonth || "2026-11"),
    };
  }
}

export const registerActions = BridgeActions.registerActions;
