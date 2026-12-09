import type { NetworkContextSnapshot } from './aiContext.ts';

export type { NetworkContextSnapshot };

export type FallbackReason =
  | 'not_configured'
  | 'api_error'
  | 'timeout'
  | 'empty_response';

export interface ChatTurn {
  role: string;
  content: string;
}

type IntentType =
  | 'capability'
  | 'drilldown'
  | 'inventory'
  | 'facility_comparison'
  | 'stockout'
  | 'expiry'
  | 'redistribution'
  | 'procurement'
  | 'network_summary'
  | 'greeting'
  | 'clarify';

interface ConversationMemory {
  lastIntent: IntentType | null;
  lastMedicine: string | null;
  lastFacility: string | null;
  lastFacilities: string[];
  lastTurnSummary: string | null;
}

function matchFacilitiesInText(text: string, ctx: NetworkContextSnapshot): string[] {
  const q = text.toLowerCase();
  const matched: string[] = [];
  for (const f of ctx.facilities ?? []) {
    const code = f.code.toLowerCase();
    const shortLower = f.shortName.toLowerCase();
    const nameLower = f.name.toLowerCase();
    const letter = code.replace('fac-', '');
    if (
      q.includes(nameLower) ||
      (shortLower.length >= 3 && q.includes(shortLower)) ||
      q.includes(code) ||
      (letter && q.includes(`facility ${letter}`))
    ) {
      matched.push(f.name);
    }
  }
  return matched;
}

function matchMedicineInText(text: string, ctx: NetworkContextSnapshot): string | null {
  const q = text.toLowerCase();
  for (const m of ctx.medicines ?? []) {
    const medLower = m.name.toLowerCase();
    const codeLower = m.code.toLowerCase();
    const firstWord = medLower.split(' ')[0];
    if (
      q.includes(medLower) ||
      q.includes(codeLower) ||
      (firstWord.length >= 4 && q.includes(firstWord)) ||
      (m.scenarioAlias && q.includes(m.scenarioAlias.toLowerCase()))
    ) {
      return m.name;
    }
  }
  for (const p of ctx.stockoutPredictions ?? []) {
    const medLower = p.medicine.toLowerCase();
    const firstWord = medLower.split(' ')[0];
    if (
      q.includes(medLower) ||
      (firstWord.length >= 4 && q.includes(firstWord)) ||
      (p.alias && q.includes(p.alias.toLowerCase()))
    ) {
      return p.medicine;
    }
  }
  return null;
}

function detectBaseIntent(question: string): IntentType | null {
  const q = question.toLowerCase().trim();

  // Hypothetical / conditional capability questions ("If I add everything, can you...")
  if (
    /(\bif i add\b|\bonce i add\b|\bwhen i add\b|\bafter i add\b|\bif we add\b|\bcan you give me\b|\bwill you be able\b|\bwhat can you\b|\bhow do you work\b|\bhow does dawai\b)/.test(
      q
    ) &&
    (q.includes('summary') ||
      q.includes('report') ||
      q.includes('predict') ||
      q.includes('help') ||
      q.includes('everything') ||
      q.includes('data') ||
      q.includes('do'))
  ) {
    return 'capability';
  }

  // Deep explanation / follow-up elaboration
  if (
    /^(why|how|explain|elaborate|details|more details|break it down|tell me more)\b/.test(q) ||
    /\b(explain in detail|more detail|how did you calculate|how was that calculated|explain those|explain that|show assumptions|why is that)\b/.test(
      q
    )
  ) {
    return 'drilldown';
  }

  // Complete network report / comparison
  if (
    /\b(complete healthcare network report|complete network report|whole summary|full report|executive summary|network report|network overview|summarize.*risks|everything)\b/.test(
      q
    ) &&
    !q.includes('inventory summary')
  ) {
    return 'network_summary';
  }

  if (
    /\b(compare|comparison|all connected facilities|across facilities|facility performance|each facility|all hospitals)\b/.test(
      q
    )
  ) {
    return 'facility_comparison';
  }

  // Expiry & FEFO
  if (/\b(expir\w*|wastage|waste|fefo|shelf[- ]life|redistributed first)\b/.test(q)) {
    return 'expiry';
  }

  // Procurement & Reorder
  if (/\b(procur\w*|reorder\w*|purchase orders?|suppliers?|lead times?|buy)\b|\b(orders.*urgent|urgent.*orders)\b/.test(q)) {
    return 'procurement';
  }

  // Redistribution & Surplus
  if (
    /\b(redistribut\w*|transfers?|surplus|excess|extra stock|need additional stock|which facilities need)\b/.test(
      q
    )
  ) {
    return 'redistribution';
  }

  // Stockout prediction
  if (
    /\b(run out|running out|stock-?outs?|deplet\w*|days remain\w*|days left|most critical|shortages?|forecasts?|predict\w*)\b/.test(
      q
    )
  ) {
    return 'stockout';
  }

  // Inventory summary & stock lookups
  if (
    /\b(inventory|highest stock|most stock|lowest stock|insufficient stock|how much medicine|available across|available stock|stock level|stock balance|batches|medicines do we have)\b/.test(
      q
    )
  ) {
    return 'inventory';
  }

  if (/^(hi|hello|hey|good morning|good afternoon|thanks|thank you)\b/.test(q)) {
    return 'greeting';
  }

  return null;
}

function extractConversationMemory(
  history: ChatTurn[],
  ctx: NetworkContextSnapshot
): ConversationMemory {
  const memory: ConversationMemory = {
    lastIntent: null,
    lastMedicine: null,
    lastFacility: null,
    lastFacilities: [],
    lastTurnSummary: null,
  };

  // Scan prior turns chronologically (excluding the latest user prompt)
  const prior = history.slice(0, -1);
  for (const turn of prior) {
    const med = matchMedicineInText(turn.content, ctx);
    if (med) memory.lastMedicine = med;

    const facs = matchFacilitiesInText(turn.content, ctx);
    if (facs.length === 1) {
      memory.lastFacility = facs[0];
      memory.lastFacilities = facs;
    } else if (facs.length > 1) {
      memory.lastFacilities = facs;
    }

    if (turn.role === 'user') {
      const intent = detectBaseIntent(turn.content);
      if (intent && intent !== 'drilldown' && intent !== 'greeting') {
        memory.lastIntent = intent;
      }
    } else if (turn.role === 'assistant') {
      memory.lastTurnSummary = turn.content.slice(0, 400);
    }
  }

  return memory;
}

