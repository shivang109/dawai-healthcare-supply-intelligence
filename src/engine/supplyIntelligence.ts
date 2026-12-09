import type {
  DataSufficiency,
  DawaiAppState,
  DemandTrend,
  ExpiryRiskItem,
  ForecastPoint,
  HealthcareFacility,
  Medicine,
  MedicineBatch,
  ProcurementRecommendation,
  PurchaseOrder,
  RiskLevel,
  StockoutPrediction,
  SystemAlert,
  TransferProposal,
} from '../types/dawai.ts';
import { addDaysISO } from '../data/seedData.ts';

export interface OperationalImpactSummary {
  approvedTransfersCount: number;
  unitsRedistributed: number;
  expiryWastePreventedUnits: number;
  mitigatedAtRiskCount: number;
  unmitigatedAtRiskCount: number;
}

export interface NetworkIntelligence {
  predictions: StockoutPrediction[];
  expiryRisks: ExpiryRiskItem[];
  recommendedTransfers: TransferProposal[];
  procurementRecommendations: ProcurementRecommendation[];
  alerts: SystemAlert[];
  impact: OperationalImpactSummary;
  kpis: {
    totalFacilities: number;
    totalMedicines: number;
    totalUnitsInNetwork: number;
    criticalStockouts: number;
    lowStockCount: number;
    atRiskItems: number;
    healthScorePercent: number;
    expiringBatchesCount: number;
    projectedWastageUnits: number;
    projectedWastageValue: number;
    availableSurplusUnits: number;
    pendingRedistributions: number;
    approvedRedistributions: number;
    procurementNeededCount: number;
  };
}

interface IndexedNetworkMaps {
  facilityMap: Map<string, HealthcareFacility>;
  medicineMap: Map<string, Medicine>;
  batchGroups: Map<string, MedicineBatch[]>;
  consGroups: Map<string, Array<{ date: string; quantityConsumed: number }>>;
  pendingTransferQty: Map<string, number>;
  pendingPOQty: Map<string, number>;
  orderedPOsByKey: Map<string, PurchaseOrder[]>;
  activePOKeys: Set<string>;
}

const MS_PER_DAY = 1000 * 60 * 60 * 24;

function daysBetweenStartMs(
  startOfDayMs: number,
  toISODate: string,
  cache?: Map<string, number>
): number {
  const cached = cache?.get(toISODate);
  if (cached !== undefined) return cached;
  const target = new Date(`${toISODate}T00:00:00`);
  const diff = Math.round((target.getTime() - startOfDayMs) / MS_PER_DAY);
  cache?.set(toISODate, diff);
  return diff;
}

function calcExponentialSmoothing(values: number[], alpha = 0.3): number {
  if (values.length === 0) return 0;
  let s = values[0];
  for (let i = 1; i < values.length; i++) {
    s = alpha * values[i] + (1 - alpha) * s;
  }
  return s;
}

function calcConfidencePercent(values: number[]): {
  confidencePercent: number;
  dataSufficiency: DataSufficiency;
} {
  if (values.length === 0) {
    return { confidencePercent: 32, dataSufficiency: 'insufficient' };
  }
  if (values.length < 3) {
    return { confidencePercent: 48, dataSufficiency: 'insufficient' };
  }
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  if (mean <= 0) {
    return {
      confidencePercent: values.length >= 7 ? 74 : 58,
      dataSufficiency: values.length >= 7 ? 'sufficient' : 'limited',
    };
  }
  const variance = values.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0) / values.length;
  const cv = Math.sqrt(variance) / mean;
  const rawConf = Math.round(Math.max(66, Math.min(96, 97 - cv * 48)));
  if (values.length < 7) {
    return { confidencePercent: Math.min(74, rawConf), dataSufficiency: 'limited' };
  }
  return { confidencePercent: rawConf, dataSufficiency: 'sufficient' };
}

function analyzeDemandVelocity(values: number[]): {
  avgDaily: number;
  expSmoothed: number;
  effectiveDaily: number;
  demandTrend: DemandTrend;
} {
  if (values.length === 0) {
    return { avgDaily: 0, expSmoothed: 0, effectiveDaily: 0, demandTrend: 'Stable' };
  }
  const avgDaily = Number((values.reduce((a, b) => a + b, 0) / values.length).toFixed(2));
  const expSmoothed = Number(calcExponentialSmoothing(values, 0.3).toFixed(2));

  let demandTrend: DemandTrend = 'Stable';
  let effectiveDaily = Number((avgDaily * 0.7 + expSmoothed * 0.3).toFixed(2));

  // Detect recent 3-day demand surges against earlier baseline so sudden spikes trigger early warnings
  if (values.length >= 6) {
    const recent3 = values.slice(-3);
    const earlier = values.slice(0, -3);
    const recentAvg = recent3.reduce((a, b) => a + b, 0) / recent3.length;
    const earlierAvg = earlier.reduce((a, b) => a + b, 0) / earlier.length;
    if (earlierAvg > 0 && recentAvg >= earlierAvg * 1.45) {
      demandTrend = 'Surging';
      // Weight surge velocity higher (50/50) so predicted stockout reflects accelerating consumption
      effectiveDaily = Number(Math.max(effectiveDaily, (effectiveDaily + recentAvg) / 2).toFixed(2));
    } else if (earlierAvg > 0 && recentAvg <= earlierAvg * 0.65) {
      demandTrend = 'Declining';
    }
  }

  return { avgDaily, expSmoothed, effectiveDaily, demandTrend };
}

