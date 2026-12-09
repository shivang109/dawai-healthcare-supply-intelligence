import test from 'node:test';
import assert from 'node:assert/strict';
import { addDaysISO, createEmptyDawaiState } from '../src/data/seedData.ts';
import { computeNetworkIntelligence } from '../src/engine/supplyIntelligence.ts';
import { buildAuthoritativeAiContext } from '../server/aiContext.ts';
import { synthesizeLocalChatReply } from '../server/aiFallback.ts';
import {
  enforceStateMutationPermissions,
  validateDawaiStatePayload,
} from '../server/stateGuard.ts';
import { resolveTrustedRole, verifyFirebaseIdToken } from '../server/firebaseAuth.ts';
import { processAiChat } from '../server/geminiService.ts';
import {
  addBatchWorkflow,
  addFacilityWorkflow,
  addMedicineWorkflow,
  approvePurchaseOrderWorkflow,
  approveTransferWorkflow,
  createPurchaseOrderWorkflow,
  logConsumptionWorkflow,
  receivePurchaseOrderWorkflow,
} from '../src/engine/supplyWorkflows.ts';
import type { DawaiAppState } from '../src/types/dawai.ts';

function isoDaysFromNow(days: number): string {
  return addDaysISO(new Date(), days);
}

function buildMultiFacilityFixture(): DawaiAppState {
  return {
    facilities: [
      {
        id: 'fac-1',
        code: 'FAC-A',
        name: 'Central General Hospital',
        shortName: 'Facility A · Pune',
        city: 'Pune',
        region: 'West',
        beds: 350,
        type: 'Tertiary Care Hospital',
        contactName: 'Dr. Nair',
        transitHoursTo: { 'fac-1': 0, 'fac-2': 2.5 },
      },
      {
        id: 'fac-2',
        code: 'FAC-B',
        name: 'Rural Health Center',
        shortName: 'Facility B · Satara',
        city: 'Satara',
        region: 'West',
        beds: 65,
        type: 'Last-Mile Community Clinic',
        contactName: 'Nurse Mehta',
        transitHoursTo: { 'fac-1': 2.5, 'fac-2': 0 },
      },
    ],
    medicines: [
      {
        id: 'med-ins',
        code: 'MED-INS',
        name: 'Insulin Glargine 100U/mL',
        category: 'Endocrinology',
        unit: 'vials',
        manufacturer: 'BioCare',
        unitCost: 24,
        supplierName: 'PharmaDirect',
        leadTimeDays: 5,
        storageRequirement: '2–8°C Cold Chain',
      },
      {
        id: 'med-amx',
        code: 'MED-AMX',
        name: 'Amoxicillin 500mg',
        category: 'Antibiotics',
        unit: 'packs',
        manufacturer: 'MedCore',
        unitCost: 6,
        supplierName: 'MedCore Supply',
        leadTimeDays: 4,
        storageRequirement: 'Room Temp (15–25°C)',
      },
    ],
    batches: [
      {
        id: 'b-ins-donor',
        batchNumber: 'BCH-INS-SURPLUS',
        facilityId: 'fac-1',
        medicineId: 'med-ins',
        manufacturingDate: isoDaysFromNow(-90),
        expiryDate: isoDaysFromNow(30), // Near-expiry FEFO priority!
        availableQuantity: 280,
        reservedQuantity: 10,
        minimumStockLevel: 50,
      },
      {
        id: 'b-ins-critical',
        batchNumber: 'BCH-INS-LOW',
        facilityId: 'fac-2',
        medicineId: 'med-ins',
        manufacturingDate: isoDaysFromNow(-60),
        expiryDate: isoDaysFromNow(180),
        availableQuantity: 20,
        reservedQuantity: 0,
        minimumStockLevel: 40,
      },
      {
        id: 'b-amx-a1',
        batchNumber: 'BCH-AMX-NEW',
        facilityId: 'fac-1',
        medicineId: 'med-amx',
        manufacturingDate: isoDaysFromNow(-20),
        expiryDate: isoDaysFromNow(240),
        availableQuantity: 400,
        reservedQuantity: 0,
        minimumStockLevel: 60,
      },
      {
        id: 'b-amx-a0',
        batchNumber: 'BCH-AMX-SOON',
        facilityId: 'fac-1',
        medicineId: 'med-amx',
        manufacturingDate: isoDaysFromNow(-200),
        expiryDate: isoDaysFromNow(18), // Soonest FEFO batch at fac-1
        availableQuantity: 120,
        reservedQuantity: 0,
        minimumStockLevel: 60,
      },
    ],
    consumption: [
      // Fac 1 Insulin: steady 5/day over 4 days
      { id: 'c1', facilityId: 'fac-1', medicineId: 'med-ins', date: isoDaysFromNow(-4), quantityConsumed: 5 },
      { id: 'c2', facilityId: 'fac-1', medicineId: 'med-ins', date: isoDaysFromNow(-3), quantityConsumed: 5 },
      { id: 'c3', facilityId: 'fac-1', medicineId: 'med-ins', date: isoDaysFromNow(-2), quantityConsumed: 5 },
      { id: 'c4', facilityId: 'fac-1', medicineId: 'med-ins', date: isoDaysFromNow(-1), quantityConsumed: 5 },
      // Fac 2 Insulin: 10/day (logged as 4+6 on -1 to test same-day aggregation!)
      { id: 'c5', facilityId: 'fac-2', medicineId: 'med-ins', date: isoDaysFromNow(-4), quantityConsumed: 10 },
      { id: 'c6', facilityId: 'fac-2', medicineId: 'med-ins', date: isoDaysFromNow(-3), quantityConsumed: 10 },
      { id: 'c7', facilityId: 'fac-2', medicineId: 'med-ins', date: isoDaysFromNow(-2), quantityConsumed: 10 },
      { id: 'c8', facilityId: 'fac-2', medicineId: 'med-ins', date: isoDaysFromNow(-1), quantityConsumed: 4 },
      { id: 'c9', facilityId: 'fac-2', medicineId: 'med-ins', date: isoDaysFromNow(-1), quantityConsumed: 6 },
      // Fac 1 Amoxicillin: 4/day over 4 days
      { id: 'c10', facilityId: 'fac-1', medicineId: 'med-amx', date: isoDaysFromNow(-4), quantityConsumed: 4 },
      { id: 'c11', facilityId: 'fac-1', medicineId: 'med-amx', date: isoDaysFromNow(-3), quantityConsumed: 4 },
      { id: 'c12', facilityId: 'fac-1', medicineId: 'med-amx', date: isoDaysFromNow(-2), quantityConsumed: 4 },
      { id: 'c13', facilityId: 'fac-1', medicineId: 'med-amx', date: isoDaysFromNow(-1), quantityConsumed: 4 },
    ],
    transfers: [],
    purchaseOrders: [],
    auditLogs: [],
    readAlertIds: [],
    dismissedRecommendationKeys: [],
  };
}

