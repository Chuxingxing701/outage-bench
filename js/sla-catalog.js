/**
 * Public Service Level Agreement (SLA) catalog for 10 widely used cloud and AI providers,
 * plus 3 realistic multi-event incident scenarios for instant zero-key evaluation.
 *
 * All SLA tiers reflect published public credit schedules and explicitly cite the public
 * terms URL, claim deadline window, and standard exclusion clauses.
 */

export const SLA_PROVIDERS = [
  {
    id: "aws-ec2",
    name: "AWS Compute (EC2 Multi-AZ)",
    category: "Cloud Infrastructure",
    monthlyCommitmentPct: 99.99,
    billingBasis: "Monthly EC2 regional bill",
    claimWindowDays: 60,
    claimWindowLabel: "End of the second billing cycle after incident",
    officialUrl: "https://aws.amazon.com/compute/sla/",
    exclusions: [
      "Scheduled maintenance announced in advance",
      "Single-AZ deployments (99.5% separate tier)",
      "Customer misconfiguration or account suspension",
      "Force majeure or upstream internet outages outside AWS",
    ],
    tiers: [
      { maxUptimeExclusive: 99.99, minUptimeInclusive: 99.0, creditPct: 10 },
      { maxUptimeExclusive: 99.0, minUptimeInclusive: 95.0, creditPct: 30 },
      { maxUptimeExclusive: 95.0, minUptimeInclusive: 0, creditPct: 100 },
    ],
  },
  {
    id: "cloudflare-ent",
    name: "Cloudflare Enterprise",
    category: "Edge & CDN",
    monthlyCommitmentPct: 100.0,
    billingBasis: "Pro-rata affected service fees (up to 100% monthly fee)",
    claimWindowDays: 30,
    claimWindowLabel: "Within 30 days after the end of the billing month",
    officialUrl: "https://www.cloudflare.com/enterprise-sla/",
    exclusions: [
      "Customer-triggered configuration or Workers script errors",
      "Third-party origin server unavailability",
      "Scheduled maintenance with advance notice",
      "DDoS traffic exceeding contracted plan thresholds",
    ],
    tiers: [
      { maxUptimeExclusive: 99.99, minUptimeInclusive: 99.9, creditPct: 10 },
      { maxUptimeExclusive: 99.9, minUptimeInclusive: 99.0, creditPct: 25 },
      { maxUptimeExclusive: 99.0, minUptimeInclusive: 95.0, creditPct: 50 },
      { maxUptimeExclusive: 95.0, minUptimeInclusive: 0, creditPct: 100 },
    ],
  },
  {
    id: "vercel-ent",
    name: "Vercel Enterprise",
    category: "Frontend Cloud",
    monthlyCommitmentPct: 99.99,
    billingBasis: "Monthly Enterprise platform subscription",
    claimWindowDays: 30,
    claimWindowLabel: "Within 30 days of the incident month closing",
    officialUrl: "https://vercel.com/legal/sla",
    exclusions: [
      "Beta or preview features",
      "Customer build errors or upstream database outages",
      "Scheduled maintenance notified 48 hours prior",
    ],
    tiers: [
      { maxUptimeExclusive: 99.99, minUptimeInclusive: 99.5, creditPct: 10 },
      { maxUptimeExclusive: 99.5, minUptimeInclusive: 99.0, creditPct: 25 },
      { maxUptimeExclusive: 99.0, minUptimeInclusive: 0, creditPct: 50 },
    ],
  },
  {
    id: "gcp-cloud-run",
    name: "Google Cloud Run",
    category: "Serverless Compute",
    monthlyCommitmentPct: 99.95,
    billingBasis: "Monthly Cloud Run charges for affected region",
    claimWindowDays: 30,
    claimWindowLabel: "Within 30 days after the billing month ends",
    officialUrl: "https://cloud.google.com/run/sla",
    exclusions: [
      "Zero-instance cold start latency not causing HTTP 5xx",
      "Customer container crashes or memory OOM errors",
      "Quota exhaustion or disabled billing",
    ],
    tiers: [
      { maxUptimeExclusive: 99.95, minUptimeInclusive: 99.0, creditPct: 10 },
      { maxUptimeExclusive: 99.0, minUptimeInclusive: 95.0, creditPct: 25 },
      { maxUptimeExclusive: 95.0, minUptimeInclusive: 0, creditPct: 50 },
    ],
  },
  {
    id: "stripe-api",
    name: "Stripe Payments API",
    category: "Payments Infrastructure",
    monthlyCommitmentPct: 99.99,
    billingBasis: "Monthly Stripe processing platform fee (Enterprise SLA)",
    claimWindowDays: 30,
    claimWindowLabel: "Within 30 days of calendar month end",
    officialUrl: "https://stripe.com/legal/sla",
    exclusions: [
      "Card network (Visa/Mastercard) or issuing bank declines",
      "Client-side rate limiting (HTTP 429)",
      "Scheduled maintenance windows",
    ],
    tiers: [
      { maxUptimeExclusive: 99.99, minUptimeInclusive: 99.9, creditPct: 10 },
      { maxUptimeExclusive: 99.9, minUptimeInclusive: 99.0, creditPct: 25 },
      { maxUptimeExclusive: 99.0, minUptimeInclusive: 0, creditPct: 50 },
    ],
  },
  {
    id: "openai-api",
    name: "OpenAI API (Enterprise)",
    category: "AI Inference",
    monthlyCommitmentPct: 99.9,
    billingBasis: "Monthly committed API spend",
    claimWindowDays: 30,
    claimWindowLabel: "Within 30 calendar days after the incident month",
    officialUrl: "https://openai.com/policies/service-terms/",
    exclusions: [
      "Preview, beta, or deprecated model snapshots",
      "Rate limit (429) or context window validation errors",
      "Scheduled maintenance notified in advance",
    ],
    tiers: [
      { maxUptimeExclusive: 99.9, minUptimeInclusive: 99.0, creditPct: 10 },
      { maxUptimeExclusive: 99.0, minUptimeInclusive: 95.0, creditPct: 25 },
      { maxUptimeExclusive: 95.0, minUptimeInclusive: 0, creditPct: 50 },
    ],
  },
  {
    id: "anthropic-api",
    name: "Anthropic Claude API (Enterprise)",
    category: "AI Inference",
    monthlyCommitmentPct: 99.9,
    billingBasis: "Monthly committed API capacity fees",
    claimWindowDays: 30,
    claimWindowLabel: "Within 30 calendar days after month close",
    officialUrl: "https://www.anthropic.com/legal/commercial-terms",
    exclusions: [
      "Experimental beta endpoints and non-GA models",
      "Client prompt safety refusals or token-limit 400 errors",
      "Planned maintenance windows",
    ],
    tiers: [
      { maxUptimeExclusive: 99.9, minUptimeInclusive: 99.0, creditPct: 10 },
      { maxUptimeExclusive: 99.0, minUptimeInclusive: 95.0, creditPct: 25 },
      { maxUptimeExclusive: 95.0, minUptimeInclusive: 0, creditPct: 50 },
    ],
  },
  {
    id: "github-ent",
    name: "GitHub Enterprise Cloud",
    category: "Developer Platform",
    monthlyCommitmentPct: 99.9,
    billingBasis: "Monthly GitHub Enterprise seat & Actions fee",
    claimWindowDays: 30,
    claimWindowLabel: "Within 30 days of the end of the affected month",
    officialUrl: "https://docs.github.com/en/site-policy/github-terms/github-enterprise-cloud-sla",
    exclusions: [
      "Self-hosted runner failures",
      "Third-party GitHub Marketplace actions",
      "Scheduled maintenance posted on GitHub Status",
    ],
    tiers: [
      { maxUptimeExclusive: 99.9, minUptimeInclusive: 99.0, creditPct: 10 },
      { maxUptimeExclusive: 99.0, minUptimeInclusive: 95.0, creditPct: 25 },
      { maxUptimeExclusive: 95.0, minUptimeInclusive: 0, creditPct: 50 },
    ],
  },
  {
    id: "supabase-ent",
    name: "Supabase Enterprise",
    category: "Managed Database",
    monthlyCommitmentPct: 99.9,
    billingBasis: "Monthly project compute & platform fee",
    claimWindowDays: 30,
    claimWindowLabel: "Within 30 days after the calendar month ends",
    officialUrl: "https://supabase.com/sla",
    exclusions: [
      "Disk IO exhaustion or unindexed query CPU saturation",
      "Major Postgres upgrades initiated by customer",
      "Scheduled maintenance windows",
    ],
    tiers: [
      { maxUptimeExclusive: 99.9, minUptimeInclusive: 99.0, creditPct: 10 },
      { maxUptimeExclusive: 99.0, minUptimeInclusive: 95.0, creditPct: 25 },
      { maxUptimeExclusive: 95.0, minUptimeInclusive: 0, creditPct: 50 },
    ],
  },
  {
    id: "fly-io",
    name: "Fly.io Enterprise",
    category: "Global Edge Compute",
    monthlyCommitmentPct: 99.95,
    billingBasis: "Monthly organization compute & network charges",
    claimWindowDays: 30,
    claimWindowLabel: "Within 30 calendar days after the affected month",
    officialUrl: "https://fly.io/legal/sla/",
    exclusions: [
      "Single-machine apps without multi-instance failover",
      "Application crashes or misconfigured health checks",
      "Scheduled host maintenance",
    ],
    tiers: [
      { maxUptimeExclusive: 99.95, minUptimeInclusive: 99.0, creditPct: 10 },
      { maxUptimeExclusive: 99.0, minUptimeInclusive: 95.0, creditPct: 25 },
      { maxUptimeExclusive: 95.0, minUptimeInclusive: 0, creditPct: 50 },
    ],
  },
];

