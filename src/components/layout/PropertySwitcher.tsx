import { useProperty } from "@/contexts/PropertyContext";
import { Building2, ChevronDown } from "lucide-react";

export function PropertySwitcher() {
  const { properties, activePropertyId, setActiveProperty } = useProperty();
  const active = properties.find((p) => p.id === activePropertyId);

  if (properties.length === 0) {
    return <span className="text-sm" style={{ color: "var(--text-muted)" }}>No property</span>;
  }
  if (properties.length === 1) {
    return (
      <span className="inline-flex items-center gap-1.5 text-sm font-medium" style={{ color: "var(--text-secondary)" }}>
        <Building2 size={14} style={{ color: "var(--accent-primary)" }} /> {active?.name}
      </span>
    );
  }
  return (
    <div className="relative inline-flex items-center">
      <Building2 size={14} className="pointer-events-none absolute left-2.5" style={{ color: "var(--accent-primary)" }} />
      <ChevronDown size={13} className="pointer-events-none absolute right-2" style={{ color: "var(--text-muted)" }} />
      <select
        value={activePropertyId ?? ""}
        onChange={(e) => setActiveProperty(e.target.value)}
        className="appearance-none rounded-xl py-1.5 pl-8 pr-7 text-sm font-medium outline-none transition"
        style={{
          background: "var(--bg-card)",
          border: "1px solid var(--bg-border)",
          color: "var(--text-secondary)",
        }}
        aria-label="Active property"
      >
        {properties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
    </div>
  );
}
