import React, { useEffect, useMemo, useState } from 'react';
import { MotionConfig } from 'motion/react';
import {
  Building2,
  Package,
  AlertTriangle,
  Clock,
  ArrowLeftRight,
  ShoppingCart,
  Sparkles,
  ShieldCheck,
  TrendingDown,
  Activity,
  BarChart3,
  Layers,
  X,
} from 'lucide-react';
import { DawaiAppState, ModuleId, TransferProposal } from '../types/dawai';
import { NetworkIntelligence } from '../engine/supplyIntelligence';
import { DrawerTone, MedicalCabinetDrawer } from './MedicalCabinetDrawer';
import {
  AiProcurementPanel,
  AiRedistributionPanel,
  BatchExpiryChartPanel,
  CriticalStockoutsPanel,
  ExpiringBatchesPanel,
  FacilityHealthChartPanel,
  InventoryHealthPanel,
  StockoutRiskChartPanel,
  SurplusTransfersPanel,
} from './DashboardDrawerPanels';

interface DashboardViewProps {
  state: DawaiAppState;
  intel: NetworkIntelligence;
  selectedFacilityFilter: string;
  onNavigate: (module: ModuleId) => void;
  onReviewTransfer: (proposal: TransferProposal) => void;
}

type DrawerId =
  | 'inventory-health'
  | 'critical-stockouts'
  | 'expiring-batches'
  | 'surplus-transfers'
  | 'ai-redistribution'
  | 'ai-procurement'
  | 'chart-stockout-risk'
  | 'chart-facility-health'
  | 'chart-batch-expiry';

const DRAWER_LABELS: Record<DrawerId, string> = {
  'inventory-health': 'Network Inventory Health',
  'critical-stockouts': 'Critical Stockouts & Low Stock',
  'expiring-batches': 'Expiring Batches',
  'surplus-transfers': 'Surplus & Pending Transfers',
  'ai-redistribution': 'AI Redistribution Proposals',
  'ai-procurement': 'AI Procurement Recommendations',
  'chart-stockout-risk': 'Stockout Risk Visualisation',
  'chart-facility-health': 'Inventory Health by Facility',
  'chart-batch-expiry': 'Batch Expiry Monitoring',
};

