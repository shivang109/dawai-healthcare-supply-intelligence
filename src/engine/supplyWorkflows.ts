import { addDaysISO } from '../data/seedData.ts';
import type {
  AuditLogEntry,
  DawaiAppState,
  ExpiryRiskItem,
  Medicine,
  ProcurementRecommendation,
  PurchaseOrder,
  StockoutPrediction,
  TransferProposal,
  UserAccount,
  UserRole,
} from '../types/dawai.ts';
import { getPermissions } from '../utils/permissions.ts';
import type { NetworkIntelligence } from './supplyIntelligence.ts';

export interface WorkflowActor {
  name: string;
  role: UserRole;
}

export interface WorkflowOutcome {
  ok: boolean;
  state: DawaiAppState;
  message: string;
  createdProposal?: TransferProposal;
}

export function createAuditEntry(
  actor: WorkflowActor,
  actionType: AuditLogEntry['actionType'],
  targetSummary: string,
  details: string
): AuditLogEntry {
  return {
    id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    actorName: actor.name,
    actorRole: actor.role,
    actionType,
    targetSummary,
    details,
  };
}

export function resolveActor(user: UserAccount | null): WorkflowActor {
  return {
    name: user?.name ?? 'System',
    role: user?.role ?? 'System Administrator',
  };
}

export function approveTransferWorkflow(
  state: DawaiAppState,
  proposal: TransferProposal,
  approvedQty: number,
  notes: string,
  actor: WorkflowActor
): WorkflowOutcome {
  if (!getPermissions(actor.role).canApproveTransfers) {
    return {
      ok: false,
      state,
      message: 'Permission denied: your role cannot authorize stock transfers.',
    };
  }

  const todayStr = new Date().toISOString().slice(0, 10);
  const alreadyDecided = state.transfers.some(
    (t) => t.id === proposal.id && (t.status === 'Approved' || t.status === 'Rejected')
  );
  if (alreadyDecided) {
    return { ok: false, state, message: `Transfer ${proposal.id} has already been decided.` };
  }

  const updatedBatches = state.batches.map((b) => ({ ...b }));
  const supplierBatches = updatedBatches
    .filter(
      (b) =>
        b.facilityId === proposal.fromFacilityId &&
        b.medicineId === proposal.medicineId &&
        b.availableQuantity > 0 &&
        b.expiryDate > todayStr
    )
    .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));

  const totalValidStock = supplierBatches.reduce((s, b) => s + b.availableQuantity, 0);
  if (approvedQty <= 0 || totalValidStock < approvedQty) {
    return {
      ok: false,
      state,
      message: `Cannot approve ${approvedQty} ${proposal.unit}: only ${totalValidStock} valid (unexpired) ${proposal.unit} available at ${proposal.fromFacilityShortName}.`,
    };
  }

  const existingReceiverMin =
    updatedBatches.find(
      (b) => b.facilityId === proposal.toFacilityId && b.medicineId === proposal.medicineId
    )?.minimumStockLevel ?? 18;

  let remainingToDeduct = approvedQty;
  let totalDeducted = 0;
  const nowStamp = Date.now();
  let splitIdx = 0;

  for (const sb of supplierBatches) {
    if (remainingToDeduct <= 0) break;
    const take = Math.min(sb.availableQuantity, remainingToDeduct);
    if (take <= 0) continue;
    sb.availableQuantity -= take;
    remainingToDeduct -= take;
    totalDeducted += take;
    splitIdx += 1;

    updatedBatches.push({
      id: `b-trf-${nowStamp}-${splitIdx}`,
      batchNumber: splitIdx === 1 ? `${sb.batchNumber}-T` : `${sb.batchNumber}-T${splitIdx}`,
      facilityId: proposal.toFacilityId,
      medicineId: proposal.medicineId,
      manufacturingDate: sb.manufacturingDate,
      expiryDate: sb.expiryDate,
      availableQuantity: take,
      reservedQuantity: 0,
      minimumStockLevel: existingReceiverMin,
    });
  }

  const finalizedTransfer: TransferProposal = {
    ...proposal,
    recommendedQuantity: totalDeducted,
    status: 'Approved',
    decidedAt: new Date().toISOString(),
    decidedBy: actor.name,
    decisionNotes: notes,
  };

  const remainingTransfers = state.transfers.filter((t) => t.id !== proposal.id);

  return {
    ok: true,
    state: {
      ...state,
      batches: updatedBatches,
      transfers: [finalizedTransfer, ...remainingTransfers],
      auditLogs: [
        createAuditEntry(
          actor,
          'Transfer Approved',
          `${proposal.medicineName} · ${totalDeducted} ${proposal.unit}`,
          `${proposal.fromFacilityShortName} → ${proposal.toFacilityShortName} (Batch ${proposal.batchNumber}). ${notes}`
        ),
        ...state.auditLogs,
      ],
    },
    message: `Approved transfer of ${totalDeducted} ${proposal.unit} ${proposal.medicineName} to ${proposal.toFacilityShortName}. Inventory updated.`,
  };
}

