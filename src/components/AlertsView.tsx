import React, { useMemo, useState } from 'react';
import { Bell, CheckCheck, ArrowRight, Search } from 'lucide-react';
import { DawaiAppState, ModuleId, SystemAlert } from '../types/dawai';
import { NetworkIntelligence } from '../engine/supplyIntelligence';
import { RiskIndicator } from './StatusText';

interface AlertsViewProps {
  state: DawaiAppState;
  intel: NetworkIntelligence;
  selectedFacilityFilter: string;
  readAlertIds: string[];
  onMarkRead: (id: string) => void;
  onMarkAllRead: (ids: string[]) => void;
  onNavigate: (module: ModuleId) => void;
}

const ALERT_TYPES: Array<'All' | SystemAlert['type']> = [
  'All',
  'Critical Stockout',
  'Low Inventory',
  'Expiry Risk',
  'Redistribution',
  'Procurement',
  'Pending Approval',
];

export const AlertsView: React.FC<AlertsViewProps> = ({
  state,
  intel,
  selectedFacilityFilter,
  readAlertIds,
  onMarkRead,
  onMarkAllRead,
  onNavigate,
}) => {
  const [typeFilter, setTypeFilter] = useState<'All' | SystemAlert['type']>('All');
  const [search, setSearch] = useState('');

  const facilityName = useMemo(() => {
    if (selectedFacilityFilter === 'all') return null;
    return state.facilities.find((f) => f.id === selectedFacilityFilter)?.name ?? null;
  }, [state.facilities, selectedFacilityFilter]);

  const scopedAlerts = useMemo(() => {
    if (!facilityName) return intel.alerts;
    return intel.alerts.filter((a) => a.facilityName === facilityName);
  }, [intel.alerts, facilityName]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scopedAlerts.filter((a) => {
      if (typeFilter !== 'All' && a.type !== typeFilter) return false;
      if (
        q &&
        !a.title.toLowerCase().includes(q) &&
        !a.description.toLowerCase().includes(q) &&
        !a.facilityName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [scopedAlerts, typeFilter, search]);

  const unreadCount = scopedAlerts.filter((a) => !readAlertIds.includes(a.id)).length;

  return (
    <div className="space-y-5">
      <div className="bg-white border border-[#DDE6DD] rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-sm font-bold text-[#171717]">
            Alerts & Operational Notifications
          </h2>
          <p className="text-xs text-[#718096]">
            {unreadCount} unread alerts across stockouts, FEFO expiry timelines, redistributions, procurement, and approvals.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[200px]">
            <Search className="w-3.5 h-3.5 text-[#718096] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search alerts..."
              aria-label="Search alerts"
              className="w-full h-9 pl-8.5 pr-3 text-xs bg-[#FAFDF9] border border-[#D4DFD4] rounded-lg"
            />
          </div>
          <button
            type="button"
            disabled={unreadCount === 0}
            onClick={() => onMarkAllRead(scopedAlerts.map((a) => a.id))}
            className="h-9 px-3.5 text-xs font-semibold text-[#4F7942] bg-[#EDF4EB] hover:bg-[#DFECDC] disabled:opacity-50 rounded-lg inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <CheckCheck className="w-4 h-4" aria-hidden="true" />
            <span>Mark All Read</span>
          </button>
        </div>
      </div>

      {/* Category Filter Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-white border border-[#DDE6DD] rounded-xl">
        {ALERT_TYPES.map((t) => {
          const count =
            t === 'All'
              ? scopedAlerts.length
              : scopedAlerts.filter((a) => a.type === t).length;
          return (
            <button
              key={t}
              type="button"
              onClick={() => setTypeFilter(t)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5 ${
                typeFilter === t
                  ? 'bg-[#4F7942] text-white'
                  : 'text-[#718096] hover:text-[#171717] hover:bg-[#F5F8F5]'
              }`}
            >
              <span>{t}</span>
              <span className="font-mono text-[10px] opacity-80">({count})</span>
            </button>
          );
        })}
      </div>

      <div className="bg-white border border-[#DDE6DD] rounded-xl divide-y divide-[#EEF2EE]">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-xs text-[#718096]">
            <Bell className="w-7 h-7 text-[#94A3B8] mx-auto mb-2" />
            No active alerts in this category.
          </div>
        ) : (
          filtered.map((alert) => {
            const isRead = readAlertIds.includes(alert.id);
            return (
              <div
                key={alert.id}
                className={`p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors ${
                  isRead ? 'bg-white opacity-75' : 'bg-[#FAFDF9]'
                }`}
              >
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <RiskIndicator level={alert.severity} />
                    <span className="text-[#CBD5CE]" aria-hidden="true">·</span>
                    <span className="font-medium text-[#718096]">{alert.type}</span>
                    <span className="text-[#CBD5CE]" aria-hidden="true">·</span>
                    <span className="text-[#718096]">{alert.facilityName}</span>
                    {!isRead && (
                      <>
                        <span className="text-[#CBD5CE]" aria-hidden="true">·</span>
                        <span className="font-semibold text-[#007FFF]">Unread</span>
                      </>
                    )}
                  </div>
                  <div className="text-sm font-semibold text-[#171717]">{alert.title}</div>
                  <p className="text-xs text-[#4B5563]">{alert.description}</p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {!isRead && (
                    <button
                      type="button"
                      onClick={() => onMarkRead(alert.id)}
                      className="px-3 py-1.5 text-xs font-medium text-[#718096] hover:text-[#171717] border border-[#D4DFD4] bg-white rounded-md cursor-pointer"
                    >
                      Mark Read
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      onMarkRead(alert.id);
                      onNavigate(alert.targetModule);
                    }}
                    className="px-3 py-1.5 text-xs font-semibold text-white bg-[#4F7942] hover:bg-[#3B5D31] rounded-md inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    <span>Inspect</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
