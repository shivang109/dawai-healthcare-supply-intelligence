import React from 'react';
import { LogOut, X } from 'lucide-react';
import { ModuleId, UserAccount } from '../types/dawai';
import { DawaiLogo } from './DawaiLogo';

export interface NavItemConfig {
  id: ModuleId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface SidebarNavProps {
  navItems: NavItemConfig[];
  activeModule: ModuleId;
  user: UserAccount;
  unreadAlertsCount: number;
  pendingRedistributions: number;
  criticalStockouts: number;
  mobileMenuOpen: boolean;
  onSelectModule: (id: ModuleId) => void;
  onCloseMobile: () => void;
  onSignOut: () => void;
}

function getBadgeCount(
  id: ModuleId,
  unreadAlertsCount: number,
  pendingRedistributions: number,
  criticalStockouts: number
): number {
  if (id === 'redistribution') return pendingRedistributions;
  if (id === 'alerts') return unreadAlertsCount;
  if (id === 'predictions') return criticalStockouts;
  return 0;
}

export const SidebarNav: React.FC<SidebarNavProps> = ({
  navItems,
  activeModule,
  user,
  unreadAlertsCount,
  pendingRedistributions,
  criticalStockouts,
  mobileMenuOpen,
  onSelectModule,
  onCloseMobile,
  onSignOut,
}) => {
  const renderNavLinks = (isMobile: boolean) =>
    navItems.map((item) => {
      const Icon = item.icon;
      const isActive = activeModule === item.id;
      const count = getBadgeCount(
        item.id,
        unreadAlertsCount,
        pendingRedistributions,
        criticalStockouts
      );

      return (
        <button
          key={item.id}
          type="button"
          onClick={() => {
            onSelectModule(item.id);
            if (isMobile) onCloseMobile();
          }}
          aria-current={isActive ? 'page' : undefined}
          className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 ${
            isMobile ? 'text-sm' : 'text-xs'
          } rounded-lg transition-colors cursor-pointer ${
            isActive
              ? 'bg-[#4F7942] text-white shadow-xs font-semibold'
              : 'text-[#374151] hover:bg-[#F1F6F1] hover:text-[#171717] font-medium'
          }`}
        >
          <span className="flex items-center gap-2.5 truncate">
            <Icon
              className={`w-4 h-4 shrink-0 ${
                isActive ? 'text-white' : isMobile ? 'text-current' : 'text-[#718096]'
              }`}
            />
            <span className={`truncate font-nav ${isActive ? 'font-semibold' : 'font-medium'}`}>
              {item.label}
            </span>
          </span>
          {count > 0 && (
            <span
              className={`${
                isMobile ? 'font-mono text-xs' : 'text-[11px]'
              } tabular-nums font-semibold ${
                isActive ? 'text-[#E2F2DF]' : isMobile ? 'text-current' : 'text-[#007FFF]'
              }`}
            >
              {count}
            </span>
          )}
        </button>
      );
    });

  const renderUserFooter = (isMobile: boolean) => (
    <div className="p-4 border-t border-[#E5ECE5] bg-[#FAFDF9] space-y-3">
      <div className="min-w-0">
        <div className="text-xs font-semibold text-[#171717] truncate">{user.name}</div>
        <div className="text-[11px] text-[#4F7942] font-medium truncate">{user.role}</div>
        {!isMobile && (
          <div className="text-[10px] text-[#718096] truncate">{user.facilityLabel}</div>
        )}
      </div>

      <div className="rounded-lg border border-[#D4DFD4] bg-white px-2.5 py-2 text-[11px]">
        <div className="font-semibold text-[#171717]">Verified Role Assignment</div>
        <div className="text-[#4F7942] font-medium truncate">{user.role}</div>
      </div>

      <button
        type="button"
        onClick={onSignOut}
        className={`w-full ${
          isMobile ? 'h-9 rounded-lg' : 'h-8 rounded-md'
        } px-3 text-xs font-medium text-[#4B5563] hover:text-[#171717] bg-white border border-[#D4DFD4] hover:border-[#94A3B8] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer`}
      >
        <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Sign Out</span>
      </button>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar Navigation (256px) */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white border-r border-[#DDE6DD] z-30">
        <div className="h-16 px-5 flex items-center justify-between border-b border-[#E5ECE5]">
          <DawaiLogo />
        </div>
        <nav className="flex-1 px-3 py-4 space-y-0.5 overflow-y-auto" aria-label="Main navigation">
          {renderNavLinks(false)}
        </nav>
        {renderUserFooter(false)}
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/40" onClick={onCloseMobile} />
          <aside className="relative w-72 max-w-[85vw] bg-white h-full flex flex-col border-r border-[#DDE6DD] z-10">
            <div className="h-16 px-4 flex items-center justify-between border-b border-[#E5ECE5]">
              <DawaiLogo />
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Close navigation menu"
                className="p-2 text-[#718096]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1 overflow-y-auto" aria-label="Mobile navigation">
              {renderNavLinks(true)}
            </nav>
            {renderUserFooter(true)}
          </aside>
        </div>
      )}
    </>
  );
};