export function rejectTransferWorkflow(
  state: DawaiAppState,
  proposal: TransferProposal,
  notes: string,
  actor: WorkflowActor
): WorkflowOutcome {
  if (!getPermissions(actor.role).canApproveTransfers) {
    return {
      ok: false,
      state,
      message: 'Permission denied: your role cannot reject stock transfers.',
    };
  }

  const dedupKey = `${proposal.fromFacilityId}::${proposal.toFacilityId}::${proposal.medicineId}`;
  const finalizedTransfer: TransferProposal = {
    ...proposal,
    status: 'Rejected',
    decidedAt: new Date().toISOString(),
    decidedBy: actor.name,
    decisionNotes: notes,
  };
  const remainingTransfers = state.transfers.filter((t) => t.id !== proposal.id);

  return {
    ok: true,
    state: {
      ...state,
      transfers: [finalizedTransfer, ...remainingTransfers],
      dismissedRecommendationKeys: Array.from(
        new Set([...state.dismissedRecommendationKeys, dedupKey])
      ),
      auditLogs: [
        createAuditEntry(
          actor,
          'Transfer Rejected',
          `${proposal.medicineName} · ${proposal.recommendedQuantity} ${proposal.unit}`,
          `Rejected proposal ${proposal.fromFacilityShortName} → ${proposal.toFacilityShortName}. ${notes}`
        ),
        ...state.auditLogs,
      ],
    },
    message: `Transfer proposal ${proposal.id} rejected and recorded in audit log.`,
  };
}

