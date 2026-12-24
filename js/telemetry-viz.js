/**
 * Precision SVG visualizers for OutageBench:
 * 1. 30-day Flight-Recorder SLA Telemetry Strip & Tier Gauge
 * 2. 4-Agent Neuro SAN + Cross-Origin Peer Topology Diagram
 *
 * Pure string-based SVG builders with zero third-party chart libraries.
 */

import { parseBillingMonth } from "./sla-engine.js";

/**
 * Render an interactive-grade SVG telemetry strip showing qualifying outage blocks,
 * excluded maintenance blocks, and the SLA availability threshold meter.
 *
 * @param {object} audit Result of evaluateSlaAudit()
 * @returns {string} SVG markup
 */
export function renderTimelineSvg(audit) {
  const monthInfo = parseBillingMonth(audit.billingMonth);
  const days = monthInfo.ok ? monthInfo.days : 30;
  const startMs = monthInfo.ok ? monthInfo.monthStartMs : Date.UTC(2026, 10, 1);
  const spanMs = Math.max(1, (monthInfo.ok ? monthInfo.monthEndMs : Date.UTC(2026, 11, 1)) - startMs);

  const width = 680;
  const height = 152;
  const padX = 20;
  const trackW = width - padX * 2;
  const trackY = 36;
  const trackH = 32;

  const dayTicks = [];
  for (let d = 1; d <= days; d += 1) {
    const x = padX + ((d - 1) / days) * trackW;
    const isMajor = d === 1 || d % 5 === 0 || d === days;
    dayTicks.push(
      `<line x1="${x.toFixed(1)}" y1="${trackY + trackH}" x2="${x.toFixed(1)}" y2="${trackY + trackH + (isMajor ? 8 : 4)}" stroke="#94A3B8" stroke-width="${isMajor ? 1.2 : 0.7}"/>`
    );
    if (isMajor) {
      dayTicks.push(
        `<text x="${x.toFixed(1)}" y="${trackY + trackH + 20}" fill="#4D5E75" font-size="10" font-family="ui-monospace, monospace" text-anchor="${d === days ? "end" : "start"}">D${String(d).padStart(2, "0")}</text>`
      );
    }
  }

  const eventRects = [];
  for (const evt of audit.events || []) {
    const s = Date.parse(evt.startIso);
    const e = Date.parse(evt.endIso);
    if (!Number.isFinite(s) || !Number.isFinite(e)) continue;
    const x1 = padX + Math.max(0, Math.min(1, (s - startMs) / spanMs)) * trackW;
    const x2 = padX + Math.max(0, Math.min(1, (e - startMs) / spanMs)) * trackW;
    const w = Math.max(4, x2 - x1);
    const isQual = evt.classification === "qualifying_outage";
    const fill = isQual ? "#C83E2B" : "#D97706";
    const opacity = isQual ? "0.9" : "0.75";
    eventRects.push(
      `<rect x="${x1.toFixed(1)}" y="${trackY + 3}" width="${w.toFixed(1)}" height="${trackH - 6}" rx="2" fill="${fill}" opacity="${opacity}"><title>${escapeXml(evt.title)} (${evt.durationMinutes} min · ${evt.classification})</title></rect>`
    );
  }

  // Availability gauge bar (scale 98.0% to 100.0%)
  const gaugeY = 104;
  const gaugeH = 14;
  const minScale = 98.0;
  const normUptime = Math.max(0, Math.min(1, (audit.uptimePct - minScale) / (100 - minScale)));
  const normCommit = Math.max(0, Math.min(1, (audit.monthlyCommitmentPct - minScale) / (100 - minScale)));
  const fillW = Math.max(4, normUptime * trackW);
  const commitX = padX + normCommit * trackW;
  const gaugeColor = audit.slaBreached ? "#C83E2B" : "#1A7F5A";

  return `
<svg viewBox="0 0 ${width} ${height}" width="100%" role="img" aria-label="Monthly SLA outage timeline and availability gauge for ${escapeXml(audit.providerName)}">
  <rect x="0" y="0" width="${width}" height="${height}" rx="8" fill="#F8FAFC" stroke="#D5DDE7"/>
  <text x="${padX}" y="22" fill="#0F1B2D" font-size="11.5" font-weight="600" font-family="system-ui, sans-serif">
    ${escapeXml(audit.billingMonth)} TELEMETRY STRIP · ${audit.totalMonthMinutes.toLocaleString("en-US")} TOTAL MIN
  </text>
  <g transform="translate(${width - 235}, 12)">
    <rect x="0" y="1" width="10" height="10" rx="2" fill="#C83E2B"/>
    <text x="15" y="10" fill="#4D5E75" font-size="10" font-family="system-ui, sans-serif">Qualifying Outage</text>
    <rect x="115" y="1" width="10" height="10" rx="2" fill="#D97706"/>
    <text x="130" y="10" fill="#4D5E75" font-size="10" font-family="system-ui, sans-serif">Excluded Maint.</text>
  </g>

  <rect x="${padX}" y="${trackY}" width="${trackW}" height="${trackH}" rx="4" fill="#E6EEF5" stroke="#CBD5E1"/>
  ${eventRects.join("\n  ")}
  ${dayTicks.join("\n  ")}

  <text x="${padX}" y="${gaugeY - 6}" fill="#4D5E75" font-size="10.5" font-weight="600" font-family="system-ui, sans-serif">
    OBSERVED AVAILABILITY vs. SLA COMMITMENT (${audit.monthlyCommitmentPct}%)
  </text>
  <text x="${width - padX}" y="${gaugeY - 6}" fill="${gaugeColor}" font-size="11" font-weight="700" font-family="ui-monospace, monospace" text-anchor="end">
    ${audit.uptimePct.toFixed(4)}% · ${audit.creditPct}% CREDIT TIER
  </text>

  <rect x="${padX}" y="${gaugeY}" width="${trackW}" height="${gaugeH}" rx="4" fill="#E2E8F0"/>
  <rect x="${padX}" y="${gaugeY}" width="${fillW.toFixed(1)}" height="${gaugeH}" rx="4" fill="${gaugeColor}"/>
  <line x1="${commitX.toFixed(1)}" y1="${gaugeY - 3}" x2="${commitX.toFixed(1)}" y2="${gaugeY + gaugeH + 3}" stroke="#0F1B2D" stroke-width="2" stroke-dasharray="3,2"/>
  <text x="${padX}" y="${gaugeY + 28}" fill="#64748B" font-size="9.5" font-family="ui-monospace, monospace">98.0%</text>
  <text x="${(padX + trackW / 2).toFixed(1)}" y="${gaugeY + 28}" fill="#64748B" font-size="9.5" font-family="ui-monospace, monospace" text-anchor="middle">99.0%</text>
  <text x="${(padX + trackW).toFixed(1)}" y="${gaugeY + 28}" fill="#64748B" font-size="9.5" font-family="ui-monospace, monospace" text-anchor="end">100.0%</text>
</svg>`.trim();
}

