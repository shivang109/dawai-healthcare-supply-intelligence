import type { NextFunction, Request, Response } from 'express';
import type { DawaiAppState } from '../src/types/dawai.ts';

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function containsForbiddenKey(value: unknown, depth = 0): boolean {
  if (depth > 8 || value === null || typeof value !== 'object') return false;
  if (Array.isArray(value)) {
    return value.some((item) => containsForbiddenKey(item, depth + 1));
  }
  for (const key of Object.keys(value as Record<string, unknown>)) {
    if (FORBIDDEN_KEYS.has(key)) return true;
    if (containsForbiddenKey((value as Record<string, unknown>)[key], depth + 1)) {
      return true;
    }
  }
  return false;
}

function isNonNegativeFinite(val: unknown): val is number {
  return typeof val === 'number' && Number.isFinite(val) && val >= 0;
}

function isPositiveFinite(val: unknown): val is number {
  return typeof val === 'number' && Number.isFinite(val) && val > 0;
}

function isNonEmptyString(val: unknown, maxLen = 300): val is string {
  return typeof val === 'string' && val.trim().length > 0 && val.length <= maxLen;
}

export function validateDawaiStatePayload(
  incoming: unknown
): { ok: true; state: DawaiAppState } | { ok: false; error: string } {
  if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) {
    return { ok: false, error: 'Invalid DAWAI network state payload.' };
  }

  if (containsForbiddenKey(incoming)) {
    return { ok: false, error: 'Rejected payload containing unsafe object keys.' };
  }

  const raw = incoming as Record<string, unknown>;
  if (
    !Array.isArray(raw.facilities) ||
    !Array.isArray(raw.medicines) ||
    !Array.isArray(raw.batches)
  ) {
    return { ok: false, error: 'State must include facilities, medicines, and batches arrays.' };
  }

  for (const f of raw.facilities) {
    if (!f || typeof f !== 'object') return { ok: false, error: 'Invalid facility entry.' };
    const fac = f as Record<string, unknown>;
    if (!isNonEmptyString(fac.id, 80) || !isNonEmptyString(fac.name, 160)) {
      return { ok: false, error: 'Each facility must have a valid id and name.' };
    }
    if (!isPositiveFinite(fac.beds)) {
      return { ok: false, error: 'Facility bed capacity must be greater than zero.' };
    }
  }

  for (const m of raw.medicines) {
    if (!m || typeof m !== 'object') return { ok: false, error: 'Invalid medicine entry.' };
    const med = m as Record<string, unknown>;
    if (!isNonEmptyString(med.id, 80) || !isNonEmptyString(med.name, 160)) {
      return { ok: false, error: 'Each medicine must have a valid id and name.' };
    }
    if (!isNonNegativeFinite(med.unitCost) || !isPositiveFinite(med.leadTimeDays)) {
      return { ok: false, error: 'Medicine unitCost and leadTimeDays must be valid numbers.' };
    }
  }

  for (const b of raw.batches) {
    if (!b || typeof b !== 'object') return { ok: false, error: 'Invalid batch entry.' };
    const batch = b as Record<string, unknown>;
    if (
      !isNonEmptyString(batch.id, 80) ||
      !isNonEmptyString(batch.batchNumber, 80) ||
      !isNonEmptyString(batch.facilityId, 80) ||
      !isNonEmptyString(batch.medicineId, 80)
    ) {
      return { ok: false, error: 'Batch missing required identifiers.' };
    }
    if (
      !isNonNegativeFinite(batch.availableQuantity) ||
      !isNonNegativeFinite(batch.reservedQuantity) ||
      !isNonNegativeFinite(batch.minimumStockLevel)
    ) {
      return { ok: false, error: 'Batch stock and minimum thresholds cannot be negative.' };
    }
  }

  const consumption = Array.isArray(raw.consumption) ? raw.consumption : [];
  for (const c of consumption) {
    if (!c || typeof c !== 'object') return { ok: false, error: 'Invalid consumption entry.' };
    const rec = c as Record<string, unknown>;
    if (
      !isNonEmptyString(rec.facilityId, 80) ||
      !isNonEmptyString(rec.medicineId, 80) ||
      !isPositiveFinite(rec.quantityConsumed)
    ) {
      return { ok: false, error: 'Consumption records require positive quantityConsumed.' };
    }
  }

  const transfers = Array.isArray(raw.transfers) ? raw.transfers : [];
  const purchaseOrders = Array.isArray(raw.purchaseOrders) ? raw.purchaseOrders : [];
  const auditLogs = Array.isArray(raw.auditLogs) ? raw.auditLogs : [];
  const readAlertIds = Array.isArray(raw.readAlertIds)
    ? raw.readAlertIds.filter((id): id is string => typeof id === 'string')
    : [];
  const dismissedRecommendationKeys = Array.isArray(raw.dismissedRecommendationKeys)
    ? raw.dismissedRecommendationKeys.filter((k): k is string => typeof k === 'string')
    : [];

  return {
    ok: true,
    state: {
      facilities: raw.facilities as DawaiAppState['facilities'],
      medicines: raw.medicines as DawaiAppState['medicines'],
      batches: raw.batches as DawaiAppState['batches'],
      consumption: consumption as DawaiAppState['consumption'],
      transfers: transfers as DawaiAppState['transfers'],
      purchaseOrders: purchaseOrders as DawaiAppState['purchaseOrders'],
      auditLogs: auditLogs as DawaiAppState['auditLogs'],
      readAlertIds,
      dismissedRecommendationKeys,
    },
  };
}

