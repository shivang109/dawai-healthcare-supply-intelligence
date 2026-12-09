import { computeNetworkIntelligence, type NetworkIntelligence } from '../src/engine/supplyIntelligence.ts';
import type { DawaiAppState } from '../src/types/dawai.ts';

export interface FacilityContextItem {
  id: string;
  code: string;
  name: string;
  shortName: string;
  city: string;
  region: string;
  beds: number;
  type: string;
  transitHoursTo: Record<string, number>;
  totalStock: number;
  totalReserved: number;
  totalSafetyMin: number;
  trackedMedicinesCount: number;
  criticalCount: number;
  lowStockCount: number;
  expiringBatchesCount: number;
  healthPercent: number;
}

export interface MedicineContextItem {
  id: string;
  code: string;
  name: string;
  scenarioAlias?: string;
  category: string;
  unit: string;
  manufacturer: string;
  unitCost: number;
  supplierName: string;
  leadTimeDays: number;
  storageRequirement: string;
  networkAvailableStock: number;
  networkReservedStock: number;
  facilitiesHoldingCount: number;
}

export interface BatchContextItem {
  id: string;
  batchNumber: string;
  facilityId: string;
  facilityName: string;
  medicineId: string;
  medicineName: string;
  unit: string;
  availableQuantity: number;
  reservedQuantity: number;
  minimumStockLevel: number;
  manufacturingDate: string;
  expiryDate: string;
  remainingShelfLifeDays: number;
}

export interface ConsumptionSummaryItem {
  facilityId: string;
  facilityName: string;
  medicineId: string;
  medicineName: string;
  unit: string;
  recordCount: number;
  earliestDate: string;
  latestDate: string;
  totalConsumed: number;
  avgDailyConsumed: number;
}

export interface NetworkContextSnapshot {
  asOfDate: string;
  scope: {
    selectedFacilityFilter: string;
    restrictedFacilityId: string | null;
    scopeLabel: string;
    userRole: string;
    canApproveTransfers: boolean;
    canApprovePurchaseOrders: boolean;
  };
  dataStatus: {
    isEmpty: boolean;
    hasFacilities: boolean;
    hasMedicines: boolean;
    hasBatches: boolean;
    hasConsumptionHistory: boolean;
    reportingPeriod: {
      startDate: string | null;
      endDate: string | null;
      totalRecords: number;
      totalUnitsConsumed: number;
    };
    dataLimitations: string[];
  };
  kpis: NetworkIntelligence['kpis'];
  facilities: FacilityContextItem[];
  medicines: MedicineContextItem[];
  batches: BatchContextItem[];
  consumptionSummary: ConsumptionSummaryItem[];
  stockoutPredictions: Array<{
    facility: string;
    facilityId: string;
    medicine: string;
    medicineId: string;
    alias: string | null;
    category: string;
    stock: number;
    reserved: number;
    unit: string;
    safetyMin: number;
    avgDailyUse: number;
    expSmoothedDaily: number;
    daysLeft: number;
    adjustedDaysLeft: number;
    pendingIncoming: number;
    pendingTransfersIn: number;
    pendingPurchaseOrdersIn: number;
    estStockoutDate: string;
    leadTimeDays: number;
    risk: string;
    confidencePercent: number;
    historyDaysCount: number;
    dataSufficiency: string;
    recommendedAction: string;
    explanation: string;
    assumptions: string[];
  }>;
  expiryRisks: Array<{
    batch: string;
    medicine: string;
    facility: string;
    facilityId: string;
    available: number;
    unit: string;
    expiryDate: string;
    shelfLifeDays: number;
    estUseBeforeExpiry: number;
    projectedWastage: number;
    projectedWastageCost: number;
    fefoRank: number;
    severity: string;
    suggestedAction: string;
    candidateTarget: string | null;
  }>;
  pendingRedistributionProposals: Array<{
    id: string;
    medicine: string;
    from: string;
    fromFacilityId: string;
    to: string;
    toFacilityId: string;
    qty: number;
    unit: string;
    batch: string;
    fromAfter: number;
    fromSafetyMin: number;
    toDaysBefore: number;
    toDaysAfter: number;
    transitHours: number;
    priority: string;
    reason: string;
    avoidsExpiryWastage?: boolean;
  }>;
  transferHistory: Array<{
    id: string;
    medicine: string;
    from: string;
    to: string;
    qty: number;
    unit: string;
    batch: string;
    status: string;
    createdAt: string;
    decidedAt?: string;
    decidedBy?: string;
  }>;
  procurementRecommendations: Array<{
    facility: string;
    facilityId: string;
    medicine: string;
    currentStock: number;
    pendingIncoming: number;
    minimumStockLevel: number;
    forecast30d: number;
    reorderPoint: number;
    recommendedQty: number;
    unit: string;
    estimatedCost: number;
    suggestedReorderDate: string;
    estimatedReplenishmentDate: string;
    supplier: string;
    leadTimeDays: number;
    priority: string;
    rationale: string;
  }>;
  purchaseOrders: Array<{
    id: string;
    facility: string;
    facilityId: string;
    medicine: string;
    supplier: string;
    qty: number;
    unit: string;
    totalCost: number;
    leadTimeDays: number;
    orderDate: string;
    expectedDeliveryDate: string;
    status: string;
    priority: string;
  }>;
}

