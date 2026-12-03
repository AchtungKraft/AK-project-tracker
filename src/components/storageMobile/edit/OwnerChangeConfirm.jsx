import { ShieldAlert } from "lucide-react";

const describe = (o) => [o.client, o.project].filter(Boolean).join(' · ') || 'No owner';

/** Deliberate confirmation shown before a tote's client/project changes. */
export default function OwnerChangeConfirm({ from, to }) {
  return (
    <div className="rounded-md border border-amber-700/60 bg-amber-950/30 p-3 text-xs text-amber-100 space-y-1.5">
      <p className="flex items-center gap-1.5 font-semibold text-amber-300"><ShieldAlert className="w-4 h-4" />Confirm ownership change</p>
      <p><span className="text-gray-400">From:</span> {describe(from)}</p>
      <p><span className="text-gray-400">To:</span> {describe(to)}</p>
      <p className="text-amber-200/80">Documented items keep their own owner records and are not reassigned. Parts Tracker stock, the tote number and its QR code do not change.</p>
    </div>
  );
}