function classifyRisk(
  daysRemaining: number,
  leadTimeDays: number,
  currentStock: number,
  minStock: number
): RiskLevel {
  if (currentStock <= 0 || daysRemaining <= Math.max(4.5, leadTimeDays * 0.75)) return 'Critical';
  if (daysRemaining <= leadTimeDays + 3 || currentStock < minStock) return 'High';
  if (daysRemaining <= leadTimeDays + 10) return 'Medium';
  return 'Low';
}

function buildIndexedLookupMaps(state: DawaiAppState): IndexedNetworkMaps {
  const facilityMap = new Map(state.facilities.map((f) => [f.id, f]));
  const medicineMap = new Map(state.medicines.map((m) => [m.id, m]));

  const batchGroups = new Map<string, MedicineBatch[]>();
  for (const b of state.batches) {
    const key = `${b.facilityId}::${b.medicineId}`;
    const arr = batchGroups.get(key) ?? [];
    arr.push(b);
    batchGroups.set(key, arr);
  }

  // Aggregate consumption by facility+medicine per calendar day so multiple same-day logs sum accurately
  const consByKeyDate = new Map<string, Map<string, number>>();
  for (const c of state.consumption) {
    const key = `${c.facilityId}::${c.medicineId}`;
    let byDate = consByKeyDate.get(key);
    if (!byDate) {
      byDate = new Map<string, number>();
      consByKeyDate.set(key, byDate);
    }
    byDate.set(c.date, (byDate.get(c.date) ?? 0) + c.quantityConsumed);
  }
  const consGroups = new Map<string, Array<{ date: string; quantityConsumed: number }>>();
  for (const [key, byDate] of consByKeyDate.entries()) {
    const dailyRows = Array.from(byDate.entries())
      .sort(([d1], [d2]) => d1.localeCompare(d2))
      .map(([date, quantityConsumed]) => ({ date, quantityConsumed }));
    consGroups.set(key, dailyRows);
  }

  const pendingTransferQty = new Map<string, number>();
  for (const t of state.transfers) {
    if (t.status === 'Pending') {
      const key = `${t.toFacilityId}::${t.medicineId}`;
      pendingTransferQty.set(key, (pendingTransferQty.get(key) ?? 0) + t.recommendedQuantity);
    }
  }

  const pendingPOQty = new Map<string, number>();
  const orderedPOsByKey = new Map<string, PurchaseOrder[]>();
  const activePOKeys = new Set<string>();
  for (const po of state.purchaseOrders) {
    if (po.status === 'Ordered' || po.status === 'Pending Approval') {
      const key = `${po.facilityId}::${po.medicineId}`;
      pendingPOQty.set(key, (pendingPOQty.get(key) ?? 0) + po.quantity);
      activePOKeys.add(key);
      if (po.status === 'Ordered') {
        const arr = orderedPOsByKey.get(key) ?? [];
        arr.push(po);
        orderedPOsByKey.set(key, arr);
      }
    }
  }

  return {
    facilityMap,
    medicineMap,
    batchGroups,
    consGroups,
    pendingTransferQty,
    pendingPOQty,
    orderedPOsByKey,
    activePOKeys,
  };
}