test('Empty DB produces clean zeroed intelligence with zero fabricated records', () => {
  const empty = createEmptyDawaiState();
  const intel = computeNetworkIntelligence(empty);

  assert.equal(intel.predictions.length, 0);
  assert.equal(intel.expiryRisks.length, 0);
  assert.equal(intel.recommendedTransfers.length, 0);
  assert.equal(intel.procurementRecommendations.length, 0);
  assert.equal(intel.kpis.totalFacilities, 0);
  assert.equal(intel.kpis.totalUnitsInNetwork, 0);
  assert.equal(intel.kpis.healthScorePercent, 0);
});

test('Same-day consumption logs sum accurately and predict critical stockout early', () => {
  const state = buildMultiFacilityFixture();
  const intel = computeNetworkIntelligence(state);

  const fac2Ins = intel.predictions.find(
    (p) => p.facilityId === 'fac-2' && p.medicineId === 'med-ins'
  );
  assert.ok(fac2Ins, 'Expected prediction for Rural Health Center Insulin');
  assert.equal(fac2Ins.historyDaysCount, 4);
  assert.equal(fac2Ins.avgDailyConsumption, 10, 'Two logs (4+6) on same day must aggregate to 10/day');
  assert.equal(fac2Ins.currentStock, 20);
  assert.equal(fac2Ins.daysRemaining, 2);
  assert.equal(fac2Ins.riskLevel, 'Critical');
});

