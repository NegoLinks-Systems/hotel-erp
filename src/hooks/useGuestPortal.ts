// ============================================================================
// GUEST PORTAL — a guest with a linked auth account (guests.user_id =
// auth.uid()) sees ONLY their own data. The self-portal RLS policies enforce
// this server-side: a guest can read their own guest row, their reservations
// and invoices, and insert feedback. Invoice line items are intentionally NOT
// exposed to guests, so the folio shows summaries (total / paid / balance).
// ============================================================================
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";

export interface MyGuest {
  id: string;
  organization_id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  is_vip: boolean;
  loyalty_points: number;
}

export interface MyReservation {
  id: string;
  reference: string;
  status: string;
  check_in_date: string;
  check_out_date: string;
  adults: number;
  children: number;
  special_requests: string | null;
  total_amount: number;
  paid_amount: number;
  property_id: string;
}

export interface MyInvoice {
  id: string;
  invoice_number: string;
  status: string;
  issue_date: string;
  due_date: string | null;
  total: number;
  amount_paid: number;
  currency: string;
}

export function useMyGuestRecord(userId: string | undefined) {
  return useQuery({
    queryKey: ["my-guest", userId],
    enabled: !!userId,
    queryFn: async (): Promise<MyGuest | null> => {
      const { data, error } = await supabase
        .from("guests")
        .select("id, organization_id, full_name, email, phone, is_vip, loyalty_points")
        .eq("user_id", userId as string)
        .maybeSingle();
      if (error) throw error;
      return (data as unknown as MyGuest) ?? null;
    },
  });
}

export function useMyReservations(guestId: string | undefined) {
  return useQuery({
    queryKey: ["my-reservations", guestId],
    enabled: !!guestId,
    queryFn: async (): Promise<MyReservation[]> => {
      const { data, error } = await supabase
        .from("reservations")
        .select("id, reference, status, check_in_date, check_out_date, adults, children, special_requests, total_amount, paid_amount, property_id")
        .eq("guest_id", guestId as string)
        .order("check_in_date", { ascending: false })
        .limit(100);
      if (error) throw error;
      return (data ?? []) as unknown as MyReservation[];
    },
  });
}

export function useMyInvoices(guestId: string | undefined) {
  return useQuery({
    queryKey: ["my-invoices", guestId],
    enabled: !!guestId,
    queryFn: async (): Promise<MyInvoice[]> => {
      const { data, error } = await supabase
        .from("invoices")
        .select("id, invoice_number, status, issue_date, due_date, total, amount_paid, currency")
        .eq("guest_id", guestId as string)
        .order("issue_date", { ascending: false })
        .limit(100);
      if (error) throw error;
      return (data ?? []) as unknown as MyInvoice[];
    },
  });
}

export function useLeaveFeedback(guestId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      organization_id: string;
      property_id: string;
      reservation_id: string;
      rating: number;
      comment?: string;
    }) => {
      const { error } = await supabase.from("feedback").insert({
        organization_id: input.organization_id,
        property_id: input.property_id,
        guest_id: guestId,
        reservation_id: input.reservation_id,
        rating: input.rating,
        comment: input.comment,
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["my-feedback", guestId] }),
  });
}