function buildStockoutPredictions(
  state: DawaiAppState,
  maps: IndexedNetworkMaps,
  today: Date,
  todayStartMs: number,
  daysCache: Map<string, number>
): { predictions: StockoutPrediction[]; totalUnitsInNetwork: number } {
  const predictions: StockoutPrediction[] = [];
  let totalUnitsInNetwork = 0;

  for (const fac of state.facilities) {
    for (const med of state.medicines) {
      const key = `${fac.id}::${med.id}`;
      const rawBatches = maps.batchGroups.get(key) ?? [];
      const hist = maps.consGroups.get(key) ?? [];

      if (rawBatches.length === 0 && hist.length === 0) continue;

      const validBatches = rawBatches.filter(
        (b) => daysBetweenStartMs(todayStartMs, b.expiryDate, daysCache) > 0
      );
      const currentStock = validBatches.reduce((s, b) => s + b.availableQuantity, 0);
      const reservedStock = validBatches.reduce((s, b) => s + b.reservedQuantity, 0);
      totalUnitsInNetwork += currentStock;

      const minimumStockLevel =
        rawBatches.length > 0 ? Math.max(...rawBatches.map((b) => b.minimumStockLevel)) : 0;

      const recent14 = hist.slice(-14);
      const values = recent14.map((r) => r.quantityConsumed);
      const historyDaysCount = values.length;
      const hasSufficientForecastData = historyDaysCount >= 3;

      const { avgDaily, expSmoothed, effectiveDaily: rawEffective, demandTrend } =
        analyzeDemandVelocity(values);
      const effectiveDaily = hasSufficientForecastData ? rawEffective : 0;

      const daysRemaining =
        hasSufficientForecastData && effectiveDaily > 0
          ? Number((currentStock / effectiveDaily).toFixed(1))
          : 999;
      const predictedStockoutDate = !hasSufficientForecastData
        ? 'Insufficient data'
        : daysRemaining >= 999
        ? 'No depletion trend'
        : addDaysISO(today, Math.floor(daysRemaining));

      const pendingIncomingTransfers = maps.pendingTransferQty.get(key) ?? 0;
      const pendingPurchaseOrders = maps.pendingPOQty.get(key) ?? 0;
      const keyOrderedPOs = maps.orderedPOsByKey.get(key) ?? [];

      const incomingBeforeStockout = hasSufficientForecastData
        ? keyOrderedPOs
            .filter((po) => daysRemaining >= 999 || po.expectedDeliveryDate <= predictedStockoutDate)
            .reduce((s, po) => s + po.quantity, 0)
        : 0;

      const adjustedDaysRemaining =
        hasSufficientForecastData && effectiveDaily > 0
          ? Number(((currentStock + incomingBeforeStockout) / effectiveDaily).toFixed(1))
          : daysRemaining;

      const riskLevel: RiskLevel = !hasSufficientForecastData
        ? currentStock <= 0
          ? 'Critical'
          : currentStock < minimumStockLevel
          ? 'High'
          : 'Low'
        : classifyRisk(daysRemaining, med.leadTimeDays, currentStock, minimumStockLevel);
      const { confidencePercent, dataSufficiency } = calcConfidencePercent(values);

      let recommendedAction = 'Maintain standard monitoring';
      if (!hasSufficientForecastData && currentStock <= 0) {
        recommendedAction = 'Zero valid shelf stock — replenish immediately or verify incoming deliveries';
      } else if (!hasSufficientForecastData && currentStock < minimumStockLevel) {
        recommendedAction =
          'Insufficient consumption history; stock is below safety minimum—replenish or record dispensing';
      } else if (!hasSufficientForecastData) {
        recommendedAction =
          'Insufficient data: record at least 3 days of dispensing history to activate stockout predictions';
      } else if (riskLevel === 'Critical') {
        recommendedAction =
          pendingIncomingTransfers > 0 || incomingBeforeStockout > 0
            ? 'Expedite pending transfer/PO arrival and monitor daily ward burn'
            : 'Request immediate inter-facility redistribution and expedite reorder';
      } else if (riskLevel === 'High') {
        recommendedAction = 'Review surplus transfer proposal or initiate supplier procurement';
      } else if (riskLevel === 'Medium') {
        recommendedAction = 'Schedule replenishment before stock crosses reorder threshold';
      }

      const incomingNote =
        incomingBeforeStockout > 0 || pendingIncomingTransfers > 0
          ? ` Incoming pipeline: +${incomingBeforeStockout} ${med.unit} ordered PO arriving before stockout (adjusted runway: ${adjustedDaysRemaining}d) and +${pendingIncomingTransfers} ${med.unit} in pending transfers.`
          : '';
      const surgeNote =
        demandTrend === 'Surging'
          ? ' Sudden recent 3-day demand surge detected—burn rate weighted upward for early shortage prevention.'
          : '';

      const explanation = !hasSufficientForecastData
        ? `${fac.name} holds ${currentStock} ${med.unit} of ${med.name} (safety min: ${minimumStockLevel} ${med.unit}) with ${historyDaysCount} day(s) of recorded consumption. Insufficient historical data to project a reliable stockout date.`
        : riskLevel === 'Critical' || riskLevel === 'High'
        ? `${fac.name} holds ${currentStock} ${med.unit} of ${med.name} against a minimum safety threshold of ${minimumStockLevel} ${med.unit}. At ${effectiveDaily} ${med.unit}/day blended consumption, stock will deplete in ${daysRemaining} days (${predictedStockoutDate}), which is shorter than or near the ${med.leadTimeDays}-day supplier lead time.${surgeNote}${incomingNote}`
        : `${fac.name} holds ${currentStock} ${med.unit} of ${med.name}, providing approximately ${daysRemaining} days of coverage at ${effectiveDaily} ${med.unit}/day.${surgeNote}${incomingNote}`;

      const assumptions = hasSufficientForecastData
        ? [
            `14-day moving average (${avgDaily} ${med.unit}/day across ${historyDaysCount} logged days) blended 70/30 with exponential smoothing (${expSmoothed} ${med.unit}/day).`,
            `Supplier replenishment lead time for ${med.supplierName}: ${med.leadTimeDays} days.`,
            `Minimum safety stock threshold: ${minimumStockLevel} ${med.unit} (${reservedStock} ${med.unit} reserved separately).`,
            ...(demandTrend === 'Surging'
              ? ['Demand trend: Surging (>45% spike in recent 3 days vs. baseline) — effective burn adjusted upward.']
              : []),
          ]
        : [
            `Insufficient historical consumption data (${historyDaysCount} of 3 minimum days recorded).`,
            `Minimum safety stock threshold: ${minimumStockLevel} ${med.unit}; supplier lead time: ${med.leadTimeDays} days.`,
          ];

      const forecastSeries: ForecastPoint[] = [];
      recent14.forEach((r) => {
        forecastSeries.push({
          date: r.date,
          label: r.date.slice(5),
          actualConsumption: r.quantityConsumed,
        });
      });
      for (let day = 0; day <= 14; day++) {
        const dStr = addDaysISO(today, day);
        let arrivedPOQty = 0;
        for (const po of keyOrderedPOs) {
          if (po.expectedDeliveryDate <= dStr) arrivedPOQty += po.quantity;
        }
        forecastSeries.push({
          date: dStr,
          label: day === 0 ? 'Today' : `+${day}d`,
          projectedStock: Math.max(
            0,
            Number((currentStock + arrivedPOQty - effectiveDaily * day).toFixed(1))
          ),
          safetyStock: minimumStockLevel,
        });
      }

      predictions.push({
        key,
        facilityId: fac.id,
        facilityName: fac.name,
        facilityShortName: fac.shortName,
        medicineId: med.id,
        medicineName: med.name,
        scenarioAlias: med.scenarioAlias,
        category: med.category,
        unit: med.unit,
        currentStock,
        reservedStock,
        minimumStockLevel,
        pendingIncomingTransfers,
        pendingPurchaseOrders,
        avgDailyConsumption: effectiveDaily,
        expSmoothedDaily: expSmoothed,
        daysRemaining,
        adjustedDaysRemaining,
        incomingBeforeStockout,
        predictedStockoutDate,
        supplierLeadTimeDays: med.leadTimeDays,
        riskLevel,
        demandTrend,
        confidencePercent,
        historyDaysCount,
        dataSufficiency,
        recommendedAction,
        explanation,
        assumptions,
        forecastSeries,
      });
    }
  }

  const riskOrder: Record<RiskLevel, number> = { Critical: 0, High: 1, Medium: 2, Low: 3 };
  predictions.sort(
    (a, b) => riskOrder[a.riskLevel] - riskOrder[b.riskLevel] || a.daysRemaining - b.daysRemaining
  );

  return { predictions, totalUnitsInNetwork };
}

