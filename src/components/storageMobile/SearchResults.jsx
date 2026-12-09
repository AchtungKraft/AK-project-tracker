import { useInfiniteQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { locationUrl } from "@/lib/storageLocationsApi";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { storageMobile } from "@/lib/storageMobileApi";
import ToteRow from "./ToteRow";
import PhotoTextMatch from "./PhotoTextMatch";

/** Paged server-side tote search (20 per page). */
export default function SearchResults({ q, act, groupLocations = false, locationId = "" }) {
  const query = useInfiniteQuery({
    queryKey: ['storageMobileSearch', q, locationId],
    queryFn: ({ pageParam }) => storageMobile('search', { q, page: pageParam, location_id: locationId }),
    initialPageParam: 0,
    getNextPageParam: (last) => (last.has_more ? last.page + 1 : undefined),
    enabled: q.length >= 2,
    staleTime: 30_000,
  });
  if (q.length < 2) return <p className="text-sm text-gray-500 py-2">Type a tote number, name, client, project, location, contents, part, or text read from a photo.</p>;
  if (query.isLoading) return <div className="flex items-center gap-2 text-sm text-gray-400 py-4"><Loader2 className="w-4 h-4 animate-spin" /> Searching…</div>;
  if (query.isError) return <p className="text-sm text-amber-400 py-2">{query.error.message}</p>;
  const pages = query.data.pages;
  const rows = pages.flatMap((p) => p.results);
  if (!rows.length) return <p className="text-sm text-gray-500 py-2">No totes match “{q}”.</p>;
  const groups = groupLocations ? [...rows.reduce((m,t)=>{const key=t.location_id||"";if(!m.has(key))m.set(key,[]);m.get(key).push(t);return m;},new Map()).entries()] : [["",rows]];
  return (
    <div className="space-y-2">
      <p className="text-xs text-gray-500">{pages[0].total} {pages[0].total === 1 ? 'tote' : 'totes'}</p>
      {groups.map(([id,totes]) => <section key={id} className="space-y-2">
        {groupLocations && <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-700 py-3"><h2 className="font-semibold text-white">{totes[0].location_path?.join(" › ")||totes[0].location_name||"Unassigned"} · {totes.length} loaded matches</h2>{id&&<Link className="text-sm text-blue-300 underline" to={locationUrl(id)}>Open location</Link>}</div>}
        {totes.map((t) => (
        <div key={t.id}>
          <ToteRow tote={t} act={act} />
          {t.photo_match && !act && <PhotoTextMatch tote={t} match={t.photo_match} />}
        </div>
      ))}</section>)}
      {query.hasNextPage && (
        <Button variant="outline" className="w-full h-11" disabled={query.isFetchingNextPage} onClick={() => query.fetchNextPage()}>
          {query.isFetchingNextPage && <Loader2 className="w-4 h-4 animate-spin" />} Load more
        </Button>
      )}
    </div>
  );
}