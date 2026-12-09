import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import {
  LayoutDashboard,
  Package,
  TrendingDown,
  CalendarClock,
  ArrowLeftRight,
  ShoppingCart,
  MessageSquareText,
  Bell,
  FileBarChart2,
  Settings2,
  LogOut,
  Menu,
  X,
  CheckCircle2,
  Loader2,
} from 'lucide-react';
import {
  AuditLogEntry,
  DawaiAppState,
  ExpiryRiskItem,
  Medicine,
  ModuleId,
  ProcurementRecommendation,
  PurchaseOrder,
  TransferProposal,
  UserAccount,
} from './types/dawai';
import { addDaysISO, createEmptyDawaiState } from './data/seedData';
import { computeNetworkIntelligence } from './engine/supplyIntelligence';
import { getPermissions } from './utils/permissions';
import { apiFetch } from './services/apiClient';
import {
  logoutFromFirebase,
  resolveUserAccountFromFirebase,
  subscribeToAuthState,
} from './services/firebaseAuthService';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { DawaiLogo } from './components/DawaiLogo';
import { DashboardView } from './components/DashboardView';
import { InventoryView } from './components/InventoryView';
import { PredictionsView } from './components/PredictionsView';
import { ExpiryView } from './components/ExpiryView';
import { RedistributionView } from './components/RedistributionView';
import { ProcurementView } from './components/ProcurementView';
import { AiAssistantView } from './components/AiAssistantView';
import { AlertsView } from './components/AlertsView';
import { ReportsView, AdminView } from './components/ReportsAndAdminViews';
import { TransferApprovalModal } from './components/TransferApprovalModal';

const AuthExperience = lazy(() =>
  import('./components/AuthExperience').then((m) => ({ default: m.AuthExperience }))
);

const LEGACY_STATE_STORAGE_KEY = 'dawai_network_state_v1';
const STATE_STORAGE_KEY = 'dawai_network_state_v2';

interface NavItem {
  id: ModuleId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'inventory', label: 'Inventory', icon: Package },
  { id: 'predictions', label: 'AI Predictions', icon: TrendingDown },
  { id: 'expiry', label: 'Expiry & FEFO', icon: CalendarClock },
  { id: 'redistribution', label: 'Redistribution', icon: ArrowLeftRight },
  { id: 'procurement', label: 'Procurement', icon: ShoppingCart },
  { id: 'assistant', label: 'AI Assistant', icon: MessageSquareText },
  { id: 'alerts', label: 'Alerts', icon: Bell },
  { id: 'reports', label: 'Reports', icon: FileBarChart2 },
  { id: 'admin', label: 'Network & Admin', icon: Settings2 },
];

const MODULE_TITLES: Record<ModuleId, { title: string; subtitle: string }> = {
  dashboard: {
    title: 'Supply Network Dashboard',
    subtitle: 'Real-time visibility across connected healthcare facilities',
  },
  inventory: {
    title: 'Inventory Management',
    subtitle: 'Batch-level stock tracking, adjustments, safety thresholds, and dispensing logs',
  },
  predictions: {
    title: 'Predictive Stockout Intelligence',
    subtitle: 'Demand forecasting, incoming pipeline adjustment, and lead-time risk analysis',
  },
  expiry: {
    title: 'Expiry Management (FEFO)',
    subtitle: 'Shelf-life timelines, wastage forecasting, and FEFO reallocation',
  },
  redistribution: {
    title: 'Redistribution Network',
    subtitle: 'Shortage-to-surplus matching and manual transfer authorization',
  },
  procurement: {
    title: 'Procurement Management',
    subtitle: 'Reorder point planning, supplier lead times, and purchase orders',
  },
  assistant: {
    title: 'AI Decision Intelligence Assistant',
    subtitle: 'Conversational supply-chain advisor grounded in live network data',
  },
  alerts: {
    title: 'Alerts & Notifications',
    subtitle: 'Actionable stockout, expiry, procurement, and approval notifications',
  },
  reports: {
    title: 'Reports & Analytics',
    subtitle: 'Operational charts, CSV exports, and live healthcare network KPIs',
  },
  admin: {
    title: 'Network & Administration',
    subtitle: 'Connected facilities, role permissions, and immutable audit trail',
  },
};

function loadInitialState(): DawaiAppState {
  try {
    // Purge any legacy demo-seeded localStorage key so old demo data can never overwrite clean state
    localStorage.removeItem(LEGACY_STATE_STORAGE_KEY);
    const raw = localStorage.getItem(STATE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DawaiAppState;
      if (parsed && Array.isArray(parsed.facilities) && Array.isArray(parsed.batches)) {
        return parsed;
      }
    }
  } catch {
    // fallback to clean empty state
  }
  return createEmptyDawaiState();
}

