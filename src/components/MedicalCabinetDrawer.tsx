import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronDown, X } from 'lucide-react';

export type DrawerTone = 'fern' | 'azure' | 'amber' | 'crimson' | 'neutral';

export interface MedicalCabinetDrawerProps {
  id: string;
  slotCode: string;
  title: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  tone: DrawerTone;
  kpiValue: string;
  kpiLabel: string;
  summaryText: string;
  isOpen: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}

const TONE_STYLES: Record<
  DrawerTone,
  {
    rail: string;
    iconBg: string;
    iconText: string;
    kpiText: string;
    pillBg: string;
    pillText: string;
    led: string;
  }
> = {
  fern: {
    rail: 'bg-[#4F7942]',
    iconBg: 'bg-[#EDF4EB] border-[#D0E2CC]',
    iconText: 'text-[#4F7942]',
    kpiText: 'text-[#171717]',
    pillBg: 'bg-[#EDF4EB] border-[#CFE1CB]',
    pillText: 'text-[#3B5D31]',
    led: 'bg-[#4F7942]',
  },
  azure: {
    rail: 'bg-[#007FFF]',
    iconBg: 'bg-[#EBF5FF] border-[#CBE3FF]',
    iconText: 'text-[#007FFF]',
    kpiText: 'text-[#0066CC]',
    pillBg: 'bg-[#EBF5FF] border-[#C9E2FF]',
    pillText: 'text-[#0066CC]',
    led: 'bg-[#007FFF]',
  },
  amber: {
    rail: 'bg-[#D97706]',
    iconBg: 'bg-[#FEF3C7] border-[#FDE68A]',
    iconText: 'text-[#B45309]',
    kpiText: 'text-[#B45309]',
    pillBg: 'bg-[#FFFBEB] border-[#FDE68A]',
    pillText: 'text-[#B45309]',
    led: 'bg-[#D97706]',
  },
  crimson: {
    rail: 'bg-[#DC2626]',
    iconBg: 'bg-[#FEE2E2] border-[#FECACA]',
    iconText: 'text-[#DC2626]',
    kpiText: 'text-[#B91C1C]',
    pillBg: 'bg-[#FEF2F2] border-[#FECACA]',
    pillText: 'text-[#B91C1C]',
    led: 'bg-[#DC2626]',
  },
  neutral: {
    rail: 'bg-[#94A3B8]',
    iconBg: 'bg-[#F1F5F9] border-[#E2E8F0]',
    iconText: 'text-[#718096]',
    kpiText: 'text-[#475569]',
    pillBg: 'bg-[#F8FAFC] border-[#E2E8F0]',
    pillText: 'text-[#718096]',
    led: 'bg-[#94A3B8]',
  },
};

