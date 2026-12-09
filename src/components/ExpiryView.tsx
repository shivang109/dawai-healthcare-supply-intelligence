import React, { useMemo, useState } from 'react';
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
import { ArrowLeftRight, Clock, AlertTriangle, Search, ArrowUpDown } from 'lucide-react';
import { ExpiryRiskItem } from '../types/dawai';
import { NetworkIntelligence } from '../engine/supplyIntelligence';
import { RiskIndicator } from './StatusText';
import { PaginationBar } from './ui/PaginationBar';

interface ExpiryViewProps {
  intel: NetworkIntelligence;
  selectedFacilityFilter: string;
  onProposeFefoTransfer: (item: ExpiryRiskItem) => void;
}

type SortField = 'shelfLife' | 'wastage' | 'available';
const PAGE_SIZE = 12;

export const ExpiryView: React.FC<ExpiryViewProps> = ({
  intel,
  selectedFacilityFilter,
  onProposeFefoTransfer,
}) => {
  const [horizonFilter, setHorizonFilter] = useState<'all' | '45' | 'wastage'>('all');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<SortField>('shelfLife');
  const [sortAsc, setSortAsc] = useState(true);
  const [page, setPage] = useState(1);

  const scopedAll = useMemo(() => {
    if (selectedFacilityFilter === 'all') return intel.expiryRisks;
    return intel.expiryRisks.filter((e) => e.facilityId === selectedFacilityFilter);
  }, [intel.expiryRisks, selectedFacilityFilter]);

  const timelineData = useMemo(() => {
    const windows = [
      { window: 'Expired / ≤15d', batches: 0, wastageUnits: 0, color: '#991B1B' },
      { window: '16–30 Days', batches: 0, wastageUnits: 0, color: '#DC2626' },
      { window: '31–45 Days', batches: 0, wastageUnits: 0, color: '#D97706' },
      { window: '46–90 Days', batches: 0, wastageUnits: 0, color: '#007FFF' },
      { window: '> 90 Days', batches: 0, wastageUnits: 0, color: '#4F7942' },
    ];
    for (const item of scopedAll) {
      const idx =
        item.remainingShelfLifeDays <= 15
          ? 0
          : item.remainingShelfLifeDays <= 30
          ? 1
          : item.remainingShelfLifeDays <= 45
          ? 2
          : item.remainingShelfLifeDays <= 90
          ? 3
          : 4;
      windows[idx].batches += 1;
      windows[idx].wastageUnits += item.projectedWastageUnits;
    }
    return windows;
  }, [scopedAll]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = scopedAll.filter((item) => {
      if (horizonFilter === '45' && item.remainingShelfLifeDays > 45) return false;
      if (horizonFilter === 'wastage' && item.projectedWastageUnits <= 0) return false;
      if (
        q &&
        !item.medicineName.toLowerCase().includes(q) &&
        !item.batchNumber.toLowerCase().includes(q) &&
        !item.facilityName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      let cmp = 0;
      if (sortBy === 'shelfLife') {
        cmp = a.remainingShelfLifeDays - b.remainingShelfLifeDays;
      } else if (sortBy === 'wastage') {
        cmp = a.projectedWastageUnits - b.projectedWastageUnits;
      } else if (sortBy === 'available') {
        cmp = a.availableQuantity - b.availableQuantity;
      }
      return sortAsc ? cmp : -cmp;
    });
  }, [scopedAll, horizonFilter, search, sortBy, sortAsc]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginated = useMemo(
    () => filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filtered, safePage]
  );

  const toggleSort = (field: SortField) => {
    if (sortBy === field) {
      setSortAsc((s) => !s);
    } else {
      setSortBy(field);
      setSortAsc(field === 'shelfLife');
    }
    setPage(1);
  };

  const totalWastageUnits = filtered.reduce((s, e) => s + e.projectedWastageUnits, 0);
  const totalWastageValue = filtered.reduce((s, e) => s + e.projectedWastageCost, 0);
  const imminentCount = filtered.filter((e) => e.remainingShelfLifeDays <= 45).length;

  return (
    <div className="space-y-5">
      {/* FEFO Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-[#DDE6DD] rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-[#718096]">
            <span>Batches Expiring ≤ 45 Days</span>
            <Clock className="w-4 h-4 text-[#D97706]" aria-hidden="true" />
          </div>
          <div className="mt-2 text-2xl font-bold text-[#B45309] tabular-nums">
            {imminentCount}
          </div>
          <p className="mt-1 text-xs text-[#718096]">Prioritized under FEFO dispensing rules</p>
        </div>

        <div className="bg-white border border-[#DDE6DD] rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-[#718096]">
            <span>Projected Unconsumed Wastage</span>
            <AlertTriangle className="w-4 h-4 text-[#DC2626]" aria-hidden="true" />
          </div>
          <div className="mt-2 text-2xl font-bold text-[#B91C1C] tabular-nums">
            {totalWastageUnits} units
          </div>
          <p className="mt-1 text-xs text-[#718096]">
            Stock exceeding estimated local usage before expiry
          </p>
        </div>

        <div className="bg-white border border-[#DDE6DD] rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-[#718096]">
            <span>Preventable Wastage Value</span>
            <ArrowLeftRight className="w-4 h-4 text-[#4F7942]" aria-hidden="true" />
          </div>
          <div className="mt-2 text-2xl font-bold text-[#171717] tabular-nums">
            ${totalWastageValue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <p className="mt-1 text-xs text-[#4F7942]">
            Recoverable through inter-facility redistribution
          </p>
        </div>
      </div>

      {/* Expiry Timeline Visualisation */}
      <section className="bg-white border border-[#DDE6DD] rounded-xl p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-editorial text-lg text-[#171717]">
              Network Batch Expiry Timeline
            </h2>
            <p className="text-xs text-[#718096]">
              Distribution of active batches and projected unconsumed wastage across shelf-life horizons
            </p>
          </div>
        </div>
        <div className="h-[190px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={timelineData} margin={{ top: 6, right: 12, left: -12, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#EBF0EB" vertical={false} />
              <XAxis
                dataKey="window"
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
              <Bar dataKey="batches" name="Active Batches" radius={[4, 4, 0, 0]} barSize={28}>
                {timelineData.map((entry) => (
                  <Cell key={entry.window} fill={entry.color} />
                ))}
              </Bar>
              <Bar dataKey="wastageUnits" name="Wastage Risk (Units)" fill="#171717" radius={[4, 4, 0, 0]} barSize={18} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Filter Bar */}
      <div className="bg-white border border-[#DDE6DD] rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="relative min-w-[220px] max-w-sm flex-1">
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
            placeholder="Search batch #, medicine, facility..."
            aria-label="Search expiring batches"
            className="w-full h-9 pl-8.5 pr-3 text-xs bg-[#FAFDF9] border border-[#D4DFD4] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4F7942]/30"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1 p-0.5 bg-[#F1F5F1] rounded-lg">
          <button
            type="button"
            onClick={() => {
              setHorizonFilter('all');
              setPage(1);
            }}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              horizonFilter === 'all'
                ? 'bg-white text-[#171717] shadow-xs'
                : 'text-[#718096] hover:text-[#171717]'
            }`}
          >
            All Active Batches
          </button>
          <button
            type="button"
            onClick={() => {
              setHorizonFilter('45');
              setPage(1);
            }}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              horizonFilter === '45'
                ? 'bg-white text-[#171717] shadow-xs'
                : 'text-[#718096] hover:text-[#171717]'
            }`}
          >
            Expiring ≤ 45 Days
          </button>
          <button
            type="button"
            onClick={() => {
              setHorizonFilter('wastage');
              setPage(1);
            }}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              horizonFilter === 'wastage'
                ? 'bg-white text-[#171717] shadow-xs'
                : 'text-[#718096] hover:text-[#171717]'
            }`}
          >
            Wastage Risk Only
          </button>
        </div>
      </div>

      {/* FEFO Expiry Table */}
      <div className="bg-white border border-[#DDE6DD] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E5ECE5] bg-[#FAFDF9] text-[11px] font-semibold text-[#718096]">
                <th className="py-3 px-4">Medicine & Batch</th>
                <th className="py-3 px-3">Facility</th>
                <th
                  className="py-3 px-3 text-right"
                  aria-sort={sortBy === 'available' ? (sortAsc ? 'ascending' : 'descending') : 'none'}
                >
                  <button
                    type="button"
                    onClick={() => toggleSort('available')}
                    className="inline-flex items-center gap-1 hover:text-[#171717] cursor-pointer ml-auto"
                  >
                    <span>Available</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-3 text-right">Expiry Date</th>
                <th
                  className="py-3 px-3 text-right"
                  aria-sort={sortBy === 'shelfLife' ? (sortAsc ? 'ascending' : 'descending') : 'none'}
                >
                  <button
                    type="button"
                    onClick={() => toggleSort('shelfLife')}
                    className="inline-flex items-center gap-1 hover:text-[#171717] cursor-pointer ml-auto"
                  >
                    <span>Shelf Life</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-3 text-right">Est. Use Before Expiry</th>
                <th
                  className="py-3 px-3 text-right"
                  aria-sort={sortBy === 'wastage' ? (sortAsc ? 'ascending' : 'descending') : 'none'}
                >
                  <button
                    type="button"
                    onClick={() => toggleSort('wastage')}
                    className="inline-flex items-center gap-1 hover:text-[#171717] cursor-pointer ml-auto"
                  >
                    <span>Projected Wastage</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-3">Priority</th>
                <th className="py-3 px-4 text-right">FEFO Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF2EE] text-xs">
              {paginated.map((item) => (
                <tr key={item.batchId} className="hover:bg-[#F7FAF7]">
                  <td className="py-3 px-4">
                    <div className="font-semibold text-[#171717]">{item.medicineName}</div>
                    <div className="text-[11px] font-mono text-[#718096]">
                      {item.batchNumber} · FEFO #{item.fefoRank}
                    </div>
                  </td>
                  <td className="py-3 px-3 text-[#374151]">{item.facilityShortName}</td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-[#171717]">
                    {item.availableQuantity} {item.unit}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-[#374151]">
                    {item.expiryDate}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-[#171717]">
                    {item.remainingShelfLifeDays <= 0 ? 'Expired' : `${item.remainingShelfLifeDays}d`}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-[#4B5563]">
                    {item.estimatedConsumptionBeforeExpiry} {item.unit}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums">
                    {item.projectedWastageUnits > 0 ? (
                      <span className="font-semibold text-[#B91C1C]">
                        {item.projectedWastageUnits} {item.unit} (${item.projectedWastageCost.toFixed(0)})
                      </span>
                    ) : (
                      <span className="text-[#4F7942]">0 units</span>
                    )}
                  </td>
                  <td className="py-3 px-3">
                    <RiskIndicator level={item.severity} />
                  </td>
                  <td className="py-3 px-4 text-right">
                    {item.remainingShelfLifeDays > 0 && item.projectedWastageUnits > 0 ? (
                      <button
                        type="button"
                        onClick={() => onProposeFefoTransfer(item)}
                        className="px-3 py-1.5 text-[11px] font-semibold text-white bg-[#007FFF] hover:bg-[#0066CC] rounded-md transition-colors whitespace-nowrap cursor-pointer"
                      >
                        Propose FEFO Transfer
                      </button>
                    ) : (
                      <span className="text-[11px] text-[#718096]">{item.suggestedAction}</span>
                    )}
                  </td>
                </tr>
              ))}
              {paginated.length === 0 && (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-xs text-[#718096]">
                    No batches match this expiry filter.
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