function buildExpiryIntelligence(
  state: DawaiAppState,
  maps: IndexedNetworkMaps,
  predictions: StockoutPrediction[],
  predictionMap: Map<string, StockoutPrediction>,
  todayStartMs: number,
  daysCache: Map<string, number>
): ExpiryRiskItem[] {
  const expiryRisks: ExpiryRiskItem[] = [];
  const batchesByFacilityMed = new Map<string, MedicineBatch[]>();

  for (const b of state.batches) {
    if (b.availableQuantity <= 0) continue;
    const key = `${b.facilityId}::${b.medicineId}`;
    const arr = batchesByFacilityMed.get(key) ?? [];
    arr.push(b);
    batchesByFacilityMed.set(key, arr);
  }

  for (const [key, list] of batchesByFacilityMed.entries()) {
    list.sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
    const pred = predictionMap.get(key);
    const avgDaily = pred?.avgDailyConsumption ?? 1.0;

    list.forEach((b, idx) => {
      const fac = maps.facilityMap.get(b.facilityId);
      const med = maps.medicineMap.get(b.medicineId);
      if (!fac || !med) return;

      const remainingShelfLifeDays = daysBetweenStartMs(todayStartMs, b.expiryDate, daysCache);
      const isExpired = remainingShelfLifeDays <= 0;
      const estimatedConsumptionBeforeExpiry = isExpired
        ? 0
        : Math.max(0, Math.round(remainingShelfLifeDays * avgDaily));
      const projectedWastageUnits = isExpired
        ? b.availableQuantity
        : Math.max(0, b.availableQuantity - estimatedConsumptionBeforeExpiry);
      const projectedWastageCost = Number((projectedWastageUnits * med.unitCost).toFixed(2));

      let severity: RiskLevel = 'Low';
      if (
        isExpired ||
        remainingShelfLifeDays <= 25 ||
        (remainingShelfLifeDays <= 45 && projectedWastageUnits > 10)
      ) {
        severity = 'Critical';
      } else if (remainingShelfLifeDays <= 60 || projectedWastageUnits > 0) {
        severity = 'High';
      } else if (remainingShelfLifeDays <= 120) {
        severity = 'Medium';
      }

      let candidateFacId: string | null = null;
      let candidateFacName: string | null = null;
      if (!isExpired && (projectedWastageUnits > 0 || remainingShelfLifeDays <= 45)) {
        const needing = predictions
          .filter(
            (p) =>
              p.medicineId === med.id &&
              p.facilityId !== fac.id &&
              (p.riskLevel === 'Critical' || p.riskLevel === 'High' || p.daysRemaining < 18)
          )
          .sort((a, b2) => a.daysRemaining - b2.daysRemaining);
        if (needing.length > 0) {
          candidateFacId = needing[0].facilityId;
          candidateFacName = needing[0].facilityName;
        }
      }

      let suggestedAction = 'Follow standard FEFO dispensing queue';
      if (isExpired) {
        suggestedAction = 'Quarantine immediately — batch has reached expiry';
      } else if (projectedWastageUnits > 0 && candidateFacName) {
        suggestedAction = `Prioritize FEFO issue and redistribute up to ${projectedWastageUnits} ${med.unit} to ${candidateFacName}`;
      } else if (projectedWastageUnits > 0) {
        suggestedAction = `Flag ${projectedWastageUnits} ${med.unit} for network-wide FEFO reallocation to prevent expiry wastage`;
      } else if (remainingShelfLifeDays <= 45) {
        suggestedAction = 'Move to front of pharmacy dispensing shelf (FEFO Priority #1)';
      }

      expiryRisks.push({
        batchId: b.id,
        batchNumber: b.batchNumber,
        facilityId: fac.id,
        facilityName: fac.name,
        facilityShortName: fac.shortName,
        medicineId: med.id,
        medicineName: med.name,
        category: med.category,
        unit: med.unit,
        availableQuantity: b.availableQuantity,
        manufacturingDate: b.manufacturingDate,
        expiryDate: b.expiryDate,
        remainingShelfLifeDays,
        avgDailyConsumption: avgDaily,
        estimatedConsumptionBeforeExpiry,
        projectedWastageUnits,
        projectedWastageCost,
        fefoRank: idx + 1,
        severity,
        suggestedAction,
        redistributionTargetFacilityId: candidateFacId,
        redistributionTargetFacilityName: candidateFacName,
      });
    });
  }

  expiryRisks.sort((a, b) => a.remainingShelfLifeDays - b.remainingShelfLifeDays);
  return expiryRisks;
}

