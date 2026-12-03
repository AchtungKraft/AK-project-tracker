import { useMemo, useState } from "react";
import PickerPanel from "./PickerPanel";
import PickerRow, { PickerSection, PickerMessage } from "./PickerRow";
import useStorageClients from "./useStorageClients";
import { getRecentPicks, rememberPick } from "@/lib/recentPicks";

/** Searchable client account list for Client-Only Boxes. Never assigns an owner by itself. */
export default function ClientPickerPanel({ selectedId, onPick, onBack }) {
  const { data = [], isLoading, isError, error, refetch } = useStorageClients();
  const [q, setQ] = useState('');
  const recentIds = useMemo(() => getRecentPicks('client'), []);

  const pick = (c) => { rememberPick('client', c.id); onPick(c); };
  const row = (c) => <PickerRow key={c.id} title={c.name} selected={c.id === selectedId} onClick={() => pick(c)} />;
  const terms = q.toLowerCase().split(/\s+/).filter(Boolean);

  let body;
  if (isLoading) body = <PickerMessage loading>Loading clients…</PickerMessage>;
  else if (isError) {
    body = (
      <PickerMessage>
        {error.message}. <button type="button" onClick={() => refetch()} className="underline text-white">Retry</button>
      </PickerMessage>
    );
  } else if (terms.length) {
    const hits = data.filter((c) => terms.every((t) => String(c.name || '').toLowerCase().includes(t)));
    body = hits.length ? hits.map(row) : <PickerMessage>No clients match “{q}”.</PickerMessage>;
  } else {
    const recent = recentIds.map((id) => data.find((c) => c.id === id)).filter(Boolean).slice(0, 5);
    body = (
      <>
        {recent.length > 0 && <><PickerSection>Recently used</PickerSection>{recent.map(row)}</>}
        <PickerSection>All clients</PickerSection>
        {data.map(row)}
      </>
    );
  }

  return (
    <PickerPanel title="Select client" query={q} onQuery={setQ} onBack={onBack} placeholder="Search clients">
      {body}
    </PickerPanel>
  );
}