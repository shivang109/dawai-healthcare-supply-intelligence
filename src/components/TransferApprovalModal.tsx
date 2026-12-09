import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  ArrowRight,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Sparkles,
  Loader2,
} from 'lucide-react';
import { TransferProposal, UserAccount } from '../types/dawai';
import { getPermissions } from '../utils/permissions';
import { RiskIndicator } from './StatusText';
import { MarkdownText } from './ui/MarkdownText';
import { apiFetch } from '../services/apiClient';

interface TransferApprovalModalProps {
  proposal: TransferProposal;
  currentUser: UserAccount;
  onClose: () => void;
  onApprove: (proposal: TransferProposal, approvedQty: number, notes: string) => void;
  onReject: (proposal: TransferProposal, notes: string) => void;
}

export const TransferApprovalModal: React.FC<TransferApprovalModalProps> = ({
  proposal,
  currentUser,
  onClose,
  onApprove,
  onReject,
}) => {
  const maxSafeQty = Math.max(1, proposal.fromCurrentStock - proposal.fromSafetyStock);
  const [qty, setQty] = useState<number>(Math.min(proposal.recommendedQuantity, maxSafeQty));
  const [notes, setNotes] = useState('');
  const [aiBrief, setAiBrief] = useState<string | null>(null);
  const [loadingAi, setLoadingAi] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const previousActive = document.activeElement as HTMLElement | null;
    dialogRef.current?.focus();

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('keydown', handleKey);
      if (previousActive && typeof previousActive.focus === 'function') {
        previousActive.focus();
      }
    };
  }, [onClose]);

  const canAuthorize = getPermissions(currentUser.role).canApproveTransfers;

  const postTransferFromStock = proposal.fromCurrentStock - qty;
  const postTransferToDays = Number(
    ((proposal.toCurrentStock + qty) / Math.max(0.5, proposal.toAvgDailyConsumption)).toFixed(1)
  );
  const violatesSafety = postTransferFromStock < proposal.fromSafetyStock;

  const handleValidateWithAi = async () => {
    setLoadingAi(true);
    setAiError(null);
    try {
      const res = await apiFetch('/api/ai/explain', {
        method: 'POST',
        body: JSON.stringify({
          topic: `Transfer authorization review: ${qty} ${proposal.unit} of ${proposal.medicineName} from ${proposal.fromFacilityName} to ${proposal.toFacilityName}`,
          itemData: {
            ...proposal,
            proposedTransferQuantity: qty,
            fromPostTransferStock: postTransferFromStock,
            toPostTransferDaysRemaining: postTransferToDays,
            safetyStockPreserved: !violatesSafety,
          },
          networkSummary: {
            reviewerRole: currentUser.role,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Unable to generate AI validation.');
      setAiBrief(data.briefing);
    } catch (err: unknown) {
      setAiError(err instanceof Error ? err.message : 'AI service error.');
    } finally {
      setLoadingAi(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="transfer-modal-title"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="bg-white border border-[#DDE6DD] rounded-xl w-full max-w-2xl my-6 overflow-hidden shadow-xl focus:outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#E5ECE5] flex items-start justify-between gap-4 bg-[#FAFDF9]">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <RiskIndicator level={proposal.priority} />
              <span className="text-[#CBD5CE]" aria-hidden="true">·</span>
              <span className="font-mono text-[#718096]">{proposal.id}</span>
              <span className="text-[#CBD5CE]" aria-hidden="true">·</span>
              <span className="text-[#4F7942] font-medium">Manual Authorization Required</span>
            </div>
            <h3
              id="transfer-modal-title"
              className="mt-1 font-editorial text-xl text-[#171717]"
            >
              Review Stock Redistribution: {proposal.medicineName}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close approval modal"
            className="p-1.5 text-[#718096] hover:text-[#171717] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5 text-xs">
          {/* Facility Route Comparison */}
          <div className="grid grid-cols-1 md:grid-cols-11 gap-3 items-stretch">
            <div className="md:col-span-5 p-4 rounded-lg border border-[#DCE5DC] bg-[#FAFDF9]">
              <div className="text-[11px] font-semibold text-[#718096]">Supplying Facility</div>
              <div className="mt-1 font-semibold text-sm text-[#171717]">
                {proposal.fromFacilityName}
              </div>
              <div className="mt-3 space-y-1.5 font-mono tabular-nums">
                <div className="flex justify-between">
                  <span className="text-[#718096] font-sans">Current Stock</span>
                  <span className="font-semibold text-[#171717]">
                    {proposal.fromCurrentStock} {proposal.unit}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#718096] font-sans">After Transfer</span>
                  <span
                    className={`font-semibold ${
                      violatesSafety ? 'text-[#B91C1C]' : 'text-[#4F7942]'
                    }`}
                  >
                    {postTransferFromStock} {proposal.unit}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#718096] font-sans">Safety Minimum</span>
                  <span className="text-[#374151]">
                    {proposal.fromSafetyStock} {proposal.unit}
                  </span>
                </div>
                <div className="flex justify-between pt-1 border-t border-[#E5ECE5]">
                  <span className="text-[#718096] font-sans">FEFO Batch</span>
                  <span className="text-[#171717]">
                    {proposal.batchNumber} ({proposal.batchShelfLifeDays}d)
                  </span>
                </div>
              </div>
            </div>

            <div className="md:col-span-1 flex flex-col items-center justify-center text-[#007FFF] py-1">
              <ArrowRight className="w-5 h-5 rotate-90 md:rotate-0" aria-hidden="true" />
              <span className="mt-1 font-mono text-[11px] font-semibold tabular-nums">
                {proposal.transitHours}h
              </span>
            </div>

            <div className="md:col-span-5 p-4 rounded-lg border border-[#BFDBFE] bg-[#F5FAFF]">
              <div className="text-[11px] font-semibold text-[#0066CC]">Receiving Facility</div>
              <div className="mt-1 font-semibold text-sm text-[#171717]">
                {proposal.toFacilityName}
              </div>
              <div className="mt-3 space-y-1.5 font-mono tabular-nums">
                <div className="flex justify-between">
                  <span className="text-[#718096] font-sans">Current Stock</span>
                  <span className="font-semibold text-[#B91C1C]">
                    {proposal.toCurrentStock} {proposal.unit}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#718096] font-sans">After Transfer</span>
                  <span className="font-semibold text-[#4F7942]">
                    {proposal.toCurrentStock + qty} {proposal.unit}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#718096] font-sans">Days Coverage</span>
                  <span className="font-semibold text-[#0066CC]">
                    {proposal.toDaysRemainingBefore}d → {postTransferToDays}d
                  </span>
                </div>
                <div className="flex justify-between pt-1 border-t border-[#DBEAFE]">
                  <span className="text-[#718096] font-sans">Daily Demand</span>
                  <span className="text-[#374151]">
                    {proposal.toAvgDailyConsumption} {proposal.unit}/d
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Rationale & Assumptions */}
          <div className="space-y-2">
            <div className="font-semibold text-[#171717]">AI Decision Rationale</div>
            <p className="text-[#374151] leading-relaxed">{proposal.reason}</p>
            <div className="pt-2 border-t border-[#EEF2EE]">
              <div className="text-[11px] font-semibold text-[#718096] mb-1">
                Verified Constraints & Assumptions
              </div>
              <ul className="space-y-1 text-[#4B5563]">
                {proposal.assumptions.map((item, idx) => (
                  <li key={idx}>— {item}</li>
                ))}
              </ul>
            </div>
          </div>

          {/* Live AI Explainability Verification */}
          <div>
            {aiError && (
              <div className="mb-2 p-2.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B]">
                {aiError}
              </div>
            )}
            {aiBrief ? (
              <div className="p-3.5 rounded-lg bg-[#EBF5FF] border border-[#BFDBFE] text-[#1E3A5F]">
                <div className="font-semibold text-[#0066CC] mb-1.5">
                  DAWAI Decision Intelligence Verification
                </div>
                <MarkdownText content={aiBrief} />
              </div>
            ) : (
              <button
                type="button"
                disabled={loadingAi}
                onClick={handleValidateWithAi}
                className="px-3 py-1.5 text-xs font-semibold text-[#0066CC] bg-[#EBF5FF] hover:bg-[#DBEAFE] rounded-lg inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                {loadingAi ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                <span>Request AI Explainability Briefing</span>
              </button>
            )}
          </div>

          {/* Quantity & Notes Inputs */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-[#E5ECE5]">
            <div>
              <label
                htmlFor="transfer-qty-input"
                className="block font-medium text-[#374151] mb-1"
              >
                Approved Quantity ({proposal.unit})
              </label>
              <input
                id="transfer-qty-input"
                type="number"
                min={1}
                max={proposal.fromCurrentStock}
                value={qty}
                onChange={(e) => setQty(Math.max(1, Number(e.target.value)))}
                className="w-full h-9 px-3 font-mono border border-[#D4DFD4] rounded-lg"
              />
              <p className="mt-1 text-[11px] text-[#718096]">
                Max safe surplus: <span className="font-mono">{maxSafeQty}</span> {proposal.unit}
              </p>
            </div>
            <div className="sm:col-span-2">
              <label
                htmlFor="transfer-notes-input"
                className="block font-medium text-[#374151] mb-1"
              >
                Authorization Notes (Recorded in Audit Log)
              </label>
              <input
                id="transfer-notes-input"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g., Approved for morning courier dispatch with cold-chain pack"
                className="w-full h-9 px-3 border border-[#D4DFD4] rounded-lg"
              />
            </div>
          </div>

          {violatesSafety && (
            <div className="p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Selected quantity ({qty} {proposal.unit}) would drop {proposal.fromFacilityShortName}{' '}
                below its minimum safety stock of {proposal.fromSafetyStock} {proposal.unit}. Reduce
                quantity to {maxSafeQty} or fewer to authorize safely.
              </span>
            </div>
          )}

          {!canAuthorize && (
            <div className="p-3 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] text-[#92400E] flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Signed in as <strong>{currentUser.role}</strong>. Per DAWAI governance rules, final
                transfer approval requires a Hospital Administrator, Supply Chain Manager, or System
                Administrator.
              </span>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 border-t border-[#E5ECE5] bg-[#FAFDF9] flex flex-wrap items-center justify-between gap-3">
          <span className="text-[11px] text-[#718096]">
            Decision actor: <strong className="text-[#171717]">{currentUser.name}</strong> ({currentUser.role})
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-[#4B5563] border border-[#D4DFD4] bg-white hover:bg-[#F5F8F5] rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!canAuthorize}
              onClick={() => onReject(proposal, notes || 'Rejected after operational review.')}
              className="px-4 py-2 text-xs font-semibold text-[#B91C1C] border border-[#FECACA] bg-white hover:bg-[#FEF2F2] disabled:opacity-45 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <XCircle className="w-3.5 h-3.5" />
              <span>Reject</span>
            </button>
            <button
              type="button"
              disabled={!canAuthorize || violatesSafety || qty <= 0}
              onClick={() =>
                onApprove(
                  proposal,
                  qty,
                  notes || `Approved transfer of ${qty} ${proposal.unit} under FEFO compliance.`
                )
              }
              className="px-4 py-2 text-xs font-semibold text-white bg-[#4F7942] hover:bg-[#3B5D31] disabled:opacity-45 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Approve & Update Inventory</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