function formatLimitationsSection(ctx: NetworkContextSnapshot): string[] {
  const rp = ctx.dataStatus.reportingPeriod;
  const periodLine =
    rp.startDate && rp.endDate
      ? `${rp.startDate} to ${rp.endDate} (${rp.totalRecords} dispensing records, ${rp.totalUnitsConsumed.toLocaleString()} units consumed)`
      : 'No consumption reporting period recorded yet';

  const lines = [
    '### Data Scope, Limitations & Governance',
    `- **Scope & Role:** ${ctx.scope.scopeLabel} · Signed in as **${ctx.scope.userRole}** (as of ${ctx.asOfDate}).`,
    `- **Reporting Period:** ${periodLine}.`,
  ];

  if (ctx.dataStatus.dataLimitations.length > 0) {
    lines.push(
      `- **Data Limitations:** ${ctx.dataStatus.dataLimitations.join(' ')}`
    );
  }

  lines.push(
    ctx.scope.canApproveTransfers
      ? '- **Advisory Governance:** All recommendations are computed from recorded values and forecasting models; manual review and approval are required before executing transfers or purchase orders.'
      : `- **Permissions & Governance:** Recommendations are advisory only. Your current role (**${ctx.scope.userRole}**) can propose transfers and draft purchase orders, while final authorization requires a Hospital Administrator or Supply Chain Manager.`
  );

  return lines;
}

function formatFallbackFooter(reason?: FallbackReason): string {
  if (!reason) return '';
  const detail =
    reason === 'not_configured'
      ? 'Gemini API is not configured on the server (`GEMINI_API_KEY` is missing or placeholder).'
      : reason === 'timeout'
      ? 'The Gemini API request timed out before returning a response.'
      : reason === 'api_error'
      ? 'The Gemini API returned an error or is currently unreachable.'
      : 'Gemini returned an empty response.';
  return `\n\n---\n*Transparency Notice: ${detail} This response was generated deterministically by the **DAWAI Live Network Engine** from your backend database.*`;
}

function buildCapabilityResponse(ctx: NetworkContextSnapshot): string {
  const facCount = ctx.facilities.length;
  const medCount = ctx.medicines.length;
  const batchCount = ctx.batches.length;
  const consCount = ctx.dataStatus.reportingPeriod.totalRecords;

  const lines = [
    '### Yes — Comprehensive Network Reporting Readiness',
    '',
    'Absolutely! Once you add your healthcare facilities, medicines, stock batches, consumption records, and other operational data, I can generate a comprehensive network-wide report covering **inventory health, stock availability, stockout risks, expiry risks, surplus stock, redistribution opportunities, procurement requirements, and facility performance**.',
    '',
    '### Current Live Database Status',
    `| Data Module | Currently Recorded | Required For |`,
    `| --- | --- | --- |`,
    `| Healthcare Facilities | **${facCount}** | Facility comparison, transit hours & safety thresholds |`,
    `| Medicine Catalog | **${medCount}** | Lead times, suppliers, unit cost & storage tracking |`,
    `| Stock Batches | **${batchCount}** | Available/reserved stock & FEFO expiry monitoring |`,
    `| Daily Consumption Logs | **${consCount}** | 14-day demand rate, days remaining & reorder dates |`,
    `| Transfers & Purchase Orders | **${ctx.transferHistory.length}** transfers · **${ctx.purchaseOrders.length}** POs | Inbound supply adjustments & audit tracking |`,
    '',
    '### Recommended Next Steps',
  ];

  if (ctx.dataStatus.isEmpty) {
    lines.push(
      '1. Add at least one healthcare facility in **Network & Admin** (add 2+ facilities to unlock inter-facility redistribution).',
      '2. Register medicines in **Inventory** with supplier lead times and unit costs.',
      '3. Receive initial stock batches with batch numbers and expiry dates.',
      '4. Record daily dispensing history (at least **3–7+ days** per facility-medicine pair for reliable stockout forecasting).'
    );
  } else {
    lines.push(
      `Your database already has **${facCount} facility/facilities**, **${medCount} medicine(s)**, **${batchCount} batch(es)**, and **${consCount} consumption log(s)**.`,
      'You can ask me right now for a **complete healthcare network report**, or ask targeted questions about inventory, stockouts, expiry, redistribution, or procurement.'
    );
  }

  return lines.join('\n');
}

function buildEmptyDatabaseResponse(
  intent: IntentType,
  question: string,
  ctx: NetworkContextSnapshot
): string {
  const topicNeedMap: Record<string, string> = {
    inventory: 'at least one healthcare facility, medicine master records, and active stock batches',
    stockout:
      'healthcare facilities, medicines, stock batches, and daily consumption history (at least 3 days per item for forecasting)',
    expiry: 'medicines and active stock batches with manufacturing and expiry dates',
    redistribution:
      'at least two connected facilities with stock batches and consumption records to match surplus against shortages',
    procurement:
      'medicines (including supplier lead times), stock batches with safety thresholds, and consumption history',
    facility_comparison: 'two or more connected healthcare facilities with recorded stock batches',
    network_summary:
      'facilities, medicines, stock batches, and daily consumption records',
  };

  const needed =
    topicNeedMap[intent] ??
    'facilities, medicines, stock batches, and daily consumption records';

  return [
    '### No Operational Data Available Yet',
    '',
    `I cannot answer "${question.slice(0, 120)}" with live figures because your DAWAI database currently contains **0 healthcare facilities, 0 medicines, 0 stock batches, and 0 consumption records**.`,
    '',
    'To generate accurate, non-fabricated insights for this request, DAWAI needs real records for:',
    `- ${needed}.`,
    '',
    '### What To Add First',
    '1. Open **Network & Admin** to register your hospitals or clinics.',
    '2. Open **Inventory** to add medicines, receive stock batches (with expiry dates and safety thresholds), and log daily consumption.',
    '3. Return here once saved—every summary, table, and prediction will compute strictly from your real operational records.',
    '',
    ...formatLimitationsSection(ctx),
  ].join('\n');
}