export const PRESET_SCENARIOS = [
  {
    id: "aws-regional-outage",
    title: "AWS us-east-1 Control Plane & EC2 Outage (Multi-window + Overlap)",
    summary: "Three telemetry alerts including an overlapping EBS window and a 45-minute planned maintenance block.",
    providerId: "aws-ec2",
    billingMonth: "2026-11",
    defaultPrivateVault: {
      monthlySpendUsd: 18500,
      accountMask: "AWS-ACCT-****-4821",
      internalNotes: "Checkout API + webhook workers stalled in us-east-1a/1b; failed over to us-west-2 at T+190m.",
    },
    events: [
      {
        id: "evt-aws-1",
        title: "EC2 Launch & Metadata API 5xx Surge",
        startIso: "2026-11-06T14:10:00Z",
        endIso: "2026-11-06T17:45:00Z",
        classification: "qualifying_outage",
        evidenceRef: "https://health.aws.amazon.com/health/status (Incident #US-EAST-1106)",
      },
      {
        id: "evt-aws-2",
        title: "Overlapping EBS Volume Attachment Timeout",
        startIso: "2026-11-06T16:30:00Z",
        endIso: "2026-11-06T18:32:00Z",
        classification: "qualifying_outage",
        evidenceRef: "CloudWatch Alarm CW-9921 (overlaps evt-aws-1 by 75m)",
      },
      {
        id: "evt-aws-3",
        title: "Scheduled Kernel Patch Maintenance",
        startIso: "2026-11-18T03:00:00Z",
        endIso: "2026-11-18T03:45:00Z",
        classification: "planned_maintenance",
        evidenceRef: "AWS Maintenance Notice #MN-4410 (excluded by SLA)",
      },
    ],
  },
  {
    id: "cloudflare-edge-drop",
    title: "Cloudflare Edge Routing Disruption (58m Global 502s)",
    summary: "Short but high-severity edge routing drop triggering the 99.9%–99.99% Enterprise credit tier.",
    providerId: "cloudflare-ent",
    billingMonth: "2026-11",
    defaultPrivateVault: {
      monthlySpendUsd: 9200,
      accountMask: "CF-ZONE-****-9012",
      internalNotes: "EU + US-East edge POPs returned HTTP 502 across storefront & API gateway.",
    },
    events: [
      {
        id: "evt-cf-1",
        title: "Global BGP / Edge Proxy HTTP 502 Spike",
        startIso: "2026-11-14T09:12:00Z",
        endIso: "2026-11-14T10:10:00Z",
        classification: "qualifying_outage",
        evidenceRef: "https://www.cloudflarestatus.com/ (Incident #CF-1114)",
      },
    ],
  },
  {
    id: "openai-inference-degradation",
    title: "OpenAI API Elevated 503 Errors (8h 40m Cumulative)",
    summary: "Two distinct production outage windows pushing monthly availability below 99.0% into the 25% credit bracket.",
    providerId: "openai-api",
    billingMonth: "2026-11",
    defaultPrivateVault: {
      monthlySpendUsd: 14000,
      accountMask: "ORG-****-7740",
      internalNotes: "Batch document extraction queue backed up 4.2x; switched fallback traffic to secondary model.",
    },
    events: [
      {
        id: "evt-oai-1",
        title: "Chat Completions HTTP 503 Unavailability",
        startIso: "2026-11-04T16:00:00Z",
        endIso: "2026-11-04T20:25:00Z",
        classification: "qualifying_outage",
        evidenceRef: "https://status.openai.com/ (Incident #OAI-1104)",
      },
      {
        id: "evt-oai-2",
        title: "Realtime & Embeddings API Outage",
        startIso: "2026-11-21T11:15:00Z",
        endIso: "2026-11-21T15:30:00Z",
        classification: "qualifying_outage",
        evidenceRef: "https://status.openai.com/ (Incident #OAI-1121)",
      },
    ],
  },
];

/**
 * Look up a provider SLA definition by its stable ID.
 *
 * @param {string} providerId
 * @returns {object | null}
 */
export function getProviderById(providerId) {
  return SLA_PROVIDERS.find((p) => p.id === providerId) || null;
}

/**
 * Look up a preset incident scenario by ID.
 *
 * @param {string} scenarioId
 * @returns {object | null}
 */
export function getPresetById(scenarioId) {
  return PRESET_SCENARIOS.find((s) => s.id === scenarioId) || null;
}
