import { Link } from "react-router-dom";
import { MapPinOff, Search, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Shown when an old location sticker (or link) points at a removed location. Never reactivates it. */
export default function RemovedLocationNotice({ location, path }) {
  const finishing = location.removal_state === 'removing';
  return (
    <div className="py-10 space-y-5 text-center">
      <MapPinOff className="w-12 h-12 mx-auto text-gray-500" />
      <div className="space-y-1">
        <h1 className="text-xl font-bold text-white">{finishing ? 'This location is being removed.' : 'This location has been removed.'}</h1>
        <p className="text-sm text-gray-400">{path || location.location_area}</p>
        {location.removed_at && <p className="text-xs text-gray-500">Removed {new Date(location.removed_at).toLocaleDateString()}{location.removed_by ? ` by ${location.removed_by}` : ''}</p>}
        <p className="text-xs text-gray-500">{finishing
          ? 'Its contents are being moved to Unassigned. An administrator can finish this from Admin Config → Locations.'
          : 'Anything stored here was moved to Unassigned.'}</p>
      </div>
      <div className="grid gap-2 max-w-xs mx-auto">
        <Button asChild className="h-12 gap-2"><Link to="/storage/find"><Search className="w-4 h-4" /> Find Storage</Link></Button>
        <Button asChild variant="outline" className="h-12 gap-2"><Link to="/storage/locations"><MapPin className="w-4 h-4" /> Choose an active location</Link></Button>
      </div>
    </div>
  );
}