export function createManualTransferWorkflow(
  state: DawaiAppState,
  predictions: StockoutPrediction[],
  payload: {
    medicineId: string;
    fromFacilityId: string;
    toFacilityId: string;
    quantity: number;
    reason: string;
  },
  actor: WorkflowActor
): WorkflowOutcome {
  const med = state.medicines.find((m) => m.id === payload.medicineId);
  const fromFac = state.facilities.find((f) => f.id === payload.fromFacilityId);
  const toFac = state.facilities.find((f) => f.id === payload.toFacilityId);
  const fromPred = predictions.find(
    (p) => p.facilityId === payload.fromFacilityId && p.medicineId === payload.medicineId
  );
  const toPred = predictions.find(
    (p) => p.facilityId === payload.toFacilityId && p.medicineId === payload.medicineId
  );

  if (payload.fromFacilityId === payload.toFacilityId) {
    return { ok: false, state, message: 'Supplying and receiving facilities must be different.' };
  }

  const todayStr = new Date().toISOString().slice(0, 10);
  const fefoBatch = state.batches
    .filter(
      (b) =>
        b.facilityId === payload.fromFacilityId &&
        b.medicineId === payload.medicineId &&
        b.availableQuantity > 0 &&
        b.expiryDate > todayStr
    )
    .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate))[0];

  if (!med || !fromFac || !toFac || !fromPred || !fefoBatch) {
    return {
      ok: false,
      state,
      message: 'Unable to create transfer: supplying facility has no valid unexpired batch on shelf.',
    };
  }

  if (payload.quantity <= 0 || payload.quantity > fromPred.currentStock) {
    return {
      ok: false,
      state,
      message: `Unable to propose ${payload.quantity} ${med.unit}: ${fromFac.shortName} only has ${fromPred.currentStock} ${med.unit} available.`,
    };
  }

  const toCurrentStock = toPred?.currentStock ?? 0;
  const toAvgDaily = toPred?.avgDailyConsumption ?? 0;
  const toDaysBefore = toPred?.daysRemaining ?? 0;
  const shelfLifeDays = Math.max(
    1,
    Math.round(
      (new Date(`${fefoBatch.expiryDate}T00:00:00`).getTime() - Date.now()) / (1000 * 60 * 60 * 24)
    )
  );
  const transitHours = fromFac.transitHoursTo[toFac.id] ?? 2.5;
  const toDaysAfter =
    toAvgDaily > 0 ? Number(((toCurrentStock + payload.quantity) / toAvgDaily).toFixed(1)) : 999;

  const proposal: TransferProposal = {
    id: `TRF-MAN-${Date.now().toString().slice(-5)}`,
    medicineId: med.id,
    medicineName: med.name,
    unit: med.unit,
    fromFacilityId: fromFac.id,
    fromFacilityName: fromFac.name,
    fromFacilityShortName: fromFac.shortName,
    toFacilityId: toFac.id,
    toFacilityName: toFac.name,
    toFacilityShortName: toFac.shortName,
    batchId: fefoBatch.id,
    batchNumber: fefoBatch.batchNumber,
    batchExpiryDate: fefoBatch.expiryDate,
    batchShelfLifeDays: shelfLifeDays,
    recommendedQuantity: payload.quantity,
    fromCurrentStock: fromPred.currentStock,
    fromSafetyStock: fromPred.minimumStockLevel,
    fromPostTransferStock: fromPred.currentStock - payload.quantity,
    toCurrentStock,
    toAvgDailyConsumption: toAvgDaily,
    toDaysRemainingBefore: toDaysBefore,
    toDaysRemainingAfter: toDaysAfter,
    transitHours,
    priority: toPred?.riskLevel === 'Critical' || toCurrentStock <= 0 ? 'Critical' : 'High',
    reason: payload.reason,
    assumptions: [
      `Manual proposal submitted by ${actor.name} (${actor.role}).`,
      `FEFO batch ${fefoBatch.batchNumber} expires ${fefoBatch.expiryDate} (${shelfLifeDays} days shelf life).`,
      `Estimated transit time: ${transitHours} hours (${med.storageRequirement}).`,
      'Manual administrator authorization required before inventory is reassigned.',
    ],
    status: 'Pending',
    createdAt: new Date().toISOString(),
  };

  return {
    ok: true,
    createdProposal: proposal,
    state: {
      ...state,
      transfers: [proposal, ...state.transfers],
      auditLogs: [
        createAuditEntry(
          actor,
          'Transfer Proposed',
          `${med.name} · ${payload.quantity} ${med.unit}`,
          `Proposed ${fromFac.shortName} → ${toFac.shortName} for manual review.`
        ),
        ...state.auditLogs,
      ],
    },
    message: `Transfer proposal ${proposal.id} submitted for review.`,
  };
}

export function proposeFefoTransferWorkflow(
  state: DawaiAppState,
  intel: NetworkIntelligence,
  item: ExpiryRiskItem,
  actor: WorkflowActor
): WorkflowOutcome {
  const targetFacilityId =
    item.redistributionTargetFacilityId ??
    intel.predictions
      .filter((p) => p.medicineId === item.medicineId && p.facilityId !== item.facilityId)
      .sort((a, b) => a.daysRemaining - b.daysRemaining)[0]?.facilityId;

  if (!targetFacilityId) {
    return {
      ok: false,
      state,
      message: 'No secondary facility available for FEFO redistribution.',
    };
  }

  const qty = Math.max(
    1,
    Math.min(item.projectedWastageUnits || item.availableQuantity, item.availableQuantity)
  );
  return createManualTransferWorkflow(
    state,
    intel.predictions,
    {
      medicineId: item.medicineId,
      fromFacilityId: item.facilityId,
      toFacilityId: targetFacilityId,
      quantity: qty,
      reason: `FEFO expiry prevention: Batch ${item.batchNumber} expires in ${item.remainingShelfLifeDays} days with ${item.projectedWastageUnits} ${item.unit} projected unconsumed wastage at ${item.facilityShortName}.`,
    },
    actor
  );
}

