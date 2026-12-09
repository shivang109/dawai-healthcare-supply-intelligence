import React, { useMemo, useState } from 'react';
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import {
  Download,
  Building2,
  ShieldCheck,
  RotateCcw,
  Plus,
  FileSpreadsheet,
  AlertTriangle,
} from 'lucide-react';
import { DawaiAppState, UserAccount, UserRole } from '../types/dawai';
import { NetworkIntelligence } from '../engine/supplyIntelligence';
import { getPermissions } from '../utils/permissions';
import { Modal } from './ui/Modal';
import { PaginationBar } from './ui/PaginationBar';

const SYSTEM_ROLES_DIRECTORY: Array<{
  role: UserRole;
  scope: string;
  permissions: string;
}> = [
  {
    role: 'Hospital Administrator',
    scope: 'Assigned Healthcare Facility',
    permissions: 'Approve transfers & POs, manage facility inventory, inspect reports',
  },
  {
    role: 'Supply Chain Manager',
    scope: 'All Connected Facilities (Network-Wide)',
    permissions: 'Network coordination, transfer & PO approvals, facility management, data reset',
  },
  {
    role: 'Pharmacy Manager',
    scope: 'Assigned Facility Dispensary',
    permissions: 'Batch & expiry tracking, daily dispensing logs, propose transfers & POs',
  },
  {
    role: 'System Administrator',
    scope: 'Platform & Network Administration',
    permissions: 'Full platform configuration, facility management, role assignment, audit governance',
  },
];

