import React, { useMemo, useState } from 'react';
import {
  ShoppingCart,
  PackageCheck,
  CheckCircle2,
  XCircle,
  Plus,
  Clock,
  DollarSign,
} from 'lucide-react';
import {
  DawaiAppState,
  ProcurementRecommendation,
  UserAccount,
} from '../types/dawai';
import { NetworkIntelligence } from '../engine/supplyIntelligence';
import { getPermissions } from '../utils/permissions';
import { RiskIndicator, POStatusText } from './StatusText';
import { Modal } from './ui/Modal';

interface ProcurementViewProps {
  state: DawaiAppState;
  intel: NetworkIntelligence;
  selectedFacilityFilter: string;
  currentUser: UserAccount;
  onCreatePurchaseOrder: (rec: ProcurementRecommendation) => void;
  onCreateCustomPurchaseOrder: (payload: {
    facilityId: string;
    medicineId: string;
    quantity: number;
    notes: string;
  }) => void;
  onApprovePurchaseOrder: (poId: string) => void;
  onCancelPurchaseOrder: (poId: string) => void;
  onReceivePurchaseOrder: (poId: string) => void;
}

export const ProcurementView: React.FC<ProcurementViewProps> = ({
  state,
  intel,
  selectedFacilityFilter,
  currentUser,
  onCreatePurchaseOrder,
  onCreateCustomPurchaseOrder,
  onApprovePurchaseOrder,
  onCancelPurchaseOrder,
  onReceivePurchaseOrder,
}) => {
  const [priorityFilter, setPriorityFilter] = useState<'All' | 'Critical' | 'High' | 'Medium'>('All');
  const [showCustomPoModal, setShowCustomPoModal] = useState(false);
  const [poFacId, setPoFacId] = useState(state.facilities[0]?.id ?? '');
  const [poMedId, setPoMedId] = useState(state.medicines[0]?.id ?? '');
  const [poQty, setPoQty] = useState(50);
  const [poNotes, setPoNotes] = useState('');

  const canApprovePO = getPermissions(currentUser.role).canApprovePurchaseOrders;

  const filteredRecs = useMemo(() => {
    return intel.procurementRecommendations.filter((r) => {
      if (selectedFacilityFilter !== 'all' && r.facilityId !== selectedFacilityFilter) {
        return false;
      }
      if (priorityFilter !== 'All' && r.priority !== priorityFilter) return false;
      return true;
    });
  }, [intel.procurementRecommendations, selectedFacilityFilter, priorityFilter]);

  const filteredPOs = useMemo(() => {
    if (selectedFacilityFilter === 'all') return state.purchaseOrders;
    return state.purchaseOrders.filter((po) => po.facilityId === selectedFacilityFilter);
  }, [state.purchaseOrders, selectedFacilityFilter]);

  const activePOKeys = useMemo(() => {
    const map = new Map<string, string>();
    for (const po of state.purchaseOrders) {
      if (po.status === 'Pending Approval' || po.status === 'Ordered') {
        map.set(`${po.facilityId}::${po.medicineId}`, po.id);
      }
    }
    return map;
  }, [state.purchaseOrders]);

  const totalRecommendedSpend = filteredRecs.reduce((s, r) => s + r.estimatedCost, 0);
  const pendingApprovalPOs = filteredPOs.filter((p) => p.status === 'Pending Approval').length;
  const activeOrderedPOs = filteredPOs.filter((p) => p.status === 'Ordered').length;

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (poQty <= 0) return;
    onCreateCustomPurchaseOrder({
      facilityId: poFacId,
      medicineId: poMedId,
      quantity: poQty,
      notes: poNotes.trim(),
    });
    setPoNotes('');
    setShowCustomPoModal(false);
  };

  return (
    <div className="space-y-6">
      {/* Procurement Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-[#DDE6DD] rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-[#718096]">
            <span>Reorder Triggers</span>
            <ShoppingCart className="w-4 h-4 text-[#4F7942]" aria-hidden="true" />
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold text-[#171717] tabular-nums">
            {filteredRecs.length}
          </div>
          <p className="mt-1 text-xs text-[#718096]">
            Medicines approaching or below lead-time reorder point
          </p>
        </div>

        <div className="bg-white border border-[#DDE6DD] rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-[#718096]">
            <span>Estimated Replenishment Spend</span>
            <DollarSign className="w-4 h-4 text-[#007FFF]" aria-hidden="true" />
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold text-[#0066CC] tabular-nums">
            ${totalRecommendedSpend.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <p className="mt-1 text-xs text-[#718096]">
            Covers 30-day forecasted demand + safety buffer
          </p>
        </div>

        <div className="bg-white border border-[#DDE6DD] rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-[#718096]">
            <span>Active Purchase Orders</span>
            <Clock className="w-4 h-4 text-[#D97706]" aria-hidden="true" />
          </div>
          <div className="mt-2 font-mono text-2xl font-semibold text-[#171717] tabular-nums">
            {pendingApprovalPOs + activeOrderedPOs}
          </div>
          <p className="mt-1 text-xs text-[#718096]">
            {pendingApprovalPOs} awaiting approval · {activeOrderedPOs} in supplier transit
          </p>
        </div>
      </div>

      {/* Recommended Procurement Queue */}
      <section className="bg-white border border-[#DDE6DD] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E5ECE5] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-[#171717]">
              Intelligent Procurement Planning
            </h2>
            <p className="text-xs text-[#718096]">
              Reorder points calculated from 30-day demand forecasts, supplier lead times, minimum safety stock, and pending incoming supply.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1 p-0.5 bg-[#F1F5F1] rounded-lg">
              {(['All', 'Critical', 'High', 'Medium'] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPriorityFilter(p)}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    priorityFilter === p
                      ? 'bg-white text-[#171717] shadow-xs'
                      : 'text-[#718096] hover:text-[#171717]'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
            <button
              type="button"
              disabled={state.facilities.length === 0 || state.medicines.length === 0}
              title={
                state.facilities.length === 0 || state.medicines.length === 0
                  ? 'Add at least 1 facility and 1 medicine first'
                  : 'Create a custom purchase request'
              }
              onClick={() => {
                setPoFacId((curr) => curr || state.facilities[0]?.id || '');
                setPoMedId((curr) => curr || state.medicines[0]?.id || '');
                setShowCustomPoModal(true);
              }}
              className="h-8.5 px-3 bg-[#007FFF] hover:bg-[#0066CC] disabled:opacity-45 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Custom PO</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#E5ECE5] bg-[#FAFDF9] text-[11px] font-semibold text-[#718096]">
                <th className="py-3 px-4">Medicine & Supplier</th>
                <th className="py-3 px-3">Facility</th>
                <th className="py-3 px-3 text-right">Stock / Incoming</th>
                <th className="py-3 px-3 text-right">30d Forecast</th>
                <th className="py-3 px-3 text-right">Reorder Qty</th>
                <th className="py-3 px-3 text-right">Reorder / ETA</th>
                <th className="py-3 px-3 text-right">Est. Cost</th>
                <th className="py-3 px-3">Priority</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF2EE]">
              {filteredRecs.map((rec) => {
                const existingPoId = activePOKeys.get(rec.key);
                return (
                  <tr key={rec.key} className="hover:bg-[#F7FAF7]">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-[#171717]">{rec.medicineName}</div>
                      <div className="text-[11px] text-[#718096]">
                        {rec.supplierName} · {rec.leadTimeDays}d lead time
                      </div>
                    </td>
                    <td className="py-3 px-3 text-[#374151]">{rec.facilityShortName}</td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums">
                      <span className="font-semibold text-[#171717]">{rec.currentStock}</span>
                      <span className="text-[#718096]"> / +{rec.pendingIncoming}</span>
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-[#374151]">
                      {rec.forecast30DayDemand} {rec.unit}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-[#0066CC]">
                      {rec.recommendedQuantity} {rec.unit}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-[#4B5563]">
                      <div>{rec.suggestedReorderDate}</div>
                      <div className="text-[10px] text-[#718096]">
                        ETA {rec.estimatedReplenishmentDate}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums text-[#171717]">
                      ${rec.estimatedCost.toFixed(2)}
                    </td>
                    <td className="py-3 px-3">
                      <RiskIndicator level={rec.priority} />
                    </td>
                    <td className="py-3 px-4 text-right">
                      {existingPoId ? (
                        <span className="font-mono text-[11px] font-semibold text-[#0066CC]">
                          {existingPoId} Active
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onCreatePurchaseOrder(rec)}
                          className="px-3 py-1.5 text-[11px] font-semibold text-white bg-[#4F7942] hover:bg-[#3B5D31] rounded-md inline-flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer"
                        >
                          <ShoppingCart className="w-3 h-3" aria-hidden="true" />
                          <span>Generate PO</span>
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
              {filteredRecs.length === 0 && (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-xs text-[#718096]">
                    All medicines in this view are comfortably above their reorder points.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Purchase Orders History & Receiving */}
      <section className="bg-white border border-[#DDE6DD] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E5ECE5]">
          <h3 className="font-display text-sm font-bold text-[#171717]">
            Purchase Requests & Order Tracking
          </h3>
          <p className="text-xs text-[#718096]">
            Approve pending purchase requests, cancel unnecessary orders, or mark delivered shipments as received to credit inventory.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#E5ECE5] bg-[#FAFDF9] text-[11px] font-semibold text-[#718096]">
                <th className="py-3 px-4">PO Number</th>
                <th className="py-3 px-3">Medicine & Supplier</th>
                <th className="py-3 px-3">Facility</th>
                <th className="py-3 px-3 text-right">Quantity</th>
                <th className="py-3 px-3 text-right">Total Cost</th>
                <th className="py-3 px-3 text-right">Expected Delivery</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-4 text-right">Workflow Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF2EE]">
              {filteredPOs.map((po) => (
                <tr key={po.id} className="hover:bg-[#F7FAF7]">
                  <td className="py-3 px-4 font-mono font-semibold text-[#171717]">{po.id}</td>
                  <td className="py-3 px-3">
                    <div className="font-semibold text-[#171717]">{po.medicineName}</div>
                    <div className="text-[11px] text-[#718096]">{po.supplierName}</div>
                  </td>
                  <td className="py-3 px-3 text-[#374151]">{po.facilityName}</td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-[#171717]">
                    {po.quantity} {po.unit}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-[#374151]">
                    ${po.totalCost.toFixed(2)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-[#4B5563]">
                    {po.expectedDeliveryDate}
                  </td>
                  <td className="py-3 px-3">
                    <POStatusText status={po.status} />
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-2">
                      {po.status === 'Pending Approval' && (
                        <>
                          <button
                            type="button"
                            disabled={!canApprovePO}
                            title={
                              canApprovePO
                                ? 'Approve and dispatch to supplier'
                                : 'Requires Administrator or Supply Chain Manager role'
                            }
                            onClick={() => onApprovePurchaseOrder(po.id)}
                            className="px-3 py-1.5 text-[11px] font-semibold text-white bg-[#007FFF] hover:bg-[#0066CC] disabled:opacity-45 rounded-md inline-flex items-center gap-1 cursor-pointer"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Approve</span>
                          </button>
                          {canApprovePO && (
                            <button
                              type="button"
                              onClick={() => onCancelPurchaseOrder(po.id)}
                              className="px-2.5 py-1.5 text-[11px] font-semibold text-[#B91C1C] border border-[#FECACA] hover:bg-[#FEF2F2] rounded-md inline-flex items-center gap-1 cursor-pointer"
                            >
                              <XCircle className="w-3 h-3" />
                              <span>Cancel</span>
                            </button>
                          )}
                        </>
                      )}
                      {po.status === 'Ordered' && (
                        <button
                          type="button"
                          onClick={() => onReceivePurchaseOrder(po.id)}
                          className="px-3 py-1.5 text-[11px] font-semibold text-[#4F7942] bg-[#EDF4EB] hover:bg-[#DFECDC] rounded-md inline-flex items-center gap-1 cursor-pointer"
                        >
                          <PackageCheck className="w-3.5 h-3.5" />
                          <span>Receive Shipment</span>
                        </button>
                      )}
                      {po.status === 'Received' && (
                        <span className="text-[11px] text-[#718096]">Stock credited</span>
                      )}
                      {po.status === 'Cancelled' && (
                        <span className="text-[11px] text-[#718096]">Cancelled</span>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {filteredPOs.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-xs text-[#718096]">
                    No purchase orders recorded for this scope.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Custom Purchase Order Modal */}
      {showCustomPoModal && (
        <Modal
          title="Create Custom Purchase Request"
          subtitle="Generate a manual supplier order request for approval."
          maxWidthClass="max-w-md"
          onClose={() => setShowCustomPoModal(false)}
        >
          <form onSubmit={handleCustomSubmit} className="space-y-3.5 text-xs">
            <div>
              <label className="block font-medium text-[#374151] mb-1">Facility</label>
              <select
                value={poFacId}
                onChange={(e) => setPoFacId(e.target.value)}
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
              <label className="block font-medium text-[#374151] mb-1">Medicine</label>
              <select
                value={poMedId}
                onChange={(e) => setPoMedId(e.target.value)}
                className="w-full h-9 px-2.5 border border-[#D4DFD4] rounded-lg"
              >
                {state.medicines.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} (${m.unitCost.toFixed(2)}/{m.unit})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-[#374151] mb-1">Order Quantity</label>
              <input
                type="number"
                min={1}
                max={5000}
                required
                value={poQty}
                onChange={(e) => setPoQty(Number(e.target.value))}
                className="w-full h-9 px-3 font-mono border border-[#D4DFD4] rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-[#374151] mb-1">Justification Notes</label>
              <input
                type="text"
                value={poNotes}
                onChange={(e) => setPoNotes(e.target.value)}
                placeholder="e.g., Pre-seasonal reserve buffer"
                className="w-full h-9 px-3 border border-[#D4DFD4] rounded-lg"
              />
            </div>
            <div className="pt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCustomPoModal(false)}
                className="px-4 py-2 font-medium text-[#4B5563] border border-[#D4DFD4] rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 font-semibold text-white bg-[#4F7942] hover:bg-[#3B5D31] rounded-lg cursor-pointer"
              >
                Submit Purchase Request
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};
