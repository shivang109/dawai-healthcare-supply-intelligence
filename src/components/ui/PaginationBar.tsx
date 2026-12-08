import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

interface PaginationBarProps {
  currentPage: number;
  totalItems: number;
  pageSize: number;
  onPageChange: (page: number) => void;
}

export const PaginationBar: React.FC<PaginationBarProps> = ({
  currentPage,
  totalItems,
  pageSize,
  onPageChange,
}) => {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  if (totalItems <= pageSize) return null;

  const start = (currentPage - 1) * pageSize + 1;
  const end = Math.min(totalItems, currentPage * pageSize);

  return (
    <div className="px-5 py-3 border-t border-[#E5ECE5] bg-[#FAFDF9] flex flex-wrap items-center justify-between gap-3 text-xs text-[#718096]">
      <span className="font-mono tabular-nums">
        Showing <strong className="text-[#171717]">{start}</strong>–
        <strong className="text-[#171717]">{end}</strong> of{' '}
        <strong className="text-[#171717]">{totalItems}</strong>
      </span>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={currentPage <= 1}
          onClick={() => onPageChange(currentPage - 1)}
          aria-label="Previous page"
          className="h-7 px-2.5 border border-[#D4DFD4] bg-white hover:bg-[#F5F8F5] disabled:opacity-45 rounded-md inline-flex items-center gap-1 text-[#171717] cursor-pointer"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          <span>Prev</span>
        </button>
        <span className="px-2 font-mono tabular-nums text-[#171717]">
          {currentPage} / {totalPages}
        </span>
        <button
          type="button"
          disabled={currentPage >= totalPages}
          onClick={() => onPageChange(currentPage + 1)}
          aria-label="Next page"
          className="h-7 px-2.5 border border-[#D4DFD4] bg-white hover:bg-[#F5F8F5] disabled:opacity-45 rounded-md inline-flex items-center gap-1 text-[#171717] cursor-pointer"
        >
          <span>Next</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