function buildInventoryReply(
  question: string,
  targetFacility: string | null,
  targetMedicine: string | null,
  ctx: NetworkContextSnapshot
): string {
  const q = question.toLowerCase();
  const scopeFacs = targetFacility
    ? ctx.facilities.filter((f) => f.name === targetFacility)
    : ctx.facilities;
  const scopePreds = ctx.stockoutPredictions.filter(
    (p) => (!targetFacility || p.facility === targetFacility) && (!targetMedicine || p.medicine === targetMedicine)
  );
  const scopeMeds = targetMedicine
    ? ctx.medicines.filter((m) => m.name === targetMedicine)
    : ctx.medicines;

  if (ctx.medicines.length === 0 && ctx.facilities.length > 0) {
    return [
      '### Facilities Registered — Medicine Catalog Empty',
      '',
      `You currently have **${ctx.facilities.length} facility/facilities** registered (${ctx.facilities
        .map((f) => f.name)
        .join(', ')}), but **0 medicines** and **0 stock batches** have been added yet.`,
      '',
      '### Next Action',
      '- Open **Inventory** to add your medicine catalog and receive initial stock batches.',
      '',
      ...formatLimitationsSection(ctx),
    ].join('\n');
  }

  // Specific sub-intent: highest stock
  if (q.includes('highest stock') || q.includes('most stock') || q.includes('top stock')) {
    const sortedMeds = [...scopeMeds].sort(
      (a, b) => b.networkAvailableStock - a.networkAvailableStock
    );
    const totalAvail = sortedMeds.reduce((s, m) => s + m.networkAvailableStock, 0);

    return [
      `### Highest Stock Medicines (${targetFacility ?? ctx.scope.scopeLabel})`,
      '',
      sortedMeds.length > 0 && totalAvail > 0
        ? `**${sortedMeds[0].name}** currently holds the highest stock at **${sortedMeds[0].networkAvailableStock.toLocaleString()} ${sortedMeds[0].unit}** across **${sortedMeds[0].facilitiesHoldingCount}** facility/facilities.`
        : 'All registered medicines currently have **0 recorded units** on hand (no batches received yet).',
      '',
      '| Medicine | Category | Available Stock | Reserved | Facilities |',
      '| --- | --- | --- | --- | --- |',
      ...sortedMeds.slice(0, 10).map(
        (m) =>
          `| ${m.name} | ${m.category} | **${m.networkAvailableStock.toLocaleString()} ${m.unit}** | ${m.networkReservedStock.toLocaleString()} | ${m.facilitiesHoldingCount} |`
      ),
      '',
      ...formatLimitationsSection(ctx),
    ].join('\n');
  }

  // Specific sub-intent: facilities with insufficient / low stock
  if (q.includes('insufficient') || q.includes('below safety') || q.includes('low stock')) {
    const lowRows = scopePreds.filter(
      (p) => p.stock < p.safetyMin || p.risk === 'Critical' || p.risk === 'High'
    );
    return [
      '### Facilities with Insufficient or Below-Threshold Stock',
      '',
      lowRows.length > 0
        ? `**${new Set(lowRows.map((r) => r.facility)).size} facility/facilities** have **${lowRows.length}** item(s) below safety thresholds or at elevated shortage risk:`
        : 'No facilities currently hold tracked stock below their configured safety thresholds.',
      '',
      ...(lowRows.length > 0
        ? [
            '| Facility | Medicine | Available | Safety Min | Days Left | Risk |',
            '| --- | --- | --- | --- | --- | --- |',
            ...lowRows.slice(0, 12).map(
              (r) =>
                `| ${r.facility} | ${r.medicine} | ${r.stock} ${r.unit} | ${r.safetyMin} ${r.unit} | ${
                  r.dataSufficiency === 'insufficient' ? 'Insufficient history' : `${r.daysLeft}d`
                } | **${r.risk}** |`
            ),
            '',
          ]
        : []),
      ...formatLimitationsSection(ctx),
    ].join('\n');
  }

  // Complete inventory summary / how much medicine available
  const totalAvail = ctx.batches.reduce((s, b) => s + b.availableQuantity, 0);
  const totalReserved = ctx.batches.reduce((s, b) => s + b.reservedQuantity, 0);

  const lines = [
    `### Inventory Summary — ${targetMedicine ?? targetFacility ?? ctx.scope.scopeLabel}`,
    '',
    `Across **${scopeFacs.length} facility/facilities** and **${scopeMeds.length} medicine(s)**, there are **${totalAvail.toLocaleString()} available units** (${totalReserved.toLocaleString()} reserved) recorded across **${ctx.batches.length} batch(es)**.`,
    '',
  ];

  if (scopeMeds.length > 0) {
    lines.push(
      '#### Stock by Medicine (Recorded Balances)',
      '| Medicine | Available | Reserved | Supplier (Lead Time) | Batches |',
      '| --- | --- | --- | --- | --- |',
      ...scopeMeds.slice(0, 12).map((m) => {
        const medBatches = ctx.batches.filter((b) => b.medicineId === m.id);
        return `| ${m.name} | **${m.networkAvailableStock.toLocaleString()} ${m.unit}** | ${m.networkReservedStock.toLocaleString()} | ${m.supplierName} (${m.leadTimeDays}d) | ${medBatches.length} |`;
      }),
      ''
    );
  }

  if (scopePreds.length > 0) {
    lines.push(
      '#### Facility Breakdown',
      '| Facility | Medicine | Available | Safety Min | Forecast / Status |',
      '| --- | --- | --- | --- | --- |',
      ...scopePreds.slice(0, 12).map(
        (p) =>
          `| ${p.facility} | ${p.medicine} | ${p.stock} ${p.unit} | ${p.safetyMin} ${p.unit} | ${
            p.dataSufficiency === 'insufficient'
              ? `Insufficient consumption history (${p.historyDaysCount}d logged)`
              : `${p.daysLeft}d remaining (**${p.risk}**)`
          } |`
      ),
      ''
    );
  } else if (ctx.batches.length === 0) {
    if (scopeFacs.length > 0) {
      lines.push(
        '#### Registered Facilities (Awaiting Stock Batches)',
        '| Facility | Location / Type | Beds | Available Stock |',
        '| --- | --- | --- | --- |',
        ...scopeFacs.map(
          (f) =>
            `| **${f.name}** (\`${f.code}\`) | ${f.city} · ${f.type} | ${f.beds} | 0 units (no batches yet) |`
        ),
        ''
      );
    }
    lines.push(
      '- **Note:** Stock batches have not been added yet, so per-facility available stock is **0**.',
      ''
    );
  }

  lines.push(...formatLimitationsSection(ctx));
  return lines.join('\n');
}

