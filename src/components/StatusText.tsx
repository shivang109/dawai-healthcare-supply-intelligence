import React from 'react';
import { AlertTriangle, AlertCircle, Clock, CheckCircle2, Info } from 'lucide-react';
import { RiskLevel, TransferStatus, PurchaseOrderStatus } from '../types/dawai';

/**
 * Clean, unboxed semantic risk indicator (Zero-Pill Discipline + No Hue-Only State Signaling).
 * Always pairs accessible semantic color with an explicit icon and readable text label.
 */
export const RiskIndicator: React.FC<{ level: RiskLevel }> = ({ level }) => {
  if (level === 'Critical') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B91C1C] whitespace-nowrap">
        <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>Critical</span>
      </span>
    );
  }
  if (level === 'High') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B45309] whitespace-nowrap">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>High</span>
      </span>
    );
  }
  if (level === 'Medium') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0066CC] whitespace-nowrap">
        <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>Medium</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#3B5D31] whitespace-nowrap">
      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>Low</span>
    </span>
  );
};

export const TransferStatusText: React.FC<{ status: TransferStatus }> = ({ status }) => {
  if (status === 'Approved') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#3B5D31] whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>Approved</span>
      </span>
    );
  }
  if (status === 'Rejected') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B91C1C] whitespace-nowrap">
        <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>Rejected</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0066CC] whitespace-nowrap">
      <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>Pending Review</span>
    </span>
  );
};

export const POStatusText: React.FC<{ status: PurchaseOrderStatus }> = ({ status }) => {
  if (status === 'Received') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#3B5D31] whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>Received</span>
      </span>
    );
  }
  if (status === 'Ordered') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0066CC] whitespace-nowrap">
        <Info className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>Ordered</span>
      </span>
    );
  }
  if (status === 'Cancelled') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#64748B] whitespace-nowrap">
        <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>Cancelled</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B45309] whitespace-nowrap">
      <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>Pending Approval</span>
    </span>
  );
};