export function normalizeAppState(raw: unknown): DawaiAppState {
  const obj = raw && typeof raw === 'object' ? (raw as Partial<DawaiAppState>) : {};
  return {
    facilities: Array.isArray(obj.facilities) ? obj.facilities : [],
    medicines: Array.isArray(obj.medicines) ? obj.medicines : [],
    batches: Array.isArray(obj.batches) ? obj.batches : [],
    consumption: Array.isArray(obj.consumption) ? obj.consumption : [],
    transfers: Array.isArray(obj.transfers) ? obj.transfers : [],
    purchaseOrders: Array.isArray(obj.purchaseOrders) ? obj.purchaseOrders : [],
    auditLogs: Array.isArray(obj.auditLogs) ? obj.auditLogs : [],
    readAlertIds: Array.isArray(obj.readAlertIds) ? obj.readAlertIds : [],
    dismissedRecommendationKeys: Array.isArray(obj.dismissedRecommendationKeys)
      ? obj.dismissedRecommendationKeys
      : [],
  };
}

function daysUntil(expiryISO: string): number {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const target = new Date(`${expiryISO}T00:00:00`);
  return Math.round((target.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
}

export function buildAuthoritativeAiContext(params: {
  rawState: unknown;
  userRole: string;
  restrictedFacilityId?: string | null;
  selectedFacilityFilter?: string;
}): NetworkContextSnapshot {
  const fullState = normalizeAppState(params.rawState);
  const restrictedFacilityId =
    params.userRole === 'Supply Chain Manager' || params.userRole === 'System Administrator'
      ? null
      : params.restrictedFacilityId ?? null;

  // Enforce facility-level isolation when the user is assigned to a specific facility
  const effectiveFacilityFilter = restrictedFacilityId
    ? restrictedFacilityId
    : params.selectedFacilityFilter && params.selectedFacilityFilter !== 'all'
    ? params.selectedFacilityFilter
    : 'all';

  const scopedState: DawaiAppState = restrictedFacilityId
    ? {
        ...fullState,
        facilities: fullState.facilities.filter((f) => f.id === restrictedFacilityId),
        batches: fullState.batches.filter((b) => b.facilityId === restrictedFacilityId),
        consumption: fullState.consumption.filter((c) => c.facilityId === restrictedFacilityId),
        transfers: fullState.transfers.filter(
          (t) => t.fromFacilityId === restrictedFacilityId || t.toFacilityId === restrictedFacilityId
        ),
        purchaseOrders: fullState.purchaseOrders.filter((p) => p.facilityId === restrictedFacilityId),
      }
    : fullState;

  const intel = computeNetworkIntelligence(scopedState);
  const facilityMap = new Map(scopedState.facilities.map((f) => [f.id, f]));
  const medicineMap = new Map(scopedState.medicines.map((m) => [m.id, m]));

  const matchesFilter = (facilityId: string) =>
    effectiveFacilityFilter === 'all' || facilityId === effectiveFacilityFilter;

  const filteredPredictions = intel.predictions.filter((p) => matchesFilter(p.facilityId));
  const filteredExpiry = intel.expiryRisks.filter((e) => matchesFilter(e.facilityId));
  const filteredProposals = intel.recommendedTransfers.filter(
    (t) =>
      effectiveFacilityFilter === 'all' ||
      t.fromFacilityId === effectiveFacilityFilter ||
      t.toFacilityId === effectiveFacilityFilter
  );
  const filteredProcurement = intel.procurementRecommendations.filter((r) =>
    matchesFilter(r.facilityId)
  );
  const filteredBatches = scopedState.batches.filter((b) => matchesFilter(b.facilityId));
  const filteredConsumption = scopedState.consumption.filter((c) => matchesFilter(c.facilityId));
  const filteredPOs = scopedState.purchaseOrders.filter((po) => matchesFilter(po.facilityId));
  const filteredTransfers = scopedState.transfers.filter(
    (t) =>
      effectiveFacilityFilter === 'all' ||
      t.fromFacilityId === effectiveFacilityFilter ||
      t.toFacilityId === effectiveFacilityFilter
  );
  const visibleFacilities = scopedState.facilities.filter((f) => matchesFilter(f.id));

  // Reporting window & limitations
  const sortedDates = filteredConsumption.map((c) => c.date).sort();
  const totalUnitsConsumed = filteredConsumption.reduce((s, c) => s + c.quantityConsumed, 0);
  const insufficientCount = filteredPredictions.filter(
    (p) => p.dataSufficiency === 'insufficient'
  ).length;
  const limitedCount = filteredPredictions.filter((p) => p.dataSufficiency === 'limited').length;

  const dataLimitations: string[] = [];
  if (scopedState.facilities.length === 0) {
    dataLimitations.push('No healthcare facilities have been registered yet.');
  }
  if (scopedState.medicines.length === 0) {
    dataLimitations.push('No medicines have been added to the catalog yet.');
  }
  if (filteredBatches.length === 0 && scopedState.facilities.length > 0 && scopedState.medicines.length > 0) {
    dataLimitations.push('No stock batches are recorded yet, so available shelf quantities are zero.');
  }
  if (filteredConsumption.length === 0 && filteredBatches.length > 0) {
    dataLimitations.push(
      'No daily consumption history is recorded yet; stockout dates and demand forecasts cannot be computed reliably.'
    );
  } else {
    if (insufficientCount > 0) {
      dataLimitations.push(
        `${insufficientCount} facility-medicine pair(s) have fewer than 3 days of consumption history (marked insufficient data).`
      );
    }
    if (limitedCount > 0) {
      dataLimitations.push(
        `${limitedCount} facility-medicine pair(s) have 3–6 days of consumption history (limited forecast confidence).`
      );
    }
  }

  // Aggregate facility summaries
  const facilities: FacilityContextItem[] = visibleFacilities.map((f) => {
    const preds = filteredPredictions.filter((p) => p.facilityId === f.id);
    const exps = filteredExpiry.filter((e) => e.facilityId === f.id && e.remainingShelfLifeDays <= 45);
    const totalStock = preds.reduce((s, p) => s + p.currentStock, 0);
    const totalReserved = preds.reduce((s, p) => s + p.reservedStock, 0);
    const totalSafetyMin = preds.reduce((s, p) => s + p.minimumStockLevel, 0);
    const healthy = preds.filter((p) => p.riskLevel === 'Low' || p.riskLevel === 'Medium').length;
    const critical = preds.filter((p) => p.riskLevel === 'Critical').length;
    const lowStock = preds.filter((p) => p.currentStock < p.minimumStockLevel || p.riskLevel === 'High').length;

    return {
      id: f.id,
      code: f.code,
      name: f.name,
      shortName: f.shortName,
      city: f.city,
      region: f.region,
      beds: f.beds,
      type: f.type,
      transitHoursTo: f.transitHoursTo,
      totalStock,
      totalReserved,
      totalSafetyMin,
      trackedMedicinesCount: preds.length,
      criticalCount: critical,
      lowStockCount: lowStock,
      expiringBatchesCount: exps.length,
      healthPercent: preds.length > 0 ? Math.round((healthy / preds.length) * 100) : 0,
    };
  });

  // Aggregate medicine catalog summaries across scope
  const medicines: MedicineContextItem[] = scopedState.medicines.map((m) => {
    const medBatches = filteredBatches.filter((b) => b.medicineId === m.id);
    const holdingFacs = new Set(medBatches.filter((b) => b.availableQuantity > 0).map((b) => b.facilityId));
    return {
      id: m.id,
      code: m.code,
      name: m.name,
      scenarioAlias: m.scenarioAlias,
      category: m.category,
      unit: m.unit,
      manufacturer: m.manufacturer,
      unitCost: m.unitCost,
      supplierName: m.supplierName,
      leadTimeDays: m.leadTimeDays,
      storageRequirement: m.storageRequirement,
      networkAvailableStock: medBatches.reduce((s, b) => s + b.availableQuantity, 0),
      networkReservedStock: medBatches.reduce((s, b) => s + b.reservedQuantity, 0),
      facilitiesHoldingCount: holdingFacs.size,
    };
  });

  const batches: BatchContextItem[] = [...filteredBatches]
    .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate))
    .map((b) => ({
      id: b.id,
      batchNumber: b.batchNumber,
      facilityId: b.facilityId,
      facilityName: facilityMap.get(b.facilityId)?.name ?? b.facilityId,
      medicineId: b.medicineId,
      medicineName: medicineMap.get(b.medicineId)?.name ?? b.medicineId,
      unit: medicineMap.get(b.medicineId)?.unit ?? 'units',
      availableQuantity: b.availableQuantity,
      reservedQuantity: b.reservedQuantity,
      minimumStockLevel: b.minimumStockLevel,
      manufacturingDate: b.manufacturingDate,
      expiryDate: b.expiryDate,
      remainingShelfLifeDays: daysUntil(b.expiryDate),
    }));

  // Aggregate consumption history by facility + medicine
  const consGroups = new Map<string, typeof filteredConsumption>();
  for (const c of filteredConsumption) {
    const key = `${c.facilityId}::${c.medicineId}`;
    const arr = consGroups.get(key) ?? [];
    arr.push(c);
    consGroups.set(key, arr);
  }
  const consumptionSummary: ConsumptionSummaryItem[] = Array.from(consGroups.entries()).map(
    ([key, rows]) => {
      const [facilityId, medicineId] = key.split('::');
      const dates = rows.map((r) => r.date).sort();
      const total = rows.reduce((s, r) => s + r.quantityConsumed, 0);
      return {
        facilityId,
        facilityName: facilityMap.get(facilityId)?.name ?? facilityId,
        medicineId,
        medicineName: medicineMap.get(medicineId)?.name ?? medicineId,
        unit: medicineMap.get(medicineId)?.unit ?? 'units',
        recordCount: rows.length,
        earliestDate: dates[0],
        latestDate: dates[dates.length - 1],
        totalConsumed: total,
        avgDailyConsumed: Number((total / rows.length).toFixed(2)),
      };
    }
  );

  // Scope-adjusted KPIs so single-facility view matches exactly
  const totalUnitsScoped = filteredBatches.reduce((s, b) => s + b.availableQuantity, 0);
  const healthyScoped = filteredPredictions.filter(
    (p) => p.riskLevel === 'Low' || p.riskLevel === 'Medium'
  ).length;
  const criticalScoped = filteredPredictions.filter((p) => p.riskLevel === 'Critical').length;
  const lowScoped = filteredPredictions.filter(
    (p) => p.currentStock < p.minimumStockLevel || p.riskLevel === 'High'
  ).length;
  const expiring45 = filteredExpiry.filter((e) => e.remainingShelfLifeDays <= 45);
  const surplusScoped = filteredPredictions.reduce((s, p) => {
    const buf = Math.max(p.minimumStockLevel, Math.ceil(p.avgDailyConsumption * 10));
    return s + Math.max(0, p.currentStock - buf);
  }, 0);

  const canApprove =
    params.userRole === 'Hospital Administrator' ||
    params.userRole === 'Supply Chain Manager' ||
    params.userRole === 'System Administrator';

  const isEmpty =
    scopedState.facilities.length === 0 &&
    scopedState.medicines.length === 0 &&
    scopedState.batches.length === 0;

  return {
    asOfDate: new Date().toISOString().slice(0, 10),
    scope: {
      selectedFacilityFilter: effectiveFacilityFilter,
      restrictedFacilityId,
      scopeLabel:
        effectiveFacilityFilter === 'all'
          ? 'All Connected Facilities'
          : facilityMap.get(effectiveFacilityFilter)?.name ?? effectiveFacilityFilter,
      userRole: params.userRole,
      canApproveTransfers: canApprove,
      canApprovePurchaseOrders: canApprove,
    },
    dataStatus: {
      isEmpty,
      hasFacilities: scopedState.facilities.length > 0,
      hasMedicines: scopedState.medicines.length > 0,
      hasBatches: filteredBatches.length > 0,
      hasConsumptionHistory: filteredConsumption.length > 0,
      reportingPeriod: {
        startDate: sortedDates[0] ?? null,
        endDate: sortedDates[sortedDates.length - 1] ?? null,
        totalRecords: filteredConsumption.length,
        totalUnitsConsumed,
      },
      dataLimitations,
    },
    kpis:
      effectiveFacilityFilter === 'all'
        ? intel.kpis
        : {
            totalFacilities: visibleFacilities.length,
            totalMedicines: medicines.length,
            totalUnitsInNetwork: totalUnitsScoped,
            criticalStockouts: criticalScoped,
            lowStockCount: lowScoped,
            atRiskItems: filteredPredictions.filter(
              (p) => p.riskLevel === 'Critical' || p.riskLevel === 'High'
            ).length,
            healthScorePercent:
              filteredPredictions.length > 0
                ? Math.round((healthyScoped / filteredPredictions.length) * 100)
                : 0,
            expiringBatchesCount: expiring45.length,
            projectedWastageUnits: filteredExpiry.reduce((s, e) => s + e.projectedWastageUnits, 0),
            projectedWastageValue: Number(
              filteredExpiry.reduce((s, e) => s + e.projectedWastageCost, 0).toFixed(2)
            ),
            availableSurplusUnits: surplusScoped,
            pendingRedistributions: filteredProposals.length,
            approvedRedistributions: filteredTransfers.filter((t) => t.status === 'Approved').length,
            procurementNeededCount: filteredProcurement.length,
          },
    facilities,
    medicines,
    batches,
    consumptionSummary,
    stockoutPredictions: filteredPredictions.map((p) => ({
      facility: p.facilityName,
      facilityId: p.facilityId,
      medicine: p.medicineName,
      medicineId: p.medicineId,
      alias: p.scenarioAlias ?? null,
      category: p.category,
      stock: p.currentStock,
      reserved: p.reservedStock,
      unit: p.unit,
      safetyMin: p.minimumStockLevel,
      avgDailyUse: p.avgDailyConsumption,
      expSmoothedDaily: p.expSmoothedDaily,
      daysLeft: p.daysRemaining,
      adjustedDaysLeft: p.adjustedDaysRemaining,
      pendingIncoming: p.pendingIncomingTransfers + p.pendingPurchaseOrders,
      pendingTransfersIn: p.pendingIncomingTransfers,
      pendingPurchaseOrdersIn: p.pendingPurchaseOrders,
      estStockoutDate: p.predictedStockoutDate,
      leadTimeDays: p.supplierLeadTimeDays,
      risk: p.riskLevel,
      confidencePercent: p.confidencePercent,
      historyDaysCount: p.historyDaysCount,
      dataSufficiency: p.dataSufficiency,
      recommendedAction: p.recommendedAction,
      explanation: p.explanation,
      assumptions: p.assumptions,
    })),
    expiryRisks: filteredExpiry.map((e) => ({
      batch: e.batchNumber,
      medicine: e.medicineName,
      facility: e.facilityName,
      facilityId: e.facilityId,
      available: e.availableQuantity,
      unit: e.unit,
      expiryDate: e.expiryDate,
      shelfLifeDays: e.remainingShelfLifeDays,
      estUseBeforeExpiry: e.estimatedConsumptionBeforeExpiry,
      projectedWastage: e.projectedWastageUnits,
      projectedWastageCost: e.projectedWastageCost,
      fefoRank: e.fefoRank,
      severity: e.severity,
      suggestedAction: e.suggestedAction,
      candidateTarget: e.redistributionTargetFacilityName,
    })),
    pendingRedistributionProposals: filteredProposals.map((t) => ({
      id: t.id,
      medicine: t.medicineName,
      from: t.fromFacilityName,
      fromFacilityId: t.fromFacilityId,
      to: t.toFacilityName,
      toFacilityId: t.toFacilityId,
      qty: t.recommendedQuantity,
      unit: t.unit,
      batch: t.batchNumber,
      fromAfter: t.fromPostTransferStock,
      fromSafetyMin: t.fromSafetyStock,
      toDaysBefore: t.toDaysRemainingBefore,
      toDaysAfter: t.toDaysRemainingAfter,
      transitHours: t.transitHours,
      priority: t.priority,
      reason: t.reason,
      avoidsExpiryWastage: t.avoidsExpiryWastage,
    })),
    transferHistory: filteredTransfers.slice(0, 20).map((t) => ({
      id: t.id,
      medicine: t.medicineName,
      from: t.fromFacilityName,
      to: t.toFacilityName,
      qty: t.recommendedQuantity,
      unit: t.unit,
      batch: t.batchNumber,
      status: t.status,
      createdAt: t.createdAt,
      decidedAt: t.decidedAt,
      decidedBy: t.decidedBy,
    })),
    procurementRecommendations: filteredProcurement.map((r) => ({
      facility: r.facilityName,
      facilityId: r.facilityId,
      medicine: r.medicineName,
      currentStock: r.currentStock,
      pendingIncoming: r.pendingIncoming,
      minimumStockLevel: r.minimumStockLevel,
      forecast30d: r.forecast30DayDemand,
      reorderPoint: r.reorderPoint,
      recommendedQty: r.recommendedQuantity,
      unit: r.unit,
      estimatedCost: r.estimatedCost,
      suggestedReorderDate: r.suggestedReorderDate,
      estimatedReplenishmentDate: r.estimatedReplenishmentDate,
      supplier: r.supplierName,
      leadTimeDays: r.leadTimeDays,
      priority: r.priority,
      rationale: r.rationale,
    })),
    purchaseOrders: filteredPOs.map((po) => ({
      id: po.id,
      facility: po.facilityName,
      facilityId: po.facilityId,
      medicine: po.medicineName,
      supplier: po.supplierName,
      qty: po.quantity,
      unit: po.unit,
      totalCost: po.totalCost,
      leadTimeDays: po.leadTimeDays,
      orderDate: po.orderDate,
      expectedDeliveryDate: po.expectedDeliveryDate,
      status: po.status,
      priority: po.priority,
    })),
  };
}
