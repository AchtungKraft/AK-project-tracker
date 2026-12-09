import PhotoGridTile from "@/components/inventory/photos/PhotoGridTile";

const GRID = "grid gap-1.5 grid-cols-3 sm:grid-cols-4";

/** Every photo of the item; in separate mode photos are selectable. */
export default function EntryPhotoGrid({ query, selecting, selected, onOpen, onToggle, featuredId, onFeature, featurePending }) {
  const { photos, isLoading, isError, error, refetch } = query;
  if (isLoading) return <div className={GRID}>{Array.from({ length: 3 }, (_, i) => <div key={i} className="aspect-square rounded-md bg-gray-800/60 animate-pulse" />)}</div>;
  if (isError) return <p className="text-sm text-red-300">{error.message} <button className="underline" onClick={() => refetch()}>Retry</button></p>;
  if (!photos.length) return <p className="rounded-lg border border-dashed border-gray-800 p-4 text-center text-sm text-gray-500">No photos yet. Tap Add Photos.</p>;
  return (
    <div className={GRID}>
      {photos.map((p, i) => <div key={p.id} className="min-w-0"><PhotoGridTile photo={p} index={i} selecting={selecting} selected={selected.has(p.id)} onOpen={onOpen} onToggle={onToggle} onBroken={query.refreshLinks} />{!selecting&&onFeature&&<button type="button" disabled={featurePending} aria-pressed={featuredId===p.id} onClick={()=>{if(featuredId!==p.id)onFeature(p.id)}} className={"w-full text-xs py-2 rounded "+(featuredId===p.id?"text-yellow-300 font-semibold bg-yellow-400/10 border border-yellow-400/40 !opacity-100":"text-gray-300 hover:bg-gray-800")}>{featuredId===p.id?"★ Featured":"☆ Set featured"}</button>}</div>)}
      {query.hasNextPage&&<button type="button" className="col-span-full p-2 border border-gray-700 rounded" disabled={query.isFetchingNextPage} onClick={()=>query.fetchNextPage()}>Load more photos</button>}
    </div>
  );
}