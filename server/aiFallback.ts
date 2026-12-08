export interface NetworkContextSnapshot {
  asOfDate?: string;
  kpis?: Record<string, number>;
  facilities?: Array<{
    id: string;
    code: string;
    name: string;
    beds?: number;
    transitHoursTo?: Record<string, number>;
  }>;
  stockoutPredictions?: Array<{
    facility: string;
    facilityId?: string;
    medicine: string;
    alias?: string | null;
    stock: number;
    reserved?: number;
    unit: string;
    safetyMin: number;
    avgDailyUse: number;
    daysLeft: number;
    adjustedDaysLeft?: number;
    pendingIncoming?: number;
    estStockoutDate: string;
    leadTimeDays: number;
    risk: string;
    dataSufficiency?: string;
  }>;
  imminentExpiryBatches?: Array<{
    batch: string;
    medicine: string;
    facility: string;
    available: number;
    unit: string;
    expiryDate: string;
    shelfLifeDays: number;
    estUseBeforeExpiry: number;
    projectedWastage: number;
    projectedWastageCost?: number;
    candidateTarget?: string | null;
  }>;
  pendingRedistributionProposals?: Array<{
    id: string;
    medicine: string;
    from: string;
    to: string;
    qty: number;
    unit: string;
    batch: string;
    fromAfter: number;
    fromSafetyMin: number;
    toDaysBefore: number;
    toDaysAfter: number;
    transitHours: number;
    avoidsExpiryWastage?: boolean;
  }>;
  topProcurementNeeds?: Array<{
    facility: string;
    medicine: string;
    currentStock: number;
    pendingIncoming: number;
    forecast30d: number;
    reorderPoint: number;
    recommendedQty: number;
    suggestedReorderDate: string;
    supplier: string;
    leadTimeDays?: number;
    priority: string;
  }>;
}

function matchFacilityQuery(query: string, ctx: NetworkContextSnapshot): string | null {
  const q = query.toLowerCase();
  const facilities = ctx.facilities ?? [];
  for (const f of facilities) {
    const code = f.code.toLowerCase();
    const letter = code.replace('fac-', '');
    if (
      q.includes(f.name.toLowerCase()) ||
      q.includes(code) ||
      (letter && q.includes(`facility ${letter}`))
    ) {
      return f.name;
    }
  }
  return null;
}

function matchMedicineQuery(query: string, ctx: NetworkContextSnapshot): string | null {
  const q = query.toLowerCase();
  const preds = ctx.stockoutPredictions ?? [];
  const seen = new Set<string>();
  for (const p of preds) {
    if (seen.has(p.medicine)) continue;
    seen.add(p.medicine);
    const medLower = p.medicine.toLowerCase();
    const firstWord = medLower.split(' ')[0];
    if (
      q.includes(medLower) ||
      (firstWord.length >= 5 && q.includes(firstWord)) ||
      (p.alias && q.includes(p.alias.toLowerCase()))
    ) {
      return p.medicine;
    }
  }
  return null;
}

