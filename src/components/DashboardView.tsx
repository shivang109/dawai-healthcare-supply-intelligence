import React, { useMemo } from 'react';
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
} from 'lucide-react';
import { DawaiAppState, ModuleId, TransferProposal } from '../types/dawai';
import { NetworkIntelligence } from '../engine/supplyIntelligence';
import { RiskIndicator } from './StatusText';

interface DashboardViewProps {
  state: DawaiAppState;
  intel: NetworkIntelligence;
  selectedFacilityFilter: string;
  onNavigate: (module: ModuleId) => void;
  onReviewTransfer: (proposal: TransferProposal) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  state,
  intel,
  selectedFacilityFilter,
  onNavigate,
  onReviewTransfer,
}) => {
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
    const wastageUnits = filteredExpiry.reduce((s, e) => s + e.projectedWastageUnits, 0);
    const wastageValue = filteredExpiry.reduce((s, e) => s + e.projectedWastageCost, 0);
    const surplusUnits = filteredPredictions.reduce((s, p) => {
      const buf = Math.max(p.minimumStockLevel, Math.ceil(p.avgDailyConsumption * 10));
      return s + Math.max(0, p.currentStock - buf);
    }, 0);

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
      wastageUnits,
      wastageValue,
      surplusUnits,
      pendingTransfersCount: filteredTransfers.length,
      procurementCount: filteredProcurement.length,
    };
  }, [
    filteredPredictions,
    filteredExpiry,
    filteredTransfers.length,
    filteredProcurement.length,
    selectedFacilityFilter,
    state.facilities,
    intel.kpis.totalFacilities,
    intel.kpis.totalMedicines,
  ]);

  // Chart 1: Shortage Risk Distribution
  const riskChartData = useMemo(() => {
    const counts = { Critical: 0, High: 0, Medium: 0, Low: 0 };
    for (const p of filteredPredictions) counts[p.riskLevel]++;
    return [
      { name: 'Critical', count: counts.Critical, color: '#DC2626' },
      { name: 'High (Low Stock)', count: counts.High, color: '#D97706' },
      { name: 'Medium', count: counts.Medium, color: '#007FFF' },
      { name: 'Low (Healthy)', count: counts.Low, color: '#4F7942' },
    ];
  }, [filteredPredictions]);

  // Chart 2: Facility-Wise Stock vs Safety Threshold
  const facilityChartData = useMemo(() => {
    return state.facilities.map((fac) => {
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
  }, [state.facilities, intel.predictions]);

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

  const topRecommendations = filteredTransfers.slice(0, 4);
  const criticalPredictions = filteredPredictions
    .filter((p) => p.riskLevel === 'Critical' || p.riskLevel === 'High')
    .slice(0, 5);
  const topProcurement = filteredProcurement.slice(0, 3);

  const isNetworkEmpty =
    state.facilities.length === 0 || state.medicines.length === 0 || state.batches.length === 0;

  return (
    <div className="space-y-6">
      {isNetworkEmpty && (
        <section className="bg-white border border-[#DDE6DD] rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#4F7942]">
              <Building2 className="w-4 h-4" aria-hidden="true" />
              <span>Ready for Real Healthcare Supply Data</span>
            </div>
            <h2 className="font-display text-base font-bold text-[#171717]">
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

      {/* Primary KPI Summary Strip (8 Core Metrics) */}
      <section aria-label="Network supply key metrics" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('inventory')}
          className="text-left bg-white border border-[#DDE6DD] hover:border-[#4F7942]/60 rounded-xl p-4 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-[#718096]">
            <span>Network Inventory Health</span>
            <ShieldCheck className="w-4 h-4 text-[#4F7942]" aria-hidden="true" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-semibold text-[#171717] tabular-nums">
              {scopedMetrics.healthPercent}%
            </span>
            <span className="text-xs text-[#4F7942] font-medium">
              · {scopedMetrics.facilitiesCount} {scopedMetrics.facilitiesCount === 1 ? 'facility' : 'facilities'}
            </span>
          </div>
          <p className="mt-1.5 text-xs text-[#718096] font-mono tabular-nums">
            {scopedMetrics.medicinesCount} medicines · {scopedMetrics.totalUnits.toLocaleString()} units
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('predictions')}
          className="text-left bg-white border border-[#DDE6DD] hover:border-[#DC2626]/50 rounded-xl p-4 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-[#718096]">
            <span>Critical Stockouts & Low Stock</span>
            <AlertTriangle className="w-4 h-4 text-[#DC2626]" aria-hidden="true" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-semibold text-[#B91C1C] tabular-nums">
              {scopedMetrics.criticalCount}
            </span>
            <span className="text-xs text-[#B45309] font-medium tabular-nums">
              critical · {scopedMetrics.lowStockCount} low-stock
            </span>
          </div>
          <p className="mt-1.5 text-xs text-[#007FFF] font-medium inline-flex items-center gap-1">
            <span>Inspect AI predictions</span>
            <ArrowRight className="w-3 h-3" aria-hidden="true" />
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('expiry')}
          className="text-left bg-white border border-[#DDE6DD] hover:border-[#D97706]/50 rounded-xl p-4 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-[#718096]">
            <span>Expiring Batches (≤45d)</span>
            <Clock className="w-4 h-4 text-[#D97706]" aria-hidden="true" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-semibold text-[#B45309] tabular-nums">
              {scopedMetrics.expiringCount}
            </span>
            <span className="text-xs text-[#718096] font-mono tabular-nums">
              · {scopedMetrics.wastageUnits}u waste risk
            </span>
          </div>
          <p className="mt-1.5 text-xs text-[#718096] font-mono tabular-nums">
            Est. ${scopedMetrics.wastageValue.toLocaleString(undefined, { maximumFractionDigits: 0 })} preventable loss
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('redistribution')}
          className="text-left bg-white border border-[#DDE6DD] hover:border-[#007FFF]/50 rounded-xl p-4 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-[#718096]">
            <span>Surplus & Pending Transfers</span>
            <ArrowLeftRight className="w-4 h-4 text-[#007FFF]" aria-hidden="true" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-semibold text-[#0066CC] tabular-nums">
              {scopedMetrics.pendingTransfersCount}
            </span>
            <span className="text-xs text-[#4F7942] font-mono tabular-nums">
              · {scopedMetrics.surplusUnits} surplus units
            </span>
          </div>
          <p className="mt-1.5 text-xs text-[#4F7942] font-medium inline-flex items-center gap-1">
            <span>{scopedMetrics.procurementCount} procurement needs</span>
            <ArrowRight className="w-3 h-3" aria-hidden="true" />
          </p>
        </button>
      </section>

      {/* Primary Actionable Focal Section: AI Redistribution & Procurement Recommendations */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-8 bg-white border border-[#DDE6DD] rounded-xl overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-[#E5ECE5] flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#007FFF]" aria-hidden="true" />
                <h2 className="font-display text-base font-bold text-[#171717]">
                  Priority AI Redistribution Proposals
                </h2>
              </div>
              <p className="mt-0.5 text-xs text-[#718096]">
                Matched from 14-day consumption, FEFO shelf life, and safety reserves. Manual approval required.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('redistribution')}
              className="text-xs font-semibold text-[#4F7942] hover:text-[#3B5D31] inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Open Redistribution</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          {topRecommendations.length === 0 ? (
            <div className="p-8 text-center flex-1 flex flex-col items-center justify-center">
              <CheckCircle2 className="w-8 h-8 text-[#4F7942] mx-auto mb-2" aria-hidden="true" />
              <p className="text-sm font-semibold text-[#171717]">
                All recommended transfers have been resolved
              </p>
              <p className="mt-1 text-xs text-[#718096]">
                Connected facilities currently have no unaddressed shortage-to-surplus transfer proposals.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#EBF0EB]">
              {topRecommendations.map((prop) => (
                <div
                  key={prop.id}
                  className="px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-[#FAFDF9] transition-colors"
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
                      <span>From: {prop.fromFacilityShortName} ({prop.fromCurrentStock} → {prop.fromPostTransferStock})</span>
                      <span aria-hidden="true">/</span>
                      <span>To: {prop.toFacilityShortName} ({prop.toDaysRemainingBefore}d → {prop.toDaysRemainingAfter}d coverage)</span>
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
        </div>

        {/* AI Procurement Recommendations Card */}
        <div className="xl:col-span-4 bg-white border border-[#DDE6DD] rounded-xl flex flex-col overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E5ECE5] flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-sm font-bold text-[#171717]">
                AI Procurement Recommendations
              </h2>
              <p className="text-xs text-[#718096]">
                Lead-time adjusted reorder triggers
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('procurement')}
              className="text-xs font-semibold text-[#007FFF] hover:text-[#0066CC] cursor-pointer whitespace-nowrap"
            >
              View All ({scopedMetrics.procurementCount})
            </button>
          </div>

          <div className="divide-y divide-[#EEF2EE] flex-1">
            {topProcurement.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#718096]">
                All tracked medicines are above reorder points.
              </div>
            ) : (
              topProcurement.map((rec) => (
                <div key={rec.key} className="p-4 space-y-1.5 hover:bg-[#FAFDF9]">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <RiskIndicator level={rec.priority} />
                    <span className="font-mono text-[11px] text-[#718096] tabular-nums">
                      Order by {rec.suggestedReorderDate}
                    </span>
                  </div>
                  <div className="text-xs font-semibold text-[#171717]">{rec.medicineName}</div>
                  <div className="text-[11px] text-[#4B5563]">
                    {rec.facilityShortName} · Stock {rec.currentStock} (+{rec.pendingIncoming} in)
                  </div>
                  <div className="flex items-center justify-between pt-1 text-[11px] font-mono tabular-nums">
                    <span className="text-[#0066CC] font-semibold">
                      Suggest: +{rec.recommendedQuantity} {rec.unit}
                    </span>
                    <span className="text-[#171717] font-semibold">
                      ${rec.estimatedCost.toFixed(2)}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="p-4 border-t border-[#E5ECE5] bg-[#FAFDF9]">
            <button
              type="button"
              onClick={() => onNavigate('procurement')}
              className="w-full h-9 px-3 text-xs font-semibold text-white bg-[#007FFF] hover:bg-[#0066CC] rounded-lg inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <ShoppingCart className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Open Procurement Queue</span>
            </button>
          </div>
        </div>
      </section>

      {/* Analytics Visualisations Grid (3 Charts) */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Shortage Risk Distribution */}
        <div className="bg-white border border-[#DDE6DD] rounded-xl p-5 flex flex-col">
          <div className="mb-4">
            <h3 className="font-display text-sm font-bold text-[#171717]">
              Stockout Risk Visualisation
            </h3>
            <p className="text-xs text-[#718096]">
              Facility-medicine pairs by predicted stockout horizon
            </p>
          </div>
          <div className="h-[210px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={riskChartData}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 4, bottom: 4 }}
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
                  width={102}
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
                <Bar dataKey="count" name="Items" radius={[0, 4, 4, 0]} barSize={22}>
                  {riskChartData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Facility-Wise Stock vs Safety Threshold */}
        <div className="bg-white border border-[#DDE6DD] rounded-xl p-5 flex flex-col">
          <div className="mb-4">
            <h3 className="font-display text-sm font-bold text-[#171717]">
              Inventory Health by Facility
            </h3>
            <p className="text-xs text-[#718096]">
              Available units compared to combined safety stock thresholds
            </p>
          </div>
          <div className="h-[210px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={facilityChartData}
                margin={{ top: 4, right: 10, left: -12, bottom: 4 }}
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
                <Bar dataKey="stock" name="Available Stock" fill="#4F7942" radius={[4, 4, 0, 0]} barSize={18} />
                <Bar dataKey="safety" name="Safety Threshold" fill="#007FFF" radius={[4, 4, 0, 0]} barSize={18} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Expiry Monitoring Chart */}
        <div className="bg-white border border-[#DDE6DD] rounded-xl p-5 flex flex-col">
          <div className="mb-4">
            <h3 className="font-display text-sm font-bold text-[#171717]">
              Batch Expiry Monitoring (FEFO)
            </h3>
            <p className="text-xs text-[#718096]">
              Active medicine batches grouped by remaining shelf life
            </p>
          </div>
          <div className="h-[210px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={expiryBuckets}
                margin={{ top: 4, right: 10, left: -16, bottom: 4 }}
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
                <Bar dataKey="batches" name="Batches" radius={[4, 4, 0, 0]} barSize={28}>
                  {expiryBuckets.map((entry) => (
                    <Cell key={entry.bucket} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Bottom Split: Urgent Stockout Watchlist & Recent System Activity */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white border border-[#DDE6DD] rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E5ECE5] flex items-center justify-between">
            <div>
              <h3 className="font-display text-sm font-bold text-[#171717]">
                Imminent Shortage Watchlist
              </h3>
              <p className="text-xs text-[#718096]">
                Lowest days of inventory remaining across facilities
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('predictions')}
              className="text-xs font-semibold text-[#007FFF] hover:text-[#0066CC] cursor-pointer whitespace-nowrap"
            >
              View All Predictions
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E5ECE5] text-[11px] font-semibold text-[#718096] bg-[#FAFDF9]">
                  <th className="py-2.5 px-4">Medicine</th>
                  <th className="py-2.5 px-3">Facility</th>
                  <th className="py-2.5 px-3 text-right">Stock</th>
                  <th className="py-2.5 px-3 text-right">Daily Use</th>
                  <th className="py-2.5 px-3 text-right">Days Left</th>
                  <th className="py-2.5 px-4">Risk</th>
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
                      {p.avgDailyConsumption}/d
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-[#171717]">
                      {p.daysRemaining}d
                    </td>
                    <td className="py-2.5 px-4">
                      <RiskIndicator level={p.riskLevel} />
                    </td>
                  </tr>
                ))}
                {criticalPredictions.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-xs text-[#718096]">
                      No critical or high shortage risks in the selected scope.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Recent System Activity & Quick Links */}
        <div className="lg:col-span-5 bg-white border border-[#DDE6DD] rounded-xl flex flex-col">
          <div className="px-5 py-4 border-b border-[#E5ECE5] flex items-center justify-between">
            <div>
              <h3 className="font-display text-sm font-bold text-[#171717]">
                Recent Network Activity
              </h3>
              <p className="text-xs text-[#718096]">
                Audited approvals, stock adjustments, and procurement events
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className="text-xs font-semibold text-[#4F7942] hover:text-[#3B5D31] cursor-pointer whitespace-nowrap"
            >
              Audit Log
            </button>
          </div>

          <div className="divide-y divide-[#EEF2EE] flex-1">
            {state.auditLogs.slice(0, 5).map((log) => (
              <div key={log.id} className="px-5 py-3">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[#171717]">{log.actionType}</span>
                  <span className="font-mono text-[11px] text-[#718096] tabular-nums">
                    {new Date(log.timestamp).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-[#374151]">{log.targetSummary}</p>
                <p className="mt-0.5 text-[11px] text-[#718096]">
                  {log.actorName} · {log.actorRole}
                </p>
              </div>
            ))}
          </div>

          <div className="p-4 border-t border-[#E5ECE5] bg-[#FAFDF9] grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => onNavigate('inventory')}
              className="px-2.5 py-2 text-xs font-semibold text-[#171717] bg-white border border-[#D4DFD4] hover:border-[#4F7942] rounded-lg inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Package className="w-3.5 h-3.5 text-[#4F7942]" aria-hidden="true" />
              <span>Stock</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('predictions')}
              className="px-2.5 py-2 text-xs font-semibold text-[#171717] bg-white border border-[#D4DFD4] hover:border-[#007FFF] rounded-lg inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <TrendingDown className="w-3.5 h-3.5 text-[#007FFF]" aria-hidden="true" />
              <span>Forecasts</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className="px-2.5 py-2 text-xs font-semibold text-[#171717] bg-white border border-[#D4DFD4] hover:border-[#4F7942] rounded-lg inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Building2 className="w-3.5 h-3.5 text-[#4F7942]" aria-hidden="true" />
              <span>Facilities</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
