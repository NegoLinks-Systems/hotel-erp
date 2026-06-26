// ============================================================================
// PROPERTY CONTEXT — multi-property support. An organisation can own several
// properties; this loads them and tracks which one the user is currently
// working in (persisted to localStorage). The AppShell renders a switcher, and
// every module reads the active property id from here.
// ============================================================================
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/contexts/AuthContext";

export interface PropertyOption { id: string; name: string }

interface PropertyState {
  properties: PropertyOption[];
  activePropertyId: string | null;
  setActiveProperty: (id: string) => void;
  isLoading: boolean;
}

const Ctx = createContext<PropertyState | null>(null);
const STORAGE_KEY = "hms_active_property";

export function PropertyProvider({ children }: { children: ReactNode }) {
  const { organizationId } = useAuth();
  const [activePropertyId, setActiveId] = useState<string | null>(null);

  const { data: properties, isLoading } = useQuery({
    queryKey: ["org-properties", organizationId],
    enabled: !!organizationId,
    queryFn: async (): Promise<PropertyOption[]> => {
      const { data, error } = await supabase
        .from("properties")
        .select("id, name")
        .eq("organization_id", organizationId as string)
        .is("deleted_at", null)
        .order("created_at");
      if (error) throw error;
      return (data ?? []) as unknown as PropertyOption[];
    },
  });

  // Pick the stored property if it's still valid, otherwise the first one.
  useEffect(() => {
    if (!properties || properties.length === 0) return;
    const stored = localStorage.getItem(STORAGE_KEY);
    const valid = stored && properties.some((p) => p.id === stored);
    setActiveId(valid ? stored : properties[0].id);
  }, [properties]);

  function setActiveProperty(id: string) {
    localStorage.setItem(STORAGE_KEY, id);
    setActiveId(id);
  }

  const value = useMemo<PropertyState>(
    () => ({ properties: properties ?? [], activePropertyId, setActiveProperty, isLoading }),
    [properties, activePropertyId, isLoading]
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useProperty(): PropertyState {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useProperty must be used within PropertyProvider");
  return ctx;
}
