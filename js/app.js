/**
 * OutageBench interactive application controller.
 *
 * Exports App and App.page so page controls, site-actions.js, and site.js all share
 * one authoritative state store, optimistic version counter, and validation logic.
 * Safe to import in Node.js tests without a real browser DOM.
 */

import { SLA_PROVIDERS, PRESET_SCENARIOS, getProviderById, getPresetById } from "./sla-catalog.js";
import {
  evaluateSlaAudit,
  compareProvidersForDowntime,
  validateEvent,
  sealClaimDossier,
  verifyClaimDossier,
  inspectPeerEgress,
} from "./sla-engine.js";
import { renderTimelineSvg } from "./telemetry-viz.js";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export class OutageBenchPage {
  constructor() {
    this.version = 0;
    this.providerId = "aws-ec2";
    this.billingMonth = "2026-11";
    this.events = [];
    this.privateVault = {
      monthlySpendUsd: 18500,
      accountMask: "AWS-ACCT-****-4821",
      internalNotes: "",
    };
    this.sealedDossiers = [];
    this.listeners = new Set();
    this.loadPresetScenario("aws-regional-outage", { silent: true });
  }

  /**
   * Subscribe a UI callback to state changes.
   *
   * @param {Function} fn
   * @returns {Function} unsubscribe
   */
  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  notify() {
    for (const fn of this.listeners) {
      try {
        fn(this);
      } catch (err) {
        console.error("State subscriber failed", err);
      }
    }
  }

  providerIds() {
    return SLA_PROVIDERS.map((p) => p.id);
  }

  scenarioIds() {
    return PRESET_SCENARIOS.map((s) => s.id);
  }

  /**
   * Current deterministic SLA audit derived from page state.
   */
  getCurrentAudit() {
    return evaluateSlaAudit({
      providerId: this.providerId,
      billingMonth: this.billingMonth,
      events: this.events,
      monthlySpendUsd: this.privateVault.monthlySpendUsd,
    });
  }

  /**
   * Authoritative state snapshot for website_get_workbench_state.
   */
  getState() {
    const audit = this.getCurrentAudit();
    const latestDossier = this.sealedDossiers.length
      ? {
          claimId: this.sealedDossiers[0].claimId,
          sha256: this.sealedDossiers[0].sha256,
          providerName: this.sealedDossiers[0].payload.providerName,
          billingMonth: this.sealedDossiers[0].payload.billingMonth,
          creditPct: this.sealedDossiers[0].payload.creditPct,
          estimatedCreditUsd: this.sealedDossiers[0].payload.estimatedCreditUsd,
          sealedAt: this.sealedDossiers[0].payload.sealedAt,
        }
      : null;

    return {
      version: this.version,
      today: new Date().toISOString().slice(0, 10),
      activeWorkbench: {
        providerId: this.providerId,
        billingMonth: this.billingMonth,
        events: this.events.map((e) => ({ ...e })),
        audit: audit.ok ? audit : null,
      },
      privateVaultSummary: {
        hasMonthlySpend: this.privateVault.monthlySpendUsd > 0,
        monthlySpendUsd: this.privateVault.monthlySpendUsd,
        accountMask: this.privateVault.accountMask,
        internalNotesConfigured: Boolean(this.privateVault.internalNotes.trim()),
        privacyPolicy: "Stays strictly inside browser local memory (deny-by-default sly_data). Never sent to external peer networks.",
      },
      latestSealedDossier: latestDossier,
      sealedDossierCount: this.sealedDossiers.length,
      supportedProviders: SLA_PROVIDERS.map((p) => ({
        id: p.id,
        name: p.name,
        category: p.category,
        monthlyCommitmentPct: p.monthlyCommitmentPct,
        claimWindowDays: p.claimWindowDays,
        officialUrl: p.officialUrl,
      })),
      presetScenarios: PRESET_SCENARIOS.map((s) => ({
        id: s.id,
        title: s.title,
        providerId: s.providerId,
        billingMonth: s.billingMonth,
        summary: s.summary,
      })),
      partners: [
        {
          name: "Pricing Beacon",
          networkUrl: "https://pricing-beacon-hub.github.io/pricing_beacon",
          pageUrl: "https://pricing-beacon-hub.github.io/",
          purpose: "Verify public cloud compute rate cards and live AI model pricing without sharing private billing data.",
        },
      ],
      capabilitiesBoundary: {
        canDo: [
          "Calculate deterministic monthly uptime and SLA credit tiers for 10 cloud/AI providers",
          "Merge overlapping outage windows and exclude planned maintenance or force majeure",
          "Compare SLA credit generosity across all 10 catalog providers",
          "Seal tamper-evident SHA-256 claim dossiers locally behind explicit browser confirmation",
          "Query Pricing Beacon across origins (after visitor consent) for public cloud/AI reference rates",
        ],
        cannotDo: [
          "Submit claims directly into vendor billing portals (AWS/Cloudflare/OpenAI/etc.)",
          "File legal disputes or provide binding legal advice",
          "Access private cloud billing accounts via OAuth or API keys",
          "Guarantee vendor approval of a credit claim",
        ],
      },
    };
  }

  /**
   * Switch active provider or billing month.
   */
  setContext({ providerId, billingMonth }) {
    if (providerId !== undefined) {
      if (!getProviderById(providerId)) {
        return { ok: false, field: "providerId", reason: `Unknown providerId "${providerId}".` };
      }
      this.providerId = providerId;
    }
    if (billingMonth !== undefined) {
      if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(String(billingMonth).trim())) {
        return { ok: false, field: "billingMonth", reason: "Billing month must be YYYY-MM (for example 2026-11)." };
      }
      this.billingMonth = String(billingMonth).trim();
    }
    this.version += 1;
    this.notify();
    return { ok: true, version: this.version, audit: this.getCurrentAudit() };
  }

  /**
   * Update browser-local private vault settings.
   */
  setPrivateVault({ monthlySpendUsd, accountMask, internalNotes }) {
    if (monthlySpendUsd !== undefined) {
      const n = Number(monthlySpendUsd);
      if (!Number.isFinite(n) || n < 0 || n > 100000000) {
        return { ok: false, field: "monthlySpendUsd", reason: "Monthly spend must be a non-negative number up to 100,000,000." };
      }
      this.privateVault.monthlySpendUsd = Math.round(n * 100) / 100;
    }
    if (accountMask !== undefined) {
      this.privateVault.accountMask = String(accountMask).trim().slice(0, 64);
    }
    if (internalNotes !== undefined) {
      this.privateVault.internalNotes = String(internalNotes).trim().slice(0, 600);
    }
    this.version += 1;
    this.notify();
    return { ok: true, version: this.version, audit: this.getCurrentAudit() };
  }

  /**
   * Load one of the built-in realistic outage scenarios.
   */
  loadPresetScenario(scenarioId, { silent = false } = {}) {
    const preset = getPresetById(scenarioId);
    if (!preset) {
      return {
        ok: false,
        field: "scenarioId",
        reason: `Unknown scenario "${scenarioId}". Choose one of: ${this.scenarioIds().join(", ")}.`,
      };
    }
    this.providerId = preset.providerId;
    this.billingMonth = preset.billingMonth;
    this.events = preset.events.map((e) => ({ ...e }));
    this.privateVault = { ...preset.defaultPrivateVault };
    this.version += 1;
    if (!silent) {
      this.notify();
    }
    return {
      ok: true,
      version: this.version,
      scenarioId: preset.id,
      scenarioTitle: preset.title,
      audit: this.getCurrentAudit(),
    };
  }

  /**
   * Add a new outage or maintenance event to the active workbench.
   */
  addIncidentEvent(rawEvent) {
    if (this.events.length >= 40) {
      return { ok: false, reason: "The workbench already holds 40 events. Remove an event before adding another." };
    }
    const check = validateEvent({
      ...rawEvent,
      id: rawEvent?.id || `evt-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    });
    if (!check.ok) {
      return { ok: false, reason: check.reason };
    }
    const { startMs, endMs, ...cleanEvent } = check.event;
    this.events.push(cleanEvent);
    this.version += 1;
    this.notify();
    return {
      ok: true,
      version: this.version,
      addedEvent: cleanEvent,
      audit: this.getCurrentAudit(),
    };
  }

  /**
   * Remove an event by ID.
   */
  removeIncidentEvent(eventId) {
    const idx = this.events.findIndex((e) => e.id === eventId);
    if (idx === -1) {
      return { ok: false, reason: `Event "${eventId}" was not found.` };
    }
    this.events.splice(idx, 1);
    this.version += 1;
    this.notify();
    return { ok: true, version: this.version, audit: this.getCurrentAudit() };
  }

  /**
   * Run a stateless calculation on explicit parameters without mutating the workbench.
   */
  calculateCustomSla({ providerId, billingMonth, events, monthlySpendUsd }) {
    return evaluateSlaAudit({
      providerId: providerId || this.providerId,
      billingMonth: billingMonth || this.billingMonth,
      events: Array.isArray(events) ? events : this.events,
      monthlySpendUsd: monthlySpendUsd !== undefined ? monthlySpendUsd : this.privateVault.monthlySpendUsd,
    });
  }

  /**
   * Compare all 10 providers for a given downtime duration.
   */
  compareProviders({ downtimeMinutes, billingMonth }) {
    return compareProvidersForDowntime(downtimeMinutes, billingMonth || this.billingMonth);
  }

  /**
   * Read-only pre-flight check for the irreversible sealClaimDossier operation.
   * Called both by the confirmation dialog (site.js) and inside sealClaimDossier().
   */
  checkClaimDossier(args) {
    if (!args || typeof args !== "object") {
      return { ok: false, reason: "Claim arguments are required." };
    }
    const claimantName = typeof args.claimantName === "string" ? args.claimantName.trim() : "";
    if (!claimantName || claimantName.length > 80) {
      return { ok: false, field: "claimantName", reason: "Provide a claimant name (1–80 characters)." };
    }
    const claimantEmail = typeof args.claimantEmail === "string" ? args.claimantEmail.trim() : "";
    if (!EMAIL_RE.test(claimantEmail)) {
      return { ok: false, field: "claimantEmail", reason: "Provide a valid claimant email address." };
    }
    if (args.expectedVersion !== undefined && args.expectedVersion !== this.version) {
      return {
        ok: false,
        field: "expectedVersion",
        reason: `The workbench changed since it was last read (expected version ${args.expectedVersion}, current version ${this.version}). Read the workbench state again and retry.`,
      };
    }

    const audit = this.getCurrentAudit();
    if (!audit.ok) {
      return { ok: false, reason: audit.reason };
    }
    if (audit.eventCounts.qualifying === 0) {
      return {
        ok: false,
        reason: "No qualifying outage events are recorded in the workbench. Add at least one qualifying outage window before sealing a claim dossier.",
      };
    }
    if (
      args.expectedCreditUsd !== undefined &&
      audit.estimatedCreditUsd !== null &&
      Math.abs(Number(args.expectedCreditUsd) - audit.estimatedCreditUsd) > 0.01
    ) {
      return {
        ok: false,
        field: "expectedCreditUsd",
        reason: `Estimated credit changed ($${audit.estimatedCreditUsd.toFixed(2)} current vs $${Number(args.expectedCreditUsd).toFixed(2)} expected). Re-read the workbench and confirm the new amount.`,
      };
    }

    return {
      ok: true,
      claimantName,
      claimantEmail,
      includePrivateNotes: Boolean(args.includePrivateNotes),
      version: this.version,
      audit,
      accountMask: this.privateVault.accountMask,
    };
  }

  /**
   * Irreversible operation: seal a SHA-256 tamper-evident SLA claim dossier into the
   * hash-chained local ledger.
   */
  async sealClaimDossier(args) {
    const check = this.checkClaimDossier(args);
    if (!check.ok) {
      return check;
    }
    const previousReceiptHash = this.sealedDossiers.length
      ? this.sealedDossiers[0].sha256
      : "GENESIS";

    const dossier = await sealClaimDossier({
      audit: check.audit,
      claimantName: check.claimantName,
      claimantEmail: check.claimantEmail,
      accountMask: this.privateVault.accountMask,
      internalNotes: this.privateVault.internalNotes,
      includePrivateNotesInTicket: check.includePrivateNotes,
      previousReceiptHash,
    });

    this.sealedDossiers.unshift(dossier);
    this.notify();

    return {
      ok: true,
      claimId: dossier.claimId,
      sha256: dossier.sha256,
      previousReceiptHash,
      providerName: dossier.payload.providerName,
      billingMonth: dossier.payload.billingMonth,
      effectiveDowntimeMinutes: dossier.payload.effectiveDowntimeMinutes,
      uptimePct: dossier.payload.uptimePct,
      creditPct: dossier.payload.creditPct,
      estimatedCreditUsd: dossier.payload.estimatedCreditUsd,
      claimDeadlineIso: dossier.payload.claimDeadlineIso,
      sealedAt: dossier.payload.sealedAt,
      note: "Sealed locally in browser memory with SHA-256. No external billing portal was contacted.",
    };
  }

  /**
   * Verify the newest sealed dossier (or an explicit copy) for 1-byte tampering.
   */
  async verifyLatestDossier(candidate = null) {
    const target = candidate || this.sealedDossiers[0];
    if (!target) {
      return { ok: false, reason: "No sealed dossier exists yet." };
    }
    const res = await verifyClaimDossier(target);
    return { ok: true, claimId: target.claimId, ...res };
  }

  /**
   * Run the privacy egress guard against a sample peer request string.
   */
  checkPeerEgress(queryText) {
    return inspectPeerEgress(queryText, this.privateVault);
  }
}

export class App {
  static page = new OutageBenchPage();

  static PUBLIC_CATALOG() {
    return SLA_PROVIDERS.map((p) => ({ ...p }));
  }

  static mountDom() {
    if (typeof document === "undefined") {
      return;
    }
    const page = App.page;

    const providerSelect = document.querySelector("#provider-select");
    const monthInput = document.querySelector("#billing-month");
    const spendInput = document.querySelector("#vault-spend");
    const accountInput = document.querySelector("#vault-account");
    const notesInput = document.querySelector("#vault-notes");
    const scenarioButtons = document.querySelector("#preset-buttons");
    const eventList = document.querySelector("#event-list");
    const eventForm = document.querySelector("#add-event-form");
    const sealForm = document.querySelector("#seal-dossier-form");
    const sealStatus = document.querySelector("#seal-status");
    const dossierPanel = document.querySelector("#dossier-output");
    const timelineMount = document.querySelector("#telemetry-svg-mount");

    if (!providerSelect || !eventList) {
      return;
    }

    // Populate provider dropdown
    providerSelect.innerHTML = "";
    for (const p of SLA_PROVIDERS) {
      const opt = document.createElement("option");
      opt.value = p.id;
      opt.textContent = `${p.name} (${p.monthlyCommitmentPct}% SLA)`;
      providerSelect.append(opt);
    }

    // Populate preset scenario buttons
    if (scenarioButtons) {
      scenarioButtons.innerHTML = "";
      for (const s of PRESET_SCENARIOS) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "preset-chip";
        btn.dataset.scenario = s.id;
        btn.textContent = s.title.split("(")[0].trim();
        btn.title = s.summary;
        btn.addEventListener("click", () => {
          page.loadPresetScenario(s.id);
        });
        scenarioButtons.append(btn);
      }
    }

    providerSelect.addEventListener("change", () => {
      page.setContext({ providerId: providerSelect.value });
    });
    monthInput?.addEventListener("change", () => {
      page.setContext({ billingMonth: monthInput.value });
    });
    spendInput?.addEventListener("input", () => {
      const val = Number(spendInput.value);
      if (Number.isFinite(val) && val >= 0) {
        page.setPrivateVault({ monthlySpendUsd: val });
      }
    });
    accountInput?.addEventListener("input", () => {
      page.setPrivateVault({ accountMask: accountInput.value });
    });
    notesInput?.addEventListener("input", () => {
      page.setPrivateVault({ internalNotes: notesInput.value });
    });

    eventForm?.addEventListener("submit", (e) => {
      e.preventDefault();
      const fd = new FormData(eventForm);
      const res = page.addIncidentEvent({
        title: String(fd.get("title") || ""),
        startIso: String(fd.get("startIso") || ""),
        endIso: String(fd.get("endIso") || ""),
        classification: String(fd.get("classification") || "qualifying_outage"),
        evidenceRef: String(fd.get("evidenceRef") || ""),
      });
      const feedback = document.querySelector("#event-form-feedback");
      if (feedback) {
        feedback.textContent = res.ok
          ? `Added "${res.addedEvent.title}" (${res.addedEvent.durationMinutes} min).`
          : `Could not add event: ${res.reason}`;
        feedback.dataset.state = res.ok ? "ok" : "error";
      }
      if (res.ok) {
        eventForm.reset();
      }
    });

    sealForm?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = new FormData(sealForm);
      const res = await page.sealClaimDossier({
        claimantName: String(fd.get("claimantName") || ""),
        claimantEmail: String(fd.get("claimantEmail") || ""),
        includePrivateNotes: fd.get("includePrivateNotes") === "on",
        expectedVersion: page.version,
      });
      if (sealStatus) {
        sealStatus.textContent = res.ok
          ? `Sealed ${res.claimId} · SHA-256 ${res.sha256.slice(0, 16)}…`
          : `Refused: ${res.reason}`;
        sealStatus.dataset.state = res.ok ? "ok" : "error";
      }
    });

    function render() {
      const audit = page.getCurrentAudit();
      providerSelect.value = page.providerId;
      if (monthInput) monthInput.value = page.billingMonth;
      if (spendInput && document.activeElement !== spendInput) {
        spendInput.value = String(page.privateVault.monthlySpendUsd);
      }
      if (accountInput && document.activeElement !== accountInput) {
        accountInput.value = page.privateVault.accountMask;
      }
      if (notesInput && document.activeElement !== notesInput) {
        notesInput.value = page.privateVault.internalNotes;
      }

      // Highlight active scenario chip if matching
      if (scenarioButtons) {
        for (const chip of scenarioButtons.querySelectorAll(".preset-chip")) {
          const preset = getPresetById(chip.dataset.scenario);
          const isMatch = preset && preset.providerId === page.providerId && page.events.length === preset.events.length;
          chip.classList.toggle("active", Boolean(isMatch));
        }
      }

      if (!audit.ok) {
        return;
      }

      // Update metric cards
      const setText = (sel, val) => {
        const el = document.querySelector(sel);
        if (el) el.textContent = val;
      };
      setText("#metric-uptime", `${audit.uptimePct.toFixed(4)}%`);
      setText("#metric-commitment", `SLA commitment ${audit.monthlyCommitmentPct}%`);
      setText("#metric-downtime", `${audit.effectiveDowntimeMinutes} min`);
      setText(
        "#metric-downtime-sub",
        `-${audit.overlapDeductedMinutes}m overlap · -${audit.excludedMaintenanceMinutes}m maintenance`
      );
      setText("#metric-tier", `${audit.creditPct}%`);
      setText("#metric-tier-sub", audit.slaBreached ? "SLA BREACHED · ELIGIBLE" : "Within SLA target");
      setText(
        "#metric-credit",
        audit.estimatedCreditUsd !== null ? `$${audit.estimatedCreditUsd.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : "—"
      );
      setText("#metric-deadline", `File by ${audit.claimDeadlineIso}`);
      setText("#workbench-version-badge", `State v${page.version}`);

      const slaLink = document.querySelector("#official-sla-link");
      if (slaLink) {
        slaLink.href = audit.officialUrl;
        slaLink.textContent = `${audit.providerName} Official SLA Terms ↗`;
      }

      const tierCard = document.querySelector("#metric-tier-card");
      if (tierCard) {
        tierCard.dataset.breached = audit.slaBreached ? "true" : "false";
      }

      // Render SVG 30-day flight-recorder strip
      if (timelineMount) {
        timelineMount.innerHTML = renderTimelineSvg(audit);
      }

      // Render event ledger
      eventList.innerHTML = "";
      if (!audit.events.length) {
        const empty = document.createElement("li");
        empty.className = "event-empty";
        empty.textContent = "No outage events logged for this billing month. Load a preset or add an event below.";
        eventList.append(empty);
      } else {
        for (const evt of audit.events) {
          const li = document.createElement("li");
          li.className = `event-row event-${evt.classification}`;
          const badgeLabel =
            evt.classification === "qualifying_outage"
              ? "QUALIFYING"
              : evt.classification === "planned_maintenance"
              ? "EXCLUDED · MAINT"
              : "EXCLUDED · FORCE MAJ.";

          const mainDiv = document.createElement("div");
          mainDiv.className = "event-row-main";

          const topDiv = document.createElement("div");
          topDiv.className = "event-row-top";
          const badgeSpan = document.createElement("span");
          badgeSpan.className = "event-badge";
          badgeSpan.textContent = badgeLabel;
          const titleStrong = document.createElement("strong");
          titleStrong.textContent = evt.title;
          const durSpan = document.createElement("span");
          durSpan.className = "mono event-dur";
          durSpan.textContent = `${evt.durationMinutes} min`;
          topDiv.append(badgeSpan, titleStrong, durSpan);

          const metaDiv = document.createElement("div");
          metaDiv.className = "event-meta mono";
          metaDiv.textContent = `${evt.startIso} → ${evt.endIso}`;
          mainDiv.append(topDiv, metaDiv);

          if (evt.evidenceRef) {
            const refDiv = document.createElement("div");
            refDiv.className = "event-ref";
            refDiv.textContent = `Source: ${evt.evidenceRef}`;
            mainDiv.append(refDiv);
          }

          li.append(mainDiv);
          const delBtn = document.createElement("button");
          delBtn.type = "button";
          delBtn.className = "icon-btn";
          delBtn.setAttribute("aria-label", `Remove ${evt.title}`);
          delBtn.textContent = "×";
          delBtn.addEventListener("click", () => page.removeIncidentEvent(evt.id));
          li.append(delBtn);
          eventList.append(li);
        }
      }

      // Render latest sealed dossier + 1-byte tamper test
      if (dossierPanel) {
        if (!page.sealedDossiers.length) {
          dossierPanel.innerHTML = `<p class="muted-note">No SHA-256 dossier sealed yet. Seal one from this form or ask the agent assistant below (triggers browser confirmation).</p>`;
        } else {
          const latest = page.sealedDossiers[0];
          dossierPanel.innerHTML = `
            <div class="receipt-card">
              <div class="receipt-header">
                <span class="receipt-id mono">${escapeHtml(latest.claimId)}</span>
                <span class="receipt-pill verified" id="receipt-verify-badge">SHA-256 VERIFIED</span>
              </div>
              <div class="receipt-hash mono">SHA-256: ${escapeHtml(latest.sha256)}</div>
              <div class="receipt-meta">
                <span>${escapeHtml(latest.payload.providerName)} · ${escapeHtml(latest.payload.billingMonth)}</span>
                <span class="mono">${latest.payload.creditPct}% credit ($${Number(latest.payload.estimatedCreditUsd || 0).toFixed(2)})</span>
              </div>
              <div class="receipt-actions">
                <button type="button" class="btn-secondary" id="btn-verify-clean">Verify Integrity</button>
                <button type="button" class="btn-secondary" id="btn-tamper-test">Simulate 1-Byte Tamper</button>
                <button type="button" class="btn-secondary" id="btn-copy-markdown">Copy Claim Markdown</button>
                <button type="button" class="btn-secondary" id="btn-download-json">Download JSON Receipt</button>
              </div>
              <pre class="receipt-preview" id="receipt-markdown-preview">${escapeHtml(latest.markdownTicket)}</pre>
            </div>
          `;

          dossierPanel.querySelector("#btn-verify-clean")?.addEventListener("click", async () => {
            const check = await page.verifyLatestDossier();
            const badge = dossierPanel.querySelector("#receipt-verify-badge");
            if (badge) {
              badge.textContent = check.valid ? "SHA-256 VERIFIED · INTACT" : "TAMPER DETECTED";
              badge.className = `receipt-pill ${check.valid ? "verified" : "tampered"}`;
            }
          });

          dossierPanel.querySelector("#btn-tamper-test")?.addEventListener("click", async () => {
            const forged = structuredClone(latest);
            forged.payload.creditPct = Math.min(100, forged.payload.creditPct + 1);
            const check = await page.verifyLatestDossier(forged);
            const badge = dossierPanel.querySelector("#receipt-verify-badge");
            if (badge) {
              badge.textContent = check.valid
                ? "UNEXPECTED PASS"
                : `1-BYTE TAMPER CAUGHT (hash ${check.computedHash.slice(0, 10)}… ≠ ${check.expectedHash.slice(0, 10)}…)`;
              badge.className = "receipt-pill tampered";
            }
          });

          dossierPanel.querySelector("#btn-copy-markdown")?.addEventListener("click", async (ev) => {
            try {
              await navigator.clipboard.writeText(latest.markdownTicket);
              ev.currentTarget.textContent = "Copied Markdown";
              setTimeout(() => {
                ev.currentTarget.textContent = "Copy Claim Markdown";
              }, 1600);
            } catch {
              ev.currentTarget.textContent = "Copy unavailable";
            }
          });

          dossierPanel.querySelector("#btn-download-json")?.addEventListener("click", () => {
            const blob = new Blob([JSON.stringify(latest, null, 2)], { type: "application/json" });
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = `${latest.claimId}.json`;
            a.click();
            URL.revokeObjectURL(url);
          });
        }
      }
    }

    page.subscribe(render);
    render();
  }
}

function escapeHtml(text) {
  return String(text ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => App.mountDom());
  } else {
    App.mountDom();
  }
}