function buildFacilityComparisonReply(
  targetFacilities: string[],
  ctx: NetworkContextSnapshot
): string {
  const facs =
    targetFacilities.length > 0
      ? ctx.facilities.filter((f) => targetFacilities.includes(f.name))
      : ctx.facilities;

  if (facs.length === 0) {
    return buildEmptyDatabaseResponse('facility_comparison', 'Compare facilities', ctx);
  }

  const best = [...facs].sort((a, b) => b.totalStock - a.totalStock)[0];
  const mostAtRisk = [...facs].sort((a, b) => b.criticalCount - a.criticalCount)[0];

  return [
    `### Facility Performance & Inventory Comparison (${facs.length} ${
      facs.length === 1 ? 'Facility' : 'Facilities'
    })`,
    '',
    facs.length === 1
      ? `Only **${facs[0].name}** (${facs[0].city}) is currently registered, holding **${facs[0].totalStock.toLocaleString()} available units** across **${facs[0].trackedMedicinesCount} tracked item(s)**. Add another facility to enable cross-facility comparisons and transfers.`
      : `**${best.name}** holds the highest total shelf stock (**${best.totalStock.toLocaleString()} units**). ${
          mostAtRisk.criticalCount > 0
            ? `**${mostAtRisk.name}** carries the highest critical risk count (**${mostAtRisk.criticalCount}** critical item(s)).`
            : 'No critical stockouts are currently flagged across these facilities.'
        }`,
    '',
    '| Facility | Type / Beds | Tracked Items | Available Stock | Safety Threshold | Health % | Critical | Expiring ≤45d |',
    '| --- | --- | --- | --- | --- | --- | --- | --- |',
    ...facs.map(
      (f) =>
        `| **${f.name}** (\`${f.code}\`) | ${f.type} (${f.beds} beds) | ${f.trackedMedicinesCount} | ${f.totalStock.toLocaleString()} | ${f.totalSafetyMin.toLocaleString()} | ${
          f.trackedMedicinesCount > 0 ? `${f.healthPercent}%` : 'N/A'
        } | ${f.criticalCount} | ${f.expiringBatchesCount} |`
    ),
    '',
    ...formatLimitationsSection(ctx),
  ].join('\n');
}

function buildStockoutReply(
  targetFacility: string | null,
  targetMedicine: string | null,
  ctx: NetworkContextSnapshot
): string {
  const scoped = ctx.stockoutPredictions.filter(
    (p) => (!targetFacility || p.facility === targetFacility) && (!targetMedicine || p.medicine === targetMedicine)
  );

  if (scoped.length === 0) {
    return [
      '### Stockout Forecast Status',
      '',
      targetMedicine || targetFacility
        ? `No active stock or prediction records match **${targetMedicine ?? targetFacility}** in the current scope.`
        : 'No batch inventory is recorded yet, so stockout forecasts cannot be generated.',
      '',
      ...formatLimitationsSection(ctx),
    ].join('\n');
  }

  const forecastable = scoped.filter((p) => p.dataSufficiency !== 'insufficient');
  const insufficientOnly = scoped.filter((p) => p.dataSufficiency === 'insufficient');
  const urgent = forecastable.filter(
    (p) => p.risk === 'Critical' || p.risk === 'High' || p.daysLeft <= 14
  );

  const lines = [
    `### Stockout Risk & Days Remaining (${targetMedicine ?? targetFacility ?? ctx.scope.scopeLabel})`,
    '',
  ];

  if (forecastable.length === 0) {
    lines.push(
      `All **${insufficientOnly.length}** tracked facility-medicine pair(s) have **insufficient consumption history (< 3 daily logs)**, so AI stockout dates and daily burn rates cannot be reliably estimated yet.`,
      ''
    );
  } else if (urgent.length > 0) {
    lines.push(
      `**${urgent.length} item(s)** face elevated or imminent stockout risk (led by **${urgent[0].medicine}** at **${urgent[0].facility}** with **${urgent[0].daysLeft} days remaining**).`,
      ''
    );
  } else {
    lines.push(
      `All **${forecastable.length}** forecasted item(s) currently hold safe coverage beyond 14 days (lowest coverage: **${forecastable[0].medicine}** at **${forecastable[0].facility}** with **${forecastable[0].daysLeft} days**).`,
      ''
    );
  }

  lines.push(
    '| Medicine | Facility | Stock (Recorded) | Avg Daily Use (Est.) | Days Left | Est. Stockout | Risk | History |',
    '| --- | --- | --- | --- | --- | --- | --- | --- |',
    ...scoped.slice(0, 12).map(
      (p) =>
        `| **${p.medicine}** | ${p.facility} | ${p.stock} ${p.unit} | ${
          p.dataSufficiency === 'insufficient' ? 'Insufficient data' : `${p.avgDailyUse}/d`
        } | ${p.dataSufficiency === 'insufficient' ? '—' : `**${p.daysLeft}d**`} | ${
          p.dataSufficiency === 'insufficient' ? 'Pending history' : p.estStockoutDate
        } | **${p.risk}** | ${p.historyDaysCount}d (${p.confidencePercent}% conf.) |`
    ),
    ''
  );

  const relatedTransfers = ctx.pendingRedistributionProposals.filter(
    (t) => (!targetMedicine || t.medicine === targetMedicine) && (!targetFacility || t.to === targetFacility)
  );
  if (relatedTransfers.length > 0) {
    lines.push(
      '#### Recommended Mitigation Transfers',
      ...relatedTransfers
        .slice(0, 5)
        .map(
          (t) =>
            `- **${t.id}**: Transfer **${t.qty} ${t.unit}** of **${t.medicine}** from ${t.from} → ${t.to} (extends coverage **${t.toDaysBefore}d → ${t.toDaysAfter}d**, batch \`${t.batch}\`).`
        ),
      ''
    );
  }

  lines.push(...formatLimitationsSection(ctx));
  return lines.join('\n');
}