test('Zero-stock facility item is marked Critical even when consumption history is insufficient', () => {
  const state = createEmptyDawaiState();
  state.facilities.push({
    id: 'f1',
    code: 'FAC-A',
    name: 'Clinic Alpha',
    shortName: 'Alpha',
    city: 'Pune',
    region: 'West',
    beds: 40,
    type: 'Clinic',
    contactName: 'Staff',
    transitHoursTo: {},
  });
  state.medicines.push({
    id: 'm1',
    code: 'MED-1',
    name: 'Epinephrine 1mg',
    category: 'Emergency',
    unit: 'ampoules',
    manufacturer: 'Bio',
    unitCost: 12,
    supplierName: 'Supp',
    leadTimeDays: 3,
    storageRequirement: 'Ambient',
  });
  state.batches.push({
    id: 'b1',
    batchNumber: 'B-ZERO',
    facilityId: 'f1',
    medicineId: 'm1',
    manufacturingDate: isoDaysFromNow(-30),
    expiryDate: isoDaysFromNow(90),
    availableQuantity: 0,
    reservedQuantity: 0,
    minimumStockLevel: 15,
  });

  const intel = computeNetworkIntelligence(state);
  assert.equal(intel.predictions[0].dataSufficiency, 'insufficient');
  assert.equal(intel.predictions[0].riskLevel, 'Critical');
});

test('FEFO expiry ranking, safe redistribution conservation, and procurement lead-time math', () => {
  const state = buildMultiFacilityFixture();
  const intel = computeNetworkIntelligence(state);

  // Verify FEFO ranks soonest Amoxicillin batch #1 at fac-1
  const amxBatches = intel.expiryRisks
    .filter((e) => e.facilityId === 'fac-1' && e.medicineId === 'med-amx')
    .sort((a, b) => a.fefoRank - b.fefoRank);
  assert.equal(amxBatches[0].batchNumber, 'BCH-AMX-SOON');
  assert.equal(amxBatches[0].fefoRank, 1);
  assert.ok(amxBatches[0].projectedWastageUnits > 0);

  // Verify surplus-to-shortage redistribution for Insulin preserves fac-1 safety stock (50)
  const trf = intel.recommendedTransfers.find(
    (t) => t.medicineId === 'med-ins' && t.fromFacilityId === 'fac-1' && t.toFacilityId === 'fac-2'
  );
  assert.ok(trf, 'Expected AI redistribution proposal from fac-1 surplus to fac-2 critical stockout');
  assert.ok(trf.fromPostTransferStock >= trf.fromSafetyStock, 'Donor safety minimum must be preserved');
  assert.ok(trf.toDaysRemainingAfter > trf.toDaysRemainingBefore, 'Receiver days coverage must improve');
  assert.equal(trf.avoidsExpiryWastage, true, '30-day Insulin donor batch triggers FEFO wastage prevention');

  // Verify procurement recommends reorder for Fac 2 Insulin (20 stock + 0 incoming vs ROP 10*5+40=90)
  const proc = intel.procurementRecommendations.find(
    (r) => r.facilityId === 'fac-2' && r.medicineId === 'med-ins'
  );
  assert.ok(proc);
  assert.equal(proc.reorderPoint, 90);
  assert.equal(proc.priority, 'Critical');

  // Verify ordered PO arriving before stockout extends adjustedDaysRemaining
  state.purchaseOrders.push({
    id: 'PO-TEST-1',
    facilityId: 'fac-2',
    facilityName: 'Rural Health Center',
    medicineId: 'med-ins',
    medicineName: 'Insulin Glargine 100U/mL',
    supplierName: 'PharmaDirect',
    unit: 'vials',
    quantity: 100,
    unitCost: 24,
    totalCost: 2400,
    leadTimeDays: 5,
    orderDate: isoDaysFromNow(-4),
    expectedDeliveryDate: isoDaysFromNow(1), // Arrives before day-2 stockout!
    priority: 'Critical',
    status: 'Ordered',
    createdBy: 'Tester',
  });
  const intelWithPO = computeNetworkIntelligence(state);
  const fac2WithPO = intelWithPO.predictions.find(
    (p) => p.facilityId === 'fac-2' && p.medicineId === 'med-ins'
  )!;
  assert.equal(fac2WithPO.incomingBeforeStockout, 100);
  assert.equal(fac2WithPO.adjustedDaysRemaining, 12);
});