function buildRedistributionProposals(
  state: DawaiAppState,
  maps: IndexedNetworkMaps,
  predictions: StockoutPrediction[],
  today: Date,
  todayStartMs: number,
  daysCache: Map<string, number>
): { recommendedTransfers: TransferProposal[]; availableSurplusUnits: number } {
  const existingPendingKeys = new Set(
    state.transfers
      .filter((t) => t.status === 'Pending')
      .map((t) => `${t.fromFacilityId}::${t.toFacilityId}::${t.medicineId}`)
  );

  let availableSurplusUnits = 0;
  const surplusByMedicine = new Map<
    string,
    Array<{
      facilityId: string;
      pred: StockoutPrediction;
      surplusUnits: number;
      fefoBatch: MedicineBatch;
      fefoShelfLife: number;
    }>
  >();

  for (const pred of predictions) {
    const bufferNeeded = Math.max(
      pred.minimumStockLevel,
      Math.ceil(pred.avgDailyConsumption * 10)
    );
    const surplus = Math.max(0, pred.currentStock - bufferNeeded);
    if (surplus >= 6) {
      availableSurplusUnits += surplus;
      const facBatches = (maps.batchGroups.get(pred.key) ?? [])
        .filter(
          (b) =>
            b.availableQuantity > 0 &&
            daysBetweenStartMs(todayStartMs, b.expiryDate, daysCache) >= 12
        )
        .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
      if (facBatches.length > 0) {
        const fefoBatch = facBatches[0];
        const list = surplusByMedicine.get(pred.medicineId) ?? [];
        list.push({
          facilityId: pred.facilityId,
          pred,
          surplusUnits: surplus,
          fefoBatch,
          fefoShelfLife: daysBetweenStartMs(todayStartMs, fefoBatch.expiryDate, daysCache),
        });
        surplusByMedicine.set(pred.medicineId, list);
      }
    }
  }

  const generatedProposals: TransferProposal[] = [];
  const consumedSurplusTracker = new Map<string, number>();

  const shortageTargets = predictions.filter(
    (p) =>
      p.dataSufficiency !== 'insufficient' &&
      (p.riskLevel === 'Critical' || p.riskLevel === 'High')
  );

  for (const target of shortageTargets) {
    const med = maps.medicineMap.get(target.medicineId);
    const toFac = maps.facilityMap.get(target.facilityId);
    if (!med || !toFac) continue;

    const candidates = (surplusByMedicine.get(target.medicineId) ?? [])
      .filter((c) => c.facilityId !== target.facilityId)
      .sort((a, b) => {
        const aExpiringBonus = a.fefoShelfLife <= 45 ? -100 : 0;
        const bExpiringBonus = b.fefoShelfLife <= 45 ? -100 : 0;
        const aTransit = maps.facilityMap.get(a.facilityId)?.transitHoursTo[target.facilityId] ?? 4;
        const bTransit = maps.facilityMap.get(b.facilityId)?.transitHoursTo[target.facilityId] ?? 4;
        return aExpiringBonus + aTransit - (bExpiringBonus + bTransit);
      });

    if (candidates.length === 0) continue;

    const best = candidates[0];
    const fromFac = maps.facilityMap.get(best.facilityId);
    if (!fromFac) continue;

    const dedupKey = `${fromFac.id}::${toFac.id}::${med.id}`;
    if (
      existingPendingKeys.has(dedupKey) ||
      state.dismissedRecommendationKeys.includes(dedupKey)
    ) {
      continue;
    }

    const alreadyAllocated = consumedSurplusTracker.get(`${fromFac.id}::${med.id}`) ?? 0;
    const remainingSurplus = best.surplusUnits - alreadyAllocated;
    if (remainingSurplus < 5) continue;

    const transitHours = fromFac.transitHoursTo[toFac.id] ?? 2.5;
    const transitDays = Math.ceil(transitHours / 24);
    const usableDaysForReceiver = Math.max(0, best.fefoShelfLife - transitDays - 2);
    if (usableDaysForReceiver < 5) continue;

    const receiverConsumableBeforeExpiry =
      target.avgDailyConsumption > 0
        ? Math.max(5, Math.floor(usableDaysForReceiver * target.avgDailyConsumption))
        : 9999;

    const desiredAddition = Math.max(
      10,
      Math.ceil(Math.max(0.5, target.avgDailyConsumption) * 20 - target.currentStock)
    );
    const maxSafeTransfer = Math.min(
      remainingSurplus,
      best.fefoBatch.availableQuantity,
      best.pred.currentStock - best.pred.minimumStockLevel,
      receiverConsumableBeforeExpiry
    );
    const finalQty = Math.min(desiredAddition, maxSafeTransfer);
    if (finalQty < 5) continue;

    consumedSurplusTracker.set(`${fromFac.id}::${med.id}`, alreadyAllocated + finalQty);

    const toDaysAfter = Number(
      ((target.currentStock + finalQty) / Math.max(0.5, target.avgDailyConsumption)).toFixed(1)
    );
    const avoidsExpiryWastage = best.fefoShelfLife <= 45;

    generatedProposals.push({
      id: `TRF-AI-${fromFac.code.slice(-1)}${toFac.code.slice(-1)}-${med.code}`,
      medicineId: med.id,
      medicineName: med.name,
      unit: med.unit,
      fromFacilityId: fromFac.id,
      fromFacilityName: fromFac.name,
      fromFacilityShortName: fromFac.shortName,
      toFacilityId: toFac.id,
      toFacilityName: toFac.name,
      toFacilityShortName: toFac.shortName,
      batchId: best.fefoBatch.id,
      batchNumber: best.fefoBatch.batchNumber,
      batchExpiryDate: best.fefoBatch.expiryDate,
      batchShelfLifeDays: best.fefoShelfLife,
      recommendedQuantity: finalQty,
      fromCurrentStock: best.pred.currentStock,
      fromSafetyStock: best.pred.minimumStockLevel,
      fromPostTransferStock: best.pred.currentStock - finalQty,
      toCurrentStock: target.currentStock,
      toAvgDailyConsumption: target.avgDailyConsumption,
      toDaysRemainingBefore: target.daysRemaining,
      toDaysRemainingAfter: toDaysAfter,
      transitHours,
      priority: target.riskLevel === 'Critical' ? 'Critical' : 'High',
      reason: `${toFac.name} is predicted to run out of ${med.name} within ${target.daysRemaining} days (${target.currentStock} ${med.unit} remaining). ${fromFac.name} holds ${best.pred.currentStock} ${med.unit} with ${remainingSurplus} ${med.unit} available above safety reserves. Transferring ${finalQty} ${med.unit} from FEFO batch ${best.fefoBatch.batchNumber} extends ${toFac.shortName} coverage to ${toDaysAfter} days while keeping ${fromFac.shortName} safely above its ${best.pred.minimumStockLevel} ${med.unit} minimum threshold.${avoidsExpiryWastage ? ` Also prevents near-expiry wastage (${best.fefoShelfLife} days shelf life).` : ''}`,
      assumptions: [
        `Receiving consumption rate: ${target.avgDailyConsumption} ${med.unit}/day (14-day blended forecast).`,
        `Supplying facility retains ${best.pred.currentStock - finalQty} ${med.unit} (minimum safety stock: ${best.pred.minimumStockLevel} ${med.unit}).`,
        `FEFO batch ${best.fefoBatch.batchNumber} expires ${best.fefoBatch.expiryDate} (${best.fefoShelfLife} days remaining — sufficient for ${toFac.shortName} consumption).`,
        `Estimated road transfer duration: ${transitHours} hours (${med.storageRequirement}).`,
        'Manual administrator approval required before stock is reassigned.',
      ],
      status: 'Pending',
      createdAt: today.toISOString(),
      avoidsExpiryWastage,
    });
  }

  const pendingManualTransfers = state.transfers.filter((t) => t.status === 'Pending');
  return {
    recommendedTransfers: [...pendingManualTransfers, ...generatedProposals],
    availableSurplusUnits,
  };
}