/**
 * Enforces server-side RBAC invariants on state transitions submitted via PUT /api/state
 * so unprivileged roles cannot authorize transfers, approve POs, or wipe facilities.
 */
export function enforceStateMutationPermissions(params: {
  role: string;
  currentState: DawaiAppState;
  incomingState: DawaiAppState;
}): { allowed: true } | { allowed: false; error: string } {
  const { role, currentState, incomingState } = params;

  const canApprove =
    role === 'Hospital Administrator' ||
    role === 'Supply Chain Manager' ||
    role === 'System Administrator';
  const canReset = role === 'Supply Chain Manager' || role === 'System Administrator';

  if (!canReset && currentState.facilities.length > 0 && incomingState.facilities.length === 0) {
    return {
      allowed: false,
      error: 'Forbidden: only System or Supply Chain Administrators can clear all network facilities.',
    };
  }

  if (!canApprove) {
    const prevTransfersById = new Map(currentState.transfers.map((t) => [t.id, t]));
    for (const tr of incomingState.transfers) {
      const prev = prevTransfersById.get(tr.id);
      const wasDecided = prev && (prev.status === 'Approved' || prev.status === 'Rejected');
      const nowDecided = tr.status === 'Approved' || tr.status === 'Rejected';
      if (nowDecided && !wasDecided) {
        return {
          allowed: false,
          error: 'Forbidden: your role cannot approve or reject stock transfers.',
        };
      }
    }

    const prevPOsById = new Map(currentState.purchaseOrders.map((po) => [po.id, po]));
    for (const po of incomingState.purchaseOrders) {
      const prev = prevPOsById.get(po.id);
      const prevStatus = prev?.status ?? 'Pending Approval';
      if (
        (po.status === 'Ordered' || po.status === 'Cancelled') &&
        prevStatus === 'Pending Approval'
      ) {
        return {
          allowed: false,
          error: 'Forbidden: your role cannot approve or cancel purchase orders.',
        };
      }
    }
  }

  return { allowed: true };
}

/**
 * Lightweight sliding-window rate limiter keyed by authenticated UID or client IP.
 */
export function createRateLimiter(options: { windowMs: number; maxRequests: number }) {
  const hits = new Map<string, number[]>();

  return (req: Request, res: Response, next: NextFunction): void => {
    const key = req.firebaseUser?.uid || req.ip || 'anonymous';
    const now = Date.now();
    const cutoff = now - options.windowMs;
    const recent = (hits.get(key) ?? []).filter((ts) => ts > cutoff);

    if (recent.length >= options.maxRequests) {
      res.status(429).json({
        error: 'Too many requests. Please wait briefly before trying again.',
      });
      return;
    }

    recent.push(now);
    hits.set(key, recent);

    // Opportunistic cleanup to keep map bounded
    if (hits.size > 1000) {
      for (const [k, timestamps] of hits.entries()) {
        if (timestamps.every((ts) => ts <= cutoff)) {
          hits.delete(k);
        }
      }
    }

    next();
  };
}