/**
 * Render the live 4-agent Neuro SAN + Cross-Origin Peer topology graph.
 *
 * @param {string} [activeNode="sla_concierge"]
 * @param {string} [statusLabel="Ready · 4 local agents + 1 verified HTTPS peer"]
 * @returns {string} SVG markup
 */
export function renderTopologySvg(activeNode = "sla_concierge", statusLabel = "Ready · 4 local agents + 1 verified HTTPS peer") {
  const nodes = [
    { id: "sla_concierge", label: "sla_concierge", sub: "Front Agent · CRUSE", x: 180, y: 34, w: 176, h: 46, kind: "front" },
    { id: "uptime_auditor", label: "uptime_auditor", sub: "Read Actions (Bridge)", x: 18, y: 124, w: 150, h: 46, kind: "read" },
    { id: "incident_scribe", label: "incident_scribe", sub: "Write Actions", x: 193, y: 124, w: 150, h: 46, kind: "write" },
    { id: "claim_sealer", label: "claim_sealer", sub: "Irreversible · SHA-256", x: 368, y: 124, w: 150, h: 46, kind: "irreversible" },
    { id: "pricing_beacon", label: "Pricing Beacon", sub: "Cross-Origin Peer (Consent)", x: 155, y: 214, w: 226, h: 44, kind: "peer" },
  ];

  const edges = [
    { from: "sla_concierge", to: "uptime_auditor", x1: 225, y1: 80, x2: 93, y2: 124 },
    { from: "sla_concierge", to: "incident_scribe", x1: 268, y1: 80, x2: 268, y2: 124 },
    { from: "sla_concierge", to: "claim_sealer", x1: 311, y1: 80, x2: 443, y2: 124 },
    { from: "sla_concierge", to: "pricing_beacon", x1: 268, y1: 80, x2: 268, y2: 214, dashed: true },
  ];

  const edgeMarkup = edges
    .map((e) => {
      const lit = activeNode === e.to;
      return `<line x1="${e.x1}" y1="${e.y1}" x2="${e.x2}" y2="${e.y2}" stroke="${lit ? "#0B4F6C" : "#94A3B8"}" stroke-width="${lit ? 2.5 : 1.3}" ${e.dashed ? 'stroke-dasharray="5,4"' : ""}/>`;
    })
    .join("\n  ");

  const nodeMarkup = nodes
    .map((n) => {
      const isActive = activeNode === n.id;
      const border = isActive
        ? "#0B4F6C"
        : n.kind === "irreversible"
        ? "#C83E2B"
        : n.kind === "peer"
        ? "#1A7F5A"
        : "#CBD5E1";
      const bg = isActive ? "#E6F2F7" : "#FFFFFF";
      return `
  <g>
    <rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="7" fill="${bg}" stroke="${border}" stroke-width="${isActive ? 2.4 : 1.3}"/>
    <text x="${n.x + n.w / 2}" y="${n.y + 20}" fill="#0F1B2D" font-size="11.5" font-weight="700" font-family="ui-monospace, monospace" text-anchor="middle">${escapeXml(n.label)}</text>
    <text x="${n.x + n.w / 2}" y="${n.y + 35}" fill="#4D5E75" font-size="9.5" font-family="system-ui, sans-serif" text-anchor="middle">${escapeXml(n.sub)}</text>
  </g>`;
    })
    .join("");

  return `
<svg viewBox="0 0 536 284" width="100%" role="img" aria-label="OutageBench 4-agent Neuro SAN network topology">
  <rect x="0" y="0" width="536" height="284" rx="8" fill="#F8FAFC" stroke="#D5DDE7"/>
  <text x="16" y="20" fill="#4D5E75" font-size="10.5" font-weight="600" font-family="ui-monospace, monospace">${escapeXml(statusLabel)}</text>
  ${edgeMarkup}
  ${nodeMarkup}
</svg>`.trim();
}

function escapeXml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}