export function addMedicineWorkflow(
  state: DawaiAppState,
  payload: {
    code: string;
    name: string;
    category: string;
    unit: string;
    manufacturer: string;
    unitCost: number;
    supplierName: string;
    leadTimeDays: number;
    storageRequirement: string;
  },
  actor: WorkflowActor
): WorkflowOutcome {
  const cleanCode = payload.code.trim().toUpperCase();
  const duplicate = state.medicines.some((m) => m.code.toUpperCase() === cleanCode);
  if (duplicate) {
    return {
      ok: false,
      state,
      message: `A medicine with code ${cleanCode} already exists in the catalogue.`,
    };
  }

  const newMed: Medicine = {
    id: `med-${Date.now().toString(36)}`,
    code: cleanCode,
    name: payload.name.trim(),
    category: payload.category.trim(),
    unit: payload.unit.trim(),
    manufacturer: payload.manufacturer.trim(),
    unitCost: payload.unitCost,
    supplierName: payload.supplierName.trim(),
    leadTimeDays: payload.leadTimeDays,
    storageRequirement: payload.storageRequirement.trim(),
  };

  return {
    ok: true,
    state: {
      ...state,
      medicines: [...state.medicines, newMed],
      auditLogs: [
        createAuditEntry(
          actor,
          'Medicine Added',
          `${newMed.code} · ${newMed.name}`,
          `Added ${newMed.name} (${newMed.category}, ${newMed.unit}, ${newMed.leadTimeDays}d lead time).`
        ),
        ...state.auditLogs,
      ],
    },
    message: `Added ${newMed.name} (${newMed.code}) to medicine catalogue.`,
  };
}

export function addBatchWorkflow(
  state: DawaiAppState,
  payload: {
    facilityId: string;
    medicineId: string;
    batchNumber: string;
    manufacturingDate: string;
    expiryDate: string;
    quantity: number;
    minimumStockLevel: number;
  },
  actor: WorkflowActor
): WorkflowOutcome {
  const med = state.medicines.find((m) => m.id === payload.medicineId);
  const fac = state.facilities.find((f) => f.id === payload.facilityId);
  if (!med || !fac || payload.quantity <= 0) {
    return { ok: false, state, message: 'Valid facility, medicine, and positive quantity are required.' };
  }

  return {
    ok: true,
    state: {
      ...state,
      batches: [
        ...state.batches,
        {
          id: `b-${Date.now()}`,
          batchNumber: payload.batchNumber,
          facilityId: payload.facilityId,
          medicineId: payload.medicineId,
          manufacturingDate: payload.manufacturingDate,
          expiryDate: payload.expiryDate,
          availableQuantity: payload.quantity,
          reservedQuantity: 0,
          minimumStockLevel: payload.minimumStockLevel,
        },
      ],
      auditLogs: [
        createAuditEntry(
          actor,
          'Stock Added',
          `${med.name} · +${payload.quantity} ${med.unit}`,
          `Added batch ${payload.batchNumber} (Exp ${payload.expiryDate}) to ${fac.shortName}.`
        ),
        ...state.auditLogs,
      ],
    },
    message: `Added batch ${payload.batchNumber} (+${payload.quantity} ${med.unit}) to inventory.`,
  };
}

export function adjustBatchStockWorkflow(
  state: DawaiAppState,
  payload: {
    batchId: string;
    availableQuantity: number;
    reservedQuantity: number;
    reason: string;
  },
  actor: WorkflowActor
): WorkflowOutcome {
  const batch = state.batches.find((b) => b.id === payload.batchId);
  if (!batch) return { ok: false, state, message: 'Batch record not found.' };
  if (payload.availableQuantity < 0 || payload.reservedQuantity < 0) {
    return { ok: false, state, message: 'Quantities cannot be negative.' };
  }

  const med = state.medicines.find((m) => m.id === batch.medicineId);
  const fac = state.facilities.find((f) => f.id === batch.facilityId);

  return {
    ok: true,
    state: {
      ...state,
      batches: state.batches.map((b) =>
        b.id === payload.batchId
          ? {
              ...b,
              availableQuantity: payload.availableQuantity,
              reservedQuantity: payload.reservedQuantity,
            }
          : b
      ),
      auditLogs: [
        createAuditEntry(
          actor,
          'Stock Adjusted',
          `${med?.name ?? batch.medicineId} · ${batch.batchNumber}`,
          `Adjusted at ${fac?.shortName ?? batch.facilityId}: available ${batch.availableQuantity} → ${payload.availableQuantity}, reserved ${batch.reservedQuantity} → ${payload.reservedQuantity}. Reason: ${payload.reason}`
        ),
        ...state.auditLogs,
      ],
    },
    message: `Updated batch ${batch.batchNumber} quantities (${payload.availableQuantity} available).`,
  };
}