export const DashboardView: React.FC<DashboardViewProps> = ({
  state,
  intel,
  selectedFacilityFilter,
  onNavigate,
  onReviewTransfer,
}) => {
  const [openDrawerId, setOpenDrawerId] = useState<DrawerId | null>(null);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const toggleDrawer = (id: DrawerId) => {
    setOpenDrawerId((prev) => (prev === id ? null : id));
  };

  const filteredPredictions = useMemo(() => {
    if (selectedFacilityFilter === 'all') return intel.predictions;
    return intel.predictions.filter((p) => p.facilityId === selectedFacilityFilter);
  }, [intel.predictions, selectedFacilityFilter]);

  const filteredExpiry = useMemo(() => {
    if (selectedFacilityFilter === 'all') return intel.expiryRisks;
    return intel.expiryRisks.filter((e) => e.facilityId === selectedFacilityFilter);
  }, [intel.expiryRisks, selectedFacilityFilter]);

  const filteredProcurement = useMemo(() => {
    if (selectedFacilityFilter === 'all') return intel.procurementRecommendations;
    return intel.procurementRecommendations.filter((r) => r.facilityId === selectedFacilityFilter);
  }, [intel.procurementRecommendations, selectedFacilityFilter]);

  const filteredTransfers = useMemo(() => {
    if (selectedFacilityFilter === 'all') return intel.recommendedTransfers;
    return intel.recommendedTransfers.filter(
      (t) => t.fromFacilityId === selectedFacilityFilter || t.toFacilityId === selectedFacilityFilter
    );
  }, [intel.recommendedTransfers, selectedFacilityFilter]);

  const filteredStateTransfers = useMemo(() => {
    if (selectedFacilityFilter === 'all') return state.transfers;
    return state.transfers.filter(
      (t) => t.fromFacilityId === selectedFacilityFilter || t.toFacilityId === selectedFacilityFilter
    );
  }, [state.transfers, selectedFacilityFilter]);

  const filteredPurchaseOrders = useMemo(() => {
    if (selectedFacilityFilter === 'all') return state.purchaseOrders;
    return state.purchaseOrders.filter((po) => po.facilityId === selectedFacilityFilter);
  }, [state.purchaseOrders, selectedFacilityFilter]);

  const scopedFacilities = useMemo(() => {
    if (selectedFacilityFilter === 'all') return state.facilities;
    return state.facilities.filter((f) => f.id === selectedFacilityFilter);
  }, [state.facilities, selectedFacilityFilter]);

  // Scope-aware KPI metrics
  const scopedMetrics = useMemo(() => {
    const totalUnits = filteredPredictions.reduce((s, p) => s + p.currentStock, 0);
    const criticalCount = filteredPredictions.filter((p) => p.riskLevel === 'Critical').length;
    const lowStockCount = filteredPredictions.filter(
      (p) => p.currentStock < p.minimumStockLevel || p.riskLevel === 'High'
    ).length;
    const healthyCount = filteredPredictions.filter(
      (p) => p.riskLevel === 'Low' || p.riskLevel === 'Medium'
    ).length;
    const healthPercent =
      filteredPredictions.length > 0
        ? Math.round((healthyCount / filteredPredictions.length) * 100)
        : 0;
    const expiring45 = filteredExpiry.filter((e) => e.remainingShelfLifeDays <= 45);
    const critical30 = filteredExpiry.filter((e) => e.remainingShelfLifeDays <= 30);
    const wastageUnits = filteredExpiry.reduce((s, e) => s + e.projectedWastageUnits, 0);
    const wastageValue = filteredExpiry.reduce((s, e) => s + e.projectedWastageCost, 0);
    const surplusUnits = filteredPredictions.reduce((s, p) => {
      const buf = Math.max(p.minimumStockLevel, Math.ceil(p.avgDailyConsumption * 10));
      return s + Math.max(0, p.currentStock - buf);
    }, 0);
    const totalProcurementCost = filteredProcurement.reduce((s, r) => s + r.estimatedCost, 0);
    const insufficientDataCount = filteredPredictions.filter(
      (p) => p.dataSufficiency === 'insufficient'
    ).length;

    return {
      facilitiesCount:
        selectedFacilityFilter === 'all'
          ? intel.kpis.totalFacilities
          : state.facilities.some((f) => f.id === selectedFacilityFilter)
          ? 1
          : 0,
      medicinesCount: intel.kpis.totalMedicines,
      totalUnits,
      criticalCount,
      lowStockCount,
      healthPercent,
      expiringCount: expiring45.length,
      criticalExpiringCount: critical30.length,
      wastageUnits,
      wastageValue,
      surplusUnits,
      pendingTransfersCount: filteredTransfers.length,
      procurementCount: filteredProcurement.length,
      totalProcurementCost,
      insufficientDataCount,
    };
  }, [
    filteredPredictions,
    filteredExpiry,
    filteredTransfers.length,
    filteredProcurement,
    selectedFacilityFilter,
    state.facilities,
    intel.kpis.totalFacilities,
    intel.kpis.totalMedicines,
  ]);

  // Facility breakdown rows for Network Inventory Health drawer
  const facilityHealthRows = useMemo(() => {
    return scopedFacilities.map((fac) => {
      const preds = intel.predictions.filter((p) => p.facilityId === fac.id);
      const totalStock = preds.reduce((s, p) => s + p.currentStock, 0);
      const totalSafety = preds.reduce((s, p) => s + p.minimumStockLevel, 0);
      const healthy = preds.filter((p) => p.riskLevel === 'Low' || p.riskLevel === 'Medium').length;
      const healthPct = preds.length > 0 ? Math.round((healthy / preds.length) * 100) : 0;
      return {
        facility: fac,
        trackedItems: preds.length,
        totalStock,
        totalSafety,
        healthPct,
      };
    });
  }, [scopedFacilities, intel.predictions]);

  // Surplus items for Surplus & Pending Transfers drawer
  const surplusItems = useMemo(() => {
    return filteredPredictions
      .map((p) => {
        const buf = Math.max(p.minimumStockLevel, Math.ceil(p.avgDailyConsumption * 10));
        const surplus = Math.max(0, p.currentStock - buf);
        return { prediction: p, surplus };
      })
      .filter((item) => item.surplus > 0)
      .sort((a, b) => b.surplus - a.surplus)
      .slice(0, 6);
  }, [filteredPredictions]);

  // Chart 1: Shortage Risk Distribution
  const riskCounts = useMemo(() => {
    const counts = { Critical: 0, High: 0, Medium: 0, Low: 0 };
    for (const p of filteredPredictions) counts[p.riskLevel]++;
    return counts;
  }, [filteredPredictions]);

  const riskChartData = useMemo(
    () => [
      { name: 'Critical', count: riskCounts.Critical, color: '#DC2626' },
      { name: 'High (Low Stock)', count: riskCounts.High, color: '#D97706' },
      { name: 'Medium', count: riskCounts.Medium, color: '#007FFF' },
      { name: 'Low (Healthy)', count: riskCounts.Low, color: '#4F7942' },
    ],
    [riskCounts]
  );

  // Chart 2: Facility-Wise Stock vs Safety Threshold
  const facilityChartData = useMemo(() => {
    return scopedFacilities.map((fac) => {
      const facPreds = intel.predictions.filter((p) => p.facilityId === fac.id);
      const totalStock = facPreds.reduce((s, p) => s + p.currentStock, 0);
      const totalSafety = facPreds.reduce((s, p) => s + p.minimumStockLevel, 0);
      return {
        code: fac.code,
        name: fac.shortName,
        stock: totalStock,
        safety: totalSafety,
      };
    });
  }, [scopedFacilities, intel.predictions]);

  const totalFacStock = useMemo(
    () => facilityChartData.reduce((s, f) => s + f.stock, 0),
    [facilityChartData]
  );
  const totalFacSafety = useMemo(
    () => facilityChartData.reduce((s, f) => s + f.safety, 0),
    [facilityChartData]
  );

  // Chart 3: Expiry Timeline Buckets
  const expiryBuckets = useMemo(() => {
    const b = [
      { bucket: '≤ 30 Days', batches: 0, units: 0, color: '#DC2626' },
      { bucket: '31–60 Days', batches: 0, units: 0, color: '#D97706' },
      { bucket: '61–180 Days', batches: 0, units: 0, color: '#007FFF' },
      { bucket: '> 180 Days', batches: 0, units: 0, color: '#4F7942' },
    ];
    for (const e of filteredExpiry) {
      const idx =
        e.remainingShelfLifeDays <= 30
          ? 0
          : e.remainingShelfLifeDays <= 60
          ? 1
          : e.remainingShelfLifeDays <= 180
          ? 2
          : 3;
      b[idx].batches += 1;
      b[idx].units += e.availableQuantity;
    }
    return b;
  }, [filteredExpiry]);

  const topRecommendations = filteredTransfers.slice(0, 6);
  const criticalPredictions = filteredPredictions
    .filter((p) => p.riskLevel === 'Critical' || p.riskLevel === 'High')
    .slice(0, 8);
  const topProcurement = filteredProcurement.slice(0, 6);

  const approvedTransfersCount = filteredStateTransfers.filter((t) => t.status === 'Approved').length;
  const rejectedTransfersCount = filteredStateTransfers.filter((t) => t.status === 'Rejected').length;
  const openPOsCount = filteredPurchaseOrders.filter(
    (po) => po.status === 'Pending Approval' || po.status === 'Ordered'
  ).length;
  const fefoPreventCount = filteredTransfers.filter((t) => t.avoidsExpiryWastage).length;
  const elevatedRiskCount = riskCounts.Critical + riskCounts.High;

  const isNetworkEmpty =
    state.facilities.length === 0 || state.medicines.length === 0 || state.batches.length === 0;

  // Dynamic drawer tones based on real clinical status
  const healthTone: DrawerTone = isNetworkEmpty
    ? 'neutral'
    : scopedMetrics.healthPercent >= 75
    ? 'fern'
    : scopedMetrics.healthPercent >= 50
    ? 'amber'
    : 'crimson';

  const stockoutTone: DrawerTone =
    scopedMetrics.criticalCount > 0
      ? 'crimson'
      : scopedMetrics.lowStockCount > 0
      ? 'amber'
      : isNetworkEmpty
      ? 'neutral'
      : 'fern';

  const expiryTone: DrawerTone =
    scopedMetrics.criticalExpiringCount > 0
      ? 'crimson'
      : scopedMetrics.expiringCount > 0
      ? 'amber'
      : isNetworkEmpty
      ? 'neutral'
      : 'fern';

  const transferTone: DrawerTone =
    scopedMetrics.pendingTransfersCount > 0
      ? 'azure'
      : scopedMetrics.surplusUnits > 0
      ? 'fern'
      : 'neutral';

  const activeScopeName =
    selectedFacilityFilter === 'all'
      ? 'All Connected Facilities'
      : state.facilities.find((f) => f.id === selectedFacilityFilter)?.shortName ?? 'Selected Facility';

  return (
    <MotionConfig reducedMotion={prefersReducedMotion ? 'always' : 'user'}>
      <div className="space-y-6">
        {isNetworkEmpty && (
          <section className="bg-white border border-[#DDE6DD] rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-2xs">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#4F7942]">
                <Building2 className="w-4 h-4" aria-hidden="true" />
                <span>Ready for Real Healthcare Supply Data</span>
              </div>
              <h2 className="font-editorial text-lg sm:text-xl text-[#171717]">
                {state.facilities.length === 0
                  ? 'Set up your healthcare network to begin forecasting'
                  : state.medicines.length === 0
                  ? 'Add your medicine catalogue to track inventory'
                  : 'Receive your first stock batch to activate live analytics'}
              </h2>
              <p className="text-xs text-[#718096] max-w-2xl">
                DAWAI starts with a clean database. Add your hospitals or clinics, define medicines, and record real stock batches and daily dispensing logs to unlock AI stockout predictions and FEFO redistribution.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {state.facilities.length === 0 && (
                <button
                  type="button"
                  onClick={() => onNavigate('admin')}
                  className="h-9 px-4 bg-[#4F7942] hover:bg-[#3B5D31] text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Building2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Add your first hospital</span>
                </button>
              )}
              {state.medicines.length === 0 && (
                <button
                  type="button"
                  onClick={() => onNavigate('inventory')}
                  className="h-9 px-4 bg-[#007FFF] hover:bg-[#0066CC] text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Package className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Add your first medicine</span>
                </button>
              )}
              {state.facilities.length > 0 && state.medicines.length > 0 && state.batches.length === 0 && (
                <button
                  type="button"
                  onClick={() => onNavigate('inventory')}
                  className="h-9 px-4 bg-[#4F7942] hover:bg-[#3B5D31] text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Package className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Receive first stock batch</span>
                </button>
              )}
            </div>
          </section>
        )}

        {/* Medical Storage Cabinet Chassis */}
        <section
          aria-label="DAWAI Medical Supply Storage Cabinet"
          className="rounded-2xl bg-gradient-to-b from-[#EAEFEA] to-[#E2EAE2] border border-[#C8D6C8] p-3.5 sm:p-5 shadow-[inset_0_2px_6px_rgba(255,255,255,0.7),0_16px_38px_-16px_rgba(23,23,23,0.16)] space-y-5"
        >
          {/* Cabinet Crown / Control Console */}
          <div className="bg-white/95 border border-[#D2DFD2] rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-lg bg-[#EDF4EB] border border-[#CFE1CB] flex items-center justify-center shrink-0">
                <Layers className="w-4 h-4 text-[#4F7942]" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-editorial text-base sm:text-lg text-[#171717]">
                    Intelligent Medical Supply Cabinet
                  </h2>
                  <span className="text-[11px] font-semibold text-[#4F7942] bg-[#EDF4EB] border border-[#CFE1CB] px-2 py-0.5 rounded-full">
                    {activeScopeName}
                  </span>
                </div>
                <p className="text-xs text-[#718096]">
                  Pull any labeled cabinet drawer to inspect live supply data, FEFO batches, AI proposals, and charts without leaving the dashboard.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {openDrawerId ? (
                <button
                  type="button"
                  onClick={() => setOpenDrawerId(null)}
                  className="h-8 px-3 rounded-lg text-xs font-semibold text-[#171717] bg-[#F5F8F5] hover:bg-[#E7F0E7] border border-[#C9D7C9] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <X className="w-3.5 h-3.5 text-[#4F7942]" aria-hidden="true" />
                  <span>Close {DRAWER_LABELS[openDrawerId]}</span>
                </button>
              ) : (
                <span className="text-[11px] font-medium text-[#718096] bg-[#F5F8F5] border border-[#DDE6DD] px-2.5 py-1 rounded-lg tabular-nums">
                  9 Storage Drawers · Select to open
                </span>
              )}
            </div>
          </div>

          {/* BAY 01: Core Supply & Risk Registers */}
          <div className="space-y-2.5">
            <div className="px-1 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[#4B5563]">
              <span>Bay 01 · Network Status & Risk Registers</span>
              <span className="font-mono text-[10px] text-[#718096]">SLOTS 01–04</span>
            </div>

            <div className="space-y-2.5">
              {/* Drawer 1: Network Inventory Health */}
              <MedicalCabinetDrawer
                id="inventory-health"
                slotCode="SLOT 01"
                title="Network Inventory Health"
                description="Connected healthcare facilities, tracked medicines, total available units, and overall reserve health"
                icon={ShieldCheck}
                tone={healthTone}
                kpiValue={`${scopedMetrics.healthPercent}%`}
                kpiLabel="health score"
                summaryText={`${scopedMetrics.facilitiesCount} ${
                  scopedMetrics.facilitiesCount === 1 ? 'facility' : 'facilities'
                } · ${scopedMetrics.medicinesCount} medicines · ${scopedMetrics.totalUnits.toLocaleString()} units`}
                isOpen={openDrawerId === 'inventory-health'}
                onToggle={() => toggleDrawer('inventory-health')}
              >
                <InventoryHealthPanel
                  facilitiesCount={scopedMetrics.facilitiesCount}
                  medicinesCount={scopedMetrics.medicinesCount}
                  totalUnits={scopedMetrics.totalUnits}
                  healthPercent={scopedMetrics.healthPercent}
                  facilityHealthRows={facilityHealthRows}
                  impact={intel.impact}
                  onNavigate={onNavigate}
                />
              </MedicalCabinetDrawer>

              {/* Drawer 2: Critical Stockouts & Low Stock */}
              <MedicalCabinetDrawer
                id="critical-stockouts"
                slotCode="SLOT 02"
                title="Critical Stockouts & Low Stock"
                description="Imminent shortage watchlist, low-stock alerts, and AI-predicted days remaining before depletion"
                icon={AlertTriangle}
                tone={stockoutTone}
                kpiValue={String(scopedMetrics.criticalCount)}
                kpiLabel="critical"
                summaryText={`${scopedMetrics.lowStockCount} low-stock alerts · ${criticalPredictions.length} watchlist items`}
                isOpen={openDrawerId === 'critical-stockouts'}
                onToggle={() => toggleDrawer('critical-stockouts')}
              >
                <CriticalStockoutsPanel
                  criticalCount={scopedMetrics.criticalCount}
                  lowStockCount={scopedMetrics.lowStockCount}
                  insufficientDataCount={scopedMetrics.insufficientDataCount}
                  criticalPredictions={criticalPredictions}
                  totalPredictionsCount={filteredPredictions.length}
                  onNavigate={onNavigate}
                />
              </MedicalCabinetDrawer>

              {/* Drawer 3: Expiring Batches */}
              <MedicalCabinetDrawer
                id="expiring-batches"
                slotCode="SLOT 03"
                title="Expiring Batches"
                description="FEFO shelf-life queue, expiry dates, batch wastage exposure, and redistribution actions"
                icon={Clock}
                tone={expiryTone}
                kpiValue={String(scopedMetrics.expiringCount)}
                kpiLabel="batches ≤45d"
                summaryText={`${scopedMetrics.wastageUnits.toLocaleString()}u waste risk · Est. $${scopedMetrics.wastageValue.toLocaleString(
                  undefined,
                  { maximumFractionDigits: 0 }
                )} loss`}
                isOpen={openDrawerId === 'expiring-batches'}
                onToggle={() => toggleDrawer('expiring-batches')}
              >
                <ExpiringBatchesPanel
                  expiringCount={scopedMetrics.expiringCount}
                  criticalExpiringCount={scopedMetrics.criticalExpiringCount}
                  wastageUnits={scopedMetrics.wastageUnits}
                  wastageValue={scopedMetrics.wastageValue}
                  filteredExpiry={filteredExpiry}
                  onNavigate={onNavigate}
                />
              </MedicalCabinetDrawer>

              {/* Drawer 4: Surplus & Pending Transfers */}
              <MedicalCabinetDrawer
                id="surplus-transfers"
                slotCode="SLOT 04"
                title="Surplus & Pending Transfers"
                description="Redistributable surplus stock, pending inter-facility transfers, and transfer decision ledger"
                icon={ArrowLeftRight}
                tone={transferTone}
                kpiValue={String(scopedMetrics.pendingTransfersCount)}
                kpiLabel="pending"
                summaryText={`${scopedMetrics.surplusUnits.toLocaleString()} surplus units · ${approvedTransfersCount} approved · ${scopedMetrics.procurementCount} procurement needs`}
                isOpen={openDrawerId === 'surplus-transfers'}
                onToggle={() => toggleDrawer('surplus-transfers')}
              >
                <SurplusTransfersPanel
                  surplusUnits={scopedMetrics.surplusUnits}
                  pendingTransfersCount={scopedMetrics.pendingTransfersCount}
                  approvedTransfersCount={approvedTransfersCount}
                  rejectedTransfersCount={rejectedTransfersCount}
                  surplusItems={surplusItems}
                  transferHistory={filteredStateTransfers}
                  onNavigate={onNavigate}
                />
              </MedicalCabinetDrawer>
            </div>
          </div>

          {/* BAY 02: AI Decision & Replenishment Trays */}
          <div className="space-y-2.5 pt-1">
            <div className="px-1 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[#4B5563]">
              <span>Bay 02 · AI Action & Replenishment</span>
              <span className="font-mono text-[10px] text-[#718096]">SLOTS 05–06</span>
            </div>

            <div className="space-y-2.5">
              {/* Drawer 5: AI Redistribution Proposals */}
              <MedicalCabinetDrawer
                id="ai-redistribution"
                slotCode="SLOT 05"
                title="AI Redistribution Proposals"
                description="Matched from 14-day consumption, FEFO shelf life, and safety reserves. Manual approval required"
                icon={Sparkles}
                tone={
                  filteredTransfers.length > 0
                    ? 'azure'
                    : isNetworkEmpty
                    ? 'neutral'
                    : 'fern'
                }
                kpiValue={String(filteredTransfers.length)}
                kpiLabel="proposals"
                summaryText={
                  filteredTransfers.length > 0
                    ? `${fefoPreventCount} FEFO wastage saves · Ready for review`
                    : isNetworkEmpty
                    ? 'Awaiting stock and usage data'
                    : 'All recommended transfers resolved'
                }
                isOpen={openDrawerId === 'ai-redistribution'}
                onToggle={() => toggleDrawer('ai-redistribution')}
              >
                <AiRedistributionPanel
                  proposals={topRecommendations}
                  isNetworkEmpty={isNetworkEmpty}
                  onReviewTransfer={onReviewTransfer}
                  onNavigate={onNavigate}
                />
              </MedicalCabinetDrawer>

              {/* Drawer 6: AI Procurement Recommendations */}
              <MedicalCabinetDrawer
                id="ai-procurement"
                slotCode="SLOT 06"
                title="AI Procurement Recommendations"
                description="Lead-time adjusted reorder suggestions, supplier timelines, and purchase order status"
                icon={ShoppingCart}
                tone={
                  scopedMetrics.procurementCount > 0
                    ? 'azure'
                    : isNetworkEmpty
                    ? 'neutral'
                    : 'fern'
                }
                kpiValue={String(scopedMetrics.procurementCount)}
                kpiLabel="reorders"
                summaryText={
                  scopedMetrics.procurementCount > 0
                    ? `Est. $${scopedMetrics.totalProcurementCost.toLocaleString(undefined, {
                        maximumFractionDigits: 0,
                      })} total · ${openPOsCount} open POs`
                    : `${openPOsCount} open POs · Above reorder points`
                }
                isOpen={openDrawerId === 'ai-procurement'}
                onToggle={() => toggleDrawer('ai-procurement')}
              >
                <AiProcurementPanel
                  recommendations={topProcurement}
                  totalProcurementCount={filteredProcurement.length}
                  purchaseOrders={filteredPurchaseOrders}
                  openPOsCount={openPOsCount}
                  isNetworkEmpty={isNetworkEmpty}
                  onNavigate={onNavigate}
                />
              </MedicalCabinetDrawer>
            </div>
          </div>

          {/* BAY 03: Visual Intelligence & Monitoring */}
          <div className="space-y-2.5 pt-1">
            <div className="px-1 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[#4B5563]">
              <span>Bay 03 · Visual Intelligence & Monitoring</span>
              <span className="font-mono text-[10px] text-[#718096]">SLOTS 07–09</span>
            </div>

            <div className="space-y-2.5">
              {/* Drawer 7: Stockout Risk Visualisation */}
              <MedicalCabinetDrawer
                id="chart-stockout-risk"
                slotCode="SLOT 07"
                title="Stockout Risk Visualisation"
                description="Predicted stockout trends across facility-medicine pairs grouped by depletion horizon"
                icon={TrendingDown}
                tone={
                  riskCounts.Critical > 0
                    ? 'crimson'
                    : riskCounts.High > 0
                    ? 'amber'
                    : filteredPredictions.length > 0
                    ? 'fern'
                    : 'neutral'
                }
                kpiValue={String(elevatedRiskCount)}
                kpiLabel="elevated risk"
                summaryText={`Crit ${riskCounts.Critical} · High ${riskCounts.High} · Med ${riskCounts.Medium} · Low ${riskCounts.Low}`}
                isOpen={openDrawerId === 'chart-stockout-risk'}
                onToggle={() => toggleDrawer('chart-stockout-risk')}
              >
                <StockoutRiskChartPanel
                  hasPredictions={filteredPredictions.length > 0}
                  riskChartData={riskChartData}
                  prefersReducedMotion={prefersReducedMotion}
                  onNavigate={onNavigate}
                />
              </MedicalCabinetDrawer>

              {/* Drawer 8: Inventory Health by Facility */}
              <MedicalCabinetDrawer
                id="chart-facility-health"
                slotCode="SLOT 08"
                title="Inventory Health by Facility"
                description="Facility-wise available stock units compared against combined safety stock thresholds"
                icon={BarChart3}
                tone={facilityChartData.length > 0 ? 'fern' : 'neutral'}
                kpiValue={String(facilityChartData.length)}
                kpiLabel={facilityChartData.length === 1 ? 'facility' : 'facilities'}
                summaryText={`Stock ${totalFacStock.toLocaleString()}u vs ${totalFacSafety.toLocaleString()}u safety threshold`}
                isOpen={openDrawerId === 'chart-facility-health'}
                onToggle={() => toggleDrawer('chart-facility-health')}
              >
                <FacilityHealthChartPanel
                  facilityChartData={facilityChartData}
                  prefersReducedMotion={prefersReducedMotion}
                  onNavigate={onNavigate}
                />
              </MedicalCabinetDrawer>

              {/* Drawer 9: Batch Expiry Monitoring */}
              <MedicalCabinetDrawer
                id="chart-batch-expiry"
                slotCode="SLOT 09"
                title="Batch Expiry Monitoring"
                description="Batch-wise expiry monitoring across shelf-life windows to prioritize FEFO dispensing"
                icon={Clock}
                tone={
                  expiryBuckets[0].batches > 0
                    ? 'crimson'
                    : expiryBuckets[1].batches > 0
                    ? 'amber'
                    : filteredExpiry.length > 0
                    ? 'fern'
                    : 'neutral'
                }
                kpiValue={String(filteredExpiry.length)}
                kpiLabel="batches"
                summaryText={`≤30d: ${expiryBuckets[0].batches} · 31–60d: ${expiryBuckets[1].batches} · >60d: ${
                  expiryBuckets[2].batches + expiryBuckets[3].batches
                }`}
                isOpen={openDrawerId === 'chart-batch-expiry'}
                onToggle={() => toggleDrawer('chart-batch-expiry')}
              >
                <BatchExpiryChartPanel
                  hasExpiryRecords={filteredExpiry.length > 0}
                  expiryBuckets={expiryBuckets}
                  prefersReducedMotion={prefersReducedMotion}
                  onNavigate={onNavigate}
                />
              </MedicalCabinetDrawer>
            </div>
          </div>

          {/* Cabinet Base Plinth: Recent Network Activity & Quick Shortcuts */}
          <div className="bg-white/95 border border-[#D2DFD2] rounded-xl overflow-hidden shadow-2xs">
            <div className="px-4 sm:px-5 py-3 border-b border-[#E5ECE5] flex flex-wrap items-center justify-between gap-3 bg-[#FAFDF9]">
              <div className="flex items-center gap-2.5">
                <Activity className="w-4 h-4 text-[#4F7942]" aria-hidden="true" />
                <div>
                  <h3 className="font-editorial text-sm sm:text-base text-[#171717]">
                    Recent Network Activity
                  </h3>
                  <p className="text-[11px] text-[#718096]">
                    Audited approvals, stock adjustments, and procurement events
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onNavigate('inventory')}
                  className="px-2.5 py-1.5 text-xs font-semibold text-[#171717] bg-white border border-[#D4DFD4] hover:border-[#4F7942] rounded-lg inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Package className="w-3.5 h-3.5 text-[#4F7942]" aria-hidden="true" />
                  <span>Stock</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('predictions')}
                  className="px-2.5 py-1.5 text-xs font-semibold text-[#171717] bg-white border border-[#D4DFD4] hover:border-[#007FFF] rounded-lg inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <TrendingDown className="w-3.5 h-3.5 text-[#007FFF]" aria-hidden="true" />
                  <span>Forecasts</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('admin')}
                  className="px-2.5 py-1.5 text-xs font-semibold text-[#171717] bg-white border border-[#D4DFD4] hover:border-[#4F7942] rounded-lg inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Building2 className="w-3.5 h-3.5 text-[#4F7942]" aria-hidden="true" />
                  <span>Facilities</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('admin')}
                  className="text-xs font-semibold text-[#4F7942] hover:text-[#3B5D31] px-2 cursor-pointer whitespace-nowrap"
                >
                  Audit Log
                </button>
              </div>
            </div>

            {state.auditLogs.length === 0 ? (
              <div className="px-5 py-4 text-xs text-[#718096]">
                No network activity recorded yet. Stock additions, approvals, and procurement actions appear here automatically.
              </div>
            ) : (
              <div className="divide-y divide-[#EEF2EE]">
                {state.auditLogs.slice(0, 5).map((log) => (
                  <div
                    key={log.id}
                    className="px-4 sm:px-5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-semibold text-[#171717] mr-2">{log.actionType}</span>
                      <span className="text-[#374151]">{log.targetSummary}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 text-[11px] text-[#718096]">
                      <span>
                        {log.actorName} · {log.actorRole}
                      </span>
                      <span className="font-mono tabular-nums">
                        {new Date(log.timestamp).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </MotionConfig>
  );
};