function buildExpiryReply(
  targetFacility: string | null,
  targetMedicine: string | null,
  ctx: NetworkContextSnapshot
): string {
  const scoped = ctx.expiryRisks.filter(
    (e) => (!targetFacility || e.facility === targetFacility) && (!targetMedicine || e.medicine === targetMedicine)
  );

  if (scoped.length === 0) {
    return [
      '### Batch Expiry & FEFO Monitoring',
      '',
      ctx.batches.length === 0
        ? 'No medicine batches with expiry dates are recorded yet.'
        : `No active batches match **${targetMedicine ?? targetFacility ?? 'your current filter'}**.`,
      '',
      ...formatLimitationsSection(ctx),
    ].join('\n');
  }

  const soon45 = scoped.filter((e) => e.shelfLifeDays <= 45);
  const totalWasteUnits = scoped.reduce((s, e) => s + e.projectedWastage, 0);
  const totalWasteCost = scoped.reduce((s, e) => s + e.projectedWastageCost, 0);

  const lines = [
    `### FEFO Batch Expiry & Wastage Assessment (${targetMedicine ?? targetFacility ?? ctx.scope.scopeLabel})`,
    '',
    soon45.length > 0
      ? `**${soon45.length} batch(es)** expire within 45 days. Total projected expiry wastage across tracked batches is **${totalWasteUnits.toLocaleString()} units** (estimated preventable loss: **$${totalWasteCost.toLocaleString(undefined, { maximumFractionDigits: 2 })}**).`
      : `Tracked batches currently have >45 days shelf life remaining (soonest expires in **${scoped[0].shelfLifeDays} days**). Projected wastage exposure: **${totalWasteUnits.toLocaleString()} units** (**$${totalWasteCost.toLocaleString(undefined, { maximumFractionDigits: 2 })}**).`,
    '',
    '| FEFO Rank | Batch | Medicine | Facility | Expiry (Days Left) | Available | Est. Wastage | Suggested Target / Action |',
    '| --- | --- | --- | --- | --- | --- | --- | --- |',
    ...scoped.slice(0, 10).map(
      (e) =>
        `| #${e.fefoRank} | \`${e.batch}\` | **${e.medicine}** | ${e.facility} | ${e.expiryDate} (**${e.shelfLifeDays}d**) | ${e.available} ${e.unit} | ${e.projectedWastage} ${e.unit} ($${e.projectedWastageCost.toFixed(0)}) | ${
          e.candidateTarget ? `Transfer to **${e.candidateTarget}**` : e.suggestedAction
        } |`
    ),
    '',
    ...formatLimitationsSection(ctx),
  ];

  return lines.join('\n');
}

function buildRedistributionReply(
  targetFacility: string | null,
  targetMedicine: string | null,
  ctx: NetworkContextSnapshot
): string {
  const preds = ctx.stockoutPredictions.filter(
    (p) => (!targetFacility || p.facility === targetFacility) && (!targetMedicine || p.medicine === targetMedicine)
  );
  const surplusRows = preds
    .map((p) => {
      const buffer = Math.max(p.safetyMin, Math.ceil(p.avgDailyUse * 10));
      const safeSurplus = Math.max(0, p.stock - buffer);
      return { p, safeSurplus };
    })
    .filter((r) => r.safeSurplus > 0)
    .sort((a, b) => b.safeSurplus - a.safeSurplus);

  const needyRows = preds
    .filter((p) => p.risk === 'Critical' || p.risk === 'High' || p.stock < p.safetyMin)
    .sort((a, b) => a.daysLeft - b.daysLeft);

  const proposals = ctx.pendingRedistributionProposals.filter(
    (t) =>
      (!targetMedicine || t.medicine === targetMedicine) &&
      (!targetFacility || t.from === targetFacility || t.to === targetFacility)
  );

  const lines = [
    `### Surplus Inventory & Redistribution Plan (${targetMedicine ?? targetFacility ?? ctx.scope.scopeLabel})`,
    '',
    ctx.facilities.length < 2
      ? 'At least **two connected facilities** are required to perform inter-facility stock redistribution.'
      : `**${surplusRows.length}** facility-medicine pair(s) hold transferable surplus above safety reserves, **${needyRows.length}** pair(s) require replenishment, and **${proposals.length}** AI transfer proposal(s) are ready for review.`,
    '',
  ];

  if (surplusRows.length > 0) {
    lines.push(
      '#### Facilities Holding Safe Surplus Stock',
      '| Facility | Medicine | On Hand | Safety Min | Safe Transferable Surplus |',
      '| --- | --- | --- | --- | --- |',
      ...surplusRows.slice(0, 8).map(
        ({ p, safeSurplus }) =>
          `| **${p.facility}** | ${p.medicine} | ${p.stock} ${p.unit} | ${p.safetyMin} ${p.unit} | **+${safeSurplus} ${p.unit}** |`
      ),
      ''
    );
  }

  if (needyRows.length > 0) {
    lines.push(
      '#### Facilities Needing Additional Stock',
      '| Facility | Medicine | Current Stock | Safety Min | Days Left | Risk |',
      '| --- | --- | --- | --- | --- | --- |',
      ...needyRows.slice(0, 8).map(
        (n) =>
          `| **${n.facility}** | ${n.medicine} | ${n.stock} ${n.unit} | ${n.safetyMin} ${n.unit} | ${
            n.dataSufficiency === 'insufficient' ? 'Insufficient data' : `${n.daysLeft}d`
          } | **${n.risk}** |`
      ),
      ''
    );
  }

  if (proposals.length > 0) {
    lines.push(
      '#### Recommended Safe Redistribution Proposals (Approval Required)',
      ...proposals.slice(0, 6).map(
        (t) =>
          `- **${t.id}** [${t.priority}]: Move **${t.qty} ${t.unit}** of **${t.medicine}** (Batch \`${t.batch}\`) from **${t.from}** → **${t.to}** (${t.transitHours}h transit). Coverage extends **${t.toDaysBefore}d → ${t.toDaysAfter}d**; donor retains ${t.fromAfter} ${t.unit} (safety min ${t.fromSafetyMin}).${
            t.avoidsExpiryWastage ? ' *Prevents near-expiry wastage.*' : ''
          }`
      ),
      ''
    );
  } else if (ctx.facilities.length >= 2) {
    lines.push(
      '- No safe automated transfer matches are currently open (either no surplus donor covers both safety buffers and transit/expiry constraints, or proposals are already decided).',
      ''
    );
  }

  if (ctx.transferHistory.length > 0) {
    lines.push(
      '#### Recorded Transfer Activity',
      ...ctx.transferHistory
        .slice(0, 4)
        .map(
          (tr) =>
            `- \`${tr.id}\` · **${tr.medicine}** (${tr.qty} ${tr.unit}) ${tr.from} → ${tr.to}: **${tr.status}**${
              tr.decidedBy ? ` by ${tr.decidedBy}` : ''
            }`
        ),
      ''
    );
  }

  lines.push(...formatLimitationsSection(ctx));
  return lines.join('\n');
}

