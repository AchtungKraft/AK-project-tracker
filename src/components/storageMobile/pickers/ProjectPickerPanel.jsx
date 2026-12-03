import { useMemo, useState } from "react";
import PickerPanel from "./PickerPanel";
import PickerRow, { PickerSection, PickerMessage } from "./PickerRow";
import useProjectPickerData from "./useProjectPickerData";
import { matchProjects, groupByClient, projectSubtitle } from "./projectPickerModel";
import { getRecentPicks, rememberPick } from "@/lib/recentPicks";

/** Searchable project list: recent, internal, active grouped by client, then completed/on hold on request. */
export default function ProjectPickerPanel({ selectedId, onPick, onBack }) {
  const { data = [], isLoading, isError, error } = useProjectPickerData();
  const [q, setQ] = useState('');
  const [showOlder, setShowOlder] = useState(false);
  const recentIds = useMemo(() => getRecentPicks('project'), []);
  const byId = useMemo(() => new Map(data.map((o) => [o.id, o])), [data]);

  const pick = (o) => { rememberPick('project', o.id); onPick(o); };
  const row = (o) => (
    <PickerRow key={o.id} title={o.name} subtitle={projectSubtitle(o)} selected={o.id === selectedId}
      badge={o.group === 'internal' ? 'Internal' : o.group === 'older' ? o.status : null} onClick={() => pick(o)} />
  );

  let body;
  if (isLoading) body = <PickerMessage loading>Loading projects…</PickerMessage>;
  else if (isError) body = <PickerMessage>{error.message}</PickerMessage>;
  else if (q.trim()) {
    const hits = matchProjects(data, q).slice(0, 100);
    body = hits.length ? hits.map(row) : <PickerMessage>No projects match “{q}”.</PickerMessage>;
  } else {
    const recent = recentIds.map((id) => byId.get(id)).filter(Boolean).slice(0, 5);
    const internal = data.filter((o) => o.group === 'internal');
    const active = data.filter((o) => o.group === 'active');
    const older = data.filter((o) => o.group === 'older');
    body = (
      <>
        {recent.length > 0 && <><PickerSection>Recently used</PickerSection>{recent.map(row)}</>}
        {internal.length > 0 && <><PickerSection>Ächtung Kraft internal</PickerSection>{internal.map(row)}</>}
        <PickerSection>Active projects</PickerSection>
        {groupByClient(active).map(([client, items]) => (
          <div key={client}><PickerSection sub>{client}</PickerSection>{items.map(row)}</div>
        ))}
        {older.length > 0 && (
          <button type="button" onClick={() => setShowOlder((v) => !v)}
            className="w-full min-h-[52px] px-4 text-left text-sm text-gray-300 border-b border-gray-900 active:bg-gray-800">
            {showOlder ? 'Hide' : 'Show'} completed and on-hold projects ({older.length})
          </button>
        )}
        {showOlder && older.map(row)}
      </>
    );
  }

  return (
    <PickerPanel title="Select project" query={q} onQuery={setQ} onBack={onBack}
      placeholder="Search project, client, VIN or status">
      {body}
    </PickerPanel>
  );
}