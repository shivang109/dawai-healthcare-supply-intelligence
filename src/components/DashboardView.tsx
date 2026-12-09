import React, { useEffect, useMemo, useState } from 'react';
import { MotionConfig } from 'motion/react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from 'recharts';
import {
  ArrowRight,
  Building2,
  Package,
  AlertTriangle,
  Clock,
  ArrowLeftRight,
  ShoppingCart,
  Sparkles,
  CheckCircle2,
  ShieldCheck,
  TrendingDown,
  Activity,
  BarChart3,
  Layers,
  X,
} from 'lucide-react';
import { DawaiAppState, ModuleId, TransferProposal } from '../types/dawai';
import { NetworkIntelligence } from '../engine/supplyIntelligence';
import { RiskIndicator } from './StatusText';
import { DrawerTone, MedicalCabinetDrawer } from './MedicalCabinetDrawer';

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
      const critical = preds.filter((p) => p.riskLevel === 'Critical').length;
      return {
        facility: fac,
        trackedItems: preds.length,
        totalStock,
        totalSafety,
        healthPct,
        critical,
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
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="bg-white border border-[#DDE6DD] rounded-lg p-3">
                    <div className="text-[11px] text-[#718096]">Facilities in Scope</div>
                    <div className="mt-1 text-xl font-bold text-[#171717] tabular-nums">
                      {scopedMetrics.facilitiesCount}
                    </div>
                  </div>
                  <div className="bg-white border border-[#DDE6DD] rounded-lg p-3">
                    <div className="text-[11px] text-[#718096]">Tracked Medicines</div>
                    <div className="mt-1 text-xl font-bold text-[#171717] tabular-nums">
                      {scopedMetrics.medicinesCount}
                    </div>
                  </div>
                  <div className="bg-white border border-[#DDE6DD] rounded-lg p-3">
                    <div className="text-[11px] text-[#718096]">Total Available Units</div>
                    <div className="mt-1 text-xl font-bold text-[#4F7942] tabular-nums">
                      {scopedMetrics.totalUnits.toLocaleString()}
                    </div>
                  </div>
                  <div className="bg-white border border-[#DDE6DD] rounded-lg p-3">
                    <div className="text-[11px] text-[#718096]">Inventory Health</div>
                    <div className="mt-1 text-xl font-bold text-[#171717] tabular-nums">
                      {scopedMetrics.healthPercent}%
                    </div>
                  </div>
                </div>

                {facilityHealthRows.length === 0 ? (
                  <div className="bg-white border border-[#DDE6DD] rounded-lg p-6 text-center space-y-2">
                    <Building2 className="w-7 h-7 text-[#718096] mx-auto" aria-hidden="true" />
                    <p className="text-sm font-semibold text-[#171717]">No facilities recorded yet</p>
                    <p className="text-xs text-[#718096]">
                      Add your hospitals or clinics in Network & Admin to track per-facility inventory health.
                    </p>
                  </div>
                ) : (
                  <div className="bg-white border border-[#DDE6DD] rounded-lg overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-[#E5ECE5] text-[11px] font-semibold text-[#718096] bg-[#FAFDF9]">
                            <th className="py-2.5 px-4">Facility</th>
                            <th className="py-2.5 px-3">Location / Type</th>
                            <th className="py-2.5 px-3 text-right">Tracked Pairs</th>
                            <th className="py-2.5 px-3 text-right">Available Stock</th>
                            <th className="py-2.5 px-3 text-right">Safety Threshold</th>
                            <th className="py-2.5 px-4 text-right">Health Score</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#EEF2EE] text-xs">
                          {facilityHealthRows.map((row) => (
                            <tr key={row.facility.id} className="hover:bg-[#F7FAF7]">
                              <td className="py-2.5 px-4 font-medium text-[#171717]">
                                <div>{row.facility.name}</div>
                                <div className="font-mono text-[11px] text-[#718096]">
                                  {row.facility.code}
                                </div>
                              </td>
                              <td className="py-2.5 px-3 text-[#4B5563]">
                                {row.facility.city} · {row.facility.type}
                              </td>
                              <td className="py-2.5 px-3 text-right tabular-nums text-[#171717]">
                                {row.trackedItems}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium text-[#171717]">
                                {row.totalStock.toLocaleString()}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#718096]">
                                {row.totalSafety.toLocaleString()}
                              </td>
                              <td className="py-2.5 px-4 text-right tabular-nums">
                                <span
                                  className={`font-semibold ${
                                    row.trackedItems === 0
                                      ? 'text-[#718096]'
                                      : row.healthPct >= 75
                                      ? 'text-[#4F7942]'
                                      : row.healthPct >= 50
                                      ? 'text-[#B45309]'
                                      : 'text-[#B91C1C]'
                                  }`}
                                >
                                  {row.trackedItems === 0 ? 'Insufficient data' : `${row.healthPct}%`}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => onNavigate('admin')}
                    className="h-8 px-3.5 text-xs font-semibold text-[#171717] bg-white hover:bg-[#F1F6F1] border border-[#CBD8CB] rounded-lg transition-colors cursor-pointer"
                  >
                    Manage Facilities
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('inventory')}
                    className="h-8 px-3.5 text-xs font-semibold text-white bg-[#4F7942] hover:bg-[#3B5D31] rounded-lg inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <span>Open Inventory</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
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
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs bg-white border border-[#DDE6DD] rounded-lg px-4 py-2.5">
                  <div className="flex flex-wrap items-center gap-4 tabular-nums">
                    <span>
                      <strong className="text-[#B91C1C]">{scopedMetrics.criticalCount}</strong>{' '}
                      <span className="text-[#718096]">Critical stockout risks</span>
                    </span>
                    <span>
                      <strong className="text-[#B45309]">{scopedMetrics.lowStockCount}</strong>{' '}
                      <span className="text-[#718096]">Low-stock items</span>
                    </span>
                    {scopedMetrics.insufficientDataCount > 0 && (
                      <span className="text-[#718096]">
                        · {scopedMetrics.insufficientDataCount} pair(s) with limited consumption history
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('predictions')}
                    className="text-xs font-semibold text-[#007FFF] hover:text-[#0066CC] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span>Inspect AI predictions</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>

                <div className="bg-white border border-[#DDE6DD] rounded-lg overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-[#E5ECE5] text-[11px] font-semibold text-[#718096] bg-[#FAFDF9]">
                          <th className="py-2.5 px-4">Medicine</th>
                          <th className="py-2.5 px-3">Facility</th>
                          <th className="py-2.5 px-3 text-right">Stock</th>
                          <th className="py-2.5 px-3 text-right">Daily Use</th>
                          <th className="py-2.5 px-3 text-right">Days Left</th>
                          <th className="py-2.5 px-3">Risk</th>
                          <th className="py-2.5 px-4">Recommended Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EEF2EE] text-xs">
                        {criticalPredictions.map((p) => (
                          <tr key={p.key} className="hover:bg-[#F7FAF7]">
                            <td className="py-2.5 px-4 font-medium text-[#171717]">
                              <div>{p.medicineName}</div>
                              {p.scenarioAlias && (
                                <div className="text-[11px] text-[#718096]">{p.scenarioAlias}</div>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-[#4B5563]">{p.facilityShortName}</td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#171717]">
                              {p.currentStock} {p.unit}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#4B5563]">
                              {p.dataSufficiency === 'insufficient'
                                ? 'Insufficient data'
                                : `${p.avgDailyConsumption}/d`}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-[#171717]">
                              {p.dataSufficiency === 'insufficient' ? '—' : `${p.daysRemaining}d`}
                            </td>
                            <td className="py-2.5 px-3">
                              <RiskIndicator level={p.riskLevel} />
                            </td>
                            <td className="py-2.5 px-4 text-[#4B5563] max-w-xs">
                              {p.recommendedAction}
                            </td>
                          </tr>
                        ))}
                        {criticalPredictions.length === 0 && (
                          <tr>
                            <td colSpan={7} className="py-8 text-center text-xs text-[#718096]">
                              {filteredPredictions.length === 0
                                ? 'Insufficient data — add stock batches and dispensing logs to evaluate stockout risks.'
                                : 'No critical or high shortage risks in the selected scope.'}
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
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
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="bg-white border border-[#DDE6DD] rounded-lg p-3">
                    <div className="text-[11px] text-[#718096]">Expiring ≤ 45 Days</div>
                    <div className="mt-1 text-xl font-bold text-[#B45309] tabular-nums">
                      {scopedMetrics.expiringCount}
                    </div>
                  </div>
                  <div className="bg-white border border-[#DDE6DD] rounded-lg p-3">
                    <div className="text-[11px] text-[#718096]">Critical ≤ 30 Days</div>
                    <div className="mt-1 text-xl font-bold text-[#B91C1C] tabular-nums">
                      {scopedMetrics.criticalExpiringCount}
                    </div>
                  </div>
                  <div className="bg-white border border-[#DDE6DD] rounded-lg p-3">
                    <div className="text-[11px] text-[#718096]">Projected Waste Units</div>
                    <div className="mt-1 text-xl font-bold text-[#171717] tabular-nums">
                      {scopedMetrics.wastageUnits.toLocaleString()}
                    </div>
                  </div>
                  <div className="bg-white border border-[#DDE6DD] rounded-lg p-3">
                    <div className="text-[11px] text-[#718096]">Preventable Loss</div>
                    <div className="mt-1 text-xl font-bold text-[#171717] tabular-nums">
                      ${scopedMetrics.wastageValue.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                    </div>
                  </div>
                </div>

                <div className="bg-white border border-[#DDE6DD] rounded-lg overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-[#E5ECE5] text-[11px] font-semibold text-[#718096] bg-[#FAFDF9]">
                          <th className="py-2.5 px-4">FEFO</th>
                          <th className="py-2.5 px-3">Batch & Medicine</th>
                          <th className="py-2.5 px-3">Facility</th>
                          <th className="py-2.5 px-3">Expiry Date</th>
                          <th className="py-2.5 px-3 text-right">Remaining</th>
                          <th className="py-2.5 px-3 text-right">Qty / Waste Risk</th>
                          <th className="py-2.5 px-3">Risk</th>
                          <th className="py-2.5 px-4">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EEF2EE] text-xs">
                        {filteredExpiry.slice(0, 8).map((item) => (
                          <tr key={item.batchId} className="hover:bg-[#F7FAF7]">
                            <td className="py-2.5 px-4 font-mono text-[11px] font-semibold text-[#4F7942] tabular-nums">
                              #{item.fefoRank}
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="font-medium text-[#171717]">{item.medicineName}</div>
                              <div className="font-mono text-[11px] text-[#718096]">
                                {item.batchNumber}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-[#4B5563]">{item.facilityShortName}</td>
                            <td className="py-2.5 px-3 font-mono text-[11px] text-[#4B5563] tabular-nums">
                              {item.expiryDate}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-[#171717]">
                              {item.remainingShelfLifeDays}d
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                              <span className="text-[#171717]">
                                {item.availableQuantity} {item.unit}
                              </span>
                              {item.projectedWastageUnits > 0 && (
                                <div className="text-[11px] text-[#B45309]">
                                  {item.projectedWastageUnits}u risk
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 px-3">
                              <RiskIndicator level={item.severity} />
                            </td>
                            <td className="py-2.5 px-4 text-[#4B5563] max-w-xs">
                              {item.suggestedAction}
                            </td>
                          </tr>
                        ))}
                        {filteredExpiry.length === 0 && (
                          <tr>
                            <td colSpan={8} className="py-8 text-center text-xs text-[#718096]">
                              No active medicine batches recorded in the selected scope.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => onNavigate('expiry')}
                    className="h-8 px-3.5 text-xs font-semibold text-white bg-[#4F7942] hover:bg-[#3B5D31] rounded-lg inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <span>Open Expiry & FEFO</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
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
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="bg-white border border-[#DDE6DD] rounded-lg p-3">
                    <div className="text-[11px] text-[#718096]">Surplus Units</div>
                    <div className="mt-1 text-xl font-bold text-[#4F7942] tabular-nums">
                      {scopedMetrics.surplusUnits.toLocaleString()}
                    </div>
                  </div>
                  <div className="bg-white border border-[#DDE6DD] rounded-lg p-3">
                    <div className="text-[11px] text-[#718096]">Pending Proposals</div>
                    <div className="mt-1 text-xl font-bold text-[#0066CC] tabular-nums">
                      {scopedMetrics.pendingTransfersCount}
                    </div>
                  </div>
                  <div className="bg-white border border-[#DDE6DD] rounded-lg p-3">
                    <div className="text-[11px] text-[#718096]">Approved Transfers</div>
                    <div className="mt-1 text-xl font-bold text-[#4F7942] tabular-nums">
                      {approvedTransfersCount}
                    </div>
                  </div>
                  <div className="bg-white border border-[#DDE6DD] rounded-lg p-3">
                    <div className="text-[11px] text-[#718096]">Rejected Transfers</div>
                    <div className="mt-1 text-xl font-bold text-[#718096] tabular-nums">
                      {rejectedTransfersCount}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {/* Surplus Stock Compartment */}
                  <div className="bg-white border border-[#DDE6DD] rounded-lg overflow-hidden">
                    <div className="px-4 py-2.5 border-b border-[#E5ECE5] bg-[#FAFDF9] text-xs font-semibold text-[#171717]">
                      Surplus Inventory Above Safety Buffer
                    </div>
                    {surplusItems.length === 0 ? (
                      <div className="p-6 text-center text-xs text-[#718096]">
                        No surplus units above safety stock buffers in this scope.
                      </div>
                    ) : (
                      <div className="divide-y divide-[#EEF2EE]">
                        {surplusItems.map(({ prediction: p, surplus }) => (
                          <div
                            key={p.key}
                            className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs"
                          >
                            <div className="min-w-0">
                              <div className="font-medium text-[#171717] truncate">
                                {p.medicineName}
                              </div>
                              <div className="text-[11px] text-[#718096]">
                                {p.facilityShortName} · Total {p.currentStock} {p.unit}
                              </div>
                            </div>
                            <span className="font-mono text-xs font-semibold text-[#4F7942] tabular-nums shrink-0">
                              +{surplus} {p.unit} surplus
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Transfer Status Ledger Compartment */}
                  <div className="bg-white border border-[#DDE6DD] rounded-lg overflow-hidden">
                    <div className="px-4 py-2.5 border-b border-[#E5ECE5] bg-[#FAFDF9] text-xs font-semibold text-[#171717]">
                      Recorded Transfer Decisions & Status
                    </div>
                    {filteredStateTransfers.length === 0 ? (
                      <div className="p-6 text-center text-xs text-[#718096]">
                        No historical or pending transfer records yet.
                      </div>
                    ) : (
                      <div className="divide-y divide-[#EEF2EE]">
                        {filteredStateTransfers.slice(0, 6).map((tr) => (
                          <div
                            key={tr.id}
                            className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs"
                          >
                            <div className="min-w-0">
                              <div className="font-medium text-[#171717] truncate">
                                {tr.medicineName} ({tr.recommendedQuantity} {tr.unit})
                              </div>
                              <div className="text-[11px] text-[#718096] font-mono tabular-nums">
                                {tr.fromFacilityShortName} → {tr.toFacilityShortName} · {tr.batchNumber}
                              </div>
                            </div>
                            <span
                              className={`text-[11px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${
                                tr.status === 'Approved'
                                  ? 'bg-[#EDF4EB] text-[#4F7942]'
                                  : tr.status === 'Rejected'
                                  ? 'bg-[#FEF2F2] text-[#B91C1C]'
                                  : 'bg-[#EBF5FF] text-[#0066CC]'
                              }`}
                            >
                              {tr.status}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => onNavigate('redistribution')}
                    className="h-8 px-3.5 text-xs font-semibold text-white bg-[#007FFF] hover:bg-[#0066CC] rounded-lg inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <span>Open Redistribution</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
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
                {topRecommendations.length === 0 ? (
                  <div className="bg-white border border-[#DDE6DD] rounded-lg p-7 text-center">
                    <CheckCircle2 className="w-8 h-8 text-[#4F7942] mx-auto mb-2" aria-hidden="true" />
                    <p className="text-sm font-semibold text-[#171717]">
                      {isNetworkEmpty
                        ? 'Insufficient data for redistribution proposals'
                        : 'All recommended transfers have been resolved'}
                    </p>
                    <p className="mt-1 text-xs text-[#718096]">
                      {isNetworkEmpty
                        ? 'Record multiple facilities, medicines, and active batches to unlock AI transfer matching.'
                        : 'Connected facilities currently have no unaddressed shortage-to-surplus transfer proposals.'}
                    </p>
                  </div>
                ) : (
                  <div className="bg-white border border-[#DDE6DD] rounded-lg divide-y divide-[#EBF0EB] overflow-hidden">
                    {topRecommendations.map((prop) => (
                      <div
                        key={prop.id}
                        className="px-4 sm:px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-[#FAFDF9] transition-colors"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                            <RiskIndicator level={prop.priority} />
                            <span className="text-[#CBD5CE]" aria-hidden="true">·</span>
                            <span className="font-semibold text-[#171717] text-sm">
                              {prop.medicineName}
                            </span>
                            <span className="text-[#CBD5CE]" aria-hidden="true">·</span>
                            <span className="font-mono text-[#0066CC] font-medium tabular-nums">
                              Transfer {prop.recommendedQuantity} {prop.unit}
                            </span>
                            {prop.avoidsExpiryWastage && (
                              <>
                                <span className="text-[#CBD5CE]" aria-hidden="true">·</span>
                                <span className="text-[#B45309] font-medium">
                                  FEFO Wastage Prevention ({prop.batchShelfLifeDays}d shelf life)
                                </span>
                              </>
                            )}
                          </div>
                          <p className="mt-1.5 text-xs text-[#4B5563] leading-relaxed">
                            {prop.reason}
                          </p>
                          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#718096] font-mono tabular-nums">
                            <span>
                              From: {prop.fromFacilityShortName} ({prop.fromCurrentStock} →{' '}
                              {prop.fromPostTransferStock})
                            </span>
                            <span aria-hidden="true">/</span>
                            <span>
                              To: {prop.toFacilityShortName} ({prop.toDaysRemainingBefore}d →{' '}
                              {prop.toDaysRemainingAfter}d coverage)
                            </span>
                            <span aria-hidden="true">/</span>
                            <span>Batch {prop.batchNumber}</span>
                            <span aria-hidden="true">/</span>
                            <span>Transit {prop.transitHours}h</span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => onReviewTransfer(prop)}
                            className="px-4 py-2 text-xs font-semibold text-white bg-[#4F7942] hover:bg-[#3B5D31] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            Review & Approve
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => onNavigate('redistribution')}
                    className="h-8 px-3.5 text-xs font-semibold text-[#4F7942] hover:text-[#3B5D31] bg-white border border-[#CFE1CB] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <span>Open Redistribution</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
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
                {topProcurement.length === 0 ? (
                  <div className="bg-white border border-[#DDE6DD] rounded-lg p-6 text-center text-xs text-[#718096]">
                    {isNetworkEmpty
                      ? 'Insufficient data — add facilities, medicines, and stock batches to trigger reorder calculations.'
                      : 'All tracked medicines are above reorder points.'}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                    {topProcurement.map((rec) => (
                      <div
                        key={rec.key}
                        className="bg-white border border-[#DDE6DD] rounded-lg p-4 space-y-1.5 hover:border-[#007FFF]/45 transition-colors"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <RiskIndicator level={rec.priority} />
                          <span className="font-mono text-[11px] text-[#718096] tabular-nums">
                            Order by {rec.suggestedReorderDate}
                          </span>
                        </div>
                        <div className="text-xs font-semibold text-[#171717]">{rec.medicineName}</div>
                        <div className="text-[11px] text-[#4B5563]">
                          {rec.facilityShortName} · Stock {rec.currentStock} (+{rec.pendingIncoming} in) ·{' '}
                          {rec.leadTimeDays}d lead time
                        </div>
                        <p className="text-[11px] text-[#718096] line-clamp-2">{rec.rationale}</p>
                        <div className="flex items-center justify-between pt-1.5 border-t border-[#F1F5F1] text-[11px] font-mono tabular-nums">
                          <span className="text-[#0066CC] font-semibold">
                            Suggest: +{rec.recommendedQuantity} {rec.unit}
                          </span>
                          <span className="text-[#171717] font-semibold">
                            ${rec.estimatedCost.toFixed(2)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {filteredPurchaseOrders.length > 0 && (
                  <div className="bg-white border border-[#DDE6DD] rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-[#171717]">
                      Active Purchase Orders ({filteredPurchaseOrders.length} total · {openPOsCount} in progress)
                    </span>
                    <span className="text-[#718096]">
                      Latest: {filteredPurchaseOrders[0].medicineName} ({filteredPurchaseOrders[0].status})
                    </span>
                  </div>
                )}

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => onNavigate('procurement')}
                    className="h-9 px-4 text-xs font-semibold text-white bg-[#007FFF] hover:bg-[#0066CC] rounded-lg inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <ShoppingCart className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Open Procurement Queue ({scopedMetrics.procurementCount})</span>
                  </button>
                </div>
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
                {filteredPredictions.length === 0 ? (
                  <div className="bg-white border border-[#DDE6DD] rounded-lg p-8 text-center text-xs text-[#718096]">
                    Insufficient data — add facilities, medicines, and stock batches to visualize predicted stockout trends.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
                    <div className="lg:col-span-8 bg-white border border-[#DDE6DD] rounded-lg p-4">
                      <div className="h-[230px] w-full">
                        <ResponsiveContainer width="100%" height="100%" minWidth={220} minHeight={210}>
                          <BarChart
                            data={riskChartData}
                            layout="vertical"
                            margin={{ top: 4, right: 20, left: 8, bottom: 4 }}
                          >
                            <CartesianGrid strokeDasharray="3 3" stroke="#EBF0EB" horizontal={false} />
                            <XAxis
                              type="number"
                              allowDecimals={false}
                              tick={{ fontSize: 11, fill: '#718096' }}
                              axisLine={{ stroke: '#DDE6DD' }}
                              tickLine={false}
                            />
                            <YAxis
                              type="category"
                              dataKey="name"
                              width={110}
                              tick={{ fontSize: 11, fill: '#374151', fontWeight: 500 }}
                              axisLine={false}
                              tickLine={false}
                            />
                            <Tooltip
                              cursor={{ fill: '#F5F8F5' }}
                              contentStyle={{
                                borderRadius: '8px',
                                border: '1px solid #DDE6DD',
                                fontSize: '12px',
                              }}
                            />
                            <Bar
                              dataKey="count"
                              name="Items"
                              radius={[0, 4, 4, 0]}
                              barSize={24}
                              isAnimationActive={!prefersReducedMotion}
                            >
                              {riskChartData.map((entry) => (
                                <Cell key={entry.name} fill={entry.color} />
                              ))}
                            </Bar>
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </div>

                    <div className="lg:col-span-4 grid grid-cols-2 lg:grid-cols-1 gap-2.5">
                      {riskChartData.map((tier) => (
                        <div
                          key={tier.name}
                          className="bg-white border border-[#DDE6DD] rounded-lg px-3.5 py-2.5 flex items-center justify-between"
                        >
                          <div className="flex items-center gap-2 text-xs text-[#374151]">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: tier.color }}
                              aria-hidden="true"
                            />
                            <span>{tier.name}</span>
                          </div>
                          <span className="text-sm font-bold text-[#171717] tabular-nums">
                            {tier.count}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => onNavigate('predictions')}
                    className="h-8 px-3.5 text-xs font-semibold text-[#007FFF] hover:text-[#0066CC] bg-white border border-[#CBE3FF] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <span>View All Predictions</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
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
                {facilityChartData.length === 0 ? (
                  <div className="bg-white border border-[#DDE6DD] rounded-lg p-8 text-center text-xs text-[#718096]">
                    No facilities added yet. Add a hospital or clinic in Network & Admin to compare facility stock health.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
                    <div className="lg:col-span-8 bg-white border border-[#DDE6DD] rounded-lg p-4">
                      <div className="h-[230px] w-full">
                        <ResponsiveContainer width="100%" height="100%" minWidth={220} minHeight={210}>
                          <BarChart
                            data={facilityChartData}
                            margin={{ top: 8, right: 12, left: -8, bottom: 4 }}
                          >
                            <CartesianGrid strokeDasharray="3 3" stroke="#EBF0EB" vertical={false} />
                            <XAxis
                              dataKey="code"
                              tick={{ fontSize: 11, fill: '#374151', fontWeight: 500 }}
                              axisLine={{ stroke: '#DDE6DD' }}
                              tickLine={false}
                            />
                            <YAxis
                              tick={{ fontSize: 11, fill: '#718096' }}
                              axisLine={false}
                              tickLine={false}
                            />
                            <Tooltip
                              cursor={{ fill: '#F5F8F5' }}
                              contentStyle={{
                                borderRadius: '8px',
                                border: '1px solid #DDE6DD',
                                fontSize: '12px',
                              }}
                            />
                            <Bar
                              dataKey="stock"
                              name="Available Stock"
                              fill="#4F7942"
                              radius={[4, 4, 0, 0]}
                              barSize={20}
                              isAnimationActive={!prefersReducedMotion}
                            />
                            <Bar
                              dataKey="safety"
                              name="Safety Threshold"
                              fill="#007FFF"
                              radius={[4, 4, 0, 0]}
                              barSize={20}
                              isAnimationActive={!prefersReducedMotion}
                            />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </div>

                    <div className="lg:col-span-4 space-y-2">
                      {facilityChartData.map((fac) => (
                        <div
                          key={fac.code}
                          className="bg-white border border-[#DDE6DD] rounded-lg px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-semibold text-[#171717] truncate">{fac.name}</div>
                            <div className="font-mono text-[11px] text-[#718096]">{fac.code}</div>
                          </div>
                          <div className="text-right font-mono text-[11px] tabular-nums shrink-0">
                            <div className="text-[#4F7942] font-semibold">
                              {fac.stock.toLocaleString()}u stock
                            </div>
                            <div className="text-[#0066CC]">
                              {fac.safety.toLocaleString()}u safety
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => onNavigate('inventory')}
                    className="h-8 px-3.5 text-xs font-semibold text-[#4F7942] hover:text-[#3B5D31] bg-white border border-[#CFE1CB] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <span>Open Inventory</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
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
                {filteredExpiry.length === 0 ? (
                  <div className="bg-white border border-[#DDE6DD] rounded-lg p-8 text-center text-xs text-[#718096]">
                    No active medicine batches recorded yet. Receive stock batches in Inventory to monitor shelf life.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
                    <div className="lg:col-span-8 bg-white border border-[#DDE6DD] rounded-lg p-4">
                      <div className="h-[230px] w-full">
                        <ResponsiveContainer width="100%" height="100%" minWidth={220} minHeight={210}>
                          <BarChart
                            data={expiryBuckets}
                            margin={{ top: 8, right: 12, left: -12, bottom: 4 }}
                          >
                            <CartesianGrid strokeDasharray="3 3" stroke="#EBF0EB" vertical={false} />
                            <XAxis
                              dataKey="bucket"
                              tick={{ fontSize: 11, fill: '#374151' }}
                              axisLine={{ stroke: '#DDE6DD' }}
                              tickLine={false}
                            />
                            <YAxis
                              allowDecimals={false}
                              tick={{ fontSize: 11, fill: '#718096' }}
                              axisLine={false}
                              tickLine={false}
                            />
                            <Tooltip
                              cursor={{ fill: '#F5F8F5' }}
                              contentStyle={{
                                borderRadius: '8px',
                                border: '1px solid #DDE6DD',
                                fontSize: '12px',
                              }}
                            />
                            <Bar
                              dataKey="batches"
                              name="Batches"
                              radius={[4, 4, 0, 0]}
                              barSize={30}
                              isAnimationActive={!prefersReducedMotion}
                            >
                              {expiryBuckets.map((entry) => (
                                <Cell key={entry.bucket} fill={entry.color} />
                              ))}
                            </Bar>
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </div>

                    <div className="lg:col-span-4 grid grid-cols-2 lg:grid-cols-1 gap-2.5">
                      {expiryBuckets.map((b) => (
                        <div
                          key={b.bucket}
                          className="bg-white border border-[#DDE6DD] rounded-lg px-3.5 py-2.5 flex items-center justify-between text-xs"
                        >
                          <div className="flex items-center gap-2 text-[#374151]">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: b.color }}
                              aria-hidden="true"
                            />
                            <span>{b.bucket}</span>
                          </div>
                          <div className="text-right tabular-nums">
                            <span className="font-bold text-[#171717]">{b.batches} batches</span>
                            <span className="text-[#718096] text-[11px] ml-1.5">
                              ({b.units.toLocaleString()}u)
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => onNavigate('expiry')}
                    className="h-8 px-3.5 text-xs font-semibold text-white bg-[#4F7942] hover:bg-[#3B5D31] rounded-lg inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <span>Open Expiry & FEFO</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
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
