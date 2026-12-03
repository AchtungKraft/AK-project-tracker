import { Loader2, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";

/** One scanned tote waiting for confirmation during batch put-away. */
export default function PutAwayConfirmCard({ tote, toPath, busy, onConfirm, onSkip }) {
  const owner = [tote.client_name, tote.project_name].filter(Boolean).join(' · ');
  return (
    <div className="flex-1 flex flex-col justify-center p-5 space-y-4 text-white">
      <div className="rounded-2xl border border-gray-700 bg-gray-900 p-5 space-y-3">
        <p className="text-2xl font-bold font-mono">{tote.short_code || tote.name}</p>
        {tote.short_code && tote.name !== tote.short_code && <p className="text-sm text-gray-300">{tote.name}</p>}
        {owner && <p className="text-xs text-gray-400">{owner}</p>}
        <p className="text-xs text-gray-500">Now: {(tote.location_path || []).join(' / ') || 'No location'}</p>
        <p className="text-base font-semibold flex gap-1.5"><MapPin className="w-4 h-4 mt-1 text-red-400 shrink-0" />{toPath}</p>
      </div>
      <Button onClick={onConfirm} disabled={busy} className="w-full h-14 text-lg">
        {busy && <Loader2 className="w-5 h-5 mr-2 animate-spin" />} Put away here
      </Button>
      <Button variant="outline" onClick={onSkip} disabled={busy} className="w-full h-12">Skip this tote</Button>
    </div>
  );
}