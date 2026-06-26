import { useProperty } from "@/contexts/PropertyContext";
import { Building2, ChevronDown } from "lucide-react";

// Header control: switch the active property. Shows a plain label when the org
// has a single property, a dropdown when there are several.
export function PropertySwitcher() {
  const { properties, activePropertyId, setActiveProperty } = useProperty();
  const active = properties.find((p) => p.id === activePropertyId);

  if (properties.length === 0) {
    return <span className="text-sm text-slate-400">No property</span>;
  }
  if (properties.length === 1) {
    return (
      <span className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-300">
        <Building2 size={15} className="text-slate-400" /> {active?.name}
      </span>
    );
  }
  return (
    <div className="relative inline-flex items-center">
      <Building2 size={15} className="pointer-events-none absolute left-2.5 text-slate-400" />
      <ChevronDown size={14} className="pointer-events-none absolute right-2 text-slate-400" />
      <select
        value={activePropertyId ?? ""}
        onChange={(e) => setActiveProperty(e.target.value)}
        className="appearance-none rounded-lg border border-slate-300 bg-transparent py-1.5 pl-8 pr-7 text-sm font-medium outline-none hover:bg-slate-100 focus:border-brand dark:border-slate-700 dark:hover:bg-slate-800"
        aria-label="Active property"
      >
        {properties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
    </div>
  );
}