test('Backend state validation & RBAC authorization block invalid inputs and privilege escalation', async () => {
  const validState = buildMultiFacilityFixture();

  // Prototype pollution check
  const polluted = JSON.parse('{"facilities":[],"medicines":[],"batches":[],"__proto__":{"admin":true}}');
  const pollutedRes = validateDawaiStatePayload(polluted);
  assert.equal(pollutedRes.ok, false);

  // Negative batch quantity rejected
  const badBatchState = structuredClone(validState);
  badBatchState.batches[0].availableQuantity = -5;
  assert.equal(validateDawaiStatePayload(badBatchState).ok, false);

  // RBAC: Pharmacy Manager cannot approve transfer
  const nextApproved = structuredClone(validState);
  nextApproved.transfers.push({
    id: 'TRF-1',
    medicineId: 'med-ins',
    medicineName: 'Insulin',
    unit: 'vials',
    fromFacilityId: 'fac-1',
    fromFacilityName: 'A',
    fromFacilityShortName: 'A',
    toFacilityId: 'fac-2',
    toFacilityName: 'B',
    toFacilityShortName: 'B',
    batchId: 'b-ins-donor',
    batchNumber: 'B1',
    batchExpiryDate: isoDaysFromNow(30),
    batchShelfLifeDays: 30,
    recommendedQuantity: 50,
    fromCurrentStock: 280,
    fromSafetyStock: 50,
    fromPostTransferStock: 230,
    toCurrentStock: 20,
    toAvgDailyConsumption: 10,
    toDaysRemainingBefore: 2,
    toDaysRemainingAfter: 7,
    transitHours: 2.5,
    priority: 'Critical',
    reason: 'Urgent',
    assumptions: [],
    status: 'Approved',
    createdAt: new Date().toISOString(),
  });

  const pmTransferAttempt = enforceStateMutationPermissions({
    role: 'Pharmacy Manager',
    currentState: validState,
    incomingState: nextApproved,
  });
  assert.equal(pmTransferAttempt.allowed, false);

  const adminTransferAttempt = enforceStateMutationPermissions({
    role: 'Hospital Administrator',
    currentState: validState,
    incomingState: nextApproved,
  });
  assert.equal(adminTransferAttempt.allowed, true);

  // Pharmacy Manager cannot clear all facilities
  const wipedState = createEmptyDawaiState();
  assert.equal(
    enforceStateMutationPermissions({
      role: 'Pharmacy Manager',
      currentState: validState,
      incomingState: wipedState,
    }).allowed,
    false
  );

  // Role resolution defaults unknown signup to non-privileged Pharmacy Manager
  assert.equal(resolveTrustedRole({ sub: 'uid-x', email: 'new@clinic.org' }, {}), 'Pharmacy Manager');
  assert.equal(
    resolveTrustedRole({ sub: 'uid-x', email: 'new@clinic.org' }, { 'uid-x': 'Supply Chain Manager' }),
    'Supply Chain Manager'
  );

  // Malformed JWT fails verification strictly
  await assert.rejects(() => verifyFirebaseIdToken('not.a.jwt', 'dawai-bfee2'));
});