export default function App() {
  const [user, setUser] = useState<UserAccount | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [state, setState] = useState<DawaiAppState>(() => loadInitialState());
  const [activeModule, setActiveModule] = useState<ModuleId>('dashboard');
  const [selectedFacilityFilter, setSelectedFacilityFilter] = useState<string>('all');
  const [reviewingTransfer, setReviewingTransfer] = useState<TransferProposal | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const hasHydratedFromServer = useRef(false);
  const skipNextServerSync = useRef(false);

  // Firebase Authentication state listener (persists sessions across reloads)
  useEffect(() => {
    let active = true;
    const unsubscribe = subscribeToAuthState(async (fbUser) => {
      if (!active) return;
      if (!fbUser) {
        setUser(null);
        setAuthLoading(false);
        return;
      }
      try {
        const account = await resolveUserAccountFromFirebase(fbUser);
        if (active) {
          setUser(account);
        }
      } catch {
        if (active) {
          setUser(null);
        }
      } finally {
        if (active) {
          setAuthLoading(false);
        }
      }
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  // Hydrate persisted state from backend once authenticated
  useEffect(() => {
    if (!user) return;
    let active = true;
    apiFetch('/api/state')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        hasHydratedFromServer.current = true;
        if (
          data.initialized &&
          data.state &&
          Array.isArray(data.state.facilities) &&
          Array.isArray(data.state.batches)
        ) {
          skipNextServerSync.current = true;
          setState(data.state as DawaiAppState);
        }
      })
      .catch(() => {
        hasHydratedFromServer.current = true;
      });
    return () => {
      active = false;
    };
  }, [user?.id]);

  // Persist to localStorage & sync debounced state to backend after server hydration completes
  useEffect(() => {
    try {
      localStorage.setItem(STATE_STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore storage quota errors
    }

    if (!user || !hasHydratedFromServer.current) return;
    if (skipNextServerSync.current) {
      skipNextServerSync.current = false;
      return;
    }

    const timer = window.setTimeout(() => {
      apiFetch('/api/state', {
        method: 'PUT',
        body: JSON.stringify({ state }),
      }).catch(() => {
        // silent offline fallback
      });
    }, 350);

    return () => window.clearTimeout(timer);
  }, [state, user]);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 4200);
  };

  const intel = useMemo(() => computeNetworkIntelligence(state), [state]);
  const permissions = useMemo(
    () => getPermissions(user?.role ?? 'Pharmacy Manager'),
    [user?.role]
  );

  const unreadAlertsCount = useMemo(
    () => intel.alerts.filter((a) => !state.readAlertIds.includes(a.id)).length,
    [intel.alerts, state.readAlertIds]
  );

  const appendAudit = (
    actionType: AuditLogEntry['actionType'],
    targetSummary: string,
    details: string
  ): AuditLogEntry => ({
    id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    actorName: user?.name ?? 'System',
    actorRole: user?.role ?? 'System Administrator',
    actionType,
    targetSummary,
    details,
  });

  // --- OPERATIONAL WORKFLOW HANDLERS ---

  const handleApproveTransfer = (
    proposal: TransferProposal,
    approvedQty: number,
    notes: string
  ) => {
    if (!permissions.canApproveTransfers) {
      showToast('Permission denied: your role cannot authorize stock transfers.');
      return;
    }

    const todayStr = new Date().toISOString().slice(0, 10);
    const validSupplierBatches = state.batches
      .filter(
        (b) =>
          b.facilityId === proposal.fromFacilityId &&
          b.medicineId === proposal.medicineId &&
          b.availableQuantity > 0 &&
          b.expiryDate > todayStr
      )
      .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));

    const totalValidStock = validSupplierBatches.reduce((s, b) => s + b.availableQuantity, 0);
    if (approvedQty <= 0 || totalValidStock < approvedQty) {
      showToast(
        `Cannot approve ${approvedQty} ${proposal.unit}: only ${totalValidStock} valid (unexpired) ${proposal.unit} available at ${proposal.fromFacilityShortName}.`
      );
      return;
    }

    setState((prev) => {
      const alreadyDecided = prev.transfers.some(
        (t) => t.id === proposal.id && (t.status === 'Approved' || t.status === 'Rejected')
      );
      if (alreadyDecided) return prev;

      let remainingToDeduct = approvedQty;
      const updatedBatches = prev.batches.map((b) => ({ ...b }));

      const supplierBatches = updatedBatches
        .filter(
          (b) =>
            b.facilityId === proposal.fromFacilityId &&
            b.medicineId === proposal.medicineId &&
            b.availableQuantity > 0 &&
            b.expiryDate > todayStr
        )
        .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));

      const existingReceiverMin =
        updatedBatches.find(
          (b) =>
            b.facilityId === proposal.toFacilityId && b.medicineId === proposal.medicineId
        )?.minimumStockLevel ?? 18;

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

      if (totalDeducted <= 0) return prev;

      const finalizedTransfer: TransferProposal = {
        ...proposal,
        recommendedQuantity: totalDeducted,
        status: 'Approved',
        decidedAt: new Date().toISOString(),
        decidedBy: user?.name ?? 'Administrator',
        decisionNotes: notes,
      };

      const remainingTransfers = prev.transfers.filter((t) => t.id !== proposal.id);

      return {
        ...prev,
        batches: updatedBatches,
        transfers: [finalizedTransfer, ...remainingTransfers],
        auditLogs: [
          appendAudit(
            'Transfer Approved',
            `${proposal.medicineName} · ${totalDeducted} ${proposal.unit}`,
            `${proposal.fromFacilityShortName} → ${proposal.toFacilityShortName} (Batch ${proposal.batchNumber}). ${notes}`
          ),
          ...prev.auditLogs,
        ],
      };
    });

    setReviewingTransfer(null);
    showToast(
      `Approved transfer of ${approvedQty} ${proposal.unit} ${proposal.medicineName} to ${proposal.toFacilityShortName}. Inventory updated.`
    );
  };

  const handleRejectTransfer = (proposal: TransferProposal, notes: string) => {
    if (!permissions.canApproveTransfers) {
      showToast('Permission denied: your role cannot reject stock transfers.');
      return;
    }

    const dedupKey = `${proposal.fromFacilityId}::${proposal.toFacilityId}::${proposal.medicineId}`;
    setState((prev) => {
      const finalizedTransfer: TransferProposal = {
        ...proposal,
        status: 'Rejected',
        decidedAt: new Date().toISOString(),
        decidedBy: user?.name ?? 'Administrator',
        decisionNotes: notes,
      };
      const remainingTransfers = prev.transfers.filter((t) => t.id !== proposal.id);

      return {
        ...prev,
        transfers: [finalizedTransfer, ...remainingTransfers],
        dismissedRecommendationKeys: Array.from(
          new Set([...prev.dismissedRecommendationKeys, dedupKey])
        ),
        auditLogs: [
          appendAudit(
            'Transfer Rejected',
            `${proposal.medicineName} · ${proposal.recommendedQuantity} ${proposal.unit}`,
            `Rejected proposal ${proposal.fromFacilityShortName} → ${proposal.toFacilityShortName}. ${notes}`
          ),
          ...prev.auditLogs,
        ],
      };
    });

    setReviewingTransfer(null);
    showToast(`Transfer proposal ${proposal.id} rejected and recorded in audit log.`);
  };

  const handleCreateManualTransfer = (payload: {
    medicineId: string;
    fromFacilityId: string;
    toFacilityId: string;
    quantity: number;
    reason: string;
  }) => {
    const med = state.medicines.find((m) => m.id === payload.medicineId);
    const fromFac = state.facilities.find((f) => f.id === payload.fromFacilityId);
    const toFac = state.facilities.find((f) => f.id === payload.toFacilityId);
    const fromPred = intel.predictions.find(
      (p) => p.facilityId === payload.fromFacilityId && p.medicineId === payload.medicineId
    );
    const toPred = intel.predictions.find(
      (p) => p.facilityId === payload.toFacilityId && p.medicineId === payload.medicineId
    );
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
      showToast('Unable to create transfer: supplying facility has no valid unexpired batch on shelf.');
      return;
    }

    if (payload.fromFacilityId === payload.toFacilityId) {
      showToast('Supplying and receiving facilities must be different.');
      return;
    }

    if (payload.quantity <= 0 || payload.quantity > fromPred.currentStock) {
      showToast(
        `Unable to propose ${payload.quantity} ${med.unit}: ${fromFac.shortName} only has ${fromPred.currentStock} ${med.unit} available.`
      );
      return;
    }

    const toCurrentStock = toPred?.currentStock ?? 0;
    const toAvgDaily = toPred?.avgDailyConsumption ?? 0;
    const toDaysBefore = toPred?.daysRemaining ?? 0;

    const shelfLifeDays = Math.max(
      1,
      Math.round(
        (new Date(`${fefoBatch.expiryDate}T00:00:00`).getTime() - Date.now()) /
          (1000 * 60 * 60 * 24)
      )
    );
    const transitHours = fromFac.transitHoursTo[toFac.id] ?? 2.5;
    const toDaysAfter =
      toAvgDaily > 0
        ? Number(((toCurrentStock + payload.quantity) / toAvgDaily).toFixed(1))
        : 999;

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
        `Manual proposal submitted by ${user?.name ?? 'User'} (${user?.role ?? 'Staff'}).`,
        `FEFO batch ${fefoBatch.batchNumber} expires ${fefoBatch.expiryDate} (${shelfLifeDays} days shelf life).`,
        `Estimated transit time: ${transitHours} hours (${med.storageRequirement}).`,
        `Manual administrator authorization required before inventory is reassigned.`,
      ],
      status: 'Pending',
      createdAt: new Date().toISOString(),
    };

    setState((prev) => ({
      ...prev,
      transfers: [proposal, ...prev.transfers],
      auditLogs: [
        appendAudit(
          'Transfer Proposed',
          `${med.name} · ${payload.quantity} ${med.unit}`,
          `Proposed ${fromFac.shortName} → ${toFac.shortName} for manual review.`
        ),
        ...prev.auditLogs,
      ],
    }));

    setReviewingTransfer(proposal);
    showToast(`Transfer proposal ${proposal.id} submitted for review.`);
  };

  const handleProposeFefoTransfer = (item: ExpiryRiskItem) => {
    const targetFacilityId =
      item.redistributionTargetFacilityId ??
      intel.predictions
        .filter((p) => p.medicineId === item.medicineId && p.facilityId !== item.facilityId)
        .sort((a, b) => a.daysRemaining - b.daysRemaining)[0]?.facilityId;

    if (!targetFacilityId) {
      showToast('No secondary facility available for FEFO redistribution.');
      return;
    }

    const qty = Math.max(
      1,
      Math.min(item.projectedWastageUnits || item.availableQuantity, item.availableQuantity)
    );
    handleCreateManualTransfer({
      medicineId: item.medicineId,
      fromFacilityId: item.facilityId,
      toFacilityId: targetFacilityId,
      quantity: qty,
      reason: `FEFO expiry prevention: Batch ${item.batchNumber} expires in ${item.remainingShelfLifeDays} days with ${item.projectedWastageUnits} ${item.unit} projected unconsumed wastage at ${item.facilityShortName}.`,
    });
    setActiveModule('redistribution');
  };

  const handleAddMedicine = (payload: {
    code: string;
    name: string;
    category: string;
    unit: string;
    manufacturer: string;
    unitCost: number;
    supplierName: string;
    leadTimeDays: number;
    storageRequirement: string;
  }) => {
    const newMed: Medicine = {
      id: `med-${Date.now().toString(36)}`,
      code: payload.code.trim().toUpperCase(),
      name: payload.name.trim(),
      category: payload.category.trim(),
      unit: payload.unit.trim(),
      manufacturer: payload.manufacturer.trim(),
      unitCost: payload.unitCost,
      supplierName: payload.supplierName.trim(),
      leadTimeDays: payload.leadTimeDays,
      storageRequirement: payload.storageRequirement.trim(),
    };
    setState((prev) => ({
      ...prev,
      medicines: [...prev.medicines, newMed],
      auditLogs: [
        appendAudit(
          'Medicine Added',
          `${newMed.code} · ${newMed.name}`,
          `Added ${newMed.name} (${newMed.category}, ${newMed.unit}, ${newMed.leadTimeDays}d lead time).`
        ),
        ...prev.auditLogs,
      ],
    }));
    showToast(`Added ${newMed.name} (${newMed.code}) to medicine catalogue.`);
  };

  const handleAddBatch = (payload: {
    facilityId: string;
    medicineId: string;
    batchNumber: string;
    manufacturingDate: string;
    expiryDate: string;
    quantity: number;
    minimumStockLevel: number;
  }) => {
    const med = state.medicines.find((m) => m.id === payload.medicineId);
    const fac = state.facilities.find((f) => f.id === payload.facilityId);
    setState((prev) => ({
      ...prev,
      batches: [
        ...prev.batches,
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
        appendAudit(
          'Stock Added',
          `${med?.name ?? payload.medicineId} · +${payload.quantity} ${med?.unit ?? 'units'}`,
          `Added batch ${payload.batchNumber} (Exp ${payload.expiryDate}) to ${fac?.shortName ?? payload.facilityId}.`
        ),
        ...prev.auditLogs,
      ],
    }));
    showToast(`Added batch ${payload.batchNumber} (+${payload.quantity} ${med?.unit ?? 'units'}) to inventory.`);
  };

  const handleAdjustBatchStock = (payload: {
    batchId: string;
    availableQuantity: number;
    reservedQuantity: number;
    reason: string;
  }) => {
    const batch = state.batches.find((b) => b.id === payload.batchId);
    if (!batch) return;
    const med = state.medicines.find((m) => m.id === batch.medicineId);
    const fac = state.facilities.find((f) => f.id === batch.facilityId);

    setState((prev) => ({
      ...prev,
      batches: prev.batches.map((b) =>
        b.id === payload.batchId
          ? {
              ...b,
              availableQuantity: payload.availableQuantity,
              reservedQuantity: payload.reservedQuantity,
            }
          : b
      ),
      auditLogs: [
        appendAudit(
          'Stock Adjusted',
          `${med?.name ?? batch.medicineId} · ${batch.batchNumber}`,
          `Adjusted at ${fac?.shortName ?? batch.facilityId}: available ${batch.availableQuantity} → ${payload.availableQuantity}, reserved ${batch.reservedQuantity} → ${payload.reservedQuantity}. Reason: ${payload.reason}`
        ),
        ...prev.auditLogs,
      ],
    }));
    showToast(`Updated batch ${batch.batchNumber} quantities (${payload.availableQuantity} available).`);
  };

  const handleLogConsumption = (payload: {
    facilityId: string;
    medicineId: string;
    quantity: number;
  }) => {
    const med = state.medicines.find((m) => m.id === payload.medicineId);
    const fac = state.facilities.find((f) => f.id === payload.facilityId);
    const todayStr = new Date().toISOString().slice(0, 10);

    const validShelfStock = state.batches
      .filter(
        (b) =>
          b.facilityId === payload.facilityId &&
          b.medicineId === payload.medicineId &&
          b.availableQuantity > 0 &&
          b.expiryDate > todayStr
      )
      .reduce((s, b) => s + b.availableQuantity, 0);

    if (payload.quantity <= 0 || validShelfStock < payload.quantity) {
      showToast(
        `Cannot dispense ${payload.quantity} ${med?.unit ?? 'units'}: only ${validShelfStock} valid unexpired units available.`
      );
      return;
    }

    setState((prev) => {
      let remaining = payload.quantity;
      const updatedBatches = prev.batches.map((b) => ({ ...b }));
      const matching = updatedBatches
        .filter(
          (b) =>
            b.facilityId === payload.facilityId &&
            b.medicineId === payload.medicineId &&
            b.availableQuantity > 0 &&
            b.expiryDate > todayStr
        )
        .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));

      for (const b of matching) {
        if (remaining <= 0) break;
        const deduct = Math.min(b.availableQuantity, remaining);
        b.availableQuantity -= deduct;
        remaining -= deduct;
      }

      return {
        ...prev,
        batches: updatedBatches,
        consumption: [
          ...prev.consumption,
          {
            id: `cons-${Date.now()}`,
            facilityId: payload.facilityId,
            medicineId: payload.medicineId,
            date: todayStr,
            quantityConsumed: payload.quantity,
          },
        ],
        auditLogs: [
          appendAudit(
            'Consumption Logged',
            `${med?.name ?? payload.medicineId} · -${payload.quantity} ${med?.unit ?? 'units'}`,
            `Dispensed via FEFO at ${fac?.shortName ?? payload.facilityId}. Forecasts recalculated.`
          ),
          ...prev.auditLogs,
        ],
      };
    });
    showToast(`Recorded dispensing of ${payload.quantity} ${med?.unit ?? 'units'} (FEFO deducted).`);
  };

  const handleUpdateThreshold = (payload: {
    facilityId: string;
    medicineId: string;
    minimumStockLevel: number;
  }) => {
    const med = state.medicines.find((m) => m.id === payload.medicineId);
    const fac = state.facilities.find((f) => f.id === payload.facilityId);
    setState((prev) => ({
      ...prev,
      batches: prev.batches.map((b) =>
        b.facilityId === payload.facilityId && b.medicineId === payload.medicineId
          ? { ...b, minimumStockLevel: payload.minimumStockLevel }
          : b
      ),
      auditLogs: [
        appendAudit(
          'Threshold Updated',
          `${med?.name ?? payload.medicineId} · Min ${payload.minimumStockLevel}`,
          `Updated safety threshold at ${fac?.shortName ?? payload.facilityId} to ${payload.minimumStockLevel} ${med?.unit ?? 'units'}.`
        ),
        ...prev.auditLogs,
      ],
    }));
    showToast(`Updated safety stock threshold to ${payload.minimumStockLevel} ${med?.unit ?? 'units'}.`);
  };

  const handleCreatePurchaseOrder = (rec: ProcurementRecommendation) => {
    const existingActive = state.purchaseOrders.find(
      (po) =>
        po.facilityId === rec.facilityId &&
        po.medicineId === rec.medicineId &&
        (po.status === 'Pending Approval' || po.status === 'Ordered')
    );
    if (existingActive) {
      showToast(
        `An active purchase order (${existingActive.id}) already exists for ${rec.medicineName} at ${rec.facilityShortName}.`
      );
      return;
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
      createdBy: user?.name ?? 'Administrator',
      notes: rec.rationale,
    };

    setState((prev) => ({
      ...prev,
      purchaseOrders: [newPO, ...prev.purchaseOrders],
      auditLogs: [
        appendAudit(
          'Purchase Order Created',
          `${poId} · ${rec.medicineName}`,
          `Created purchase request for ${rec.recommendedQuantity} ${rec.unit} ($${rec.estimatedCost.toFixed(2)}) for ${rec.facilityShortName}.`
        ),
        ...prev.auditLogs,
      ],
    }));
    showToast(`Purchase request ${poId} generated for ${rec.medicineName}.`);
  };

  const handleCreateCustomPurchaseOrder = (payload: {
    facilityId: string;
    medicineId: string;
    quantity: number;
    notes: string;
  }) => {
    const fac = state.facilities.find((f) => f.id === payload.facilityId);
    const med = state.medicines.find((m) => m.id === payload.medicineId);
    if (!fac || !med || payload.quantity <= 0) return;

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
      createdBy: user?.name ?? 'Administrator',
      notes: payload.notes || 'Manual procurement order submitted by clinical supply team.',
    };

    setState((prev) => ({
      ...prev,
      purchaseOrders: [newPO, ...prev.purchaseOrders],
      auditLogs: [
        appendAudit(
          'Purchase Order Created',
          `${poId} · ${med.name}`,
          `Created custom purchase request for ${payload.quantity} ${med.unit} ($${newPO.totalCost.toFixed(2)}) at ${fac.shortName}.`
        ),
        ...prev.auditLogs,
      ],
    }));
    showToast(`Custom purchase order ${poId} submitted for approval.`);
  };

  const handleApprovePurchaseOrder = (poId: string) => {
    if (!permissions.canApprovePurchaseOrders) {
      showToast('Permission denied: your role cannot approve purchase orders.');
      return;
    }

    setState((prev) => {
      const target = prev.purchaseOrders.find((po) => po.id === poId);
      if (!target || target.status !== 'Pending Approval') return prev;
      return {
        ...prev,
        purchaseOrders: prev.purchaseOrders.map((po) =>
          po.id === poId
            ? { ...po, status: 'Ordered', approvedBy: user?.name ?? 'Administrator' }
            : po
        ),
        auditLogs: [
          appendAudit(
            'Purchase Order Created',
            `${poId} Approved & Dispatched`,
            `Approved supplier purchase order ${poId} for fulfillment.`
          ),
          ...prev.auditLogs,
        ],
      };
    });
    showToast(`Purchase order ${poId} approved and marked Ordered.`);
  };

  const handleCancelPurchaseOrder = (poId: string) => {
    if (!permissions.canApprovePurchaseOrders) {
      showToast('Permission denied: your role cannot cancel purchase orders.');
      return;
    }

    setState((prev) => {
      const target = prev.purchaseOrders.find((po) => po.id === poId);
      if (!target || target.status !== 'Pending Approval') return prev;
      return {
        ...prev,
        purchaseOrders: prev.purchaseOrders.map((po) =>
          po.id === poId ? { ...po, status: 'Cancelled' } : po
        ),
        auditLogs: [
          appendAudit(
            'Purchase Order Cancelled',
            `${poId} Cancelled`,
            `Cancelled purchase order ${poId} prior to delivery.`
          ),
          ...prev.auditLogs,
        ],
      };
    });
    showToast(`Purchase order ${poId} cancelled.`);
  };

  const handleReceivePurchaseOrder = (poId: string) => {
    const po = state.purchaseOrders.find((p) => p.id === poId);
    if (!po || po.status !== 'Ordered') return;
    const today = new Date();
    const newBatchNumber = `PO-${po.id.slice(-3)}-${today.toISOString().slice(5, 10).replace('-', '')}`;

    setState((prev) => {
      const currentPo = prev.purchaseOrders.find((item) => item.id === poId);
      if (!currentPo || currentPo.status !== 'Ordered') return prev;
      const existingMin =
        prev.batches.find(
          (b) => b.facilityId === currentPo.facilityId && b.medicineId === currentPo.medicineId
        )?.minimumStockLevel ?? 20;

      return {
        ...prev,
        purchaseOrders: prev.purchaseOrders.map((item) =>
          item.id === poId ? { ...item, status: 'Received' } : item
        ),
        batches: [
          ...prev.batches,
          {
            id: `b-po-${Date.now()}`,
            batchNumber: newBatchNumber,
            facilityId: currentPo.facilityId,
            medicineId: currentPo.medicineId,
            manufacturingDate: addDaysISO(today, -20),
            expiryDate: addDaysISO(today, 300),
            availableQuantity: currentPo.quantity,
            reservedQuantity: 0,
            minimumStockLevel: existingMin,
          },
        ],
        auditLogs: [
          appendAudit(
            'Purchase Order Received',
            `${currentPo.id} · +${currentPo.quantity} ${currentPo.unit} ${currentPo.medicineName}`,
            `Shipment received at ${currentPo.facilityName}. Credited fresh batch ${newBatchNumber}.`
          ),
          ...prev.auditLogs,
        ],
      };
    });
    showToast(`Received ${po.quantity} ${po.unit} from ${po.id}. Live inventory updated.`);
  };

  const handleAddFacility = (payload: {
    name: string;
    city: string;
    region: string;
    beds: number;
    type: string;
    contactName: string;
  }) => {
    if (!permissions.canManageFacilities) {
      showToast('Permission denied: only System or Supply Chain Administrators can connect facilities.');
      return;
    }

    const nextLetter = String.fromCharCode(65 + state.facilities.length);
    const id = `fac-${nextLetter.toLowerCase()}-${Date.now().toString().slice(-3)}`;
    const code = `FAC-${nextLetter}`;
    const transitMap: Record<string, number> = { [id]: 0 };
    for (const f of state.facilities) {
      transitMap[f.id] = 2.4;
    }

    setState((prev) => ({
      ...prev,
      facilities: [
        ...prev.facilities.map((f) => ({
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
        appendAudit(
          'Facility Added',
          `${code} · ${payload.name}`,
          `Connected new healthcare facility (${payload.beds} beds, ${payload.city}) to DAWAI network.`
        ),
        ...prev.auditLogs,
      ],
    }));
    showToast(`Connected ${payload.name} (${code}) to the DAWAI supply network.`);
  };

  const handleResetSimulation = () => {
    if (!permissions.canResetSimulation) {
      showToast('Permission denied: only System or Supply Chain Administrators can clear network data.');
      return;
    }

    const fresh = createEmptyDawaiState();
    setState(fresh);
    setSelectedFacilityFilter('all');
    apiFetch('/api/state/reset', {
      method: 'POST',
      body: JSON.stringify({ state: fresh }),
    }).catch(() => {});
    showToast('All network data cleared to a clean empty baseline.');
  };

  const handleSignOut = async () => {
    setMobileMenuOpen(false);
    try {
      await logoutFromFirebase();
      setUser(null);
      showToast('Signed out of DAWAI.');
    } catch {
      setUser(null);
    }
  };

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#131D15] text-white flex flex-col items-center justify-center gap-3">
        <Loader2 className="w-7 h-7 animate-spin text-[#4F7942]" />
        <div className="font-display text-sm font-semibold tracking-wider">
          Verifying DAWAI Session...
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <ErrorBoundary fallbackTitle="Authentication View Error">
        <Suspense
          fallback={
            <div className="min-h-screen bg-[#131D15] text-white flex flex-col items-center justify-center gap-3">
              <Loader2 className="w-7 h-7 animate-spin text-[#4F7942]" />
              <div className="font-display text-sm font-semibold tracking-wider">
                Loading DAWAI Pharmacy Experience...
              </div>
            </div>
          }
        >
          <AuthExperience
            onAuthenticated={(loggedInUser) => {
              setUser(loggedInUser);
              setActiveModule('dashboard');
              showToast(`Signed in as ${loggedInUser.name} (${loggedInUser.role}).`);
            }}
          />
        </Suspense>
      </ErrorBoundary>
    );
  }

  const activeMeta = MODULE_TITLES[activeModule];

  const renderRoleBadge = () => (
    <div className="px-2.5 py-1.5 rounded-md bg-white border border-[#D4DFD4] text-[10px] text-[#718096]">
      <div className="font-semibold text-[#171717]">Verified Role Assignment</div>
      <div className="text-[#4F7942] font-medium truncate">{user.role}</div>
    </div>
  );

  return (
    <ErrorBoundary fallbackTitle="DAWAI Workspace Error">
      <div className="dawai-dashboard min-h-screen bg-[#F5F8F5] text-[#171717] flex">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:px-4 focus:py-2 focus:rounded-lg focus:bg-[#4F7942] focus:text-white focus:text-xs focus:font-semibold focus:shadow-lg"
        >
          Skip to main content
        </a>
        {/* Desktop Sidebar Navigation (256px) */}
        <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white border-r border-[#DDE6DD] z-30">
          <div className="h-16 px-5 flex items-center justify-between border-b border-[#E5ECE5]">
            <DawaiLogo />
          </div>

          <nav className="flex-1 px-3 py-4 space-y-0.5 overflow-y-auto" aria-label="Main navigation">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeModule === item.id;
              const count =
                item.id === 'redistribution'
                  ? intel.kpis.pendingRedistributions
                  : item.id === 'alerts'
                  ? unreadAlertsCount
                  : item.id === 'predictions'
                  ? intel.kpis.criticalStockouts
                  : 0;

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveModule(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 text-xs rounded-lg transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#4F7942] text-white shadow-xs font-semibold'
                      : 'text-[#374151] hover:bg-[#F1F6F1] hover:text-[#171717] font-medium'
                  }`}
                >
                  <span className="flex items-center gap-2.5 truncate">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isActive ? 'text-white' : 'text-[#718096]'
                      }`}
                    />
                    <span className={`truncate font-nav ${isActive ? 'font-semibold' : 'font-medium'}`}>
                      {item.label}
                    </span>
                  </span>
                  {count > 0 && (
                    <span
                      className={`text-[11px] tabular-nums font-semibold ${
                        isActive ? 'text-[#E2F2DF]' : 'text-[#007FFF]'
                      }`}
                    >
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Active User & Quick Persona Switcher */}
          <div className="p-4 border-t border-[#E5ECE5] bg-[#FAFDF9] space-y-3">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[#171717] truncate">{user.name}</div>
              <div className="text-[11px] text-[#4F7942] font-medium truncate">{user.role}</div>
              <div className="text-[10px] text-[#718096] truncate">{user.facilityLabel}</div>
            </div>

            {renderRoleBadge()}

            <button
              type="button"
              onClick={handleSignOut}
              className="w-full h-8 px-3 text-xs font-medium text-[#4B5563] hover:text-[#171717] bg-white border border-[#D4DFD4] hover:border-[#94A3B8] rounded-md inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Sign Out</span>
            </button>
          </div>
        </aside>

        {/* Mobile Navigation Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div
              className="fixed inset-0 bg-black/40"
              onClick={() => setMobileMenuOpen(false)}
            />
            <aside className="relative w-72 max-w-[85vw] bg-white h-full flex flex-col border-r border-[#DDE6DD] z-10">
              <div className="h-16 px-4 flex items-center justify-between border-b border-[#E5ECE5]">
                <DawaiLogo />
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close navigation menu"
                  className="p-2 text-[#718096]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeModule === item.id;
                  const count =
                    item.id === 'redistribution'
                      ? intel.kpis.pendingRedistributions
                      : item.id === 'alerts'
                      ? unreadAlertsCount
                      : item.id === 'predictions'
                      ? intel.kpis.criticalStockouts
                      : 0;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveModule(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 text-sm rounded-lg ${
                        isActive
                          ? 'bg-[#4F7942] text-white font-semibold'
                          : 'text-[#374151] hover:bg-[#F1F6F1] font-medium'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon className="w-4 h-4 shrink-0" />
                        <span className={`font-nav ${isActive ? 'font-semibold' : 'font-medium'}`}>
                          {item.label}
                        </span>
                      </span>
                      {count > 0 && (
                        <span className="font-mono text-xs tabular-nums font-semibold">
                          {count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </nav>
              <div className="p-4 border-t border-[#E5ECE5] space-y-3 bg-[#FAFDF9]">
                <div>
                  <div className="text-xs font-semibold text-[#171717]">{user.name}</div>
                  <div className="text-[11px] text-[#4F7942]">{user.role}</div>
                </div>
                {renderRoleBadge()}
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="w-full h-9 text-xs font-medium bg-white border border-[#D4DFD4] rounded-lg inline-flex items-center justify-center gap-1.5"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            </aside>
          </div>
        )}

        {/* Main Content Workspace */}
        <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
          {/* Clean Contextual Top Bar */}
          <header className="sticky top-0 z-20 h-16 bg-white border-b border-[#DDE6DD] px-4 sm:px-6 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open navigation menu"
                className="lg:hidden p-2 -ml-1 text-[#374151] hover:bg-[#F5F8F5] rounded-lg"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs text-[#718096] truncate">
                  <span className="hidden sm:inline font-semibold text-[#4F7942]">DAWAI</span>
                  <span className="hidden sm:inline" aria-hidden="true">/</span>
                  <h1 className="font-editorial text-lg sm:text-[21px] text-[#171717] truncate">
                    {activeMeta.title}
                  </h1>
                </div>
                <p className="hidden md:block text-[11px] text-[#718096] truncate">
                  {activeMeta.subtitle}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
              <select
                aria-label="Filter workspace by healthcare facility"
                value={selectedFacilityFilter}
                onChange={(e) => setSelectedFacilityFilter(e.target.value)}
                className="h-9 px-2 sm:px-2.5 text-xs bg-[#FAFDF9] border border-[#D4DFD4] rounded-lg text-[#171717] max-w-[108px] sm:max-w-[230px]"
              >
                <option value="all">All Connected Facilities ({state.facilities.length})</option>
                {state.facilities.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.shortName}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => setActiveModule('alerts')}
                aria-label={`Open alerts (${unreadAlertsCount} unread)`}
                className="relative h-9 w-9 bg-[#FAFDF9] hover:bg-[#EDF4EB] border border-[#D4DFD4] rounded-lg inline-flex items-center justify-center text-[#374151] cursor-pointer transition-colors"
              >
                <Bell className="w-4 h-4" />
                {unreadAlertsCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#DC2626] text-white font-mono text-[10px] font-semibold flex items-center justify-center">
                    {unreadAlertsCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setActiveModule('assistant')}
                className="h-9 px-3.5 bg-[#007FFF] hover:bg-[#0066CC] text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <MessageSquareText className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Ask AI Assistant</span>
                <span className="sm:hidden">AI</span>
              </button>
            </div>
          </header>

          {/* Subtle Non-Blocking Toast Banner */}
          {toast && (
            <div
              role="status"
              aria-live="polite"
              className="fixed bottom-5 right-5 z-50 max-w-md bg-[#171717] text-white text-xs px-4 py-3 rounded-lg shadow-lg flex items-center gap-2.5"
            >
              <CheckCircle2 className="w-4 h-4 text-[#86EFAC] shrink-0" aria-hidden="true" />
              <span className="leading-snug">{toast}</span>
            </div>
          )}

          {/* Active Module Viewport */}
          <main id="main-content" tabIndex={-1} className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto focus:outline-none">
            <ErrorBoundary fallbackTitle={`Error rendering ${activeMeta.title}`}>
              {activeModule === 'dashboard' && (
                <DashboardView
                  state={state}
                  intel={intel}
                  selectedFacilityFilter={selectedFacilityFilter}
                  onNavigate={setActiveModule}
                  onReviewTransfer={(p) => setReviewingTransfer(p)}
                />
              )}

              {activeModule === 'inventory' && (
                <InventoryView
                  state={state}
                  intel={intel}
                  selectedFacilityFilter={selectedFacilityFilter}
                  onNavigate={setActiveModule}
                  onAddMedicine={handleAddMedicine}
                  onAddBatch={handleAddBatch}
                  onAdjustBatchStock={handleAdjustBatchStock}
                  onLogConsumption={handleLogConsumption}
                  onUpdateThreshold={handleUpdateThreshold}
                />
              )}

              {activeModule === 'predictions' && (
                <PredictionsView
                  intel={intel}
                  selectedFacilityFilter={selectedFacilityFilter}
                  onNavigate={setActiveModule}
                />
              )}

              {activeModule === 'expiry' && (
                <ExpiryView
                  intel={intel}
                  selectedFacilityFilter={selectedFacilityFilter}
                  onProposeFefoTransfer={handleProposeFefoTransfer}
                />
              )}

              {activeModule === 'redistribution' && (
                <RedistributionView
                  state={state}
                  intel={intel}
                  onReviewTransfer={(p) => setReviewingTransfer(p)}
                  onCreateManualTransfer={handleCreateManualTransfer}
                />
              )}

              {activeModule === 'procurement' && (
                <ProcurementView
                  state={state}
                  intel={intel}
                  selectedFacilityFilter={selectedFacilityFilter}
                  currentUser={user}
                  onCreatePurchaseOrder={handleCreatePurchaseOrder}
                  onCreateCustomPurchaseOrder={handleCreateCustomPurchaseOrder}
                  onApprovePurchaseOrder={handleApprovePurchaseOrder}
                  onCancelPurchaseOrder={handleCancelPurchaseOrder}
                  onReceivePurchaseOrder={handleReceivePurchaseOrder}
                />
              )}

              {activeModule === 'assistant' && (
                <AiAssistantView
                  state={state}
                  intel={intel}
                  selectedFacilityFilter={selectedFacilityFilter}
                  currentUser={user}
                />
              )}

              {activeModule === 'alerts' && (
                <AlertsView
                  state={state}
                  intel={intel}
                  selectedFacilityFilter={selectedFacilityFilter}
                  readAlertIds={state.readAlertIds}
                  onMarkRead={(id) =>
                    setState((prev) => ({
                      ...prev,
                      readAlertIds: Array.from(new Set([...prev.readAlertIds, id])),
                    }))
                  }
                  onMarkAllRead={(ids) =>
                    setState((prev) => ({
                      ...prev,
                      readAlertIds: Array.from(new Set([...prev.readAlertIds, ...ids])),
                    }))
                  }
                  onNavigate={setActiveModule}
                />
              )}

              {activeModule === 'reports' && <ReportsView state={state} intel={intel} />}

              {activeModule === 'admin' && (
                <AdminView
                  state={state}
                  currentUser={user}
                  onAddFacility={handleAddFacility}
                  onResetSimulation={handleResetSimulation}
                />
              )}
            </ErrorBoundary>
          </main>
        </div>

        {/* Global Manual Transfer Approval Modal */}
        {reviewingTransfer && (
          <TransferApprovalModal
            proposal={reviewingTransfer}
            currentUser={user}
            onClose={() => setReviewingTransfer(null)}
            onApprove={handleApproveTransfer}
            onReject={handleRejectTransfer}
          />
        )}
      </div>
    </ErrorBoundary>
  );
}
