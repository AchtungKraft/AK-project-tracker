import React from "react";
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { Clock } from "lucide-react";
import { base44 } from "@/api/base44Client";

// Shows a client's unverified notification email change (read-only, admin view).
export default function PendingEmailChange({ contactId }) {
  const { data: pending } = useQuery({
    queryKey: ["clientEmailChangePending", contactId],
    enabled: !!contactId,
    staleTime: 60_000,
    queryFn: async () => {
      const rows = await base44.entities.ClientEmailChangeRequest.filter(
        { client_contact_id: contactId, status: "pending", expires_at: { $gt: new Date().toISOString() } },
        "-created_date",
        1
      );
      return rows[0] || null;
    },
  });

  if (!pending) return null;
  return (
    <div className="flex items-center gap-1.5 text-[11px] text-yellow-400">
      <Clock className="w-3 h-3 flex-shrink-0" />
      <span className="truncate">
        Pending change to {pending.new_email} (unverified, expires {format(new Date(pending.expires_at), "h:mm a")})
      </span>
    </div>
  );
}