export function logConsumptionWorkflow(
  state: DawaiAppState,
  payload: { facilityId: string; medicineId: string; quantity: number; date?: string },
  actor: WorkflowActor
): WorkflowOutcome {
  const med = state.medicines.find((m) => m.id === payload.medicineId);
  const fac = state.facilities.find((f) => f.id === payload.facilityId);
  const todayStr = payload.date ?? new Date().toISOString().slice(0, 10);

  const updatedBatches = state.batches.map((b) => ({ ...b }));
  const matching = updatedBatches
    .filter(
      (b) =>
        b.facilityId === payload.facilityId &&
        b.medicineId === payload.medicineId &&
        b.availableQuantity > 0 &&
        b.expiryDate > todayStr
    )
    .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));

  const validShelfStock = matching.reduce((s, b) => s + b.availableQuantity, 0);
  if (payload.quantity <= 0 || validShelfStock < payload.quantity) {
    return {
      ok: false,
      state,
      message: `Cannot dispense ${payload.quantity} ${med?.unit ?? 'units'}: only ${validShelfStock} valid unexpired units available.`,
    };
  }

  let remaining = payload.quantity;
  for (const b of matching) {
    if (remaining <= 0) break;
    const deduct = Math.min(b.availableQuantity, remaining);
    b.availableQuantity -= deduct;
    remaining -= deduct;
  }

  return {
    ok: true,
    state: {
      ...state,
      batches: updatedBatches,
      consumption: [
        ...state.consumption,
        {
          id: `cons-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          facilityId: payload.facilityId,
          medicineId: payload.medicineId,
          date: todayStr,
          quantityConsumed: payload.quantity,
        },
      ],
      auditLogs: [
        createAuditEntry(
          actor,
          'Consumption Logged',
          `${med?.name ?? payload.medicineId} · -${payload.quantity} ${med?.unit ?? 'units'}`,
          `Dispensed via FEFO at ${fac?.shortName ?? payload.facilityId}. Forecasts recalculated.`
        ),
        ...state.auditLogs,
      ],
    },
    message: `Recorded dispensing of ${payload.quantity} ${med?.unit ?? 'units'} (FEFO deducted).`,
  };
}

export function updateThresholdWorkflow(
  state: DawaiAppState,
  payload: { facilityId: string; medicineId: string; minimumStockLevel: number },
  actor: WorkflowActor
): WorkflowOutcome {
  if (payload.minimumStockLevel < 0) {
    return { ok: false, state, message: 'Safety threshold cannot be negative.' };
  }
  const med = state.medicines.find((m) => m.id === payload.medicineId);
  const fac = state.facilities.find((f) => f.id === payload.facilityId);

  return {
    ok: true,
    state: {
      ...state,
      batches: state.batches.map((b) =>
        b.facilityId === payload.facilityId && b.medicineId === payload.medicineId
          ? { ...b, minimumStockLevel: payload.minimumStockLevel }
          : b
      ),
      auditLogs: [
        createAuditEntry(
          actor,
          'Threshold Updated',
          `${med?.name ?? payload.medicineId} · Min ${payload.minimumStockLevel}`,
          `Updated safety threshold at ${fac?.shortName ?? payload.facilityId} to ${payload.minimumStockLevel} ${med?.unit ?? 'units'}.`
        ),
        ...state.auditLogs,
      ],
    },
    message: `Updated safety stock threshold to ${payload.minimumStockLevel} ${med?.unit ?? 'units'}.`,
  };
}

export function createPurchaseOrderWorkflow(
  state: DawaiAppState,
  rec: ProcurementRecommendation,
  actor: WorkflowActor
): WorkflowOutcome {
  const existingActive = state.purchaseOrders.find(
    (po) =>
      po.facilityId === rec.facilityId &&
      po.medicineId === rec.medicineId &&
      (po.status === 'Pending Approval' || po.status === 'Ordered')
  );
  if (existingActive) {
    return {
      ok: false,
      state,
      message: `An active purchase order (${existingActive.id}) already exists for ${rec.medicineName} at ${rec.facilityShortName}.`,
    };
  }

  const poId = `PO-2026-${Math.floor(420 + Math.random() * 550)}`;
  const newPO: PurchaseOrder = {
    id: poId,
    facilityId: rec.facilityId,
    facilityName: rec.facilityName,
    medicineId: rec.medicineId,
    medicineName: rec.medicineName,
    supplierName: rec.supplierName,
    unit: rec.unit,
    quantity: rec.recommendedQuantity,
    unitCost: rec.unitCost,
    totalCost: rec.estimatedCost,
    leadTimeDays: rec.leadTimeDays,
    orderDate: new Date().toISOString().slice(0, 10),
    expectedDeliveryDate: rec.estimatedReplenishmentDate,
    priority: rec.priority,
    status: 'Pending Approval',
    createdBy: actor.name,
    notes: rec.rationale,
  };

  return {
    ok: true,
    state: {
      ...state,
      purchaseOrders: [newPO, ...state.purchaseOrders],
      auditLogs: [
        createAuditEntry(
          actor,
          'Purchase Order Created',
          `${poId} · ${rec.medicineName}`,
          `Created purchase request for ${rec.recommendedQuantity} ${rec.unit} ($${rec.estimatedCost.toFixed(2)}) for ${rec.facilityShortName}.`
        ),
        ...state.auditLogs,
      ],
    },
    message: `Purchase request ${poId} generated for ${rec.medicineName}.`,
  };
}

export function createCustomPurchaseOrderWorkflow(
  state: DawaiAppState,
  payload: { facilityId: string; medicineId: string; quantity: number; notes: string },
  actor: WorkflowActor
): WorkflowOutcome {
  const fac = state.facilities.find((f) => f.id === payload.facilityId);
  const med = state.medicines.find((m) => m.id === payload.medicineId);
  if (!fac || !med || payload.quantity <= 0) {
    return { ok: false, state, message: 'Valid facility, medicine, and positive quantity are required.' };
  }

  const poId = `PO-2026-${Math.floor(420 + Math.random() * 550)}`;
  const today = new Date();
  const newPO: PurchaseOrder = {
    id: poId,
    facilityId: fac.id,
    facilityName: fac.name,
    medicineId: med.id,
    medicineName: med.name,
    supplierName: med.supplierName,
    unit: med.unit,
    quantity: payload.quantity,
    unitCost: med.unitCost,
    totalCost: Number((payload.quantity * med.unitCost).toFixed(2)),
    leadTimeDays: med.leadTimeDays,
    orderDate: today.toISOString().slice(0, 10),
    expectedDeliveryDate: addDaysISO(today, med.leadTimeDays),
    priority: 'High',
    status: 'Pending Approval',
    createdBy: actor.name,
    notes: payload.notes || 'Manual procurement order submitted by clinical supply team.',
  };

  return {
    ok: true,
    state: {
      ...state,
      purchaseOrders: [newPO, ...state.purchaseOrders],
      auditLogs: [
        createAuditEntry(
          actor,
          'Purchase Order Created',
          `${poId} · ${med.name}`,
          `Created custom purchase request for ${payload.quantity} ${med.unit} ($${newPO.totalCost.toFixed(2)}) at ${fac.shortName}.`
        ),
        ...state.auditLogs,
      ],
    },
    message: `Custom purchase order ${poId} submitted for approval.`,
  };
}

export function approvePurchaseOrderWorkflow(
  state: DawaiAppState,
  poId: string,
  actor: WorkflowActor
): WorkflowOutcome {
  if (!getPermissions(actor.role).canApprovePurchaseOrders) {
    return {
      ok: false,
      state,
      message: 'Permission denied: your role cannot approve purchase orders.',
    };
  }

  const target = state.purchaseOrders.find((po) => po.id === poId);
  if (!target || target.status !== 'Pending Approval') {
    return { ok: false, state, message: `Purchase order ${poId} is not pending approval.` };
  }

  return {
    ok: true,
    state: {
      ...state,
      purchaseOrders: state.purchaseOrders.map((po) =>
        po.id === poId ? { ...po, status: 'Ordered', approvedBy: actor.name } : po
      ),
      auditLogs: [
        createAuditEntry(
          actor,
          'Purchase Order Created',
          `${poId} Approved & Dispatched`,
          `Approved supplier purchase order ${poId} for fulfillment.`
        ),
        ...state.auditLogs,
      ],
    },
    message: `Purchase order ${poId} approved and marked Ordered.`,
  };
}

export function cancelPurchaseOrderWorkflow(
  state: DawaiAppState,
  poId: string,
  actor: WorkflowActor
): WorkflowOutcome {
  if (!getPermissions(actor.role).canApprovePurchaseOrders) {
    return {
      ok: false,
      state,
      message: 'Permission denied: your role cannot cancel purchase orders.',
    };
  }

  const target = state.purchaseOrders.find((po) => po.id === poId);
  if (!target || target.status !== 'Pending Approval') {
    return { ok: false, state, message: `Purchase order ${poId} cannot be cancelled.` };
  }

  return {
    ok: true,
    state: {
      ...state,
      purchaseOrders: state.purchaseOrders.map((po) =>
        po.id === poId ? { ...po, status: 'Cancelled' } : po
      ),
      auditLogs: [
        createAuditEntry(
          actor,
          'Purchase Order Cancelled',
          `${poId} Cancelled`,
          `Cancelled purchase order ${poId} prior to delivery.`
        ),
        ...state.auditLogs,
      ],
    },
    message: `Purchase order ${poId} cancelled.`,
  };
}

export function receivePurchaseOrderWorkflow(
  state: DawaiAppState,
  poId: string,
  actor: WorkflowActor
): WorkflowOutcome {
  const po = state.purchaseOrders.find((p) => p.id === poId);
  if (!po || po.status !== 'Ordered') {
    return { ok: false, state, message: `Purchase order ${poId} is not currently Ordered.` };
  }

  const today = new Date();
  const newBatchNumber = `PO-${po.id.slice(-3)}-${today.toISOString().slice(5, 10).replace('-', '')}`;
  const existingMin =
    state.batches.find(
      (b) => b.facilityId === po.facilityId && b.medicineId === po.medicineId
    )?.minimumStockLevel ?? 20;

  return {
    ok: true,
    state: {
      ...state,
      purchaseOrders: state.purchaseOrders.map((item) =>
        item.id === poId ? { ...item, status: 'Received' } : item
      ),
      batches: [
        ...state.batches,
        {
          id: `b-po-${Date.now()}`,
          batchNumber: newBatchNumber,
          facilityId: po.facilityId,
          medicineId: po.medicineId,
          manufacturingDate: addDaysISO(today, -20),
          expiryDate: addDaysISO(today, 300),
          availableQuantity: po.quantity,
          reservedQuantity: 0,
          minimumStockLevel: existingMin,
        },
      ],
      auditLogs: [
        createAuditEntry(
          actor,
          'Purchase Order Received',
          `${po.id} · +${po.quantity} ${po.unit} ${po.medicineName}`,
          `Shipment received at ${po.facilityName}. Credited fresh batch ${newBatchNumber}.`
        ),
        ...state.auditLogs,
      ],
    },
    message: `Received ${po.quantity} ${po.unit} from ${po.id}. Live inventory updated.`,
  };
}

export function addFacilityWorkflow(
  state: DawaiAppState,
  payload: {
    name: string;
    city: string;
    region: string;
    beds: number;
    type: string;
    contactName: string;
  },
  actor: WorkflowActor
): WorkflowOutcome {
  if (!getPermissions(actor.role).canManageFacilities) {
    return {
      ok: false,
      state,
      message: 'Permission denied: only System or Supply Chain Administrators can connect facilities.',
    };
  }

  const nextLetter = String.fromCharCode(65 + state.facilities.length);
  const id = `fac-${nextLetter.toLowerCase()}-${Date.now().toString().slice(-3)}`;
  const code = `FAC-${nextLetter}`;
  const transitMap: Record<string, number> = { [id]: 0 };
  for (const f of state.facilities) {
    transitMap[f.id] = 2.4;
  }

  return {
    ok: true,
    state: {
      ...state,
      facilities: [
        ...state.facilities.map((f) => ({
          ...f,
          transitHoursTo: { ...f.transitHoursTo, [id]: 2.4 },
        })),
        {
          id,
          code,
          name: payload.name,
          shortName: `Facility ${nextLetter} · ${payload.city}`,
          city: payload.city,
          region: payload.region,
          beds: payload.beds,
          type: payload.type,
          contactName: payload.contactName,
          transitHoursTo: transitMap,
        },
      ],
      auditLogs: [
        createAuditEntry(
          actor,
          'Facility Added',
          `${code} · ${payload.name}`,
          `Connected new healthcare facility (${payload.beds} beds, ${payload.city}) to DAWAI network.`
        ),
        ...state.auditLogs,
      ],
    },
    message: `Connected ${payload.name} (${code}) to the DAWAI supply network.`,
  };
}
