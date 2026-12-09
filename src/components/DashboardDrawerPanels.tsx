import React from 'react';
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
import { ArrowRight, Building2, CheckCircle2, ShoppingCart } from 'lucide-react';
import type {
  ExpiryRiskItem,
  HealthcareFacility,
  ModuleId,
  ProcurementRecommendation,
  PurchaseOrder,
  StockoutPrediction,
  TransferProposal,
} from '../types/dawai';
import type { OperationalImpactSummary } from '../engine/supplyIntelligence';
import { RiskIndicator } from './StatusText';

export const CHART_TOOLTIP_STYLE: React.CSSProperties = {
  borderRadius: '8px',
  border: '1px solid #DDE6DD',
  fontSize: '12px',
};

export interface FacilityHealthRow {
  facility: HealthcareFacility;
  trackedItems: number;
  totalStock: number;
  totalSafety: number;
  healthPct: number;
}

export const InventoryHealthPanel: React.FC<{
  facilitiesCount: number;
  medicinesCount: number;
  totalUnits: number;
  healthPercent: number;
  facilityHealthRows: FacilityHealthRow[];
  impact: OperationalImpactSummary;
  onNavigate: (module: ModuleId) => void;
}> = ({
  facilitiesCount,
  medicinesCount,
  totalUnits,
  healthPercent,
  facilityHealthRows,
  impact,
  onNavigate,
}) => (
  <>
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      <div className="bg-white border border-[#DDE6DD] rounded-lg p-3">
        <div className="text-[11px] text-[#718096]">Facilities in Scope</div>
        <div className="mt-1 text-xl font-bold text-[#171717] tabular-nums">{facilitiesCount}</div>
      </div>
      <div className="bg-white border border-[#DDE6DD] rounded-lg p-3">
        <div className="text-[11px] text-[#718096]">Tracked Medicines</div>
        <div className="mt-1 text-xl font-bold text-[#171717] tabular-nums">{medicinesCount}</div>
      </div>
      <div className="bg-white border border-[#DDE6DD] rounded-lg p-3">
        <div className="text-[11px] text-[#718096]">Total Available Units</div>
        <div className="mt-1 text-xl font-bold text-[#4F7942] tabular-nums">
          {totalUnits.toLocaleString()}
        </div>
      </div>
      <div className="bg-white border border-[#DDE6DD] rounded-lg p-3">
        <div className="text-[11px] text-[#718096]">Inventory Health</div>
        <div className="mt-1 text-xl font-bold text-[#171717] tabular-nums">{healthPercent}%</div>
        {impact.approvedTransfersCount > 0 && (
          <div className="mt-0.5 text-[10px] text-[#4F7942] font-medium tabular-nums">
            {impact.unitsRedistributed.toLocaleString()} units redistributed
          </div>
        )}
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
                    <div className="font-mono text-[11px] text-[#718096]">{row.facility.code}</div>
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
  </>
);