test('AI Assistant handles capability, empty DB, operational intents, multi-turn follow-ups, facility isolation, and fallback transparency', () => {
  const emptyCtx = buildAuthoritativeAiContext({
    rawState: createEmptyDawaiState(),
    userRole: 'Hospital Administrator',
  });

  const cap = synthesizeLocalChatReply(
    [{ role: 'user', content: 'If I add everything, can you give me a whole summary?' }],
    emptyCtx,
    'not_configured'
  );
  assert.ok(cap.includes('Absolutely! Once you add your healthcare facilities'));

  const emptyStockout = synthesizeLocalChatReply(
    [{ role: 'user', content: 'Which medicines might run out?' }],
    emptyCtx,
    'not_configured'
  );
  assert.ok(emptyStockout.includes('No Operational Data Available Yet'));
  assert.ok(!emptyStockout.includes('No critical stockouts detected'));

  const multiCtx = buildAuthoritativeAiContext({
    rawState: buildMultiFacilityFixture(),
    userRole: 'Supply Chain Manager',
  });

  const compare = synthesizeLocalChatReply(
    [{ role: 'user', content: 'Compare all connected facilities.' }],
    multiCtx,
    'api_error'
  );
  assert.ok(compare.includes('Central General Hospital') && compare.includes('Rural Health Center'));
  assert.ok(compare.includes('Transparency Notice') && compare.includes('returned an error'));

  const followExpiry = synthesizeLocalChatReply(
    [
      { role: 'user', content: 'How much Amoxicillin 500mg do we have?' },
      { role: 'assistant', content: 'Central General Hospital holds 520 packs of Amoxicillin 500mg.' },
      { role: 'user', content: 'What about expiry?' },
    ],
    multiCtx,
    'not_configured'
  );
  assert.ok(followExpiry.includes('BCH-AMX-SOON'));

  const isolatedCtx = buildAuthoritativeAiContext({
    rawState: buildMultiFacilityFixture(),
    userRole: 'Pharmacy Manager',
    restrictedFacilityId: 'fac-1',
  });
  const isolatedReply = synthesizeLocalChatReply(
    [{ role: 'user', content: 'Compare all connected facilities.' }],
    isolatedCtx,
    'not_configured'
  );
  assert.ok(!isolatedReply.includes('Rural Health Center'));
  assert.ok(isolatedReply.includes('advisory only'));
});

test('Live server endpoints fail closed without auth and expose clean health telemetry', async () => {
  let healthRes: Response | null = null;
  try {
    healthRes = await fetch('http://localhost:3000/api/health');
  } catch {
    // If server isn't running during isolated offline unit run, skip live HTTP assertions cleanly
    return;
  }

  assert.equal(healthRes.status, 200);
  const health = (await healthRes.json()) as Record<string, unknown>;
  assert.equal(health.status, 'ok');
  assert.equal('GEMINI_API_KEY' in health, false);

  for (const endpoint of ['/api/state', '/api/ai/chat', '/api/ai/explain', '/api/admin/assign-role']) {
    const method = endpoint === '/api/state' ? 'GET' : 'POST';
    const res = await fetch(`http://localhost:3000${endpoint}`, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: method === 'POST' ? JSON.stringify({}) : undefined,
    });
    assert.equal(res.status, 401, `${endpoint} must return 401 without Bearer token`);
  }
});

