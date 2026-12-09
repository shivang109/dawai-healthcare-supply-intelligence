import React, { useMemo, useState } from 'react';
import {
  Search,
  Plus,
  ChevronDown,
  ChevronRight,
  SlidersHorizontal,
  ClipboardMinus,
  ArrowUpDown,
  Edit3,
  PackageOpen,
} from 'lucide-react';
import { DawaiAppState, MedicineBatch, ModuleId, RiskLevel } from '../types/dawai';
import { NetworkIntelligence } from '../engine/supplyIntelligence';
import { RiskIndicator } from './StatusText';
import { addDaysISO } from '../data/seedData';
import { Modal } from './ui/Modal';
import { PaginationBar } from './ui/PaginationBar';

interface InventoryViewProps {
  state: DawaiAppState;
  intel: NetworkIntelligence;
  selectedFacilityFilter: string;
  onNavigate: (module: ModuleId) => void;
  onAddMedicine: (payload: {
    code: string;
    name: string;
    category: string;
    unit: string;
    manufacturer: string;
    unitCost: number;
    supplierName: string;
    leadTimeDays: number;
    storageRequirement: string;
  }) => void;
  onAddBatch: (payload: {
    facilityId: string;
    medicineId: string;
    batchNumber: string;
    manufacturingDate: string;
    expiryDate: string;
    quantity: number;
    minimumStockLevel: number;
  }) => void;
  onAdjustBatchStock: (payload: {
    batchId: string;
    availableQuantity: number;
    reservedQuantity: number;
    reason: string;
  }) => void;
  onLogConsumption: (payload: {
    facilityId: string;
    medicineId: string;
    quantity: number;
  }) => void;
  onUpdateThreshold: (payload: {
    facilityId: string;
    medicineId: string;
    minimumStockLevel: number;
  }) => void;
}

type SortField = 'risk' | 'medicine' | 'available' | 'expiry';

const RISK_ORDER: Record<RiskLevel, number> = { Critical: 0, High: 1, Medium: 2, Low: 3 };
const PAGE_SIZE = 10;