export const CriticalStockoutsPanel: React.FC<{
  criticalCount: number;
  lowStockCount: number;
  insufficientDataCount: number;
  criticalPredictions: StockoutPrediction[];
  totalPredictionsCount: number;
  onNavigate: (module: ModuleId) => void;
}> = ({
  criticalCount,
  lowStockCount,
  insufficientDataCount,
  criticalPredictions,
  totalPredictionsCount,
  onNavigate,
}) => (
  <>
    <div className="flex flex-wrap items-center justify-between gap-2 text-xs bg-white border border-[#DDE6DD] rounded-lg px-4 py-2.5">
      <div className="flex flex-wrap items-center gap-4 tabular-nums">
        <span>
          <strong className="text-[#B91C1C]">{criticalCount}</strong>{' '}
          <span className="text-[#718096]">Critical stockout risks</span>
        </span>
        <span>
          <strong className="text-[#B45309]">{lowStockCount}</strong>{' '}
          <span className="text-[#718096]">Low-stock items</span>
        </span>
        {insufficientDataCount > 0 && (
          <span className="text-[#718096]">
            · {insufficientDataCount} pair(s) with limited consumption history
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
                  <div className="flex items-center gap-1.5">
                    <span>{p.medicineName}</span>
                    {p.demandTrend === 'Surging' && (
                      <span className="text-[10px] font-semibold text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] px-1.5 py-0.5 rounded">
                        Surge
                      </span>
                    )}
                  </div>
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
                <td className="py-2.5 px-4 text-[#4B5563] max-w-xs">{p.recommendedAction}</td>
              </tr>
            ))}
            {criticalPredictions.length === 0 && (
              <tr>
                <td colSpan={7} className="py-8 text-center text-xs text-[#718096]">
                  {totalPredictionsCount === 0
                    ? 'Insufficient data — add stock batches and dispensing logs to evaluate stockout risks.'
                    : 'No critical or high shortage risks in the selected scope.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  </>
);

export const ExpiringBatchesPanel: React.FC<{
  expiringCount: number;
  criticalExpiringCount: number;
  wastageUnits: number;
  wastageValue: number;
  filteredExpiry: ExpiryRiskItem[];
  onNavigate: (module: ModuleId) => void;
}> = ({
  expiringCount,
  criticalExpiringCount,
  wastageUnits,
  wastageValue,
  filteredExpiry,
  onNavigate,
}) => (
  <>
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      <div className="bg-white border border-[#DDE6DD] rounded-lg p-3">
        <div className="text-[11px] text-[#718096]">Expiring ≤ 45 Days</div>
        <div className="mt-1 text-xl font-bold text-[#B45309] tabular-nums">{expiringCount}</div>
      </div>
      <div className="bg-white border border-[#DDE6DD] rounded-lg p-3">
        <div className="text-[11px] text-[#718096]">Critical ≤ 30 Days</div>
        <div className="mt-1 text-xl font-bold text-[#B91C1C] tabular-nums">
          {criticalExpiringCount}
        </div>
      </div>
      <div className="bg-white border border-[#DDE6DD] rounded-lg p-3">
        <div className="text-[11px] text-[#718096]">Projected Waste Units</div>
        <div className="mt-1 text-xl font-bold text-[#171717] tabular-nums">
          {wastageUnits.toLocaleString()}
        </div>
      </div>
      <div className="bg-white border border-[#DDE6DD] rounded-lg p-3">
        <div className="text-[11px] text-[#718096]">Preventable Loss</div>
        <div className="mt-1 text-xl font-bold text-[#171717] tabular-nums">
          ${wastageValue.toLocaleString(undefined, { maximumFractionDigits: 0 })}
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
                  <div className="font-mono text-[11px] text-[#718096]">{item.batchNumber}</div>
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
                <td className="py-2.5 px-4 text-[#4B5563] max-w-xs">{item.suggestedAction}</td>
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
  </>
);

export const SurplusTransfersPanel: React.FC<{
  surplusUnits: number;
  pendingTransfersCount: number;
  approvedTransfersCount: number;
  rejectedTransfersCount: number;
  surplusItems: Array<{ prediction: StockoutPrediction; surplus: number }>;
  transferHistory: TransferProposal[];
  onNavigate: (module: ModuleId) => void;
}> = ({
  surplusUnits,
  pendingTransfersCount,
  approvedTransfersCount,
  rejectedTransfersCount,
  surplusItems,
  transferHistory,
  onNavigate,
}) => (
  <>
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      <div className="bg-white border border-[#DDE6DD] rounded-lg p-3">
        <div className="text-[11px] text-[#718096]">Surplus Units</div>
        <div className="mt-1 text-xl font-bold text-[#4F7942] tabular-nums">
          {surplusUnits.toLocaleString()}
        </div>
      </div>
      <div className="bg-white border border-[#DDE6DD] rounded-lg p-3">
        <div className="text-[11px] text-[#718096]">Pending Proposals</div>
        <div className="mt-1 text-xl font-bold text-[#0066CC] tabular-nums">
          {pendingTransfersCount}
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
              <div key={p.key} className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <div className="font-medium text-[#171717] truncate">{p.medicineName}</div>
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

      <div className="bg-white border border-[#DDE6DD] rounded-lg overflow-hidden">
        <div className="px-4 py-2.5 border-b border-[#E5ECE5] bg-[#FAFDF9] text-xs font-semibold text-[#171717]">
          Recorded Transfer Decisions & Status
        </div>
        {transferHistory.length === 0 ? (
          <div className="p-6 text-center text-xs text-[#718096]">
            No historical or pending transfer records yet.
          </div>
        ) : (
          <div className="divide-y divide-[#EEF2EE]">
            {transferHistory.slice(0, 6).map((tr) => (
              <div key={tr.id} className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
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
  </>
);

export const AiRedistributionPanel: React.FC<{
  proposals: TransferProposal[];
  isNetworkEmpty: boolean;
  onReviewTransfer: (proposal: TransferProposal) => void;
  onNavigate: (module: ModuleId) => void;
}> = ({ proposals, isNetworkEmpty, onReviewTransfer, onNavigate }) => (
  <>
    {proposals.length === 0 ? (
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
        {proposals.map((prop) => (
          <div
            key={prop.id}
            className="px-4 sm:px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-[#FAFDF9] transition-colors"
          >
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                <RiskIndicator level={prop.priority} />
                <span className="text-[#CBD5CE]" aria-hidden="true">·</span>
                <span className="font-semibold text-[#171717] text-sm">{prop.medicineName}</span>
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
              <p className="mt-1.5 text-xs text-[#4B5563] leading-relaxed">{prop.reason}</p>
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#718096] font-mono tabular-nums">
                <span>
                  From: {prop.fromFacilityShortName} ({prop.fromCurrentStock} → {prop.fromPostTransferStock})
                </span>
                <span aria-hidden="true">/</span>
                <span>
                  To: {prop.toFacilityShortName} ({prop.toDaysRemainingBefore}d → {prop.toDaysRemainingAfter}d coverage)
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
  </>
);

export const AiProcurementPanel: React.FC<{
  recommendations: ProcurementRecommendation[];
  totalProcurementCount: number;
  purchaseOrders: PurchaseOrder[];
  openPOsCount: number;
  isNetworkEmpty: boolean;
  onNavigate: (module: ModuleId) => void;
}> = ({
  recommendations,
  totalProcurementCount,
  purchaseOrders,
  openPOsCount,
  isNetworkEmpty,
  onNavigate,
}) => (
  <>
    {recommendations.length === 0 ? (
      <div className="bg-white border border-[#DDE6DD] rounded-lg p-6 text-center text-xs text-[#718096]">
        {isNetworkEmpty
          ? 'Insufficient data — add facilities, medicines, and stock batches to trigger reorder calculations.'
          : 'All tracked medicines are above reorder points.'}
      </div>
    ) : (
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        {recommendations.map((rec) => (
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
              {rec.facilityShortName} · Stock {rec.currentStock} (+{rec.pendingIncoming} in) · {rec.leadTimeDays}d lead time
            </div>
            <p className="text-[11px] text-[#718096] line-clamp-2">{rec.rationale}</p>
            <div className="flex items-center justify-between pt-1.5 border-t border-[#F1F5F1] text-[11px] font-mono tabular-nums">
              <span className="text-[#0066CC] font-semibold">
                Suggest: +{rec.recommendedQuantity} {rec.unit}
              </span>
              <span className="text-[#171717] font-semibold">${rec.estimatedCost.toFixed(2)}</span>
            </div>
          </div>
        ))}
      </div>
    )}

    {purchaseOrders.length > 0 && (
      <div className="bg-white border border-[#DDE6DD] rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-medium text-[#171717]">
          Active Purchase Orders ({purchaseOrders.length} total · {openPOsCount} in progress)
        </span>
        <span className="text-[#718096]">
          Latest: {purchaseOrders[0].medicineName} ({purchaseOrders[0].status})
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
        <span>Open Procurement Queue ({totalProcurementCount})</span>
      </button>
    </div>
  </>
);

export const StockoutRiskChartPanel: React.FC<{
  hasPredictions: boolean;
  riskChartData: Array<{ name: string; count: number; color: string }>;
  prefersReducedMotion: boolean;
  onNavigate: (module: ModuleId) => void;
}> = ({ hasPredictions, riskChartData, prefersReducedMotion, onNavigate }) => (
  <>
    {!hasPredictions ? (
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
                <Tooltip cursor={{ fill: '#F5F8F5' }} contentStyle={CHART_TOOLTIP_STYLE} />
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
              <span className="text-sm font-bold text-[#171717] tabular-nums">{tier.count}</span>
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
  </>
);

export const FacilityHealthChartPanel: React.FC<{
  facilityChartData: Array<{ code: string; name: string; stock: number; safety: number }>;
  prefersReducedMotion: boolean;
  onNavigate: (module: ModuleId) => void;
}> = ({ facilityChartData, prefersReducedMotion, onNavigate }) => (
  <>
    {facilityChartData.length === 0 ? (
      <div className="bg-white border border-[#DDE6DD] rounded-lg p-8 text-center text-xs text-[#718096]">
        No facilities added yet. Add a hospital or clinic in Network & Admin to compare facility stock health.
      </div>
    ) : (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
        <div className="lg:col-span-8 bg-white border border-[#DDE6DD] rounded-lg p-4">
          <div className="h-[230px] w-full">
            <ResponsiveContainer width="100%" height="100%" minWidth={220} minHeight={210}>
              <BarChart data={facilityChartData} margin={{ top: 8, right: 12, left: -8, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EBF0EB" vertical={false} />
                <XAxis
                  dataKey="code"
                  tick={{ fontSize: 11, fill: '#374151', fontWeight: 500 }}
                  axisLine={{ stroke: '#DDE6DD' }}
                  tickLine={false}
                />
                <YAxis tick={{ fontSize: 11, fill: '#718096' }} axisLine={false} tickLine={false} />
                <Tooltip cursor={{ fill: '#F5F8F5' }} contentStyle={CHART_TOOLTIP_STYLE} />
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
                <div className="text-[#0066CC]">{fac.safety.toLocaleString()}u safety</div>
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
  </>
);

export const BatchExpiryChartPanel: React.FC<{
  hasExpiryRecords: boolean;
  expiryBuckets: Array<{ bucket: string; batches: number; units: number; color: string }>;
  prefersReducedMotion: boolean;
  onNavigate: (module: ModuleId) => void;
}> = ({ hasExpiryRecords, expiryBuckets, prefersReducedMotion, onNavigate }) => (
  <>
    {!hasExpiryRecords ? (
      <div className="bg-white border border-[#DDE6DD] rounded-lg p-8 text-center text-xs text-[#718096]">
        No active medicine batches recorded yet. Receive stock batches in Inventory to monitor shelf life.
      </div>
    ) : (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
        <div className="lg:col-span-8 bg-white border border-[#DDE6DD] rounded-lg p-4">
          <div className="h-[230px] w-full">
            <ResponsiveContainer width="100%" height="100%" minWidth={220} minHeight={210}>
              <BarChart data={expiryBuckets} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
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
                <Tooltip cursor={{ fill: '#F5F8F5' }} contentStyle={CHART_TOOLTIP_STYLE} />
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
  </>
);