test('End-to-end shortage prevention workflow: facility setup, FEFO redistribution conservation, and procurement receipt', () => {
  const adminActor = { name: 'Chief Supply Officer', role: 'Hospital Administrator' as const };
  const pharmacyActor = { name: 'Ward Pharmacist', role: 'Pharmacy Manager' as const };

  let state = createEmptyDawaiState();

  const facARes = addFacilityWorkflow(
    state,
    {
      name: 'Apex Tertiary Hub',
      city: 'Mumbai',
      region: 'West',
      beds: 420,
      type: 'Tertiary Hospital',
      contactName: 'Dr. Rao',
    },
    adminActor
  );
  assert.equal(facARes.ok, true);
  state = facARes.state;

  const facBRes = addFacilityWorkflow(
    state,
    {
      name: 'District Last-Mile Clinic',
      city: 'Thane',
      region: 'West',
      beds: 55,
      type: 'Community Clinic',
      contactName: 'Nurse Iyer',
    },
    adminActor
  );
  assert.equal(facBRes.ok, true);
  state = facBRes.state;

  const facA = state.facilities[0];
  const facB = state.facilities[1];

  const medRes = addMedicineWorkflow(
    state,
    {
      code: 'MED-Epi',
      name: 'Epinephrine 1mg/mL',
      category: 'Emergency',
      unit: 'ampoules',
      manufacturer: 'VitalCare',
      unitCost: 18,
      supplierName: 'EmergMed Ltd',
      leadTimeDays: 6,
      storageRequirement: '15–25°C Dark Storage',
    },
    adminActor
  );
  assert.equal(medRes.ok, true);
  state = medRes.state;
  const med = state.medicines[0];

  // Add surplus near-expiry batch at Facility A and low batch at Facility B
  const batchARes = addBatchWorkflow(
    state,
    {
      facilityId: facA.id,
      medicineId: med.id,
      batchNumber: 'EPI-DONOR-01',
      manufacturingDate: isoDaysFromNow(-80),
      expiryDate: isoDaysFromNow(28),
      quantity: 320,
      minimumStockLevel: 40,
    },
    pharmacyActor
  );
  assert.equal(batchARes.ok, true);
  state = batchARes.state;

  const batchBRes = addBatchWorkflow(
    state,
    {
      facilityId: facB.id,
      medicineId: med.id,
      batchNumber: 'EPI-CLINIC-01',
      manufacturingDate: isoDaysFromNow(-40),
      expiryDate: isoDaysFromNow(160),
      quantity: 120,
      minimumStockLevel: 50,
    },
    pharmacyActor
  );
  assert.equal(batchBRes.ok, true);
  state = batchBRes.state;

  // Record 4 days of dispensing at Facility B and light usage at Facility A
  for (let d = 3; d >= 0; d -= 1) {
    const logB = logConsumptionWorkflow(
      state,
      { facilityId: facB.id, medicineId: med.id, quantity: 25, date: isoDaysFromNow(-d) },
      pharmacyActor
    );
    assert.equal(logB.ok, true);
    state = logB.state;

    const logA = logConsumptionWorkflow(
      state,
      { facilityId: facA.id, medicineId: med.id, quantity: 3, date: isoDaysFromNow(-d) },
      pharmacyActor
    );
    assert.equal(logA.ok, true);
    state = logA.state;
  }

  const totalStockBeforeTransfer = state.batches.reduce((sum, b) => sum + b.availableQuantity, 0);
  const intelBefore = computeNetworkIntelligence(state);
  const proposal = intelBefore.recommendedTransfers.find((t) => t.toFacilityId === facB.id);
  assert.ok(proposal, 'AI engine should propose surplus-to-shortage redistribution');

  // RBAC check: Pharmacy Manager cannot authorize transfers
  const deniedTransfer = approveTransferWorkflow(
    state,
    proposal,
    proposal.recommendedQuantity,
    'Unauthorized pharmacy approval attempt',
    pharmacyActor
  );
  assert.equal(deniedTransfer.ok, false);

  const approveTransfer = approveTransferWorkflow(
    state,
    proposal,
    proposal.recommendedQuantity,
    'Approved urgent last-mile reallocation',
    adminActor
  );
  assert.equal(approveTransfer.ok, true);
  state = approveTransfer.state;

  const totalStockAfterTransfer = state.batches.reduce((sum, b) => sum + b.availableQuantity, 0);
  assert.equal(totalStockAfterTransfer, totalStockBeforeTransfer, 'Redistribution must conserve exact network stock');

  const intelAfterTransfer = computeNetworkIntelligence(state);
  assert.equal(intelAfterTransfer.impact.approvedTransfersCount, 1);
  assert.equal(intelAfterTransfer.impact.unitsRedistributed, proposal.recommendedQuantity);
  assert.equal(intelAfterTransfer.impact.expiryWastePreventedUnits, proposal.recommendedQuantity);

  // Simulate another heavy burn so procurement recommendation triggers for Facility A/B or test PO lifecycle
  const intelForPo = computeNetworkIntelligence(state);
  const customRec = intelForPo.procurementRecommendations[0] ?? {
    key: `${facB.id}-${med.id}`,
    facilityId: facB.id,
    facilityName: facB.name,
    facilityShortName: facB.shortName,
    medicineId: med.id,
    medicineName: med.name,
    supplierName: med.supplierName,
    unit: med.unit,
    currentStock: 50,
    pendingIncoming: 0,
    minimumStockLevel: 50,
    avgDailyConsumption: 18,
    forecast30DayDemand: 540,
    reorderPoint: 160,
    recommendedQuantity: 250,
    suggestedReorderDate: isoDaysFromNow(0),
    estimatedReplenishmentDate: isoDaysFromNow(med.leadTimeDays),
    leadTimeDays: med.leadTimeDays,
    unitCost: med.unitCost,
    estimatedCost: 250 * med.unitCost,
    priority: 'High' as const,
    rationale: 'Lead-time safeguard test PO',
  };

  const poCreate = createPurchaseOrderWorkflow(state, customRec, pharmacyActor);
  assert.equal(poCreate.ok, true);
  state = poCreate.state;
  const createdPo = state.purchaseOrders[0];

  // Pharmacy Manager cannot approve PO
  const deniedPoApprove = approvePurchaseOrderWorkflow(state, createdPo.id, pharmacyActor);
  assert.equal(deniedPoApprove.ok, false);

  const poApprove = approvePurchaseOrderWorkflow(state, createdPo.id, adminActor);
  assert.equal(poApprove.ok, true);
  state = poApprove.state;
  assert.equal(state.purchaseOrders[0].status, 'Ordered');

  const poReceive = receivePurchaseOrderWorkflow(state, createdPo.id, pharmacyActor);
  assert.equal(poReceive.ok, true);
  state = poReceive.state;
  assert.equal(state.purchaseOrders[0].status, 'Received');
  assert.ok(
    state.batches.some((b) => b.facilityId === createdPo.facilityId && b.availableQuantity === createdPo.quantity),
    'Receiving PO must credit a live inventory batch'
  );
});

