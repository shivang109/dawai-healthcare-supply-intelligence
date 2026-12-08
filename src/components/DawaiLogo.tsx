import React from 'react';

interface DawaiLogoProps {
  compact?: boolean;
}

export const DawaiLogo: React.FC<DawaiLogoProps> = ({ compact = false }) => {
  return (
    <div className="flex items-center gap-2.5 shrink-0 select-none">
      <svg
        width="30"
        height="30"
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect width="32" height="32" rx="7" fill="#4F7942" />
        {/* Medical cross with subtle intelligence node */}
        <path
          d="M13.5 7.5H18.5V13.5H24.5V18.5H18.5V24.5H13.5V18.5H7.5V13.5H13.5V7.5Z"
          fill="#FFFFFF"
        />
        <circle cx="16" cy="16" r="2.2" fill="#007FFF" />
      </svg>
      {!compact && (
        <span className="font-display text-lg font-extrabold tracking-tight text-[#171717] whitespace-nowrap">
          DAWAI
        </span>
      )}
    </div>
  );
};
