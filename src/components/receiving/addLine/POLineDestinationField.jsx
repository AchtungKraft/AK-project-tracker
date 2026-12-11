import React from "react";
import { cn } from "@/lib/utils";
import ProjectSelect from "@/components/shared/ProjectSelect";

const OPTIONS = [
  { key: "project", label: "Project" },
  { key: "stock", label: "Ächtung Kraft stock" },
];

/** Who the added items are for: a project or AK stock. */
export default function POLineDestinationField({ destination, projectId, onDestination, onProject }) {
  return (
    <div className="space-y-2">
      <label className="text-xs text-gray-500 block">Assign to</label>
      <div className="grid grid-cols-2 gap-2">
        {OPTIONS.map((o) => (
          <button key={o.key} type="button" onClick={() => onDestination(o.key)}
            className={cn("rounded-md border px-3 py-2 text-sm transition-colors",
              destination === o.key ? "border-green-600 bg-green-900/20 text-white" : "border-gray-700 bg-gray-800/40 text-gray-300 hover:border-gray-500")}>
            {o.label}
          </button>
        ))}
      </div>
      {destination === "project" && (
        <ProjectSelect value={projectId} onChange={onProject} placeholder="Select project..."
          className="bg-gray-800 border-gray-700 text-white" />
      )}
    </div>
  );
}