function buildProcurementRecommendations(
  maps: IndexedNetworkMaps,
  predictions: StockoutPrediction[],
  today: Date
): ProcurementRecommendation[] {
  const recs: ProcurementRecommendation[] = [];

  for (const pred of predictions) {
    if (pred.dataSufficiency === 'insufficient' || pred.avgDailyConsumption <= 0) continue;
    const med = maps.medicineMap.get(pred.medicineId);
    if (!med) continue;

    const pendingIncoming = pred.pendingIncomingTransfers + pred.pendingPurchaseOrders;
    const effectiveInventory = pred.currentStock + pendingIncoming;
    const reorderPoint = Math.ceil(
      pred.avgDailyConsumption * med.leadTimeDays + pred.minimumStockLevel
    );
    const forecast30DayDemand = Math.ceil(pred.avgDailyConsumption * 30);

    if (effectiveInventory <= reorderPoint + Math.ceil(pred.avgDailyConsumption * 4)) {
      const targetStock = forecast30DayDemand + pred.minimumStockLevel;
      const recommendedQuantity = Math.max(15, Math.ceil((targetStock - effectiveInventory) / 5) * 5);

      const daysUntilReorderPoint = Math.max(
        0,
        Math.floor((effectiveInventory - reorderPoint) / Math.max(0.5, pred.avgDailyConsumption))
      );
      const suggestedReorderDate = addDaysISO(today, daysUntilReorderPoint);
      const estimatedReplenishmentDate = addDaysISO(
        today,
        daysUntilReorderPoint + med.leadTimeDays
      );

      const priority: 'Critical' | 'High' | 'Medium' =
        pred.riskLevel === 'Critical'
          ? 'Critical'
          : pred.riskLevel === 'High' || effectiveInventory < reorderPoint
          ? 'High'
          : 'Medium';

      recs.push({
        key: pred.key,
        facilityId: pred.facilityId,
        facilityName: pred.facilityName,
        facilityShortName: pred.facilityShortName,
        medicineId: pred.medicineId,
        medicineName: pred.medicineName,
        supplierName: med.supplierName,
        unit: med.unit,
        currentStock: pred.currentStock,
        pendingIncoming,
        minimumStockLevel: pred.minimumStockLevel,
        avgDailyConsumption: pred.avgDailyConsumption,
        forecast30DayDemand,
        reorderPoint,
        recommendedQuantity,
        suggestedReorderDate,
        estimatedReplenishmentDate,
        leadTimeDays: med.leadTimeDays,
        unitCost: med.unitCost,
        estimatedCost: Number((recommendedQuantity * med.unitCost).toFixed(2)),
        priority,
        rationale: `Effective stock (${effectiveInventory} ${med.unit}, including ${pendingIncoming} incoming) is ${effectiveInventory <= reorderPoint ? 'below' : 'approaching'} reorder point (${reorderPoint} ${med.unit}). Ordering ${recommendedQuantity} ${med.unit} covers 30-day projected demand (${forecast30DayDemand} ${med.unit}) plus safety stock with ${med.leadTimeDays}-day supplier lead time.`,
      });
    }
  }

  const prioRank = { Critical: 0, High: 1, Medium: 2 };
  recs.sort((a, b) => prioRank[a.priority] - prioRank[b.priority]);
  return recs;
}