function buildProcurementReply(
  targetFacility: string | null,
  targetMedicine: string | null,
  ctx: NetworkContextSnapshot
): string {
  const recs = ctx.procurementRecommendations.filter(
    (r) => (!targetFacility || r.facility === targetFacility) && (!targetMedicine || r.medicine === targetMedicine)
  );
  const pos = ctx.purchaseOrders.filter(
    (po) => (!targetFacility || po.facility === targetFacility) && (!targetMedicine || po.medicine === targetMedicine)
  );

  const totalEstCost = recs.reduce((s, r) => s + r.estimatedCost, 0);

  const lines = [
    `### Procurement & Supplier Reorder Plan (${targetMedicine ?? targetFacility ?? ctx.scope.scopeLabel})`,
    '',
    recs.length > 0
      ? `**${recs.length} reorder recommendation(s)** triggered based on supplier lead times and safety stock thresholds (estimated spend: **$${totalEstCost.toLocaleString(undefined, { maximumFractionDigits: 2 })}**).`
      : ctx.dataStatus.hasConsumptionHistory
      ? 'All tracked facility-medicine pairs are currently above their lead-time adjusted reorder points.'
      : 'No automated procurement triggers are active yet because daily consumption rates have not reached minimum history thresholds (3+ days).',
    '',
  ];

  if (recs.length > 0) {
    lines.push(
      '| Priority | Medicine | Facility | Current (+Incoming) | Reorder Point | Lead Time | Order By | Suggest Qty (Cost) | Supplier |',
      '| --- | --- | --- | --- | --- | --- | --- | --- | --- |',
      ...recs.slice(0, 10).map(
        (r) =>
          `| **${r.priority}** | **${r.medicine}** | ${r.facility} | ${r.currentStock} (+${r.pendingIncoming}) | ${r.reorderPoint} | ${r.leadTimeDays}d | ${r.suggestedReorderDate} | **+${r.recommendedQty} ${r.unit}** ($${r.estimatedCost.toFixed(0)}) | ${r.supplier} |`
      ),
      ''
    );
  }

  if (pos.length > 0) {
    lines.push(
      '#### Existing Purchase Orders',
      '| PO ID | Medicine | Facility | Qty | Cost | Expected Delivery | Status |',
      '| --- | --- | --- | --- | --- | --- | --- |',
      ...pos.slice(0, 8).map(
        (po) =>
          `| \`${po.id}\` | ${po.medicine} | ${po.facility} | ${po.qty} ${po.unit} | $${po.totalCost.toFixed(2)} | ${po.expectedDeliveryDate} | **${po.status}** |`
      ),
      ''
    );
  }

  lines.push(...formatLimitationsSection(ctx));
  return lines.join('\n');
}

function buildNetworkSummaryReply(ctx: NetworkContextSnapshot): string {
  const k = ctx.kpis;
  const lines = [
    `### Executive Healthcare Supply Network Report (${ctx.scope.scopeLabel})`,
    '',
    `- **Network Footprint:** **${k.totalFacilities}** facilities · **${k.totalMedicines}** medicines · **${k.totalUnitsInNetwork.toLocaleString()}** available units · **${k.healthScorePercent}%** inventory health score.`,
    `- **Risk Posture:** **${k.criticalStockouts}** critical stockouts · **${k.lowStockCount}** low-stock items · **${k.expiringBatchesCount}** batches expiring ≤45d (**$${k.projectedWastageValue.toLocaleString(undefined, { maximumFractionDigits: 0 })}** wastage exposure).`,
    `- **Action Queue:** **${k.availableSurplusUnits.toLocaleString()}** surplus units · **${k.pendingRedistributions}** pending redistribution proposals · **${k.procurementNeededCount}** procurement triggers.`,
    '',
  ];

  if (ctx.facilities.length > 0) {
    lines.push(
      '#### 1. Facility Performance Overview',
      '| Facility | Stock | Safety Min | Health % | Critical | Expiring ≤45d |',
      '| --- | --- | --- | --- | --- | --- |',
      ...ctx.facilities.map(
        (f) =>
          `| ${f.name} | ${f.totalStock.toLocaleString()} | ${f.totalSafetyMin.toLocaleString()} | ${
            f.trackedMedicinesCount > 0 ? `${f.healthPercent}%` : 'N/A'
          } | ${f.criticalCount} | ${f.expiringBatchesCount} |`
      ),
      ''
    );
  }

  const topCrit = ctx.stockoutPredictions.filter((p) => p.risk === 'Critical' || p.risk === 'High').slice(0, 5);
  if (topCrit.length > 0) {
    lines.push(
      '#### 2. Priority Stockout Risks',
      ...topCrit.map(
        (c) =>
          `- **[${c.risk}] ${c.medicine}** at **${c.facility}**: ${c.stock} ${c.unit} (${c.daysLeft}d left, est. stockout ${c.estStockoutDate}).`
      ),
      ''
    );
  }

  const topExp = ctx.expiryRisks.filter((e) => e.shelfLifeDays <= 45 || e.projectedWastage > 0).slice(0, 5);
  if (topExp.length > 0) {
    lines.push(
      '#### 3. Priority Expiry Risks (FEFO)',
      ...topExp.map(
        (e) =>
          `- Batch \`${e.batch}\` (**${e.medicine}** at ${e.facility}): expires ${e.expiryDate} (**${e.shelfLifeDays}d** left, ${e.projectedWastage} ${e.unit} waste risk).`
      ),
      ''
    );
  }

  if (ctx.pendingRedistributionProposals.length > 0) {
    lines.push(
      '#### 4. Top Redistribution Opportunities',
      ...ctx.pendingRedistributionProposals
        .slice(0, 4)
        .map(
          (t) =>
            `- **${t.id}**: Transfer **${t.qty} ${t.unit}** of **${t.medicine}** from ${t.from} → ${t.to} (${t.toDaysBefore}d → ${t.toDaysAfter}d coverage).`
        ),
      ''
    );
  }

  if (ctx.procurementRecommendations.length > 0) {
    lines.push(
      '#### 5. Urgent Procurement Requirements',
      ...ctx.procurementRecommendations
        .slice(0, 4)
        .map(
          (r) =>
            `- **[${r.priority}] ${r.medicine}** (${r.facility}): order **+${r.recommendedQty} ${r.unit}** from *${r.supplier}* by **${r.suggestedReorderDate}** (${r.leadTimeDays}d lead time).`
        ),
      ''
    );
  }

  lines.push(...formatLimitationsSection(ctx));
  return lines.join('\n');
}