export const MedicalCabinetDrawer: React.FC<MedicalCabinetDrawerProps> = ({
  id,
  slotCode,
  title,
  description,
  icon: Icon,
  tone,
  kpiValue,
  kpiLabel,
  summaryText,
  isOpen,
  onToggle,
  children,
}) => {
  const styles = TONE_STYLES[tone];
  const panelId = `cabinet-drawer-panel-${id}`;
  const buttonId = `cabinet-drawer-trigger-${id}`;

  return (
    <div
      className={`rounded-xl p-1 transition-colors duration-300 ${
        isOpen
          ? 'bg-[#CFDACA]/90 shadow-[inset_0_2px_6px_rgba(15,23,42,0.12)]'
          : 'bg-[#DCE5DC]/75 shadow-[inset_0_1px_4px_rgba(15,23,42,0.08)]'
      }`}
    >
      <div
        className={`relative rounded-[10px] overflow-hidden border transition-all duration-300 ${
          isOpen
            ? 'border-[#4F7942]/50 bg-white shadow-[0_18px_36px_-12px_rgba(23,23,23,0.18),0_4px_12px_-2px_rgba(79,121,66,0.14)]'
            : 'border-[#D4DFD4] bg-gradient-to-b from-white via-[#FCFDFC] to-[#F4F8F4] shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_2px_6px_rgba(23,23,23,0.06)] hover:border-[#4F7942]/45 hover:shadow-[inset_0_1px_0_rgba(255,255,255,1),0_8px_18px_-6px_rgba(79,121,66,0.16)]'
        }`}
      >
        {/* Drawer Front Faceplate & Interactive Handle */}
        <button
          id={buttonId}
          type="button"
          onClick={onToggle}
          aria-expanded={isOpen}
          aria-controls={panelId}
          className={`group w-full text-left relative pl-4 pr-4 sm:pl-5 sm:pr-5 pt-3.5 pb-2.5 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#007FFF] ${
            isOpen
              ? 'bg-gradient-to-b from-white to-[#F7FAF7] border-b border-[#DCE5DC]'
              : 'hover:bg-gradient-to-b hover:from-white hover:to-[#EEF5EE]'
          }`}
        >
          {/* Left Clinical Status Indicator Rail */}
          <span
            aria-hidden="true"
            className={`absolute left-1.5 top-3 bottom-3 w-1 rounded-full transition-all duration-300 ${styles.rail} ${
              isOpen ? 'opacity-100 scale-y-100' : 'opacity-80 group-hover:opacity-100'
            }`}
          />

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            {/* Label Plate */}
            <div className="flex items-start sm:items-center gap-3 min-w-0">
              <div
                className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-[1.03] ${styles.iconBg}`}
              >
                <Icon className={`w-4 h-4 ${styles.iconText}`} aria-hidden="true" />
              </div>

              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[10px] font-semibold tracking-wider text-[#718096] bg-[#F1F5F1] border border-[#DCE5DC] px-1.5 py-0.5 rounded">
                    {slotCode}
                  </span>
                  <h3 className="font-editorial text-base sm:text-[17px] text-[#171717] leading-snug">
                    {title}
                  </h3>
                  {isOpen && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-[#4F7942] bg-[#EDF4EB] border border-[#CFE1CB] px-2 py-0.5 rounded-full">
                      <span className={`w-1.5 h-1.5 rounded-full ${styles.led}`} aria-hidden="true" />
                      Open
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-xs text-[#718096] truncate max-w-2xl">
                  {description}
                </p>
              </div>
            </div>

            {/* Live KPI Readout & Close / Open Trigger */}
            <div className="flex items-center justify-between sm:justify-end gap-3.5 pl-12 sm:pl-0 shrink-0">
              <div className="sm:text-right">
                <div className="flex items-baseline sm:justify-end gap-1.5">
                  <span className={`text-xl font-bold tabular-nums leading-none ${styles.kpiText}`}>
                    {kpiValue}
                  </span>
                  <span className="text-[11px] font-medium text-[#718096]">
                    {kpiLabel}
                  </span>
                </div>
                <div className="mt-0.5 text-[11px] font-medium text-[#4B5563] tabular-nums">
                  {summaryText}
                </div>
              </div>

              {isOpen ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-[#374151] bg-white border border-[#CBD8CB] group-hover:border-[#4F7942] group-hover:text-[#171717] shadow-2xs transition-colors">
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Close</span>
                </span>
              ) : (
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors ${styles.pillBg} ${styles.pillText}`}
                >
                  <span>Open</span>
                  <ChevronDown className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-y-0.5" aria-hidden="true" />
                </span>
              )}
            </div>
          </div>

          {/* Sculpted Physical Medical Drawer Bar Handle */}
          <div className="mt-2.5 flex flex-col items-center justify-center" aria-hidden="true">
            <div className="relative flex items-center justify-center">
              {/* Left & Right Mounting Brackets */}
              <span className="w-2.5 h-1.5 rounded-l-sm bg-[#B9C5B9] border-y border-l border-[#99A899]" />
              {/* Anodized Satin Bar Pull */}
              <span
                className={`h-2.5 w-24 sm:w-32 rounded-full border transition-all duration-300 flex items-center justify-center ${
                  isOpen
                    ? 'bg-gradient-to-b from-[#EDF4EB] via-[#C8DBC4] to-[#9FBF99] border-[#4F7942]/60 shadow-[inset_0_1px_1px_rgba(255,255,255,0.9),0_3px_6px_rgba(79,121,66,0.22)] translate-y-0.5'
                    : 'bg-gradient-to-b from-[#F4F7F4] via-[#DCE4DC] to-[#C2CEC2] border-[#A7B5A7] shadow-[inset_0_1px_1px_rgba(255,255,255,0.95),0_2px_4px_rgba(23,23,23,0.14)] group-hover:from-white group-hover:via-[#E3ECE3] group-hover:to-[#B8CEB5] group-hover:border-[#4F7942]/50 group-hover:translate-y-0.5'
                }`}
              >
                <span className="w-12 sm:w-16 h-0.5 rounded-full bg-white/75" />
              </span>
              <span className="w-2.5 h-1.5 rounded-r-sm bg-[#B9C5B9] border-y border-r border-[#99A899]" />
            </div>
          </div>
        </button>

        {/* Sliding Pull-Out Compartment Tray */}
        <AnimatePresence initial={false}>
          {isOpen && (
            <motion.div
              id={panelId}
              role="region"
              aria-labelledby={buttonId}
              initial={{ opacity: 0, height: 0, y: -12 }}
              animate={{
                opacity: 1,
                height: 'auto',
                y: 0,
                transition: {
                  height: { duration: 0.34, ease: [0.22, 1, 0.36, 1] },
                  opacity: { duration: 0.24, delay: 0.06 },
                  y: { duration: 0.32, ease: [0.22, 1, 0.36, 1] },
                },
              }}
              exit={{
                opacity: 0,
                height: 0,
                y: -8,
                transition: {
                  height: { duration: 0.26, ease: [0.4, 0, 0.2, 1] },
                  opacity: { duration: 0.16 },
                  y: { duration: 0.22 },
                },
              }}
              className="overflow-hidden"
            >
              {/* Metallic Drawer Side Runner Tracks & Interior Shadow */}
              <div className="bg-[#F8FBF8] border-x-4 border-[#E3ECE3] shadow-[inset_0_10px_14px_-10px_rgba(23,23,23,0.16)]">
                <div className="p-4 sm:p-5 space-y-4">{children}</div>

                {/* Bottom Drawer Latch Strip (Quick Close from Tray Bottom) */}
                <div className="px-4 sm:px-5 py-2 bg-[#F1F6F1] border-t border-[#E0E9E0] flex items-center justify-between text-[11px] text-[#718096]">
                  <span className="font-mono tabular-nums">
                    Cabinet Compartment {slotCode} · Live Network Data
                  </span>
                  <button
                    type="button"
                    onClick={onToggle}
                    className="inline-flex items-center gap-1 font-semibold text-[#4F7942] hover:text-[#3B5D31] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#007FFF] rounded px-1.5 py-0.5"
                  >
                    <span>Slide drawer shut</span>
                    <X className="w-3 h-3" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};
