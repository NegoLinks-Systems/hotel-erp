// ============================================================================
// ROOMS — data hooks for rooms, room types, and live status changes.
// Mirrors the canonical pattern in useReservations.ts (query keys, typed
// selects, mutations, cache invalidation). RLS scopes every row to the org.
// ============================================================================
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";

export interface RoomType {
  id: string;
  name: string;
  description: string | null;
  base_rate: number;
  max_occupancy: number;
  bed_type: string | null;
  is_active: boolean;
}

export interface Room {
  id: string;
  room_number: string;
  floor: string | null;
  status: string;
  notes: string | null;
  is_active: boolean;
  room_type: { id: string; name: string; base_rate: number } | null;
}

// The full set of operational states a room can be in (mirrors room_status enum).
export const ROOM_STATUSES = [
  "available", "occupied", "reserved", "dirty", "cleaning",
  "inspected", "out_of_service", "blocked", "maintenance",
] as const;

const keys = {
  rooms: (propertyId: string, filters?: Record<string, unknown>) =>
    ["rooms", propertyId, filters ?? {}] as const,
  roomTypes: (propertyId: string) => ["room_types", propertyId] as const,
};

// ---- Rooms -----------------------------------------------------------------
export function useRooms(propertyId: string, status?: string) {
  return useQuery({
    queryKey: keys.rooms(propertyId, { status }),
    enabled: !!propertyId,
    queryFn: async (): Promise<Room[]> => {
      let q = supabase
        .from("rooms")
        .select(
          "id, room_number, floor, status, notes, is_active, room_type:room_types(id, name, base_rate)"
        )
        .eq("property_id", propertyId)
        .is("deleted_at", null)
        .order("room_number", { ascending: true })
        .limit(500);
      if (status) q = q.eq("status", status);
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []) as unknown as Room[];
    },
  });
}

export function useCreateRoom(propertyId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      organization_id: string;
      room_type_id: string;
      room_number: string;
      floor?: string;
      notes?: string;
    }) => {
      const { data, error } = await supabase
        .from("rooms")
        .insert({ ...input, property_id: propertyId, status: "available" })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["rooms", propertyId] }),
  });
}

export function useUpdateRoomStatus(propertyId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const { error } = await supabase.from("rooms").update({ status }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["rooms", propertyId] });
      qc.invalidateQueries({ queryKey: ["dashboard", propertyId] });
    },
  });
}

// ---- Room types ------------------------------------------------------------
export function useRoomTypes(propertyId: string) {
  return useQuery({
    queryKey: keys.roomTypes(propertyId),
    enabled: !!propertyId,
    queryFn: async (): Promise<RoomType[]> => {
      const { data, error } = await supabase
        .from("room_types")
        .select("id, name, description, base_rate, max_occupancy, bed_type, is_active")
        .eq("property_id", propertyId)
        .is("deleted_at", null)
        .order("base_rate", { ascending: true });
      if (error) throw error;
      return (data ?? []) as unknown as RoomType[];
    },
  });
}

export function useCreateRoomType(propertyId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      organization_id: string;
      name: string;
      base_rate: number;
      max_occupancy: number;
      bed_type?: string;
      description?: string;
    }) => {
      const { data, error } = await supabase
        .from("room_types")
        .insert({ ...input, property_id: propertyId })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["room_types", propertyId] }),
  });
}
