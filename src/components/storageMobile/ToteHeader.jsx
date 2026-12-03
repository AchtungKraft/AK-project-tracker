import { Link } from "react-router-dom";
import { ArrowLeft, MapPin } from "lucide-react";
import { useStorageCategories } from "@/components/inventory/labels/useStorageCategories";
import { resolveCategory } from "@/components/inventory/labels/labelDrafts";
import { useToteContents } from "./contents/useToteContents";
import { plural } from "./contents/contentLabels";

/**
 * Tote identity shared by Storage Mobile and the desktop tote workspace: number, name, sticker
 * category, owner, location path and the same documented-item / photo counts as Contents mode.
 */
export default function ToteHeader({ tote, back = true }) {
  const { data: categories = [] } = useStorageCategories();
  const { counts } = useToteContents(tote.id); // same cached query as Contents mode
  const category = resolveCategory(categories, tote.storage_category_id);
  const owner = [tote.client_name, tote.project_name].filter(Boolean).join(' · ');
  const nameIsCode = !tote.name || (tote.short_code && tote.name.includes(tote.short_code));
  return (
    <div className="flex items-start gap-1.5 min-w-0">
      {back && (
        <Link to="/storage" className="-ml-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-gray-300 active:bg-gray-800" aria-label="Back to Storage">
          <ArrowLeft className="w-5 h-5" />
        </Link>
      )}
      <div className="flex-1 min-w-0">
        {!nameIsCode && tote.short_code && <div className="font-mono text-[11px] font-semibold leading-tight text-red-300 truncate">{tote.short_code}</div>}
        <h1 className="text-base md:text-lg font-bold text-white leading-tight break-words">{nameIsCode ? (tote.name || tote.short_code) : tote.name}</h1>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-gray-300">
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: category.color }} />{category.name}
          </span>
          {counts && <span className="text-gray-400">{plural(counts.entries, 'documented item')} · {plural(counts.photos, 'photo')}</span>}
        </div>
        <div className="flex items-center gap-1 text-[11px] text-gray-400 min-w-0">
          <MapPin className="w-3 h-3 shrink-0" />
          <span className="truncate">{tote.location_path?.length ? tote.location_path.join(' › ') : 'No location'}</span>
          {owner && <span className="truncate text-blue-300">· {owner}</span>}
        </div>
      </div>
    </div>
  );
}