export function synthesizeLocalChatReply(
  question: string,
  ctx: NetworkContextSnapshot
): string {
  const q = question.toLowerCase();
  const preds = ctx.stockoutPredictions ?? [];
  const expiry = ctx.imminentExpiryBatches ?? [];
  const transfers = ctx.pendingRedistributionProposals ?? [];
  const procurement = ctx.topProcurementNeeds ?? [];
  const kpis = ctx.kpis ?? {};

  const targetFacility = matchFacilityQuery(question, ctx);
  const targetMedicine = matchMedicineQuery(question, ctx);

  // 1. Excess / Surplus stock query for a specific medicine
  if (
    targetMedicine &&
    (q.includes('excess') || q.includes('surplus') || q.includes('extra') || q.includes('where'))
  ) {
    const rows = preds
      .filter((p) => p.medicine === targetMedicine)
      .sort((a, b) => b.stock - a.stock);

    const surplusRows = rows.filter(
      (r) => r.stock > Math.max(r.safetyMin, Math.ceil(r.avgDailyUse * 10))
    );
    const relatedTransfers = transfers.filter((t) => t.medicine === targetMedicine);

    const lines = [
      `### Surplus & Network Availability: ${targetMedicine}`,
      '',
      surplusRows.length > 0
        ? surplusRows
            .map((r) => {
              const buffer = Math.max(r.safetyMin, Math.ceil(r.avgDailyUse * 10));
              const safeSurplus = Math.max(0, r.stock - buffer);
              return `- **${r.facility}**: **${r.stock} ${r.unit}** on hand (${r.daysLeft} days left at ${r.avgDailyUse}/day). Safety threshold is ${r.safetyMin} ${r.unit}; estimated transferable surplus above 10-day reserve is **${safeSurplus} ${r.unit}**.`;
            })
            .join('\n')
        : `- No facility currently holds a transferable surplus of ${targetMedicine} above its safety stock + 10-day consumption buffer.`,
      '',
      '### Network Comparison Across All Facilities',
      ...rows.map(
        (r) =>
          `- ${r.facility}: ${r.stock} ${r.unit} · ${r.daysLeft}d coverage · Risk: **${r.risk}**`
      ),
    ];

    if (relatedTransfers.length > 0) {
      lines.push(
        '',
        '### Pending Transfer Proposals',
        ...relatedTransfers.map(
          (t) =>
            `- **${t.id}**: Move **${t.qty} ${t.unit}** (Batch \`${t.batch}\`) from **${t.from}** → **${t.to}** (${t.transitHours}h transit). Donor retains ${t.fromAfter} ${t.unit} (safety min ${t.fromSafetyMin}).`
        )
      );
    }

    lines.push(
      '',
      '**Data & Governance Note:** Computed from live facility shelf balances, 14-day blended consumption rates, and safety reserves. Any inter-facility transfer requires manual administrator approval.'
    );
    return lines.join('\n');
  }

  // 2. Facility-specific redistribution plan
  if (
    targetFacility &&
    (q.includes('redistribut') || q.includes('plan') || q.includes('transfer') || q.includes('shortage'))
  ) {
    const incoming = transfers.filter((t) => t.to === targetFacility);
    const outgoing = transfers.filter((t) => t.from === targetFacility);
    const shortages = preds.filter(
      (p) => p.facility === targetFacility && (p.risk === 'Critical' || p.risk === 'High')
    );

    const lines = [`### Redistribution & Coverage Plan: ${targetFacility}`, ''];

    if (shortages.length > 0) {
      lines.push(
        '**At-Risk Medicines at Facility:**',
        ...shortages.map(
          (s) =>
            `- **${s.medicine}**${s.alias ? ` (${s.alias})` : ''}: **${s.stock} ${s.unit}** remaining (${s.daysLeft}d left at ${s.avgDailyUse}/day, est. stockout ${s.estStockoutDate}, risk: **${s.risk}**).`
        ),
        ''
      );
    } else {
      lines.push(`- ${targetFacility} currently has no Critical or High shortage alerts.`, '');
    }

    if (incoming.length > 0) {
      lines.push(
        '**Recommended Inbound Transfers (Awaiting Approval):**',
        ...incoming.map(
          (t) =>
            `- **${t.id}** · **${t.medicine}**: Transfer **${t.qty} ${t.unit}** from **${t.from}** (FEFO Batch \`${t.batch}\`, ${t.transitHours}h transit). Extends coverage from **${t.toDaysBefore}d → ${t.toDaysAfter}d** while ${t.from} retains ${t.fromAfter} ${t.unit} (safety min: ${t.fromSafetyMin}).`
        ),
        ''
      );
    }

    if (outgoing.length > 0) {
      lines.push(
        '**Recommended Outbound Surplus Transfers:**',
        ...outgoing.map(
          (t) =>
            `- **${t.id}** · **${t.medicine}**: Supply **${t.qty} ${t.unit}** to **${t.to}** (retaining ${t.fromAfter} ${t.unit} safely above ${t.fromSafetyMin} ${t.unit} minimum).`
        ),
        ''
      );
    }

    if (incoming.length === 0 && outgoing.length === 0) {
      lines.push(
        '- No pending redistribution proposals currently involve this facility. Consider reviewing supplier procurement if lead times are approaching.',
        ''
      );
    }

    lines.push(
      '**Assumptions & Governance:** Based on 14-day blended daily demand, FEFO batch validity, road transit hours, and strict safety-stock preservation. Open the **Redistribution** module to manually approve or reject proposals.'
    );
    return lines.join('\n');
  }

  // 3. Medicines running out soon / this week / critical risks
  if (
    q.includes('run out') ||
    q.includes('this week') ||
    q.includes('stockout') ||
    q.includes('critical') ||
    q.includes('shortage')
  ) {
    const urgent = preds
      .filter((p) => p.daysLeft <= 10 || p.risk === 'Critical' || p.risk === 'High')
      .slice(0, 8);

    const lines = [
      '### Imminent Stockout & High-Risk Medicines',
      '',
      urgent.length > 0
        ? urgent
            .map(
              (p) =>
                `- **${p.medicine}**${p.alias ? ` (${p.alias})` : ''} at **${p.facility}**: **${p.stock} ${p.unit}** left — **${p.daysLeft} days remaining** (est. stockout **${p.estStockoutDate}**, avg ${p.avgDailyUse}/day, safety min ${p.safetyMin}, lead time ${p.leadTimeDays}d) · Risk: **${p.risk}**${p.pendingIncoming ? ` · Incoming: +${p.pendingIncoming} ${p.unit}` : ''}`
            )
            .join('\n')
        : '- No medicines are currently projected to stock out within the next 10 days.',
      '',
    ];

    if (transfers.length > 0) {
      lines.push(
        '### Immediate Redistribution Options',
        ...transfers
          .slice(0, 4)
          .map(
            (t) =>
              `- **${t.medicine}**: Move **${t.qty} ${t.unit}** from ${t.from} → ${t.to} (raises coverage ${t.toDaysBefore}d → ${t.toDaysAfter}d).`
          ),
        ''
      );
    }

    lines.push(
      '**Underlying Model:** Days Remaining = Available Stock / Blended Daily Consumption (70% 14-day moving average + 30% exponential smoothing, α = 0.30). All transfers and POs require human approval.'
    );
    return lines.join('\n');
  }

  // 4. Expiring batches / wastage
  if (q.includes('expir') || q.includes('wastage') || q.includes('waste') || q.includes('fefo')) {
    const atRisk = expiry.slice(0, 8);
    const lines = [
      '### Near-Expiry Batches & FEFO Wastage Assessment',
      '',
      atRisk.length > 0
        ? atRisk
            .map(
              (e) =>
                `- **Batch \`${e.batch}\`** · **${e.medicine}** at **${e.facility}**: **${e.available} ${e.unit}** expiring **${e.expiryDate}** (**${e.shelfLifeDays}d** left). Est. local consumption before expiry: ${e.estUseBeforeExpiry} ${e.unit} → projected wastage: **${e.projectedWastage} ${e.unit}**${e.candidateTarget ? ` (Recommended FEFO transfer target: **${e.candidateTarget}**)` : ''}.`
            )
            .join('\n')
        : '- No active batches are within the 60-day expiry risk horizon.',
      '',
      '**FEFO Principle:** First Expiry, First Out prioritizes dispensing and redistributing shortest-shelf-life valid batches before newer inventory expires unused. Manual review is required before dispatch.',
    ];
    return lines.join('\n');
  }

  // 5. Procurement / reorder query
  if (q.includes('procur') || q.includes('reorder') || q.includes('order') || q.includes('buy') || q.includes('supplier')) {
    const topProc = procurement.slice(0, 8);
    const lines = [
      '### Recommended Procurement & Reorder Schedule',
      '',
      topProc.length > 0
        ? topProc
            .map(
              (r) =>
                `- **[${r.priority}] ${r.medicine}** for **${r.facility}**: Current **${r.currentStock}** (+${r.pendingIncoming} incoming) vs. Reorder Point **${r.reorderPoint}**. Suggest ordering **${r.recommendedQty} units** from *${r.supplier}* by **${r.suggestedReorderDate}** (30d forecast: ${r.forecast30d}).`
            )
            .join('\n')
        : '- All facility inventories are currently above reorder thresholds.',
      '',
      '**Formula & Governance:** Reorder Point = (Blended Daily Demand × Supplier Lead Time) + Minimum Safety Stock. Purchase requests require authorized approval in the **Procurement** tab.',
    ];
    return lines.join('\n');
  }

  // 6. General Network Executive Briefing
  const topCritical = preds.filter((p) => p.risk === 'Critical').slice(0, 4);
  const topWastage = expiry.filter((e) => e.projectedWastage > 0).slice(0, 3);
  return [
    '### DAWAI Live Network Intelligence Summary',
    '',
    `- **Network Scope:** ${kpis.totalFacilities ?? (ctx.facilities?.length ?? 0)} connected facilities · ${kpis.totalMedicines ?? 0} tracked medicines · **${kpis.criticalStockouts ?? topCritical.length} critical stockout alerts** · **${kpis.expiringBatchesCount ?? 0} near-expiry batches (≤45d)** · **${kpis.pendingRedistributions ?? transfers.length} pending transfer proposals**.`,
    '',
    topCritical.length > 0
      ? `**Top Critical Stockouts:**\n${topCritical
          .map(
            (c) =>
              `- **${c.medicine}** at **${c.facility}**: ${c.stock} ${c.unit} left (${c.daysLeft}d remaining, est. stockout ${c.estStockoutDate}).`
          )
          .join('\n')}`
      : '- No critical stockouts detected.',
    '',
    topWastage.length > 0
      ? `**Top Expiry Wastage Risks:**\n${topWastage
          .map(
            (w) =>
              `- Batch \`${w.batch}\` (**${w.medicine}** at ${w.facility}): ${w.projectedWastage} ${w.unit} projected wastage (${w.shelfLifeDays}d shelf life).`
          )
          .join('\n')}`
      : '- No imminent expiry wastage projected.',
    '',
    transfers.length > 0
      ? `**Priority Transfer Recommendation:** Move **${transfers[0].qty} ${transfers[0].unit}** of **${transfers[0].medicine}** from ${transfers[0].from} → ${transfers[0].to} (${transfers[0].toDaysBefore}d → ${transfers[0].toDaysAfter}d coverage).`
      : '',
    '',
    '*Ask about a specific medicine, facility, expiry batch, or procurement plan for a targeted breakdown. All operational actions require manual review and authorization.*',
  ]
    .filter(Boolean)
    .join('\n');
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
    `3) Data & Assumptions: Derived from 14-day moving average + exponential smoothing (α = 0.30), statistical variance confidence (${itemData.confidencePercent ?? 80}%), and simulated prototype inventory records. Operational changes require manual staff approval.`,
  ].join('\n\n');
}