function buildDrilldownReply(
  memory: ConversationMemory,
  targetFacility: string | null,
  targetMedicine: string | null,
  ctx: NetworkContextSnapshot
): string {
  const med = targetMedicine ?? memory.lastMedicine;
  const fac = targetFacility ?? memory.lastFacility;

  if (med) {
    const matches = ctx.stockoutPredictions.filter(
      (p) => p.medicine === med && (!fac || p.facility === fac)
    );
    if (matches.length > 0) {
      return [
        `### Detailed Forecast & Analytical Breakdown: ${med}${fac ? ` at ${fac}` : ''}`,
        '',
        ...matches.map((m) =>
          [
            `#### ${m.facility} · Risk: **${m.risk}**`,
            `- **Recorded Balance:** ${m.stock} ${m.unit} available (${m.reserved} reserved) · Safety minimum: ${m.safetyMin} ${m.unit} · Pending incoming: +${m.pendingIncoming} ${m.unit}.`,
            `- **Model Estimate:** Daily burn ${m.avgDailyUse}/day (exp. smoothed ${m.expSmoothedDaily}/day) from **${m.historyDaysCount} days** of history (**${m.confidencePercent}% confidence**, sufficiency: \`${m.dataSufficiency}\`). Estimated days left: **${m.daysLeft}d** (adjusted with incoming: **${m.adjustedDaysLeft}d**, est. stockout **${m.estStockoutDate}**).`,
            `- **Explanation:** ${m.explanation}`,
            `- **Recommended Action:** ${m.recommendedAction}`,
            m.assumptions.length > 0 ? `- **Assumptions:** ${m.assumptions.join(' ')}` : '',
            '',
          ]
            .filter(Boolean)
            .join('\n')
        ),
        ...formatLimitationsSection(ctx),
      ].join('\n');
    }
  }

  // Fallback to repeating/deepening the previous intent if any
  switch (memory.lastIntent) {
    case 'expiry':
      return buildExpiryReply(fac, med, ctx);
    case 'redistribution':
      return buildRedistributionReply(fac, med, ctx);
    case 'procurement':
      return buildProcurementReply(fac, med, ctx);
    case 'stockout':
      return buildStockoutReply(fac, med, ctx);
    case 'facility_comparison':
      return buildFacilityComparisonReply(memory.lastFacilities, ctx);
    case 'inventory':
      return buildInventoryReply('complete inventory summary', fac, med, ctx);
    default:
      if (ctx.dataStatus.isEmpty) {
        return buildCapabilityResponse(ctx);
      }
      return buildNetworkSummaryReply(ctx);
  }
}

export function synthesizeLocalChatReply(
  messagesOrQuestion: ChatTurn[] | string,
  ctx: NetworkContextSnapshot,
  fallbackReason?: FallbackReason
): string {
  const history: ChatTurn[] = Array.isArray(messagesOrQuestion)
    ? messagesOrQuestion
    : [{ role: 'user', content: messagesOrQuestion }];

  const latestUserPrompt =
    [...history].reverse().find((m) => m.role === 'user')?.content?.trim() ?? '';

  const memory = extractConversationMemory(history, ctx);

  // Explicit matches in latest prompt
  const explicitMed = matchMedicineInText(latestUserPrompt, ctx);
  const explicitFacs = matchFacilitiesInText(latestUserPrompt, ctx);
  const q = latestUserPrompt.toLowerCase();

  // Pronoun / contextual carry-over resolution
  const usesAnaphoraMed = /\b(that medicine|this medicine|that drug|this drug|same medicine|for it|of it)\b/.test(
    q
  );
  const usesAnaphoraFac = /\b(that facility|that hospital|this facility|this hospital|those hospitals|those facilities|for them|there)\b/.test(
    q
  );
  const isShortFollowUp =
    /^(what about|how about|and what about|and for|what of)\b/.test(q) || q.split(/\s+/).length <= 5;

  const targetMedicine =
    explicitMed ?? (usesAnaphoraMed || isShortFollowUp ? memory.lastMedicine : null);

  const targetFacility =
    explicitFacs.length === 1
      ? explicitFacs[0]
      : usesAnaphoraFac || isShortFollowUp
      ? memory.lastFacility
      : null;

  const targetFacilities =
    explicitFacs.length > 0
      ? explicitFacs
      : usesAnaphoraFac
      ? memory.lastFacilities
      : [];

  let intent = detectBaseIntent(latestUserPrompt);

  // If the user named a specific medicine or facility without an intent keyword, infer intent from memory or default cleanly
  if (!intent && (explicitMed || explicitFacs.length > 0)) {
    intent = memory.lastIntent ?? 'inventory';
  }
  if (!intent) {
    intent = 'clarify';
  }

  let body: string;

  if (intent === 'capability') {
    body = buildCapabilityResponse(ctx);
  } else if (intent === 'greeting') {
    body = ctx.dataStatus.isEmpty
      ? [
          '### Hello! DAWAI Decision Intelligence Ready',
          '',
          'Your database is currently empty (`0 facilities`, `0 medicines`, `0 batches`). Once you add your healthcare facilities, medicine catalog, batches, and dispensing logs, ask me anything about inventory, stockout predictions, FEFO expiry, redistribution, or procurement!',
        ].join('\n')
      : [
          '### Hello! DAWAI Decision Intelligence Ready',
          '',
          `I am connected to your live network data (**${ctx.facilities.length} facilities**, **${ctx.medicines.length} medicines**, **${ctx.batches.length} active batches**).`,
          '',
          'Try asking:',
          '- *"Give me the complete inventory summary."*',
          '- *"What are the most critical stockout risks?"*',
          '- *"Which batches are expiring soon?"*',
          '- *"Compare all connected facilities."*',
        ].join('\n');
  } else if (ctx.dataStatus.isEmpty) {
    body = buildEmptyDatabaseResponse(intent, latestUserPrompt, ctx);
  } else {
    switch (intent) {
      case 'drilldown':
        body = buildDrilldownReply(memory, targetFacility, targetMedicine, ctx);
        break;
      case 'inventory':
        body = buildInventoryReply(latestUserPrompt, targetFacility, targetMedicine, ctx);
        break;
      case 'facility_comparison':
        body = buildFacilityComparisonReply(targetFacilities, ctx);
        break;
      case 'stockout':
        body = buildStockoutReply(targetFacility, targetMedicine, ctx);
        break;
      case 'expiry':
        body = buildExpiryReply(targetFacility, targetMedicine, ctx);
        break;
      case 'redistribution':
        body = buildRedistributionReply(targetFacility, targetMedicine, ctx);
        break;
      case 'procurement':
        body = buildProcurementReply(targetFacility, targetMedicine, ctx);
        break;
      case 'network_summary':
        body = buildNetworkSummaryReply(ctx);
        break;
      case 'clarify':
      default:
        body = [
          '### How Can I Help With Your Supply Network?',
          '',
          `I am currently connected to **${ctx.scope.scopeLabel}** (**${ctx.facilities.length} facilities**, **${ctx.medicines.length} medicines**, **${ctx.batches.length} batches**), and I didn't match a specific operational topic in *"${latestUserPrompt.slice(0, 120)}"*.`,
          '',
          'You can ask targeted questions such as:',
          '- **Inventory:** *"Which medicines have the highest stock?"* or *"Give me the complete inventory summary."*',
          '- **Stockouts:** *"Which medicines might run out?"* or *"How many days of stock remain?"*',
          '- **Expiry (FEFO):** *"Which batches are expiring soon?"* or *"What is the estimated expiry waste risk?"*',
          '- **Redistribution:** *"Which facilities have surplus stock?"* or *"Recommend safe redistribution opportunities."*',
          '- **Procurement:** *"What medicines should we procure?"* or *"Which orders are urgent?"*',
          '- **Reports:** *"Compare all connected facilities"* or *"Give me a complete healthcare network report."*',
          '',
          ...formatLimitationsSection(ctx),
        ].join('\n');
        break;
    }
  }

  return `${body}${formatFallbackFooter(fallbackReason)}`;
}