function buildOperationalAlerts(
  state: DawaiAppState,
  maps: IndexedNetworkMaps,
  predictions: StockoutPrediction[],
  expiryRisks: ExpiryRiskItem[],
  recommendedTransfers: TransferProposal[],
  procurementRecommendations: ProcurementRecommendation[],
  today: Date
): SystemAlert[] {
  const alerts: SystemAlert[] = [];
  const isoNow = today.toISOString();

  for (const p of predictions) {
    if (p.riskLevel === 'Critical') {
      alerts.push({
        id: `alrt-stock-${p.key}`,
        type: 'Critical Stockout',
        severity: 'Critical',
        title: `Critical stockout predicted: ${p.medicineName}`,
        description: `${p.facilityShortName} has ${p.currentStock} ${p.unit} (${p.daysRemaining} days left; stockout est. ${p.predictedStockoutDate}).`,
        facilityName: p.facilityName,
        medicineName: p.medicineName,
        targetModule: 'predictions',
        createdAt: isoNow,
      });
    } else if (p.riskLevel === 'High') {
      alerts.push({
        id: `alrt-low-${p.key}`,
        type: 'Low Inventory',
        severity: 'High',
        title: `Low inventory alert: ${p.medicineName}`,
        description: `${p.facilityShortName} is below safety threshold (${p.currentStock}/${p.minimumStockLevel} ${p.unit}, ${p.daysRemaining} days remaining).`,
        facilityName: p.facilityName,
        medicineName: p.medicineName,
        targetModule: 'inventory',
        createdAt: isoNow,
      });
    }
  }

  for (const e of expiryRisks) {
    if (e.remainingShelfLifeDays <= 45) {
      alerts.push({
        id: `alrt-exp-${e.batchId}`,
        type: 'Expiry Risk',
        severity: e.remainingShelfLifeDays <= 25 ? 'Critical' : 'High',
        title: `Batch ${e.batchNumber} expiring in ${e.remainingShelfLifeDays} days`,
        description: `${e.medicineName} at ${e.facilityShortName}: ${e.availableQuantity} ${e.unit} available, est. ${e.projectedWastageUnits} ${e.unit} wastage if not redistributed.`,
        facilityName: e.facilityName,
        medicineName: e.medicineName,
        targetModule: 'expiry',
        createdAt: isoNow,
      });
    }
  }

  for (const t of recommendedTransfers) {
    alerts.push({
      id: `alrt-trf-${t.id}`,
      type: 'Redistribution',
      severity: t.priority,
      title: `Transfer proposal awaiting review: ${t.recommendedQuantity} ${t.unit} ${t.medicineName}`,
      description: `${t.fromFacilityShortName} → ${t.toFacilityShortName} (Batch ${t.batchNumber}, ${t.transitHours}h transit). Manual approval required.`,
      facilityName: t.toFacilityName,
      medicineName: t.medicineName,
      targetModule: 'redistribution',
      createdAt: t.createdAt,
    });
  }

  for (const po of state.purchaseOrders) {
    if (po.status === 'Pending Approval') {
      alerts.push({
        id: `alrt-po-${po.id}`,
        type: 'Pending Approval',
        severity: po.priority,
        title: `Purchase order pending approval: ${po.id}`,
        description: `${po.quantity} ${po.unit} of ${po.medicineName} for ${po.facilityName} ($${po.totalCost.toFixed(2)}).`,
        facilityName: po.facilityName,
        medicineName: po.medicineName,
        targetModule: 'procurement',
        createdAt: po.orderDate,
      });
    }
  }

  for (const rec of procurementRecommendations) {
    if ((rec.priority === 'Critical' || rec.priority === 'High') && !maps.activePOKeys.has(rec.key)) {
      alerts.push({
        id: `alrt-proc-${rec.key}`,
        type: 'Procurement',
        severity: rec.priority,
        title: `Procurement reminder: ${rec.medicineName}`,
        description: `${rec.facilityShortName} needs ${rec.recommendedQuantity} ${rec.unit} ordered by ${rec.suggestedReorderDate} (${rec.leadTimeDays}d supplier lead time).`,
        facilityName: rec.facilityName,
        medicineName: rec.medicineName,
        targetModule: 'procurement',
        createdAt: isoNow,
      });
    }
  }

  return alerts;
}