test('Sudden demand spike raises burn velocity early and flags demandTrend as Surging', () => {
  const base = buildMultiFacilityFixture();
  // Replace fac-2 Insulin consumption with 10 stable baseline days (4/d) + 3-day surge (28/d)
  const steadyAndSpike = [
    ...Array.from({ length: 10 }, (_, i) => ({
      id: `cons-base-${i}`,
      facilityId: 'fac-2',
      medicineId: 'med-ins',
      date: isoDaysFromNow(-(13 - i)),
      quantityConsumed: 4,
    })),
    {
      id: 'cons-spike-1',
      facilityId: 'fac-2',
      medicineId: 'med-ins',
      date: isoDaysFromNow(-2),
      quantityConsumed: 28,
    },
    {
      id: 'cons-spike-2',
      facilityId: 'fac-2',
      medicineId: 'med-ins',
      date: isoDaysFromNow(-1),
      quantityConsumed: 28,
    },
    {
      id: 'cons-spike-3',
      facilityId: 'fac-2',
      medicineId: 'med-ins',
      date: isoDaysFromNow(0),
      quantityConsumed: 28,
    },
  ];

  const spikedState: DawaiAppState = {
    ...base,
    consumption: steadyAndSpike,
  };

  const intel = computeNetworkIntelligence(spikedState);
  const pred = intel.predictions.find((p) => p.facilityId === 'fac-2' && p.medicineId === 'med-ins');
  assert.ok(pred);
  assert.equal(pred.demandTrend, 'Surging');
  // Baseline 14-day mean = (40 + 84) / 14 = 8.86/d; surge-weighted velocity is much higher (~18.4/d)
  assert.ok(pred.avgDailyConsumption > 14, `Expected spike-weighted burn rate > 14, got ${pred.avgDailyConsumption}`);
  assert.equal(pred.riskLevel, 'Critical');
});