function downloadCsv(filename: string, headers: string[], rows: Array<Array<string | number>>) {
  const escape = (val: string | number) => {
    let str = String(val ?? '');
    // Neutralize CSV formula injection (CWE-1236) on non-numeric strings
    if (typeof val !== 'number' && /^[=+\-@\t\r]/.test(str)) {
      str = `'${str}`;
    }
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

interface ReportsViewProps {
  state: DawaiAppState;
  intel: NetworkIntelligence;
}

export const ReportsView: React.FC<ReportsViewProps> = ({ state, intel }) => {
  const approvedTransfers = state.transfers.filter((t) => t.status === 'Approved');
  const totalDecisions = state.transfers.filter(
    (t) => t.status === 'Approved' || t.status === 'Rejected'
  ).length;
  const acceptanceRate =
    totalDecisions > 0 ? Math.round((approvedTransfers.length / totalDecisions) * 100) : 0;

  const avgConfidence =
    intel.predictions.length > 0
      ? Math.round(
          intel.predictions.reduce((s, p) => s + p.confidencePercent, 0) / intel.predictions.length
        )
      : 0;

  // Chart 1: Daily Network Consumption Trend
  const dailyConsumptionSeries = useMemo(() => {
    const byDate = new Map<string, number>();
    for (const c of state.consumption) {
      byDate.set(c.date, Number(((byDate.get(c.date) ?? 0) + c.quantityConsumed).toFixed(1)));
    }
    return Array.from(byDate.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-14)
      .map(([date, total]) => ({ date: date.slice(5), total }));
  }, [state.consumption]);

  // Chart 2: Procurement Spend & Expiry Wastage by Supplier / Category
  const supplierSpendSeries = useMemo(() => {
    const bySupplier = new Map<string, number>();
    for (const rec of intel.procurementRecommendations) {
      bySupplier.set(
        rec.supplierName,
        Number(((bySupplier.get(rec.supplierName) ?? 0) + rec.estimatedCost).toFixed(2))
      );
    }
    return Array.from(bySupplier.entries()).map(([supplier, cost]) => ({
      supplier: supplier.split(' ').slice(0, 2).join(' '),
      cost,
    }));
  }, [intel.procurementRecommendations]);

  const reports = [
    {
      id: 'facility-inventory',
      title: 'Facility Inventory & Safety Threshold Report',
      description:
        'Complete stock balances, reserved quantities, and minimum stock thresholds across all facilities.',
      records: intel.predictions.length,
      onExport: () =>
        downloadCsv(
          'dawai-facility-inventory.csv',
          ['Facility', 'Medicine', 'Category', 'Available', 'Reserved', 'Safety Min', 'Unit', 'Risk'],
          intel.predictions.map((p) => [
            p.facilityName,
            p.medicineName,
            p.category,
            p.currentStock,
            p.reservedStock,
            p.minimumStockLevel,
            p.unit,
            p.riskLevel,
          ])
        ),
    },
    {
      id: 'stockout-predictions',
      title: 'Stockout Prediction & Demand Forecast Report',
      description:
        '14-day blended daily consumption rates, days remaining, projected stockout dates, and confidence scores.',
      records: intel.predictions.length,
      onExport: () =>
        downloadCsv(
          'dawai-stockout-predictions.csv',
          [
            'Facility',
            'Medicine',
            'Current Stock',
            'Avg Daily Use',
            'Days Remaining',
            'Adjusted Days (With POs)',
            'Est Stockout Date',
            'Lead Time (d)',
            'Confidence %',
            'Risk Level',
          ],
          intel.predictions.map((p) => [
            p.facilityName,
            p.medicineName,
            p.currentStock,
            p.avgDailyConsumption,
            p.daysRemaining,
            p.adjustedDaysRemaining,
            p.predictedStockoutDate,
            p.supplierLeadTimeDays,
            p.confidencePercent,
            p.riskLevel,
          ])
        ),
    },
    {
      id: 'expiry-wastage',
      title: 'FEFO Expiry & Projected Wastage Report',
      description:
        'Batch-level shelf life, estimated consumption before expiry, and projected unconsumed wastage cost.',
      records: intel.expiryRisks.length,
      onExport: () =>
        downloadCsv(
          'dawai-expiry-wastage.csv',
          [
            'Batch #',
            'Medicine',
            'Facility',
            'Available',
            'Expiry Date',
            'Shelf Life (d)',
            'Est Use Before Expiry',
            'Projected Wastage Units',
            'Wastage Cost ($)',
          ],
          intel.expiryRisks.map((e) => [
            e.batchNumber,
            e.medicineName,
            e.facilityName,
            e.availableQuantity,
            e.expiryDate,
            e.remainingShelfLifeDays,
            e.estimatedConsumptionBeforeExpiry,
            e.projectedWastageUnits,
            e.projectedWastageCost,
          ])
        ),
    },
    {
      id: 'redistribution',
      title: 'Redistribution Proposals & Approval History',
      description: 'All pending AI transfer proposals and completed human authorization records.',
      records: intel.recommendedTransfers.length + state.transfers.length,
      onExport: () =>
        downloadCsv(
          'dawai-redistribution-report.csv',
          [
            'Transfer ID',
            'Status',
            'Medicine',
            'From Facility',
            'To Facility',
            'Batch',
            'Quantity',
            'Transit Hours',
            'Decided By',
          ],
          [...intel.recommendedTransfers, ...state.transfers].map((t) => [
            t.id,
            t.status,
            t.medicineName,
            t.fromFacilityName,
            t.toFacilityName,
            t.batchNumber,
            t.recommendedQuantity,
            t.transitHours,
            t.decidedBy ?? 'Pending Review',
          ])
        ),
    },
    {
      id: 'procurement',
      title: 'Procurement Forecast & Purchase Orders Report',
      description:
        '30-day demand projections, reorder points, recommended order quantities, and active PO statuses.',
      records: intel.procurementRecommendations.length + state.purchaseOrders.length,
      onExport: () =>
        downloadCsv(
          'dawai-procurement-plan.csv',
          [
            'Facility',
            'Medicine',
            'Supplier',
            'Current Stock',
            '30d Forecast',
            'Reorder Point',
            'Recommended Qty',
            'Reorder Date',
            'Est Cost ($)',
            'Priority',
          ],
          intel.procurementRecommendations.map((r) => [
            r.facilityName,
            r.medicineName,
            r.supplierName,
            r.currentStock,
            r.forecast30DayDemand,
            r.reorderPoint,
            r.recommendedQuantity,
            r.suggestedReorderDate,
            r.estimatedCost,
            r.priority,
          ])
        ),
    },
    {
      id: 'consumption',
      title: 'Historical Daily Medicine Consumption Log',
      description: 'Raw 14-day ward dispensing dataset used by the forecasting pipeline.',
      records: state.consumption.length,
      onExport: () =>
        downloadCsv(
          'dawai-consumption-history.csv',
          ['Date', 'Facility ID', 'Medicine ID', 'Quantity Consumed'],
          state.consumption.map((c) => [c.date, c.facilityId, c.medicineId, c.quantityConsumed])
        ),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Simulated Prototype KPIs */}
      <section className="bg-white border border-[#DDE6DD] rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#E5ECE5]">
          <div>
            <h2 className="font-editorial text-lg text-[#171717]">
              Network Performance KPIs
            </h2>
            <p className="text-xs text-[#718096]">
              Indicators calculated live from recorded facility inventory, dispensing logs, and approved actions.
            </p>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-3.5 rounded-lg bg-[#FAFDF9] border border-[#E5ECE5]">
            <div className="text-[11px] text-[#718096]">Stockout Risk Detection</div>
            <div className="mt-1 text-xl font-bold text-[#171717] tabular-nums">
              {intel.kpis.atRiskItems} events
            </div>
            <div className="mt-0.5 text-[11px] text-[#718096]">
              {intel.kpis.criticalStockouts} critical,{' '}
              {intel.kpis.atRiskItems - intel.kpis.criticalStockouts} high
              {intel.impact.mitigatedAtRiskCount > 0
                ? ` · ${intel.impact.mitigatedAtRiskCount} covered by incoming stock`
                : ''}
            </div>
          </div>

          <div className="p-3.5 rounded-lg bg-[#FAFDF9] border border-[#E5ECE5]">
            <div className="text-[11px] text-[#718096]">Mean Forecast Confidence</div>
            <div className="mt-1 text-xl font-bold text-[#0066CC] tabular-nums">
              {avgConfidence}%
            </div>
            <div className="mt-0.5 text-[11px] text-[#718096]">14-day demand variance model</div>
          </div>

          <div className="p-3.5 rounded-lg bg-[#FAFDF9] border border-[#E5ECE5]">
            <div className="text-[11px] text-[#718096]">Redistribution Performance</div>
            <div className="mt-1 text-xl font-bold text-[#4F7942] tabular-nums">
              {totalDecisions > 0 ? `${acceptanceRate}%` : 'Pending'}
            </div>
            <div className="mt-0.5 text-[11px] text-[#718096]">
              {approvedTransfers.length} approved of {totalDecisions} reviewed
              {intel.impact.unitsRedistributed > 0
                ? ` · ${intel.impact.unitsRedistributed.toLocaleString()} units moved`
                : ''}
            </div>
          </div>

          <div className="p-3.5 rounded-lg bg-[#FAFDF9] border border-[#E5ECE5]">
            <div className="text-[11px] text-[#718096]">Preventable Expiry Exposure</div>
            <div className="mt-1 text-xl font-bold text-[#B45309] tabular-nums">
              ${intel.kpis.projectedWastageValue.toLocaleString()}
            </div>
            <div className="mt-0.5 text-[11px] text-[#718096]">
              {intel.kpis.projectedWastageUnits} units flagged via FEFO
              {intel.impact.expiryWastePreventedUnits > 0
                ? ` · ${intel.impact.expiryWastePreventedUnits.toLocaleString()}u salvaged`
                : ''}
            </div>
          </div>
        </div>
      </section>

      {/* Live Analytics Charts */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-[#DDE6DD] rounded-xl p-5">
          <div className="mb-3">
            <h3 className="font-editorial text-base text-[#171717]">
              Network Daily Consumption Trend (14 Days)
            </h3>
            <p className="text-xs text-[#718096]">
              Aggregate units dispensed daily across all connected facilities
            </p>
          </div>
          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={dailyConsumptionSeries} margin={{ top: 6, right: 12, left: -12, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EBF0EB" />
                <XAxis
                  dataKey="date"
                  tick={{ fontSize: 10, fill: '#718096' }}
                  axisLine={{ stroke: '#DDE6DD' }}
                  tickLine={false}
                />
                <YAxis tick={{ fontSize: 11, fill: '#718096' }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #DDE6DD',
                    fontSize: '12px',
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="total"
                  name="Total Units Consumed"
                  stroke="#4F7942"
                  strokeWidth={2.5}
                  dot={{ r: 3, fill: '#4F7942' }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-[#DDE6DD] rounded-xl p-5">
          <div className="mb-3">
            <h3 className="font-editorial text-base text-[#171717]">
              Procurement Analytics by Supplier
            </h3>
            <p className="text-xs text-[#718096]">
              Estimated replenishment spend across recommended orders ($)
            </p>
          </div>
          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={supplierSpendSeries} margin={{ top: 6, right: 12, left: -6, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EBF0EB" vertical={false} />
                <XAxis
                  dataKey="supplier"
                  tick={{ fontSize: 10, fill: '#374151' }}
                  axisLine={{ stroke: '#DDE6DD' }}
                  tickLine={false}
                />
                <YAxis tick={{ fontSize: 11, fill: '#718096' }} axisLine={false} tickLine={false} />
                <Tooltip
                  cursor={{ fill: '#F5F8F5' }}
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #DDE6DD',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="cost" name="Est. Spend ($)" fill="#007FFF" radius={[4, 4, 0, 0]} barSize={32} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Downloadable Operational Reports Grid */}
      <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {reports.map((rep) => (
          <div
            key={rep.id}
            className="bg-white border border-[#DDE6DD] rounded-xl p-5 flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between text-xs text-[#718096] mb-2">
                <FileSpreadsheet className="w-4 h-4 text-[#4F7942]" aria-hidden="true" />
                <span className="font-mono tabular-nums">{rep.records} rows</span>
              </div>
              <h3 className="font-display text-sm font-bold text-[#171717]">{rep.title}</h3>
              <p className="mt-1.5 text-xs text-[#718096] leading-relaxed">{rep.description}</p>
            </div>
            <button
              type="button"
              onClick={rep.onExport}
              className="mt-4 w-full h-9 px-3 text-xs font-semibold text-[#4F7942] bg-[#EDF4EB] hover:bg-[#DFECDC] rounded-lg inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Export CSV</span>
            </button>
          </div>
        ))}
      </section>
    </div>
  );
};

interface AdminViewProps {
  state: DawaiAppState;
  currentUser: UserAccount;
  onAddFacility: (payload: {
    name: string;
    city: string;
    region: string;
    beds: number;
    type: string;
    contactName: string;
  }) => void;
  onResetSimulation: () => void;
}

const AUDIT_PAGE_SIZE = 10;

export const AdminView: React.FC<AdminViewProps> = ({
  state,
  currentUser,
  onAddFacility,
  onResetSimulation,
}) => {
  const [showAddFac, setShowAddFac] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [facName, setFacName] = useState('');
  const [facCity, setFacCity] = useState('');
  const [facRegion, setFacRegion] = useState('Central District');
  const [facBeds, setFacBeds] = useState(140);
  const [facType, setFacType] = useState('Regional Community Hospital');
  const [facContact, setFacContact] = useState('');
  const [auditPage, setAuditPage] = useState(1);

  const permissions = getPermissions(currentUser.role);

  const totalAuditPages = Math.max(1, Math.ceil(state.auditLogs.length / AUDIT_PAGE_SIZE));
  const safeAuditPage = Math.min(auditPage, totalAuditPages);
  const paginatedAudits = useMemo(
    () =>
      state.auditLogs.slice(
        (safeAuditPage - 1) * AUDIT_PAGE_SIZE,
        safeAuditPage * AUDIT_PAGE_SIZE
      ),
    [state.auditLogs, safeAuditPage]
  );

  const handleAddFacility = (e: React.FormEvent) => {
    e.preventDefault();
    if (!facName.trim() || !facCity.trim() || !permissions.canManageFacilities) return;
    onAddFacility({
      name: facName.trim(),
      city: facCity.trim(),
      region: facRegion.trim(),
      beds: Number(facBeds),
      type: facType.trim(),
      contactName: facContact.trim() || currentUser.name,
    });
    setFacName('');
    setFacCity('');
    setFacContact('');
    setShowAddFac(false);
  };

  return (
    <div className="space-y-6">
      {/* Connected Healthcare Facilities */}
      <section className="bg-white border border-[#DDE6DD] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E5ECE5] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-editorial text-lg text-[#171717]">
              Connected Healthcare Facilities
            </h2>
            <p className="text-xs text-[#718096]">
              Manage network hospitals and clinics sharing live supply intelligence.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!permissions.canResetSimulation}
              title={
                permissions.canResetSimulation
                  ? 'Restore initial simulated dataset'
                  : 'Requires System Administrator or Supply Chain Manager role'
              }
              onClick={() => setShowResetConfirm(true)}
              className="h-9 px-3.5 text-xs font-semibold text-[#B45309] bg-[#FFFBEB] hover:bg-[#FEF3C7] disabled:opacity-45 border border-[#FDE68A] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Clear Network Data</span>
            </button>
            <button
              type="button"
              disabled={!permissions.canManageFacilities}
              title={
                permissions.canManageFacilities
                  ? 'Connect a new facility to the network'
                  : 'Requires Facility/Network Administrator role'
              }
              onClick={() => setShowAddFac(true)}
              className="h-9 px-3.5 text-xs font-semibold text-white bg-[#4F7942] hover:bg-[#3B5D31] disabled:opacity-45 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Facility</span>
            </button>
          </div>
        </div>

        {state.facilities.length === 0 ? (
          <div className="p-8 text-center">
            <Building2 className="w-8 h-8 text-[#94A3B8] mx-auto mb-2" />
            <p className="text-sm font-semibold text-[#171717]">
              No healthcare facilities connected yet
            </p>
            <p className="mt-1 text-xs text-[#718096]">
              Add your first hospital or clinic to start tracking inventory and stockout predictions.
            </p>
            {permissions.canManageFacilities && (
              <button
                type="button"
                onClick={() => setShowAddFac(true)}
                className="mt-3 h-9 px-4 text-xs font-semibold text-white bg-[#4F7942] hover:bg-[#3B5D31] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add your first hospital</span>
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-px bg-[#E5ECE5]">
            {state.facilities.map((fac) => (
              <div key={fac.id} className="bg-white p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-[#718096] font-mono">
                      <Building2 className="w-3.5 h-3.5 text-[#4F7942]" />
                      <span>{fac.code}</span>
                      <span>·</span>
                      <span className="font-sans">{fac.type}</span>
                    </div>
                    <h3 className="mt-1 font-display text-sm font-bold text-[#171717]">{fac.name}</h3>
                    <p className="mt-1 text-xs text-[#718096]">
                      {fac.city}, {fac.region} · Lead Contact: {fac.contactName}
                    </p>
                  </div>
                  <span className="font-mono text-xs font-semibold text-[#4F7942] tabular-nums whitespace-nowrap">
                    {fac.beds} beds
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Role-Based Access Governance */}
      <section className="bg-white border border-[#DDE6DD] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E5ECE5]">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#4F7942]" />
            <h3 className="font-editorial text-base text-[#171717]">
              Role-Based Access Control (RBAC) Directory
            </h3>
          </div>
          <p className="text-xs text-[#718096]">
            Active persona: <strong className="text-[#171717]">{currentUser.name}</strong> ({currentUser.role})
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#E5ECE5] bg-[#FAFDF9] text-[11px] font-semibold text-[#718096]">
                <th className="py-2.5 px-4">Role</th>
                <th className="py-2.5 px-3">Scope</th>
                <th className="py-2.5 px-4">Permissions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF2EE]">
              {SYSTEM_ROLES_DIRECTORY.map((item) => (
                <tr key={item.role} className={item.role === currentUser.role ? 'bg-[#EDF4EB]/60' : ''}>
                  <td className="py-2.5 px-4 font-medium text-[#171717]">
                    {item.role}
                    {item.role === currentUser.role && (
                      <span className="ml-2 text-[10px] font-semibold text-[#4F7942]">
                        (Your Active Role)
                      </span>
                    )}
                  </td>
                  <td className="py-2.5 px-3 text-[#4B5563]">{item.scope}</td>
                  <td className="py-2.5 px-4 text-[#718096]">{item.permissions}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Immutable Audit Log */}
      <section className="bg-white border border-[#DDE6DD] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E5ECE5]">
          <h3 className="font-editorial text-base text-[#171717]">
            System Audit Log ({state.auditLogs.length} Events)
          </h3>
          <p className="text-xs text-[#718096]">
            Complete chronological trail of inventory mutations, transfer decisions, and purchase orders.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#E5ECE5] bg-[#FAFDF9] text-[11px] font-semibold text-[#718096]">
                <th className="py-2.5 px-4">Timestamp</th>
                <th className="py-2.5 px-3">Actor & Role</th>
                <th className="py-2.5 px-3">Action</th>
                <th className="py-2.5 px-3">Target</th>
                <th className="py-2.5 px-4">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF2EE]">
              {paginatedAudits.map((log) => (
                <tr key={log.id}>
                  <td className="py-2.5 px-4 font-mono tabular-nums text-[#718096] whitespace-nowrap">
                    {new Date(log.timestamp).toLocaleString([], {
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </td>
                  <td className="py-2.5 px-3">
                    <div className="font-semibold text-[#171717]">{log.actorName}</div>
                    <div className="text-[11px] text-[#718096]">{log.actorRole}</div>
                  </td>
                  <td className="py-2.5 px-3 font-medium text-[#4F7942] whitespace-nowrap">
                    {log.actionType}
                  </td>
                  <td className="py-2.5 px-3 font-medium text-[#171717]">{log.targetSummary}</td>
                  <td className="py-2.5 px-4 text-[#4B5563]">{log.details}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <PaginationBar
          currentPage={safeAuditPage}
          totalItems={state.auditLogs.length}
          pageSize={AUDIT_PAGE_SIZE}
          onPageChange={setAuditPage}
        />
      </section>

      {/* Add Facility Modal */}
      {showAddFac && (
        <Modal
          title="Connect Healthcare Facility"
          subtitle="Register a new hospital or clinic node on the DAWAI supply network."
          maxWidthClass="max-w-md"
          onClose={() => setShowAddFac(false)}
        >
          <form onSubmit={handleAddFacility} className="space-y-3 text-xs">
            <div>
              <label htmlFor="fac-name-input" className="block font-medium text-[#374151] mb-1">Facility Name</label>
              <input
                id="fac-name-input"
                type="text"
                required
                value={facName}
                onChange={(e) => setFacName(e.target.value)}
                placeholder="Riverside Medical Center (Facility E)"
                className="w-full h-9 px-3 border border-[#D4DFD4] rounded-lg"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="fac-city-input" className="block font-medium text-[#374151] mb-1">City</label>
                <input
                  id="fac-city-input"
                  type="text"
                  required
                  value={facCity}
                  onChange={(e) => setFacCity(e.target.value)}
                  placeholder="Northside"
                  className="w-full h-9 px-3 border border-[#D4DFD4] rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="fac-beds-input" className="block font-medium text-[#374151] mb-1">Bed Capacity</label>
                <input
                  id="fac-beds-input"
                  type="number"
                  min={10}
                  max={2000}
                  value={facBeds}
                  onChange={(e) => setFacBeds(Number(e.target.value))}
                  className="w-full h-9 px-3 font-mono border border-[#D4DFD4] rounded-lg"
                />
              </div>
            </div>
            <div>
              <label htmlFor="fac-region-input" className="block font-medium text-[#374151] mb-1">Region</label>
              <input
                id="fac-region-input"
                type="text"
                value={facRegion}
                onChange={(e) => setFacRegion(e.target.value)}
                className="w-full h-9 px-3 border border-[#D4DFD4] rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="fac-type-input" className="block font-medium text-[#374151] mb-1">Facility Type</label>
              <input
                id="fac-type-input"
                type="text"
                value={facType}
                onChange={(e) => setFacType(e.target.value)}
                className="w-full h-9 px-3 border border-[#D4DFD4] rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="fac-contact-input" className="block font-medium text-[#374151] mb-1">Lead Coordinator</label>
              <input
                id="fac-contact-input"
                type="text"
                value={facContact}
                onChange={(e) => setFacContact(e.target.value)}
                placeholder="Dr. Arjun Rao"
                className="w-full h-9 px-3 border border-[#D4DFD4] rounded-lg"
              />
            </div>
            <div className="pt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddFac(false)}
                className="px-4 py-2 font-medium text-[#4B5563] border border-[#D4DFD4] rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 font-semibold text-white bg-[#4F7942] hover:bg-[#3B5D31] rounded-lg cursor-pointer"
              >
                Connect Facility
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Clear Network Data Confirmation Modal */}
      {showResetConfirm && (
        <Modal
          title="Clear All Network Data?"
          maxWidthClass="max-w-md"
          onClose={() => setShowResetConfirm(false)}
        >
          <div className="space-y-4 text-xs">
            <div className="p-3 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] text-[#92400E] flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                This clears all connected facilities, medicines, stock batches, consumption history, transfers, and purchase orders back to an empty database.
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowResetConfirm(false)}
                className="px-4 py-2 font-medium text-[#4B5563] border border-[#D4DFD4] rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowResetConfirm(false);
                  onResetSimulation();
                }}
                className="px-4 py-2 font-semibold text-white bg-[#B45309] hover:bg-[#92400E] rounded-lg cursor-pointer"
              >
                Clear All Data
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};