export const InventoryView: React.FC<InventoryViewProps> = ({
  state,
  intel,
  selectedFacilityFilter,
  onNavigate,
  onAddMedicine,
  onAddBatch,
  onAdjustBatchStock,
  onLogConsumption,
  onUpdateThreshold,
}) => {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [riskFilter, setRiskFilter] = useState<'All' | RiskLevel>('All');
  const [sortBy, setSortBy] = useState<SortField>('risk');
  const [sortAsc, setSortAsc] = useState(true);
  const [page, setPage] = useState(1);
  const [expandedKey, setExpandedKey] = useState<string | null>(null);

  // Modals & validation
  const [showAddMedModal, setShowAddMedModal] = useState(false);
  const [medFormError, setMedFormError] = useState<string | null>(null);
  const [medCode, setMedCode] = useState('');
  const [medName, setMedName] = useState('');
  const [medCategory, setMedCategory] = useState('Antibiotics');
  const [medUnit, setMedUnit] = useState('packs');
  const [medManufacturer, setMedManufacturer] = useState('');
  const [medUnitCost, setMedUnitCost] = useState(10);
  const [medSupplier, setMedSupplier] = useState('');
  const [medLeadTime, setMedLeadTime] = useState(5);
  const [medStorage, setMedStorage] = useState('Room Temp (15–25°C)');

  const [showAddBatchModal, setShowAddBatchModal] = useState(false);
  const [batchFormError, setBatchFormError] = useState<string | null>(null);

  const [consumeTarget, setConsumeTarget] = useState<{
    facilityId: string;
    facilityName: string;
    medicineId: string;
    medicineName: string;
    unit: string;
    currentStock: number;
  } | null>(null);
  const [consumeError, setConsumeError] = useState<string | null>(null);

  const [thresholdTarget, setThresholdTarget] = useState<{
    facilityId: string;
    facilityName: string;
    medicineId: string;
    medicineName: string;
    unit: string;
    currentMin: number;
  } | null>(null);

  const [adjustTarget, setAdjustTarget] = useState<{
    batch: MedicineBatch;
    medicineName: string;
    unit: string;
    facilityName: string;
  } | null>(null);
  const [adjAvailable, setAdjAvailable] = useState(0);
  const [adjReserved, setAdjReserved] = useState(0);
  const [adjReason, setAdjReason] = useState('');
  const [adjError, setAdjError] = useState<string | null>(null);

  // Add Batch Form State
  const today = new Date();
  const [newFacId, setNewFacId] = useState(state.facilities[0]?.id ?? '');
  const [newMedId, setNewMedId] = useState(state.medicines[0]?.id ?? '');
  const [newBatchNumber, setNewBatchNumber] = useState(
    `BCH-${Math.floor(1000 + Math.random() * 9000)}`
  );
  const [newMfgDate, setNewMfgDate] = useState(addDaysISO(today, -30));
  const [newExpDate, setNewExpDate] = useState(addDaysISO(today, 240));
  const [newQty, setNewQty] = useState(30);
  const [newMinStock, setNewMinStock] = useState(20);

  // Consumption & Threshold inputs
  const [consumeQty, setConsumeQty] = useState(2);
  const [editedMinStock, setEditedMinStock] = useState(20);

  const categories = useMemo(() => {
    const set = new Set(state.medicines.map((m) => m.category));
    return ['All', ...Array.from(set).sort()];
  }, [state.medicines]);

  const batchesByKey = useMemo(() => {
    const map = new Map<string, MedicineBatch[]>();
    for (const b of state.batches) {
      const k = `${b.facilityId}::${b.medicineId}`;
      const arr = map.get(k) ?? [];
      arr.push(b);
      map.set(k, arr);
    }
    for (const arr of map.values()) {
      arr.sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
    }
    return map;
  }, [state.batches]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = intel.predictions.filter((row) => {
      if (selectedFacilityFilter !== 'all' && row.facilityId !== selectedFacilityFilter) {
        return false;
      }
      if (categoryFilter !== 'All' && row.category !== categoryFilter) {
        return false;
      }
      if (riskFilter !== 'All' && row.riskLevel !== riskFilter) {
        return false;
      }
      if (!q) return true;
      const batches = batchesByKey.get(row.key) ?? [];
      return (
        row.medicineName.toLowerCase().includes(q) ||
        (row.scenarioAlias?.toLowerCase().includes(q) ?? false) ||
        row.facilityName.toLowerCase().includes(q) ||
        row.category.toLowerCase().includes(q) ||
        batches.some((b) => b.batchNumber.toLowerCase().includes(q))
      );
    });

    const sorted = [...list].sort((a, b) => {
      let cmp = 0;
      if (sortBy === 'risk') {
        cmp = RISK_ORDER[a.riskLevel] - RISK_ORDER[b.riskLevel] || a.daysRemaining - b.daysRemaining;
      } else if (sortBy === 'medicine') {
        cmp = a.medicineName.localeCompare(b.medicineName);
      } else if (sortBy === 'available') {
        cmp = a.currentStock - b.currentStock;
      } else if (sortBy === 'expiry') {
        const expA = batchesByKey.get(a.key)?.[0]?.expiryDate ?? '9999-12-31';
        const expB = batchesByKey.get(b.key)?.[0]?.expiryDate ?? '9999-12-31';
        cmp = expA.localeCompare(expB);
      }
      return sortAsc ? cmp : -cmp;
    });

    return sorted;
  }, [
    intel.predictions,
    selectedFacilityFilter,
    categoryFilter,
    riskFilter,
    search,
    batchesByKey,
    sortBy,
    sortAsc,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedRows = useMemo(
    () => filteredRows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filteredRows, safePage]
  );

  const toggleSort = (field: SortField) => {
    if (sortBy === field) {
      setSortAsc((prev) => !prev);
    } else {
      setSortBy(field);
      setSortAsc(true);
    }
    setPage(1);
  };

  const handleAddMedSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setMedFormError(null);
    if (medName.trim().length < 2) {
      setMedFormError('Medicine name is required.');
      return;
    }
    if (medCode.trim().length < 2) {
      setMedFormError('Medicine code is required (e.g. MED-101).');
      return;
    }
    if (medUnitCost < 0 || Number.isNaN(medUnitCost)) {
      setMedFormError('Unit cost cannot be negative.');
      return;
    }
    if (medLeadTime < 1 || Number.isNaN(medLeadTime)) {
      setMedFormError('Supplier lead time must be at least 1 day.');
      return;
    }
    onAddMedicine({
      code: medCode.trim(),
      name: medName.trim(),
      category: medCategory.trim() || 'General',
      unit: medUnit.trim() || 'units',
      manufacturer: medManufacturer.trim() || 'Verified Manufacturer',
      unitCost: Number(medUnitCost),
      supplierName: medSupplier.trim() || 'Primary Medical Distributor',
      leadTimeDays: Number(medLeadTime),
      storageRequirement: medStorage.trim() || 'Room Temp (15–25°C)',
    });
    setMedCode('');
    setMedName('');
    setMedManufacturer('');
    setMedSupplier('');
    setShowAddMedModal(false);
  };

  const handleBatchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setBatchFormError(null);
    const resolvedFacId = newFacId || state.facilities[0]?.id || '';
    const resolvedMedId = newMedId || state.medicines[0]?.id || '';
    if (!resolvedFacId || !resolvedMedId) {
      setBatchFormError('Select both a healthcare facility and a medicine first.');
      return;
    }
    const cleanedBatch = newBatchNumber.trim().toUpperCase();
    if (!cleanedBatch) {
      setBatchFormError('Batch number is required.');
      return;
    }
    if (newQty <= 0 || Number.isNaN(newQty)) {
      setBatchFormError('Quantity must be greater than zero.');
      return;
    }
    if (newMinStock < 0 || Number.isNaN(newMinStock)) {
      setBatchFormError('Minimum safety stock cannot be negative.');
      return;
    }
    if (newExpDate <= newMfgDate) {
      setBatchFormError('Expiry date must be later than manufacturing date.');
      return;
    }

    onAddBatch({
      facilityId: resolvedFacId,
      medicineId: resolvedMedId,
      batchNumber: cleanedBatch,
      manufacturingDate: newMfgDate,
      expiryDate: newExpDate,
      quantity: Number(newQty),
      minimumStockLevel: Number(newMinStock),
    });
    setNewBatchNumber(`BCH-${Math.floor(1000 + Math.random() * 9000)}`);
    setShowAddBatchModal(false);
  };

  const handleConsumeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setConsumeError(null);
    if (!consumeTarget) return;
    if (consumeQty <= 0 || Number.isNaN(consumeQty)) {
      setConsumeError('Quantity dispensed must be at least 1.');
      return;
    }
    if (consumeQty > consumeTarget.currentStock) {
      setConsumeError(
        `Cannot dispense ${consumeQty} ${consumeTarget.unit}: only ${consumeTarget.currentStock} available.`
      );
      return;
    }
    onLogConsumption({
      facilityId: consumeTarget.facilityId,
      medicineId: consumeTarget.medicineId,
      quantity: Number(consumeQty),
    });
    setConsumeTarget(null);
  };

  const handleThresholdSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!thresholdTarget || editedMinStock < 0) return;
    onUpdateThreshold({
      facilityId: thresholdTarget.facilityId,
      medicineId: thresholdTarget.medicineId,
      minimumStockLevel: Number(editedMinStock),
    });
    setThresholdTarget(null);
  };

  const handleAdjustSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setAdjError(null);
    if (!adjustTarget) return;
    if (adjAvailable < 0 || adjReserved < 0) {
      setAdjError('Stock quantities cannot be negative.');
      return;
    }
    if (!adjReason.trim()) {
      setAdjError('Please provide an audit reason for this physical stock adjustment.');
      return;
    }
    onAdjustBatchStock({
      batchId: adjustTarget.batch.id,
      availableQuantity: Number(adjAvailable),
      reservedQuantity: Number(adjReserved),
      reason: adjReason.trim(),
    });
    setAdjustTarget(null);
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="bg-white border border-[#DDE6DD] rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[210px] max-w-sm">
            <Search
              className="w-4 h-4 text-[#718096] absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search medicine, batch #, facility..."
              aria-label="Search inventory"
              className="w-full h-9 pl-9 pr-3 text-xs bg-[#FAFDF9] border border-[#D4DFD4] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4F7942]/30 focus:border-[#4F7942]"
            />
          </div>

          <select
            aria-label="Filter by medicine category"
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(1);
            }}
            className="h-9 px-3 text-xs bg-white border border-[#D4DFD4] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4F7942]/30"
          >
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat === 'All' ? 'All Categories' : cat}
              </option>
            ))}
          </select>

          <div className="flex flex-wrap items-center gap-1 p-0.5 bg-[#F1F5F1] rounded-lg">
            {(['All', 'Critical', 'High', 'Medium', 'Low'] as const).map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => {
                  setRiskFilter(lvl);
                  setPage(1);
                }}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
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

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setMedFormError(null);
              setShowAddMedModal(true);
            }}
            className="h-9 px-3.5 bg-[#007FFF] hover:bg-[#0066CC] text-white text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Add Medicine</span>
          </button>

          <button
            type="button"
            disabled={state.facilities.length === 0 || state.medicines.length === 0}
            title={
              state.facilities.length === 0 || state.medicines.length === 0
                ? 'Add at least one hospital and one medicine first'
                : 'Receive a stock batch'
            }
            onClick={() => {
              setBatchFormError(null);
              setNewFacId((curr) => curr || state.facilities[0]?.id || '');
              setNewMedId((curr) => curr || state.medicines[0]?.id || '');
              setShowAddBatchModal(true);
            }}
            className="h-9 px-4 bg-[#4F7942] hover:bg-[#3B5D31] disabled:opacity-45 text-white text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Add Stock Batch</span>
          </button>
        </div>
      </div>

      {/* Main Inventory Table with Batch-Level Drilldown */}
      <div className="bg-white border border-[#DDE6DD] rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E5ECE5] flex flex-wrap items-center justify-between gap-2 text-xs text-[#718096]">
          <span>
            Showing{' '}
            <strong className="text-[#171717] font-mono tabular-nums">
              {filteredRows.length}
            </strong>{' '}
            facility-medicine inventory records
          </span>
          <span>Click any row to inspect FEFO batches or adjust physical shelf stock</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E5ECE5] bg-[#FAFDF9] text-[11px] font-semibold text-[#718096]">
                <th className="py-3 pl-4 pr-2 w-8" aria-label="Expand batch details" />
                <th
                  className="py-3 px-3"
                  aria-sort={sortBy === 'medicine' ? (sortAsc ? 'ascending' : 'descending') : 'none'}
                >
                  <button
                    type="button"
                    onClick={() => toggleSort('medicine')}
                    className="inline-flex items-center gap-1 hover:text-[#171717] cursor-pointer"
                  >
                    <span>Medicine & Category</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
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
                <th className="py-3 px-3 text-right">Reserved</th>
                <th className="py-3 px-3 text-right">Safety Min</th>
                <th
                  className="py-3 px-3 text-right"
                  aria-sort={sortBy === 'expiry' ? (sortAsc ? 'ascending' : 'descending') : 'none'}
                >
                  <button
                    type="button"
                    onClick={() => toggleSort('expiry')}
                    className="inline-flex items-center gap-1 hover:text-[#171717] cursor-pointer ml-auto"
                  >
                    <span>Earliest Expiry</span>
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
                    <span>Risk Status</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF2EE] text-xs">
              {paginatedRows.map((row) => {
                const batches = batchesByKey.get(row.key) ?? [];
                const isExpanded = expandedKey === row.key;
                const earliestExpiry = batches[0]?.expiryDate ?? '—';

                return (
                  <React.Fragment key={row.key}>
                    <tr
                      onClick={() => setExpandedKey(isExpanded ? null : row.key)}
                      className={`hover:bg-[#F7FAF7] cursor-pointer transition-colors ${
                        isExpanded ? 'bg-[#F5F8F5]' : ''
                      }`}
                    >
                      <td className="py-3 pl-4 pr-2 text-[#718096]">
                        {isExpanded ? (
                          <ChevronDown className="w-4 h-4" />
                        ) : (
                          <ChevronRight className="w-4 h-4" />
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-[#171717]">{row.medicineName}</div>
                        <div className="text-[11px] text-[#718096] flex items-center gap-1.5">
                          <span>{row.category}</span>
                          {row.scenarioAlias && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-[#4F7942] font-medium">
                                {row.scenarioAlias}
                              </span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span>
                            {batches.length} {batches.length === 1 ? 'batch' : 'batches'}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-3 text-[#374151]">{row.facilityShortName}</td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-[#171717]">
                        {row.currentStock} {row.unit}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-[#718096]">
                        {row.reservedStock}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-[#374151]">
                        {row.minimumStockLevel}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-[#374151]">
                        {earliestExpiry}
                      </td>
                      <td className="py-3 px-3">
                        <RiskIndicator level={row.riskLevel} />
                      </td>
                      <td
                        className="py-3 px-4 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            disabled={row.currentStock <= 0}
                            onClick={() => {
                              setConsumeError(null);
                              setConsumeQty(
                                Math.min(
                                  row.currentStock,
                                  Math.max(1, Math.round(row.avgDailyConsumption || 1))
                                )
                              );
                              setConsumeTarget({
                                facilityId: row.facilityId,
                                facilityName: row.facilityName,
                                medicineId: row.medicineId,
                                medicineName: row.medicineName,
                                unit: row.unit,
                                currentStock: row.currentStock,
                              });
                            }}
                            className="px-2.5 py-1 text-[11px] font-medium text-[#171717] bg-white border border-[#D4DFD4] hover:border-[#4F7942] disabled:opacity-45 rounded-md inline-flex items-center gap-1 cursor-pointer"
                          >
                            <ClipboardMinus className="w-3 h-3 text-[#4F7942]" aria-hidden="true" />
                            <span>Dispense</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditedMinStock(row.minimumStockLevel);
                              setThresholdTarget({
                                facilityId: row.facilityId,
                                facilityName: row.facilityName,
                                medicineId: row.medicineId,
                                medicineName: row.medicineName,
                                unit: row.unit,
                                currentMin: row.minimumStockLevel,
                              });
                            }}
                            className="px-2.5 py-1 text-[11px] font-medium text-[#718096] hover:text-[#171717] bg-white border border-[#D4DFD4] rounded-md inline-flex items-center gap-1 cursor-pointer"
                          >
                            <SlidersHorizontal className="w-3 h-3" aria-hidden="true" />
                            <span>Safety Min</span>
                          </button>
                        </div>
                      </td>
                    </tr>

                    {isExpanded && (
                      <tr className="bg-[#FAFDF9]">
                        <td colSpan={9} className="px-6 sm:px-10 py-3.5 border-t border-[#E5ECE5]">
                          <div className="text-[11px] font-semibold text-[#4F7942] mb-2">
                            Batch-Level Inventory (FEFO Sequence — Earliest Expiry Dispensed First)
                          </div>
                          {batches.length === 0 ? (
                            <p className="text-xs text-[#718096]">No active batches on shelf.</p>
                          ) : (
                            <table className="w-full text-left border-collapse text-xs">
                              <thead>
                                <tr className="text-[11px] text-[#718096] border-b border-[#E5ECE5]">
                                  <th className="py-1.5 pr-4">FEFO Priority</th>
                                  <th className="py-1.5 pr-4">Batch Number</th>
                                  <th className="py-1.5 pr-4">Manufactured</th>
                                  <th className="py-1.5 pr-4">Expiry Date</th>
                                  <th className="py-1.5 pr-4 text-right">Available Qty</th>
                                  <th className="py-1.5 pr-4 text-right">Reserved Qty</th>
                                  <th className="py-1.5 text-right">Stock Control</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-[#EEF2EE] font-mono tabular-nums">
                                {batches.map((b, idx) => (
                                  <tr key={b.id}>
                                    <td className="py-2 pr-4 font-sans font-medium text-[#4F7942]">
                                      FEFO #{idx + 1}
                                    </td>
                                    <td className="py-2 pr-4 font-semibold text-[#171717]">
                                      {b.batchNumber}
                                    </td>
                                    <td className="py-2 pr-4 text-[#718096]">
                                      {b.manufacturingDate}
                                    </td>
                                    <td className="py-2 pr-4 text-[#171717]">{b.expiryDate}</td>
                                    <td className="py-2 pr-4 text-right font-semibold text-[#171717]">
                                      {b.availableQuantity} {row.unit}
                                    </td>
                                    <td className="py-2 pr-4 text-right text-[#718096]">
                                      {b.reservedQuantity} {row.unit}
                                    </td>
                                    <td className="py-2 text-right font-sans">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setAdjAvailable(b.availableQuantity);
                                          setAdjReserved(b.reservedQuantity);
                                          setAdjReason('');
                                          setAdjError(null);
                                          setAdjustTarget({
                                            batch: b,
                                            medicineName: row.medicineName,
                                            unit: row.unit,
                                            facilityName: row.facilityShortName,
                                          });
                                        }}
                                        className="px-2 py-1 text-[11px] font-medium text-[#007FFF] hover:bg-[#EBF5FF] rounded inline-flex items-center gap-1 cursor-pointer"
                                      >
                                        <Edit3 className="w-3 h-3" />
                                        <span>Adjust</span>
                                      </button>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          )}
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
              {paginatedRows.length === 0 && (
                <tr>
                  <td colSpan={9} className="py-12 text-center">
                    <PackageOpen className="w-8 h-8 text-[#94A3B8] mx-auto mb-2" />
                    {state.facilities.length === 0 ? (
                      <>
                        <p className="text-xs font-semibold text-[#171717]">
                          No healthcare facilities connected yet
                        </p>
                        <p className="mt-1 text-xs text-[#718096]">
                          Add your first hospital or clinic before recording medicine inventory.
                        </p>
                        <button
                          type="button"
                          onClick={() => onNavigate('admin')}
                          className="mt-3 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#4F7942] hover:bg-[#3B5D31] rounded-md cursor-pointer"
                        >
                          Add your first hospital
                        </button>
                      </>
                    ) : state.medicines.length === 0 ? (
                      <>
                        <p className="text-xs font-semibold text-[#171717]">
                          Your medicine catalogue is empty
                        </p>
                        <p className="mt-1 text-xs text-[#718096]">
                          Define your first medicine to begin tracking batches, safety levels, and expiry dates.
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setMedFormError(null);
                            setShowAddMedModal(true);
                          }}
                          className="mt-3 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#007FFF] hover:bg-[#0066CC] rounded-md cursor-pointer"
                        >
                          Add your first medicine
                        </button>
                      </>
                    ) : state.batches.length === 0 ? (
                      <>
                        <p className="text-xs font-semibold text-[#171717]">
                          No stock batches recorded yet
                        </p>
                        <p className="mt-1 text-xs text-[#718096]">
                          Receive your first stock batch to track available quantities and FEFO expiry dates.
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setBatchFormError(null);
                            setNewFacId(state.facilities[0]?.id ?? '');
                            setNewMedId(state.medicines[0]?.id ?? '');
                            setShowAddBatchModal(true);
                          }}
                          className="mt-3 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#4F7942] hover:bg-[#3B5D31] rounded-md cursor-pointer"
                        >
                          Add Stock Batch
                        </button>
                      </>
                    ) : (
                      <>
                        <p className="text-xs font-semibold text-[#171717]">
                          No inventory items match your filters
                        </p>
                        <p className="mt-1 text-xs text-[#718096]">
                          Try clearing the search query or selecting another risk/category filter.
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setSearch('');
                            setCategoryFilter('All');
                            setRiskFilter('All');
                            setPage(1);
                          }}
                          className="mt-3 px-3 py-1.5 text-xs font-semibold text-[#4F7942] bg-[#EDF4EB] hover:bg-[#DFECDC] rounded-md cursor-pointer"
                        >
                          Reset Filters
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <PaginationBar
          currentPage={safePage}
          totalItems={filteredRows.length}
          pageSize={PAGE_SIZE}
          onPageChange={setPage}
        />
      </div>

      {/* Add Medicine Modal */}
      {showAddMedModal && (
        <Modal
          title="Add Medicine to Catalogue"
          subtitle="Register a medicine specification, unit cost, and supplier lead time."
          onClose={() => setShowAddMedModal(false)}
        >
          <form onSubmit={handleAddMedSubmit} className="space-y-3.5 text-xs" noValidate>
            {medFormError && (
              <div role="alert" className="p-2.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B]">
                {medFormError}
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label htmlFor="med-name-input" className="block font-medium text-[#374151] mb-1">Medicine Name</label>
                <input
                  id="med-name-input"
                  type="text"
                  required
                  value={medName}
                  onChange={(e) => setMedName(e.target.value)}
                  placeholder="e.g., Amoxicillin 500mg Capsules"
                  className="w-full h-9 px-3 border border-[#D4DFD4] rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="med-code-input" className="block font-medium text-[#374151] mb-1">Code</label>
                <input
                  id="med-code-input"
                  type="text"
                  required
                  value={medCode}
                  onChange={(e) => setMedCode(e.target.value)}
                  placeholder="MED-101"
                  className="w-full h-9 px-3 font-mono border border-[#D4DFD4] rounded-lg"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="med-cat-input" className="block font-medium text-[#374151] mb-1">Category</label>
                <input
                  id="med-cat-input"
                  type="text"
                  value={medCategory}
                  onChange={(e) => setMedCategory(e.target.value)}
                  placeholder="Antibiotics"
                  className="w-full h-9 px-3 border border-[#D4DFD4] rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="med-unit-input" className="block font-medium text-[#374151] mb-1">Unit</label>
                <input
                  id="med-unit-input"
                  type="text"
                  value={medUnit}
                  onChange={(e) => setMedUnit(e.target.value)}
                  placeholder="packs / vials"
                  className="w-full h-9 px-3 border border-[#D4DFD4] rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="med-cost-input" className="block font-medium text-[#374151] mb-1">Unit Cost ($)</label>
                <input
                  id="med-cost-input"
                  type="number"
                  min={0}
                  step={0.01}
                  value={medUnitCost}
                  onChange={(e) => setMedUnitCost(Number(e.target.value))}
                  className="w-full h-9 px-3 font-mono border border-[#D4DFD4] rounded-lg"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="med-supplier-input" className="block font-medium text-[#374151] mb-1">Supplier Name</label>
                <input
                  id="med-supplier-input"
                  type="text"
                  value={medSupplier}
                  onChange={(e) => setMedSupplier(e.target.value)}
                  placeholder="Regional Medical Distributors"
                  className="w-full h-9 px-3 border border-[#D4DFD4] rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="med-lead-input" className="block font-medium text-[#374151] mb-1">Lead Time (Days)</label>
                <input
                  id="med-lead-input"
                  type="number"
                  min={1}
                  max={120}
                  value={medLeadTime}
                  onChange={(e) => setMedLeadTime(Number(e.target.value))}
                  className="w-full h-9 px-3 font-mono border border-[#D4DFD4] rounded-lg"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="med-mfg-input" className="block font-medium text-[#374151] mb-1">Manufacturer</label>
                <input
                  id="med-mfg-input"
                  type="text"
                  value={medManufacturer}
                  onChange={(e) => setMedManufacturer(e.target.value)}
                  placeholder="Manufacturer name"
                  className="w-full h-9 px-3 border border-[#D4DFD4] rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="med-storage-input" className="block font-medium text-[#374151] mb-1">Storage Requirement</label>
                <input
                  id="med-storage-input"
                  type="text"
                  value={medStorage}
                  onChange={(e) => setMedStorage(e.target.value)}
                  className="w-full h-9 px-3 border border-[#D4DFD4] rounded-lg"
                />
              </div>
            </div>
            <div className="pt-3 flex items-center justify-end gap-2 border-t border-[#E5ECE5]">
              <button
                type="button"
                onClick={() => setShowAddMedModal(false)}
                className="px-4 py-2 font-medium text-[#4B5563] border border-[#D4DFD4] rounded-lg hover:bg-[#F5F8F5] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 font-semibold text-white bg-[#007FFF] hover:bg-[#0066CC] rounded-lg cursor-pointer"
              >
                Save Medicine
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Add Stock Batch Modal */}
      {showAddBatchModal && (
        <Modal
          title="Receive Medicine Stock Batch"
          subtitle="Log incoming supply batch with manufacturing and expiry metadata."
          onClose={() => setShowAddBatchModal(false)}
        >
          <form onSubmit={handleBatchSubmit} className="space-y-3.5 text-xs" noValidate>
            {batchFormError && (
              <div role="alert" className="p-2.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B]">
                {batchFormError}
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="batch-fac-select" className="block font-medium text-[#374151] mb-1">Facility</label>
                <select
                  id="batch-fac-select"
                  value={newFacId || state.facilities[0]?.id || ''}
                  onChange={(e) => setNewFacId(e.target.value)}
                  className="w-full h-9 px-2.5 border border-[#D4DFD4] rounded-lg"
                >
                  {state.facilities.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.shortName}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="batch-med-select" className="block font-medium text-[#374151] mb-1">Medicine</label>
                <select
                  id="batch-med-select"
                  value={newMedId || state.medicines[0]?.id || ''}
                  onChange={(e) => setNewMedId(e.target.value)}
                  className="w-full h-9 px-2.5 border border-[#D4DFD4] rounded-lg"
                >
                  {state.medicines.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="batch-num-input" className="block font-medium text-[#374151] mb-1">Batch Number</label>
                <input
                  id="batch-num-input"
                  type="text"
                  required
                  value={newBatchNumber}
                  onChange={(e) => setNewBatchNumber(e.target.value)}
                  className="w-full h-9 px-2.5 font-mono border border-[#D4DFD4] rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="batch-qty-input" className="block font-medium text-[#374151] mb-1">Quantity</label>
                <input
                  id="batch-qty-input"
                  type="number"
                  min={1}
                  max={5000}
                  required
                  value={newQty}
                  onChange={(e) => setNewQty(Number(e.target.value))}
                  className="w-full h-9 px-2.5 font-mono border border-[#D4DFD4] rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="batch-min-input" className="block font-medium text-[#374151] mb-1">Min Safety Stock</label>
                <input
                  id="batch-min-input"
                  type="number"
                  min={0}
                  max={1000}
                  required
                  value={newMinStock}
                  onChange={(e) => setNewMinStock(Number(e.target.value))}
                  className="w-full h-9 px-2.5 font-mono border border-[#D4DFD4] rounded-lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="batch-mfg-input" className="block font-medium text-[#374151] mb-1">Manufacturing Date</label>
                <input
                  id="batch-mfg-input"
                  type="date"
                  required
                  value={newMfgDate}
                  onChange={(e) => setNewMfgDate(e.target.value)}
                  className="w-full h-9 px-2.5 font-mono border border-[#D4DFD4] rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="batch-exp-input" className="block font-medium text-[#374151] mb-1">Expiry Date</label>
                <input
                  id="batch-exp-input"
                  type="date"
                  required
                  value={newExpDate}
                  onChange={(e) => setNewExpDate(e.target.value)}
                  className="w-full h-9 px-2.5 font-mono border border-[#D4DFD4] rounded-lg"
                />
              </div>
            </div>

            <div className="pt-3 flex items-center justify-end gap-2 border-t border-[#E5ECE5]">
              <button
                type="button"
                onClick={() => setShowAddBatchModal(false)}
                className="px-4 py-2 font-medium text-[#4B5563] border border-[#D4DFD4] rounded-lg hover:bg-[#F5F8F5] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 font-semibold text-white bg-[#4F7942] hover:bg-[#3B5D31] rounded-lg cursor-pointer"
              >
                Save Batch to Inventory
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Batch Stock Adjustment Modal */}
      {adjustTarget && (
        <Modal
          title={`Adjust Stock: ${adjustTarget.batch.batchNumber}`}
          subtitle={`${adjustTarget.medicineName} · ${adjustTarget.facilityName}`}
          maxWidthClass="max-w-md"
          onClose={() => setAdjustTarget(null)}
        >
          <form onSubmit={handleAdjustSubmit} className="space-y-3.5 text-xs" noValidate>
            {adjError && (
              <div className="p-2.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B]">
                {adjError}
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-medium text-[#374151] mb-1">
                  Available Qty ({adjustTarget.unit})
                </label>
                <input
                  type="number"
                  min={0}
                  max={10000}
                  required
                  value={adjAvailable}
                  onChange={(e) => setAdjAvailable(Number(e.target.value))}
                  className="w-full h-9 px-3 font-mono border border-[#D4DFD4] rounded-lg"
                />
              </div>
              <div>
                <label className="block font-medium text-[#374151] mb-1">
                  Reserved Qty ({adjustTarget.unit})
                </label>
                <input
                  type="number"
                  min={0}
                  max={5000}
                  required
                  value={adjReserved}
                  onChange={(e) => setAdjReserved(Number(e.target.value))}
                  className="w-full h-9 px-3 font-mono border border-[#D4DFD4] rounded-lg"
                />
              </div>
            </div>
            <div>
              <label className="block font-medium text-[#374151] mb-1">
                Audit Reason
              </label>
              <input
                type="text"
                required
                value={adjReason}
                onChange={(e) => setAdjReason(e.target.value)}
                placeholder="e.g., Physical cycle count reconciliation or ward reserve release"
                className="w-full h-9 px-3 border border-[#D4DFD4] rounded-lg"
              />
            </div>
            <div className="pt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAdjustTarget(null)}
                className="px-4 py-2 font-medium text-[#4B5563] border border-[#D4DFD4] rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 font-semibold text-white bg-[#4F7942] hover:bg-[#3B5D31] rounded-lg cursor-pointer"
              >
                Save Adjustment
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Log Daily Consumption Modal */}
      {consumeTarget && (
        <Modal
          title="Log Dispensing / Daily Consumption"
          maxWidthClass="max-w-md"
          onClose={() => setConsumeTarget(null)}
        >
          <form onSubmit={handleConsumeSubmit} className="space-y-4 text-xs" noValidate>
            {consumeError && (
              <div className="p-2.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B]">
                {consumeError}
              </div>
            )}
            <div className="p-3 bg-[#F5F8F5] rounded-lg space-y-1">
              <div className="font-semibold text-[#171717]">{consumeTarget.medicineName}</div>
              <div className="text-[#718096]">{consumeTarget.facilityName}</div>
              <div className="font-mono text-[#4F7942]">
                Available on shelf: {consumeTarget.currentStock} {consumeTarget.unit} (deducted FEFO)
              </div>
            </div>
            <div>
              <label className="block font-medium text-[#374151] mb-1">
                Quantity Dispensed Today ({consumeTarget.unit})
              </label>
              <input
                type="number"
                min={1}
                max={Math.max(1, consumeTarget.currentStock)}
                required
                value={consumeQty}
                onChange={(e) => setConsumeQty(Number(e.target.value))}
                className="w-full h-9 px-3 font-mono border border-[#D4DFD4] rounded-lg"
              />
            </div>
            <div className="pt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConsumeTarget(null)}
                className="px-4 py-2 font-medium text-[#4B5563] border border-[#D4DFD4] rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 font-semibold text-white bg-[#4F7942] hover:bg-[#3B5D31] rounded-lg cursor-pointer"
              >
                Record Consumption
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Edit Minimum Safety Threshold Modal */}
      {thresholdTarget && (
        <Modal
          title="Update Minimum Safety Stock"
          maxWidthClass="max-w-md"
          onClose={() => setThresholdTarget(null)}
        >
          <form onSubmit={handleThresholdSubmit} className="space-y-4 text-xs">
            <div className="p-3 bg-[#F5F8F5] rounded-lg space-y-1">
              <div className="font-semibold text-[#171717]">{thresholdTarget.medicineName}</div>
              <div className="text-[#718096]">{thresholdTarget.facilityName}</div>
              <div className="text-[#4B5563]">
                Safety stock is strictly protected during AI redistribution calculations.
              </div>
            </div>
            <div>
              <label className="block font-medium text-[#374151] mb-1">
                Minimum Safety Stock ({thresholdTarget.unit})
              </label>
              <input
                type="number"
                min={0}
                max={1000}
                required
                value={editedMinStock}
                onChange={(e) => setEditedMinStock(Number(e.target.value))}
                className="w-full h-9 px-3 font-mono border border-[#D4DFD4] rounded-lg"
              />
            </div>
            <div className="pt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setThresholdTarget(null)}
                className="px-4 py-2 font-medium text-[#4B5563] border border-[#D4DFD4] rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 font-semibold text-white bg-[#4F7942] hover:bg-[#3B5D31] rounded-lg cursor-pointer"
              >
                Save Safety Threshold
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};