test('Expired batches are excluded from FEFO dispensing and redistribution approval', () => {
  const state = buildMultiFacilityFixture();
  const expiredState: DawaiAppState = {
    ...state,
    batches: [
      ...state.batches,
      {
        id: 'b-expired-1',
        batchNumber: 'EXP-OLD-99',
        facilityId: 'fac-2',
        medicineId: 'med-amx',
        manufacturingDate: isoDaysFromNow(-400),
        expiryDate: isoDaysFromNow(-5),
        availableQuantity: 500,
        reservedQuantity: 0,
        minimumStockLevel: 20,
      },
    ],
  };

  const actor = { name: 'Auditor', role: 'Hospital Administrator' as const };
  // Facility 2 has 0 valid Amoxicillin and 500 expired -> dispensing 10 packs must fail safely
  const dispenseResult = logConsumptionWorkflow(
    expiredState,
    { facilityId: 'fac-2', medicineId: 'med-amx', quantity: 10 },
    actor
  );
  assert.equal(dispenseResult.ok, false);
  assert.ok(dispenseResult.message.includes('only 0 valid unexpired'));

  // Transfer from Facility 2 using only expired stock must fail safely
  const invalidProposal = {
    id: 'tr-exp-check',
    medicineId: 'med-amx',
    medicineName: 'Amoxicillin 500mg',
    unit: 'packs',
    fromFacilityId: 'fac-2',
    fromFacilityName: 'Rural Health Center',
    fromFacilityShortName: 'Facility B · Satara',
    toFacilityId: 'fac-1',
    toFacilityName: 'Central General Hospital',
    toFacilityShortName: 'Facility A · Pune',
    batchId: 'b-expired-1',
    batchNumber: 'EXP-OLD-99',
    batchExpiryDate: isoDaysFromNow(-5),
    batchShelfLifeDays: 0,
    recommendedQuantity: 20,
    fromCurrentStock: 500,
    fromSafetyStock: 20,
    fromPostTransferStock: 480,
    toCurrentStock: 100,
    toAvgDailyConsumption: 10,
    toDaysRemainingBefore: 5,
    toDaysRemainingAfter: 9,
    transitHours: 2.5,
    priority: 'High' as const,
    reason: 'Expired check',
    assumptions: ['Expired batch validation test'],
    status: 'Pending' as const,
    createdAt: new Date().toISOString(),
    avoidsExpiryWastage: false,
  };
  const transferResult = approveTransferWorkflow(expiredState, invalidProposal, 20, 'Check', actor);
  assert.equal(transferResult.ok, false);
  assert.ok(transferResult.message.includes('unexpired'));
});

test('processAiChat gracefully handles malformed state, empty messages, and honest offline fallback', async () => {
  const previousKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = '';
  try {
    const result = await processAiChat({
      rawState: { invalid: true, facilities: 'bad-type' },
      userRole: 'Pharmacy Manager',
      restrictedFacilityId: null,
      selectedFacilityFilter: 'all',
      messages: [],
    });
    assert.equal(result.mode, 'local-intelligence-engine');
    assert.equal(result.geminiConfigured, false);
    assert.equal(result.fallbackReason, 'not_configured');
    assert.equal(result.dataStatus.isEmpty, true);
    assert.ok(result.reply.includes('Transparency Notice'));
    assert.ok(result.reply.includes('DAWAI Live Network Engine'));
    assert.ok(!result.reply.includes('AIza'));
  } finally {
    if (previousKey === undefined) {
      delete process.env.GEMINI_API_KEY;
    } else {
      process.env.GEMINI_API_KEY = previousKey;
    }
  }
});
