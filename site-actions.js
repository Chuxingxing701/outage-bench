/**
 * Registers OutageBench's page-local operations with the Open Agentic Web browser runtime.
 *
 * Loaded via agent-manifest.json "actions.module". Every action listed in
 * "actions.agentTools" becomes a model-callable website_<name> tool.
 *
 * All business rules stay inside App.page (js/app.js) so page controls and agents
 * enforce identical validation, optimistic versioning, and confirmation rules.
 */

import { App } from "./js/app.js";
import { VALID_CLASSIFICATIONS } from "./js/sla-engine.js";

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.getWorkbenchStateAction());
    actions.register(SiteActions.calculateSlaCreditAction());
    actions.register(SiteActions.compareProviderSlasAction());
    actions.register(SiteActions.loadPresetScenarioAction());
    actions.register(SiteActions.addIncidentEventAction());
    actions.register(SiteActions.sealClaimDossierAction());
  }

  static getWorkbenchStateAction() {
    return {
      name: "get_workbench_state",
      description:
        "Read the current OutageBench workbench state: active provider, billing month, state version, recorded outage and maintenance events, deterministic uptime and SLA credit metrics, local private vault summary, latest sealed SHA-256 claim dossier, supported providers, preset scenarios, and partner links. Call this before answering questions about current state or before sealing a dossier.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: () => App.page.getState(),
    };
  }

  static calculateSlaCreditAction() {
    return {
      name: "calculate_sla_credit",
      description:
        "Run a deterministic read-only SLA calculation for any catalog provider and billing month with explicit outage intervals, without changing the visible workbench. Merges overlapping outage windows and excludes planned maintenance.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["providerId", "billingMonth", "events"],
        properties: {
          providerId: {
            type: "string",
            enum: App.page.providerIds(),
            description: "Catalog provider ID from website_get_workbench_state.",
          },
          billingMonth: {
            type: "string",
            description: "Billing month in YYYY-MM format, such as 2026-11.",
          },
          monthlySpendUsd: {
            type: "number",
            minimum: 0,
            description: "Optional monthly spend in USD for local credit estimation.",
          },
          events: {
            type: "array",
            minItems: 0,
            maxItems: 40,
            description: "Outage or maintenance intervals to evaluate.",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["title", "startIso", "endIso"],
              properties: {
                title: { type: "string", maxLength: 140 },
                startIso: { type: "string", description: "ISO-8601 UTC start timestamp." },
                endIso: { type: "string", description: "ISO-8601 UTC end timestamp." },
                classification: {
                  type: "string",
                  enum: VALID_CLASSIFICATIONS,
                  description: "qualifying_outage, planned_maintenance, or excluded_force_majeure.",
                },
                evidenceRef: { type: "string", maxLength: 220 },
              },
            },
          },
        },
      },
      execute: (args) => App.page.calculateCustomSla(args),
    };
  }

  static compareProviderSlasAction() {
    return {
      name: "compare_provider_slas",
      description:
        "Compare all 10 catalog cloud and AI providers for a given number of qualifying downtime minutes in a billing month, ranked by SLA credit percentage.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["downtimeMinutes"],
        properties: {
          downtimeMinutes: {
            type: "number",
            minimum: 0,
            maximum: 44640,
            description: "Qualifying downtime minutes in the billing month.",
          },
          billingMonth: {
            type: "string",
            description: "Optional YYYY-MM billing month (defaults to current workbench month).",
          },
        },
      },
      execute: (args) => App.page.compareProviders(args),
    };
  }

  static loadPresetScenarioAction() {
    return {
      name: "load_preset_scenario",
      description:
        "Load one of the built-in realistic outage scenarios into the visible workbench (updates provider, events, and local demo vault). Reversible write action.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["scenarioId"],
        properties: {
          scenarioId: {
            type: "string",
            enum: App.page.scenarioIds(),
            description: "Preset scenario ID from website_get_workbench_state.",
          },
        },
      },
      execute: (args) => App.page.loadPresetScenario(args.scenarioId),
    };
  }

  static addIncidentEventAction() {
    return {
      name: "add_incident_event",
      description:
        "Add a qualifying outage or excluded maintenance window to the visible workbench and immediately recalculate uptime and SLA credit tier. Reversible write action.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["title", "startIso", "endIso"],
        properties: {
          title: {
            type: "string",
            maxLength: 140,
            description: "Short incident summary.",
          },
          startIso: {
            type: "string",
            description: "UTC ISO-8601 start time, e.g. 2026-11-12T10:00:00Z.",
          },
          endIso: {
            type: "string",
            description: "UTC ISO-8601 end time, strictly after startIso.",
          },
          classification: {
            type: "string",
            enum: VALID_CLASSIFICATIONS,
            description: "qualifying_outage (default), planned_maintenance, or excluded_force_majeure.",
          },
          evidenceRef: {
            type: "string",
            maxLength: 220,
            description: "Status page URL or monitoring alarm reference.",
          },
        },
      },
      execute: (args) => App.page.addIncidentEvent(args),
    };
  }

  static sealClaimDossierAction() {
    return {
      name: "seal_claim_dossier",
      description:
        "Seal a tamper-evident SHA-256 SLA claim dossier for the current workbench state into the hash-chained receipt log. Call website_get_workbench_state in the same turn first to obtain the current version and estimated credit. The browser asks the visitor to confirm before sealing; stale expectedVersion or changed estimatedCreditUsd is refused.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["claimantName", "claimantEmail", "expectedVersion"],
        properties: {
          claimantName: {
            type: "string",
            maxLength: 80,
            description: "Full name of the claimant preparing the SLA claim.",
          },
          claimantEmail: {
            type: "string",
            maxLength: 120,
            description: "Contact email address for the SLA claim.",
          },
          expectedVersion: {
            type: "integer",
            minimum: 0,
            description: "Current workbench version read in this turn from website_get_workbench_state.",
          },
          expectedCreditUsd: {
            type: "number",
            minimum: 0,
            description: "Optional expected credit amount in USD shown to the visitor.",
          },
          includePrivateNotes: {
            type: "boolean",
            description: "Whether to include internal incident notes in the sealed ticket (defaults to false, keeping notes redacted).",
          },
        },
      },
      execute: (args) => App.page.sealClaimDossier(args),
    };
  }
}

export const registerActions = SiteActions.registerActions;