function computeImpactMetrics(
  state: DawaiAppState,
  predictions: StockoutPrediction[],
  recommendedTransfers: TransferProposal[],
  activePOKeys: Set<string>
): OperationalImpactSummary {
  const approvedTransfers = state.transfers.filter((t) => t.status === 'Approved');
  const unitsRedistributed = approvedTransfers.reduce((s, t) => s + t.recommendedQuantity, 0);
  const expiryWastePreventedUnits = approvedTransfers
    .filter((t) => t.avoidsExpiryWastage)
    .reduce((s, t) => s + t.recommendedQuantity, 0);

  const pendingTransferTargetKeys = new Set(
    recommendedTransfers.map((t) => `${t.toFacilityId}::${t.medicineId}`)
  );

  let mitigatedAtRiskCount = 0;
  let unmitigatedAtRiskCount = 0;
  for (const p of predictions) {
    if (p.riskLevel !== 'Critical' && p.riskLevel !== 'High') continue;
    if (pendingTransferTargetKeys.has(p.key) || activePOKeys.has(p.key)) {
      mitigatedAtRiskCount += 1;
    } else {
      unmitigatedAtRiskCount += 1;
    }
  }

  return {
    approvedTransfersCount: approvedTransfers.length,
    unitsRedistributed,
    expiryWastePreventedUnits,
    mitigatedAtRiskCount,
    unmitigatedAtRiskCount,
  };
}

export function computeNetworkIntelligence(state: DawaiAppState): NetworkIntelligence {
  const today = new Date();
  const todayStartMs = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  const daysCache = new Map<string, number>();
  const maps = buildIndexedLookupMaps(state);

  const { predictions, totalUnitsInNetwork } = buildStockoutPredictions(
    state,
    maps,
    today,
    todayStartMs,
    daysCache
  );
  const predictionMap = new Map(predictions.map((p) => [p.key, p]));

  const expiryRisks = buildExpiryIntelligence(
    state,
    maps,
    predictions,
    predictionMap,
    todayStartMs,
    daysCache
  );
  const { recommendedTransfers, availableSurplusUnits } = buildRedistributionProposals(
    state,
    maps,
    predictions,
    today,
    todayStartMs,
    daysCache
  );
  const procurementRecommendations = buildProcurementRecommendations(maps, predictions, today);
  const alerts = buildOperationalAlerts(
    state,
    maps,
    predictions,
    expiryRisks,
    recommendedTransfers,
    procurementRecommendations,
    today
  );
  const impact = computeImpactMetrics(
    state,
    predictions,
    recommendedTransfers,
    maps.activePOKeys
  );

  const expiringBatches = expiryRisks.filter((e) => e.remainingShelfLifeDays <= 45);
  const projectedWastageUnits = expiryRisks.reduce((s, e) => s + e.projectedWastageUnits, 0);
  const projectedWastageValue = Number(
    expiryRisks.reduce((s, e) => s + e.projectedWastageCost, 0).toFixed(2)
  );
  const criticalCount = predictions.filter((p) => p.riskLevel === 'Critical').length;
  const highCount = predictions.filter((p) => p.riskLevel === 'High').length;
  const lowStockCount = predictions.filter(
    (p) => p.currentStock < p.minimumStockLevel || p.riskLevel === 'High'
  ).length;
  const healthyCount = predictions.filter(
    (p) => p.riskLevel === 'Low' || p.riskLevel === 'Medium'
  ).length;
  const healthScorePercent =
    predictions.length > 0 ? Math.round((healthyCount / predictions.length) * 100) : 0;

  return {
    predictions,
    expiryRisks,
    recommendedTransfers,
    procurementRecommendations,
    alerts,
    impact,
    kpis: {
      totalFacilities: state.facilities.length,
      totalMedicines: state.medicines.length,
      totalUnitsInNetwork,
      criticalStockouts: criticalCount,
      lowStockCount,
      atRiskItems: criticalCount + highCount,
      healthScorePercent,
      expiringBatchesCount: expiringBatches.length,
      projectedWastageUnits,
      projectedWastageValue,
      availableSurplusUnits,
      pendingRedistributions: recommendedTransfers.length,
      approvedRedistributions: impact.approvedTransfersCount,
      procurementNeededCount: procurementRecommendations.length,
    },
  };
}
