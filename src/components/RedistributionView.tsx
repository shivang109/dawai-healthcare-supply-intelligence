import React, { useMemo, useState } from 'react';
import { ArrowRight, Plus, CheckCircle2, ArrowLeftRight, Search } from 'lucide-react';
import { DawaiAppState, TransferProposal } from '../types/dawai';
import { NetworkIntelligence } from '../engine/supplyIntelligence';
import { RiskIndicator, TransferStatusText } from './StatusText';
import { Modal } from './ui/Modal';

interface RedistributionViewProps {
  state: DawaiAppState;
  intel: NetworkIntelligence;
  onReviewTransfer: (proposal: TransferProposal) => void;
  onCreateManualTransfer: (payload: {
    medicineId: string;
    fromFacilityId: string;
    toFacilityId: string;
    quantity: number;
    reason: string;
  }) => void;
}

export const RedistributionView: React.FC<RedistributionViewProps> = ({
  state,
  intel,
  onReviewTransfer,
  onCreateManualTransfer,
}) => {
  const [showCustomModal, setShowCustomModal] = useState(false);
  const [medId, setMedId] = useState(state.medicines[0]?.id ?? '');
  const [fromFacId, setFromFacId] = useState(state.facilities[0]?.id ?? '');
  const [toFacId, setToFacId] = useState(state.facilities[1]?.id ?? state.facilities[0]?.id ?? '');
  const [qty, setQty] = useState(15);
  const [reason, setReason] = useState('');
  const [historyFilter, setHistoryFilter] = useState('');

  const completedHistory = useMemo(() => {
    const q = historyFilter.trim().toLowerCase();
    return state.transfers.filter((t) => {
      if (t.status !== 'Approved' && t.status !== 'Rejected') return false;
      if (!q) return true;
      return (
        t.id.toLowerCase().includes(q) ||
        t.medicineName.toLowerCase().includes(q) ||
        t.fromFacilityName.toLowerCase().includes(q) ||
        t.toFacilityName.toLowerCase().includes(q)
      );
    });
  }, [state.transfers, historyFilter]);

  const selectedFromPred = useMemo(
    () =>
      intel.predictions.find(
        (p) => p.facilityId === fromFacId && p.medicineId === medId
      ),
    [intel.predictions, fromFacId, medId]
  );

  const selectedToPred = useMemo(
    () =>
      intel.predictions.find(
        (p) => p.facilityId === toFacId && p.medicineId === medId
      ),
    [intel.predictions, toFacId, medId]
  );

  const selectedMed = useMemo(
    () => state.medicines.find((m) => m.id === medId),
    [state.medicines, medId]
  );

  const maxFromAvailable = selectedFromPred?.currentStock ?? 0;
  const maxSafeFromSurplus = Math.max(
    0,
    (selectedFromPred?.currentStock ?? 0) - (selectedFromPred?.minimumStockLevel ?? 0)
  );
  const invalidManualTransfer =
    !medId ||
    !selectedFromPred ||
    fromFacId === toFacId ||
    qty <= 0 ||
    qty > maxFromAvailable ||
    maxFromAvailable <= 0;

  // Build Facility x Medicine Availability Matrix via O(P) lookup map
  const matrixRows = useMemo(() => {
    const predMap = new Map(intel.predictions.map((p) => [p.key, p]));
    return state.medicines.map((med) => {
      const cells = state.facilities.map((fac) => {
        const pred = predMap.get(`${fac.id}::${med.id}`);
        return {
          facilityId: fac.id,
          hasPred: Boolean(pred),
          dataSufficiency: pred?.dataSufficiency ?? 'insufficient',
          stock: pred?.currentStock ?? 0,
          days: pred?.daysRemaining ?? 999,
          risk: pred?.riskLevel ?? 'Low',
          surplus: pred
            ? Math.max(
                0,
                pred.currentStock -
                  Math.max(
                    pred.minimumStockLevel,
                    Math.ceil(pred.avgDailyConsumption * 10)
                  )
              )
            : 0,
        };
      });
      return { med, cells };
    });
  }, [state.medicines, state.facilities, intel.predictions]);

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (invalidManualTransfer) return;
    onCreateManualTransfer({
      medicineId: medId,
      fromFacilityId: fromFacId,
      toFacilityId: toFacId,
      quantity: qty,
      reason:
        reason.trim() || 'Manual inter-facility stock balancing proposal submitted for review.',
    });
    setReason('');
    setShowCustomModal(false);
  };

  return (
    <div className="space-y-6">
      {/* Pending Transfer Recommendations Queue */}
      <section className="bg-white border border-[#DDE6DD] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E5ECE5] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-editorial text-lg text-[#171717]">
              Smart Redistribution Proposals ({intel.recommendedTransfers.length} Pending)
            </h2>
            <p className="text-xs text-[#718096]">
              Shortage-to-surplus matches validated for FEFO shelf life, transit time, and supplier safety stock. AI never auto-authorizes transfers.
            </p>
          </div>
          <button
            type="button"
            disabled={state.facilities.length < 2 || state.medicines.length === 0}
            title={
              state.facilities.length < 2 || state.medicines.length === 0
                ? 'Connect at least 2 facilities and 1 medicine to propose transfers'
                : 'Create a custom transfer proposal'
            }
            onClick={() => {
              setMedId((curr) => curr || state.medicines[0]?.id || '');
              setFromFacId((curr) => curr || state.facilities[0]?.id || '');
              setToFacId((curr) => curr || state.facilities[1]?.id || state.facilities[0]?.id || '');
              setShowCustomModal(true);
            }}
            className="h-9 px-3.5 bg-[#4F7942] hover:bg-[#3B5D31] disabled:opacity-45 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>New Transfer Proposal</span>
          </button>
        </div>

        {intel.recommendedTransfers.length === 0 ? (
          <div className="p-8 text-center">
            <CheckCircle2 className="w-8 h-8 text-[#4F7942] mx-auto mb-2" />
            <p className="text-sm font-semibold text-[#171717]">
              No pending transfer proposals in queue
            </p>
            <p className="mt-1 text-xs text-[#718096]">
              All critical shortage-to-surplus matches have been processed. You may still propose a custom transfer above.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#EBF0EB]">
            {intel.recommendedTransfers.map((prop) => (
              <div
                key={prop.id}
                className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-5 hover:bg-[#FAFDF9] transition-colors"
              >
                <div className="flex-1 min-w-0 space-y-2">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                    <RiskIndicator level={prop.priority} />
                    <span className="text-[#CBD5CE]" aria-hidden="true">·</span>
                    <span className="font-mono text-[#718096]">{prop.id}</span>
                    <span className="text-[#CBD5CE]" aria-hidden="true">·</span>
                    <span className="font-display text-sm font-bold text-[#171717]">
                      {prop.medicineName}
                    </span>
                    <span className="text-[#CBD5CE]" aria-hidden="true">·</span>
                    <span className="font-mono font-semibold text-[#0066CC] tabular-nums">
                      {prop.recommendedQuantity} {prop.unit}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#171717]">
                    <span>{prop.fromFacilityName}</span>
                    <ArrowRight className="w-3.5 h-3.5 text-[#007FFF]" aria-hidden="true" />
                    <span>{prop.toFacilityName}</span>
                    <span className="text-[#718096] font-mono text-[11px] tabular-nums">
                      ({prop.transitHours}h transit · Batch {prop.batchNumber} · Exp {prop.batchExpiryDate})
                    </span>
                  </div>

                  <p className="text-xs text-[#4B5563] leading-relaxed">{prop.reason}</p>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={() => onReviewTransfer(prop)}
                    className="px-4 py-2 text-xs font-semibold text-white bg-[#4F7942] hover:bg-[#3B5D31] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Review & Decide
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Network Facility Stock Matrix */}
      <section className="bg-white border border-[#DDE6DD] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E5ECE5]">
          <h3 className="font-editorial text-base text-[#171717]">
            Cross-Facility Availability & Surplus Matrix
          </h3>
          <p className="text-xs text-[#718096]">
            Compare available units and coverage days across connected facilities to spot imbalances at a glance.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#E5ECE5] bg-[#FAFDF9] text-[11px] font-semibold text-[#718096]">
                <th className="py-3 px-4">Medicine</th>
                {state.facilities.map((fac) => (
                  <th key={fac.id} className="py-3 px-4 text-right">
                    <div>{fac.code}</div>
                    <div className="font-normal text-[10px] text-[#718096] truncate max-w-[140px] ml-auto">
                      {fac.city}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF2EE]">
              {matrixRows.map(({ med, cells }) => (
                <tr key={med.id} className="hover:bg-[#F7FAF7]">
                  <td className="py-2.5 px-4">
                    <div className="font-semibold text-[#171717]">{med.name}</div>
                    <div className="text-[11px] text-[#718096]">
                      {med.category}
                      {med.scenarioAlias ? ` · ${med.scenarioAlias}` : ''}
                    </div>
                  </td>
                  {cells.map((cell) => (
                    <td
                      key={cell.facilityId}
                      className="py-2.5 px-4 text-right font-mono tabular-nums"
                    >
                      <div
                        className={`font-semibold ${
                          cell.risk === 'Critical'
                            ? 'text-[#B91C1C]'
                            : cell.risk === 'High'
                            ? 'text-[#B45309]'
                            : cell.surplus > 15
                            ? 'text-[#4F7942]'
                            : 'text-[#171717]'
                        }`}
                      >
                        {cell.stock} {med.unit}
                      </div>
                      <div className="text-[10px] text-[#718096]">
                        {!cell.hasPred
                          ? 'Not stocked'
                          : cell.days >= 999
                          ? 'No burn'
                          : `${cell.days}d`}
                        {cell.surplus > 10 ? ` · +${cell.surplus} surplus` : ''}
                      </div>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Transfer History */}
      <section className="bg-white border border-[#DDE6DD] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E5ECE5] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-editorial text-base text-[#171717]">
              Transfer History & Approval Decisions
            </h3>
            <p className="text-xs text-[#718096]">
              Traceable record of all human-approved and rejected inter-facility transfers.
            </p>
          </div>
          {state.transfers.some((t) => t.status !== 'Pending') && (
            <div className="relative min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-[#718096] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={historyFilter}
                onChange={(e) => setHistoryFilter(e.target.value)}
                placeholder="Filter history..."
                aria-label="Filter transfer history"
                className="w-full h-8 pl-8 pr-3 text-xs bg-[#FAFDF9] border border-[#D4DFD4] rounded-lg"
              />
            </div>
          )}
        </div>

        {completedHistory.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#718096]">
            <ArrowLeftRight className="w-6 h-6 text-[#94A3B8] mx-auto mb-2" />
            No transfers match or have been approved/rejected yet. Review a proposal above to record your first decision.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E5ECE5] bg-[#FAFDF9] text-[11px] font-semibold text-[#718096]">
                  <th className="py-2.5 px-4">Transfer ID</th>
                  <th className="py-2.5 px-3">Medicine & Batch</th>
                  <th className="py-2.5 px-3">Route</th>
                  <th className="py-2.5 px-3 text-right">Quantity</th>
                  <th className="py-2.5 px-3">Decision</th>
                  <th className="py-2.5 px-3">Authorized By</th>
                  <th className="py-2.5 px-4">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2EE]">
                {completedHistory.map((t) => (
                  <tr key={t.id}>
                    <td className="py-2.5 px-4 font-mono text-[#718096]">{t.id}</td>
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-[#171717]">{t.medicineName}</div>
                      <div className="text-[11px] font-mono text-[#718096]">{t.batchNumber}</div>
                    </td>
                    <td className="py-2.5 px-3 text-[#374151]">
                      {t.fromFacilityShortName} → {t.toFacilityShortName}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-[#171717]">
                      {t.recommendedQuantity} {t.unit}
                    </td>
                    <td className="py-2.5 px-3">
                      <TransferStatusText status={t.status} />
                    </td>
                    <td className="py-2.5 px-3 text-[#374151]">{t.decidedBy ?? '—'}</td>
                    <td className="py-2.5 px-4 text-[#718096] max-w-[220px] truncate">
                      {t.decisionNotes ?? '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Custom Manual Transfer Proposal Modal */}
      {showCustomModal && (
        <Modal
          title="Create Custom Transfer Proposal"
          subtitle="Propose an inter-facility stock movement subject to administrator review."
          onClose={() => setShowCustomModal(false)}
        >
          <form onSubmit={handleManualSubmit} className="space-y-3.5 text-xs" noValidate>
            <div>
              <label className="block font-medium text-[#374151] mb-1">Medicine</label>
              <select
                value={medId}
                onChange={(e) => setMedId(e.target.value)}
                className="w-full h-9 px-2.5 border border-[#D4DFD4] rounded-lg"
              >
                {state.medicines.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.storageRequirement})
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-medium text-[#374151] mb-1">From Facility</label>
                <select
                  value={fromFacId}
                  onChange={(e) => setFromFacId(e.target.value)}
                  className="w-full h-9 px-2.5 border border-[#D4DFD4] rounded-lg"
                >
                  {state.facilities.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.shortName}
                    </option>
                  ))}
                </select>
                {selectedFromPred && (
                  <p className="mt-1 text-[11px] font-mono text-[#718096]">
                    Stock: {selectedFromPred.currentStock} {selectedMed?.unit} · Safe surplus: {maxSafeFromSurplus}
                  </p>
                )}
              </div>
              <div>
                <label className="block font-medium text-[#374151] mb-1">To Facility</label>
                <select
                  value={toFacId}
                  onChange={(e) => setToFacId(e.target.value)}
                  className="w-full h-9 px-2.5 border border-[#D4DFD4] rounded-lg"
                >
                  {state.facilities.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.shortName}
                    </option>
                  ))}
                </select>
                {selectedToPred && (
                  <p className="mt-1 text-[11px] font-mono text-[#718096]">
                    Stock: {selectedToPred.currentStock} {selectedMed?.unit} ({selectedToPred.daysRemaining}d left)
                  </p>
                )}
              </div>
            </div>
            <div>
              <label className="block font-medium text-[#374151] mb-1">
                Proposed Quantity ({selectedMed?.unit ?? 'units'})
              </label>
              <input
                type="number"
                min={1}
                max={Math.max(1, maxFromAvailable)}
                required
                value={qty}
                onChange={(e) => setQty(Number(e.target.value))}
                className="w-full h-9 px-3 font-mono border border-[#D4DFD4] rounded-lg"
              />
            </div>
            <div>
              <label className="block font-medium text-[#374151] mb-1">Reason / Justification</label>
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g., Balancing regional antibiotic stock ahead of weekend admissions"
                className="w-full h-9 px-3 border border-[#D4DFD4] rounded-lg"
              />
            </div>

            {fromFacId === toFacId && (
              <p className="text-[#B91C1C]">
                Supplying and receiving facilities must be different.
              </p>
            )}
            {fromFacId !== toFacId && (maxFromAvailable <= 0 || qty > maxFromAvailable) && (
              <p className="text-[#B91C1C]">
                Insufficient available stock at supplying facility (max {maxFromAvailable} {selectedMed?.unit}).
              </p>
            )}
            {fromFacId !== toFacId && qty <= maxFromAvailable && qty > maxSafeFromSurplus && (
              <p className="text-[#B45309]">
                Note: Transferring {qty} {selectedMed?.unit} exceeds safe surplus ({maxSafeFromSurplus}) and would require reducing quantity during approval.
              </p>
            )}

            <div className="pt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCustomModal(false)}
                className="px-4 py-2 font-medium text-[#4B5563] border border-[#D4DFD4] rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={invalidManualTransfer}
                className="px-4 py-2 font-semibold text-white bg-[#4F7942] hover:bg-[#3B5D31] disabled:opacity-45 rounded-lg cursor-pointer"
              >
                Submit Proposal for Review
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};