export function synthesizeLocalBriefing(
  topic: string,
  itemData: Record<string, unknown>,
  networkSummary: Record<string, unknown> = {}
): string {
  const facility = String(itemData.facility ?? itemData.toFacilityName ?? 'Target Facility');
  const medicine = String(itemData.medicine ?? itemData.medicineName ?? 'Target Medicine');
  const unit = String(itemData.unit ?? 'units');
  const currentStock = Number(itemData.currentStock ?? itemData.toCurrentStock ?? 0);
  const daily = Number(itemData.avgDailyConsumption ?? itemData.toAvgDailyConsumption ?? 0);
  const daysLeft = Number(itemData.daysRemaining ?? itemData.toDaysRemainingBefore ?? 0);
  const minStock = Number(itemData.minimumSafetyStock ?? itemData.fromSafetyStock ?? 0);
  const leadTime = Number(itemData.supplierLeadTimeDays ?? 5);

  const isTransfer = 'proposedTransferQuantity' in itemData || 'fromFacilityName' in itemData;

  if (isTransfer) {
    const qty = Number(itemData.proposedTransferQuantity ?? itemData.recommendedQuantity ?? 0);
    const fromFac = String(itemData.fromFacilityName ?? 'Supplying Facility');
    const toFac = String(itemData.toFacilityName ?? 'Receiving Facility');
    const fromPost = Number(itemData.fromPostTransferStock ?? 0);
    const toDaysPost = Number(itemData.toPostTransferDaysRemaining ?? itemData.toDaysRemainingAfter ?? 0);
    const safetyOk = Boolean(itemData.safetyStockPreserved ?? fromPost >= minStock);
    const batch = String(itemData.batchNumber ?? 'FEFO Batch');
    const shelfLife = Number(itemData.batchShelfLifeDays ?? 30);

    return [
      `1) Risk Assessment: ${toFac} currently has ${daysLeft} days of ${medicine} remaining (${itemData.toCurrentStock ?? currentStock} ${unit}), creating an imminent shortage risk before standard supplier replenishment arrives.`,
      `2) Recommended Action: ${safetyOk ? `Authorize transfer of ${qty} ${unit} from ${fromFac} using FEFO batch ${batch} (${shelfLife}d shelf life). This extends ${toFac} coverage to ${toDaysPost} days while keeping ${fromFac} at ${fromPost} ${unit} (above its ${minStock} ${unit} safety threshold).` : `Reduce transfer quantity before approving: ${qty} ${unit} would leave ${fromFac} at ${fromPost} ${unit}, below its ${minStock} ${unit} minimum threshold.`}`,
      `3) Data & Assumptions: Topic "${topic}". Evaluated using 14-day blended consumption, FEFO shelf-life validation, and ${itemData.transitHours ?? 2}h road transit. Reviewer role: ${networkSummary.reviewerRole ?? 'Administrator'}. Manual human approval is mandatory.`,
    ].join('\n\n');
  }

  return [
    `1) Risk Assessment: ${facility} holds ${currentStock} ${unit} of ${medicine} against a safety minimum of ${minStock} ${unit}. At ${daily} ${unit}/day consumption, stock depletes in ${daysLeft} days (${itemData.predictedStockoutDate ?? 'soon'}), compared to a ${leadTime}-day supplier lead time (${itemData.riskLevel ?? 'Elevated'} risk).`,
    `2) Recommended Action: ${daysLeft <= leadTime ? 'Prioritize immediate inter-facility redistribution from a surplus network node and initiate an expedited purchase request to cover the 30-day demand horizon.' : 'Monitor daily dispensing closely and schedule a supplier reorder before inventory crosses the reorder point.'}`,
    `3) Data & Assumptions: Derived from 14-day moving average + exponential smoothing (α = 0.30), statistical variance confidence (${itemData.confidencePercent ?? 80}%), and live facility inventory records. Operational changes require manual staff approval.`,
  ].join('\n\n');
}
