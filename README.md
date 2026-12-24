# OutageBench — Open Agentic SLA Credit & Incident Postmortem Workbench

> **Open Agentic Web Challenge Submission (MVP Profile 0.3)**  
> Recover cloud & AI SLA credits without uploading your billing spend, account IDs, or private postmortem notes to any third-party server.

OutageBench is a browser-native **Open Agentic Website** running a **4-agent Neuro SAN network** directly inside the visitor's browser tab. Deterministic JavaScript merges overlapping outage alerts, excludes planned maintenance windows, computes monthly availability against **10 public cloud & AI SLA schedules**, and seals **Web Crypto SHA-256 tamper-evident claim dossiers** behind an explicit browser confirmation dialog.

---

## Why OutageBench Needs the Open Agentic Web

Every time a major cloud or AI vendor suffers an outage, engineering teams leave significant SLA service credits unclaimed because calculating merged downtime, excluding maintenance windows, verifying tier thresholds, and assembling an auditable claim before the 30–60 day filing window closes is tedious.

Uploading your monthly cloud bills, account IDs, and internal incident notes to a centralized SaaS tool creates an unacceptable privacy risk. With the **Open Agentic Web (MVP Profile 0.3)**:

- **Zero Server LLM Cost & Pluggable Inference (BYOK):** The 4-agent network runs directly in the visitor's browser using the visitor's own LLM key (Otari, OpenRouter, OpenAI, Anthropic, Gemini, or local Ollama). OutageBench never sees or proxies the visitor's key.
- **Privacy-First Local Vault (`sly_data` Deny-by-Default):** Monthly affected spend, account reference masks, and internal postmortem notes remain strictly in browser memory. Every agent declares `allow.to_downstream.sly_data: false`.
- **Deterministic Code Decides, Models Explain:** Overlap merging, maintenance exclusion, availability percentages, SLA credit tiers, and SHA-256 receipt digests are calculated by pure deterministic code shared identically by the UI controls and the agent `website_*` actions.
- **Cross-Origin Interoperability (Both Directions):**
  - **Outbound Peer Linking:** After an explicit browser **Consent Card**, `sla_concierge` can ask [Pricing Beacon](https://pricing-beacon-hub.github.io/pricing_beacon) for public cloud compute and AI model reference rates without exposing any private billing data.
  - **Inbound Open Bridge (`callerOrigins: ["*"]`):** Any Open Agentic Website on the web can call OutageBench's 3 public read-only SLA actions (`get_workbench_state`, `calculate_sla_credit`, `compare_provider_slas`) through `bridge/action-bridge.html`.

---

## Architecture

```mermaid
flowchart TD
  U["Visitor Browser Tab"] --> WB["Zero-Key Deterministic SLA Workbench\n(10 Providers · Overlap Merge · SVG Telemetry)"]
  U --> RT["Official Open Agentic Web Browser Runtime\n(BYOK LLM · Local Key Isolation)"]
  RT --> C["sla_concierge\n(Front Agent · CRUSE)"]
  C --> A["uptime_auditor\n(Read Actions)"]
  C --> S["incident_scribe\n(Write Actions)"]
  C --> D["claim_sealer\n(Irreversible · Confirm Dialog · SHA-256)"]
  C -. "Consent Card (HTTPS CORS)" .-> P["Pricing Beacon Peer\npricing-beacon-hub.github.io/pricing_beacon"]
  E["Any External Agentic Website"] -. "bridge/action-bridge.html\ncallerOrigins: ['*']" .-> B["Public Read-Only SLA Bridge\n(Zero Private Vault Access)"]
```

### 4-Agent Neuro SAN Network (`outage_bench.network.json`)

| Agent | Role | Grounded Capabilities | `sly_data` Policy |
| --- | --- | --- | --- |
| `sla_concierge` | Front agent & orchestrator (CRUSE UI enabled) | `website_get_workbench_state`, internal delegation, `https://pricing-beacon-hub.github.io/pricing_beacon` | `false` (deny-by-default) |
| `uptime_auditor` | Deterministic SLA math & 10-provider comparison | `website_get_workbench_state`, `website_calculate_sla_credit`, `website_compare_provider_slas` | `false` |
| `incident_scribe` | Preset scenario loader & incident timeline editor | `website_get_workbench_state`, `website_load_preset_scenario`, `website_add_incident_event` | `false` |
| `claim_sealer` | Isolated irreversible SHA-256 dossier sealer | `website_get_workbench_state`, `website_seal_claim_dossier` (optimistic version lock + confirmation dialog) | `false` |

### Published Protocol Artifacts

| File | Purpose |
| --- | --- |
| `agent-manifest.json` | MVP Profile 0.3 site manifest (router, peer policy, actions, linking, theme) |
| `outage_bench.hocon` | Canonical Neuro SAN source definition |
| `outage_bench.network.json` | Fully resolved, data-only portable agent network JSON |
| `links.json` | Publisher peer-network link map |
| `agent-mcp.json` | Static discovery metadata |
| `.well-known/nsdeploy.json` & `nsdeploy-agent.json` | Reference discovery endpoints |
| `.well-known/agent-card.json` | Optional A2A discovery Agent Card |
| `bridge/action-bridge.html` & `bridge/bridge-actions.js` | Cross-origin public read-only SLA engine (`callerOrigins: ["*"]`) |
| `runtime/` | Unmodified official Open Agentic Web browser runtime |

---

## Quick Start (Zero Dependencies, Node.js 22+)

```bash
npm start
```

Open `http://127.0.0.1:8080/` in your browser:
1. **Zero-Key Instant Experience:** Switch among 3 realistic outage presets (AWS us-east-1 with overlapping alerts + excluded maintenance, Cloudflare 58m edge drop, OpenAI 8h40m degradation), inspect the 30-day SVG flight-recorder timeline, seal a SHA-256 dossier, and click **Simulate 1-Byte Tamper** to watch cryptographic verification fail closed.
2. **Guided Walkthrough (No Key Required):** Click **Play Guided Walkthrough** in the Protocol Observatory to watch the 4-agent workflow, `sly_data` privacy firewall check, peer consent gate, and SHA-256 sealing trace in real time.
3. **Live BYOK Multi-Agent Runtime:** Scroll to **Ask OutageBench Assistant**, expand **AI model settings**, enter your Otari / OpenRouter / OpenAI API key, and run live multi-agent queries or cross-origin peer calls to Pricing Beacon.

---

## Automated Verification & Tests

```bash
# 1. Verify Open Agentic Web MVP 0.3 schema, Neuro SAN graph validation, and discovery alignment
npm run verify

# 2. Run all unit, protocol conformance, action/bridge E2E, and HTTP/CORS server tests
npm test
```

### Official Stage 1 Conformance Check

OutageBench is tested directly against Cognizant's official Stage 1 conformance runner (`conformance/check_site.mjs`) and partner checker (`check_partner.mjs`):

```bash
# Start local CORS-enabled server
npm start

# Verify cross-origin peer callability
node <agentic-web>/skills/agentify-website/scripts/check_partner.mjs http://127.0.0.1:8080/outage_bench

# Run official Stage 1 file + headless Chrome page conformance check
node <agentic-web>/conformance/check_site.mjs http://127.0.0.1:8080/ --local-site --scripted-only
```

---

## Static Deployment (HTTPS + CORS Ready)

OutageBench requires **no backend database, no Docker container, and no server-side LLM proxy**. **Deploying to an origin root domain (Vercel or Cloudflare Pages / Netlify) is strongly recommended** so both `/.well-known/agent-card.json` (A2A standard origin-root path) and custom security/CORS headers (`Access-Control-Allow-Origin: *`, `bridge/*` `Content-Security-Policy: frame-ancestors *`, main page `X-Frame-Options: SAMEORIGIN`) apply in full:

- **Vercel (Recommended):** Uses `vercel.json` automatically (`vercel --prod` from this directory → `https://<project>.vercel.app/`).
- **Cloudflare Pages / Netlify (Recommended):** Uses `_headers` automatically when publishing this directory as the static root.
- **GitHub Pages (Caveats for project subpaths):** All app paths are relative and `.nojekyll` is included so `.well-known/` is not stripped by Jekyll. However, GitHub Pages ignores `vercel.json` / `_headers` and hosts non-root repos under a subpath (`https://<user>.github.io/<repo>/`), where `/.well-known/agent-card.json` is not at origin root and cross-site callers must use `https://<user>.github.io/<repo>/outage_bench` (not `/outage_bench`). If using GitHub Pages, prefer a root `<user>.github.io` repo or use Vercel / Cloudflare Pages.

---

## Capabilities & Boundaries

- **What OutageBench does:** Computes deterministic monthly SLA uptime and credit brackets for 10 public cloud/AI providers (AWS EC2, Cloudflare, Vercel, Google Cloud Run, Stripe, OpenAI, Anthropic, GitHub, Supabase, Fly.io), merges overlapping outage windows, deducts planned maintenance, seals Web Crypto SHA-256 Markdown/JSON claim dossiers locally behind explicit confirmation, and shares read-only SLA calculations with any peer agent site.
- **What OutageBench intentionally does not do:** It does not log into vendor billing consoles, submit claims on your behalf, store your billing data on any server, or provide binding legal advice.

## License

MIT — see [LICENSE](./LICENSE).
