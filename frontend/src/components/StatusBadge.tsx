
import type { LabelSPK } from "@/lib/api";

interface StatusBadgeProps {
  status: LabelSPK;
  className?: string;
}

const statusStyles: Record<LabelSPK, string> = {
  Utama: "bg-[#DCFCE7] text-[#166534] border-[#BBF7D0]",
  Cadangan: "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]",
  Skip: "bg-[#FEE2E2] text-[#991B1B] border-[#FECACA]",
};

export default function StatusBadge({
  status,
  className = "",
}: StatusBadgeProps) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold ${statusStyles[status]} ${className}`}
    >
      {status}
    </span>
  );
}
