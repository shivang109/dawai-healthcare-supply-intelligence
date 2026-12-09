import React, { useMemo, useState } from 'react';
import {
  ComposedChart,
  Area,
  Line,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { Sparkles, Loader2, AlertCircle, ArrowRight, Search, ArrowUpDown, Info } from 'lucide-react';
import { ModuleId, RiskLevel, StockoutPrediction } from '../types/dawai';
import { NetworkIntelligence } from '../engine/supplyIntelligence';
import { RiskIndicator } from './StatusText';
import { MarkdownText } from './ui/MarkdownText';
import { PaginationBar } from './ui/PaginationBar';
import { apiFetch } from '../services/apiClient';

interface PredictionsViewProps {
  intel: NetworkIntelligence;
  selectedFacilityFilter: string;
  onNavigate: (module: ModuleId) => void;
}

type SortKey = 'risk' | 'days' | 'confidence' | 'stock';
const RISK_RANK: Record<RiskLevel, number> = { Critical: 0, High: 1, Medium: 2, Low: 3 };
const PAGE_SIZE = 10;

export const PredictionsView: React.FC<PredictionsViewProps> = ({
  intel,
  selectedFacilityFilter,
  onNavigate,
}) => {
  const [riskFilter, setRiskFilter] = useState<'All' | RiskLevel>('All');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('risk');
  const [sortAsc, setSortAsc] = useState(true);
  const [page, setPage] = useState(1);
  const [selectedKey, setSelectedKey] = useState<string>(
    intel.predictions[0]?.key ?? ''
  );
  const [aiBriefings, setAiBriefings] = useState<Record<string, string>>({});
  const [loadingKey, setLoadingKey] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = intel.predictions.filter((p) => {
      if (selectedFacilityFilter !== 'all' && p.facilityId !== selectedFacilityFilter) {
        return false;
      }
      if (riskFilter !== 'All' && p.riskLevel !== riskFilter) return false;
      if (
        q &&
        !p.medicineName.toLowerCase().includes(q) &&
        !(p.scenarioAlias?.toLowerCase().includes(q) ?? false) &&
        !p.facilityName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      let cmp = 0;
      if (sortBy === 'risk') {
        cmp = RISK_RANK[a.riskLevel] - RISK_RANK[b.riskLevel] || a.daysRemaining - b.daysRemaining;
      } else if (sortBy === 'days') {
        cmp = a.daysRemaining - b.daysRemaining;
      } else if (sortBy === 'confidence') {
        cmp = a.confidencePercent - b.confidencePercent;
      } else if (sortBy === 'stock') {
        cmp = a.currentStock - b.currentStock;
      }
      return sortAsc ? cmp : -cmp;
    });
  }, [intel.predictions, selectedFacilityFilter, riskFilter, search, sortBy, sortAsc]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginated = useMemo(
    () => filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filtered, safePage]
  );

  const activePrediction: StockoutPrediction | undefined =
    filtered.find((p) => p.key === selectedKey) ?? filtered[0];

  const toggleSort = (field: SortKey) => {
    if (sortBy === field) {
      setSortAsc((s) => !s);
    } else {
      setSortBy(field);
      setSortAsc(true);
    }
    setPage(1);
  };

  const handleGenerateBriefing = async (pred: StockoutPrediction) => {
    setLoadingKey(pred.key);
    setErrorMsg(null);
    try {
      const siblingFacilities = intel.predictions
        .filter((p) => p.medicineId === pred.medicineId)
        .map((p) => ({
          facility: p.facilityName,
          stock: p.currentStock,
          safetyMin: p.minimumStockLevel,
          avgDaily: p.avgDailyConsumption,
          daysRemaining: p.daysRemaining,
          risk: p.riskLevel,
        }));

      const res = await apiFetch('/api/ai/explain', {
        method: 'POST',
        body: JSON.stringify({
          topic: `Stockout risk analysis for ${pred.medicineName} at ${pred.facilityName}`,
          itemData: {
            facility: pred.facilityName,
            medicine: pred.medicineName,
            currentStock: pred.currentStock,
            unit: pred.unit,
            minimumSafetyStock: pred.minimumStockLevel,
            avgDailyConsumption: pred.avgDailyConsumption,
            daysRemaining: pred.daysRemaining,
            adjustedDaysRemaining: pred.adjustedDaysRemaining,
            incomingBeforeStockout: pred.incomingBeforeStockout,
            predictedStockoutDate: pred.predictedStockoutDate,
            supplierLeadTimeDays: pred.supplierLeadTimeDays,
            riskLevel: pred.riskLevel,
            confidencePercent: pred.confidencePercent,
            dataSufficiency: pred.dataSufficiency,
          },
          networkSummary: {
            networkStockForThisMedicine: siblingFacilities,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to generate AI briefing.');
      }
      setAiBriefings((prev) => ({ ...prev, [pred.key]: data.briefing }));
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to reach AI service.');
    } finally {
      setLoadingKey(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Filter Bar */}
      <div className="bg-white border border-[#DDE6DD] rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h2 className="font-editorial text-lg text-[#171717]">
            Predictive Stockout Intelligence
          </h2>
          <p className="text-xs text-[#718096]">
            14-day moving average blended with exponential smoothing (α = 0.30), incoming PO pipeline, and supplier lead-time checks.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[190px]">
            <Search
              className="w-3.5 h-3.5 text-[#718096] absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Filter medicine or facility..."
              aria-label="Filter predictions"
              className="w-full h-8.5 pl-8 pr-3 text-xs bg-[#FAFDF9] border border-[#D4DFD4] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4F7942]/30"
            />
          </div>

          <div className="flex items-center gap-1 p-0.5 bg-[#F1F5F1] rounded-lg">
            {(['All', 'Critical', 'High', 'Medium', 'Low'] as const).map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => {
                  setRiskFilter(lvl);
                  setPage(1);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  riskFilter === lvl
                    ? 'bg-white text-[#171717] shadow-xs'
                    : 'text-[#718096] hover:text-[#171717]'
                }`}
              >
                {lvl}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Interactive Forecast & Explainability Panel */}
      {activePrediction && (
        <section className="bg-white border border-[#DDE6DD] rounded-xl p-5 grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 flex flex-col">
            <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <RiskIndicator level={activePrediction.riskLevel} />
                  <span className="text-[#CBD5CE]" aria-hidden="true">·</span>
                  <span className="text-[#718096]">{activePrediction.facilityName}</span>
                  {activePrediction.dataSufficiency !== 'sufficient' && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#FFFBEB] border border-[#FDE68A] text-[10px] font-semibold text-[#B45309]">
                      <Info className="w-3 h-3" />
                      {activePrediction.dataSufficiency === 'insufficient'
                        ? 'Insufficient History'
                        : 'Limited History'}
                    </span>
                  )}
                  {activePrediction.demandTrend === 'Surging' && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#FEF2F2] border border-[#FECACA] text-[10px] font-semibold text-[#B91C1C]">
                      Demand Surge
                    </span>
                  )}
                </div>
                <h3 className="mt-1 font-editorial text-xl sm:text-2xl text-[#171717]">
                  {activePrediction.medicineName}
                  {activePrediction.scenarioAlias ? ` (${activePrediction.scenarioAlias})` : ''}
                </h3>
              </div>
              <div className="text-right tabular-nums">
                <div className="text-xs text-[#718096]">Predicted Stockout</div>
                <div className="text-sm font-semibold text-[#171717]">
                  {activePrediction.predictedStockoutDate}{' '}
                  {activePrediction.daysRemaining < 999
                    ? `(${activePrediction.daysRemaining}d)`
                    : ''}
                </div>
                {activePrediction.incomingBeforeStockout > 0 && (
                  <div className="text-[11px] text-[#4F7942]">
                    With +{activePrediction.incomingBeforeStockout} incoming: {activePrediction.adjustedDaysRemaining}d
                  </div>
                )}
              </div>
            </div>

            <div className="h-[230px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  data={activePrediction.forecastSeries}
                  margin={{ top: 6, right: 12, left: -12, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#EBF0EB" />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 10, fill: '#718096' }}
                    interval={3}
                    axisLine={{ stroke: '#DDE6DD' }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#718096' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '8px',
                      border: '1px solid #DDE6DD',
                      fontSize: '12px',
                    }}
                  />
                  <Bar
                    dataKey="actualConsumption"
                    name="Daily Dispensed"
                    fill="#94A3B8"
                    barSize={10}
                    radius={[2, 2, 0, 0]}
                  />
                  <Area
                    type="monotone"
                    dataKey="projectedStock"
                    name="Projected Stock"
                    stroke="#007FFF"
                    fill="#007FFF"
                    fillOpacity={0.14}
                    strokeWidth={2}
                  />
                  <Line
                    type="monotone"
                    dataKey="safetyStock"
                    name="Safety Stock"
                    stroke="#DC2626"
                    strokeDasharray="5 4"
                    dot={false}
                    strokeWidth={1.8}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-4 text-[11px] text-[#718096]">
              <span>Grey bars: 14-day actual daily usage</span>
              <span aria-hidden="true">·</span>
              <span className="text-[#0066CC]">Blue curve: 14-day projected stock (incl. ordered PO arrivals)</span>
              <span aria-hidden="true">·</span>
              <span className="text-[#B91C1C]">Dashed red line: Safety threshold ({activePrediction.minimumStockLevel} {activePrediction.unit})</span>
            </div>
          </div>

          <div className="lg:col-span-5 flex flex-col justify-between border-t lg:border-t-0 lg:border-l border-[#E5ECE5] pt-4 lg:pt-0 lg:pl-6 space-y-4">
            <div>
              <h4 className="font-editorial text-base text-[#171717]">
                Explainable Risk Analysis
              </h4>
              <p className="mt-1.5 text-xs text-[#374151] leading-relaxed">
                {activePrediction.explanation}
              </p>

              <div className="mt-3 pt-3 border-t border-[#EEF2EE]">
                <div className="text-[11px] font-semibold text-[#718096] mb-1.5">
                  Underlying Data & Assumptions
                </div>
                <ul className="space-y-1 text-xs text-[#4B5563]">
                  {activePrediction.assumptions.map((a, i) => (
                    <li key={i} className="leading-snug">
                      — {a}
                    </li>
                  ))}
                  <li className="leading-snug">
                    — Statistical forecast confidence:{' '}
                    <span className="font-mono font-semibold text-[#171717]">
                      {activePrediction.confidencePercent}%
                    </span>{' '}
                    ({activePrediction.historyDaysCount} days history)
                  </li>
                </ul>
              </div>
            </div>

            <div className="space-y-2.5">
              {errorMsg && (
                <div className="p-2.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B] flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {aiBriefings[activePrediction.key] && (
                <div className="p-3.5 rounded-lg bg-[#EBF5FF] border border-[#BFDBFE] text-xs text-[#1E3A5F]">
                  <div className="font-semibold text-[#0066CC] mb-1.5">
                    DAWAI Decision Intelligence Briefing
                  </div>
                  <MarkdownText content={aiBriefings[activePrediction.key]} />
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={loadingKey === activePrediction.key}
                  onClick={() => handleGenerateBriefing(activePrediction)}
                  className="px-3.5 py-2 text-xs font-semibold text-white bg-[#007FFF] hover:bg-[#0066CC] disabled:opacity-60 rounded-lg inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  {loadingKey === activePrediction.key ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {aiBriefings[activePrediction.key]
                      ? 'Refresh AI Briefing'
                      : 'Generate AI Briefing'}
                  </span>
                </button>

                {(activePrediction.riskLevel === 'Critical' ||
                  activePrediction.riskLevel === 'High') && (
                  <button
                    type="button"
                    onClick={() => onNavigate('redistribution')}
                    className="px-3.5 py-2 text-xs font-semibold text-[#4F7942] bg-[#EDF4EB] hover:bg-[#DFECDC] rounded-lg inline-flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    <span>Check Redistribution</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Predictions Ledger Table */}
      <div className="bg-white border border-[#DDE6DD] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E5ECE5] bg-[#FAFDF9] text-[11px] font-semibold text-[#718096]">
                <th className="py-3 px-4">Medicine</th>
                <th className="py-3 px-3">Facility</th>
                <th
                  className="py-3 px-3 text-right"
                  aria-sort={sortBy === 'stock' ? (sortAsc ? 'ascending' : 'descending') : 'none'}
                >
                  <button
                    type="button"
                    onClick={() => toggleSort('stock')}
                    className="inline-flex items-center gap-1 hover:text-[#171717] cursor-pointer ml-auto"
                  >
                    <span>Current Stock</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-3 text-right">Avg Daily Use</th>
                <th
                  className="py-3 px-3 text-right"
                  aria-sort={sortBy === 'days' ? (sortAsc ? 'ascending' : 'descending') : 'none'}
                >
                  <button
                    type="button"
                    onClick={() => toggleSort('days')}
                    className="inline-flex items-center gap-1 hover:text-[#171717] cursor-pointer ml-auto"
                  >
                    <span>Days Left</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-3 text-right">Est. Stockout Date</th>
                <th
                  className="py-3 px-3 text-right"
                  aria-sort={sortBy === 'confidence' ? (sortAsc ? 'ascending' : 'descending') : 'none'}
                >
                  <button
                    type="button"
                    onClick={() => toggleSort('confidence')}
                    className="inline-flex items-center gap-1 hover:text-[#171717] cursor-pointer ml-auto"
                  >
                    <span>Confidence</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th
                  className="py-3 px-3"
                  aria-sort={sortBy === 'risk' ? (sortAsc ? 'ascending' : 'descending') : 'none'}
                >
                  <button
                    type="button"
                    onClick={() => toggleSort('risk')}
                    className="inline-flex items-center gap-1 hover:text-[#171717] cursor-pointer"
                  >
                    <span>Risk Level</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-4">Recommended Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF2EE] text-xs">
              {paginated.map((p) => {
                const isSelected = activePrediction?.key === p.key;
                return (
                  <tr
                    key={p.key}
                    onClick={() => {
                      setSelectedKey(p.key);
                      setErrorMsg(null);
                    }}
                    className={`cursor-pointer transition-colors ${
                      isSelected ? 'bg-[#EDF4EB]/70' : 'hover:bg-[#F7FAF7]'
                    }`}
                  >
                    <td className="py-3 px-4 font-semibold text-[#171717]">
                      {p.medicineName}
                      {p.scenarioAlias && (
                        <span className="ml-1.5 text-[11px] font-normal text-[#4F7942]">
                          ({p.scenarioAlias})
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-[#374151]">{p.facilityShortName}</td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-[#171717]">
                      {p.currentStock} {p.unit}
                      {(p.pendingIncomingTransfers > 0 || p.pendingPurchaseOrders > 0) && (
                        <div className="text-[10px] text-[#0066CC]">
                          +{p.pendingIncomingTransfers + p.pendingPurchaseOrders} incoming
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-[#4B5563]">
                      {p.avgDailyConsumption > 0 ? `${p.avgDailyConsumption}/d` : 'No data'}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-[#171717]">
                      {p.daysRemaining >= 999 ? '—' : `${p.daysRemaining}d`}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-[#374151]">
                      {p.predictedStockoutDate}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-[#4B5563]">
                      {p.confidencePercent}%
                    </td>
                    <td className="py-3 px-3">
                      <RiskIndicator level={p.riskLevel} />
                    </td>
                    <td className="py-3 px-4 text-[#4B5563] max-w-[260px]">
                      {p.recommendedAction}
                    </td>
                  </tr>
                );
              })}
              {paginated.length === 0 && (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-xs text-[#718096]">
                    {intel.predictions.length === 0
                      ? 'Insufficient data: add facilities, medicines, stock batches, and daily dispensing logs to generate stockout predictions.'
                      : 'No predictions match the active filter.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <PaginationBar
          currentPage={safePage}
          totalItems={filtered.length}
          pageSize={PAGE_SIZE}
          onPageChange={setPage}
        />
      </div>
    </div>
  );
};
