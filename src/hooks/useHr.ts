// ============================================================================
// HR — staff register, daily attendance, and leave requests.
//
// Attendance is one row per employee per day (a DB unique constraint enforces
// it), so marking status or clocking in/out is an upsert keyed on
// (employee_id, date). Leave requests carry a simple pending → approved/rejected
// lifecycle.
// ============================================================================
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";

export const ATTENDANCE_STATUSES = ["present", "absent", "late", "leave"] as const;
export const LEAVE_STATUSES = ["pending", "approved", "rejected"] as const;
export const EMPLOYMENT_TYPES = ["full_time", "part_time", "contract"] as const;

export interface Employee {
  id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  job_title: string | null;
  department: string | null;
  employment_type: string | null;
  hire_date: string | null;
  is_active: boolean;
}

export interface AttendanceRow {
  id: string;
  employee_id: string;
  date: string;
  check_in: string | null;
  check_out: string | null;
  status: string;
}

export interface LeaveRequest {
  id: string;
  leave_type: string;
  start_date: string;
  end_date: string;
  status: string;
  reason: string | null;
  employee: { full_name: string } | null;
}

// ---- Employees --------------------------------------------------------------
export function useEmployees(propertyId: string) {
  return useQuery({
    queryKey: ["employees", propertyId],
    enabled: !!propertyId,
    queryFn: async (): Promise<Employee[]> => {
      const { data, error } = await supabase
        .from("employees")
        .select("id, full_name, email, phone, job_title, department, employment_type, hire_date, is_active")
        .eq("property_id", propertyId)
        .is("deleted_at", null)
        .order("full_name", { ascending: true })
        .limit(500);
      if (error) throw error;
      return (data ?? []) as unknown as Employee[];
    },
  });
}

export function useCreateEmployee(propertyId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      organization_id: string;
      full_name: string;
      job_title?: string;
      department?: string;
      employment_type?: string;
      email?: string;
      phone?: string;
      hire_date?: string;
      salary?: number;
    }) => {
      const { error } = await supabase
        .from("employees")
        .insert({ ...input, property_id: propertyId });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["employees", propertyId] }),
  });
}

// ---- Attendance -------------------------------------------------------------
export function useAttendanceForDate(organizationId: string, date: string) {
  return useQuery({
    queryKey: ["attendance", organizationId, date],
    enabled: !!organizationId && !!date,
    queryFn: async (): Promise<AttendanceRow[]> => {
      const { data, error } = await supabase
        .from("attendance")
        .select("id, employee_id, date, check_in, check_out, status")
        .eq("organization_id", organizationId)
        .eq("date", date);
      if (error) throw error;
      return (data ?? []) as unknown as AttendanceRow[];
    },
  });
}

export function useUpsertAttendance(organizationId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      employee_id: string;
      date: string;
      status?: string;
      check_in?: string | null;
      check_out?: string | null;
    }) => {
      const row: Record<string, unknown> = {
        organization_id: organizationId,
        employee_id: input.employee_id,
        date: input.date,
      };
      if (input.status !== undefined) row.status = input.status;
      if (input.check_in !== undefined) row.check_in = input.check_in;
      if (input.check_out !== undefined) row.check_out = input.check_out;

      const { error } = await supabase
        .from("attendance")
        .upsert(row, { onConflict: "employee_id,date" });
      if (error) throw error;
    },
    onSuccess: (_d, vars) => qc.invalidateQueries({ queryKey: ["attendance", organizationId, vars.date] }),
  });
}

// ---- Leave ------------------------------------------------------------------
export function useLeaveRequests(organizationId: string, status?: string) {
  return useQuery({
    queryKey: ["leave", organizationId, status ?? ""],
    enabled: !!organizationId,
    queryFn: async (): Promise<LeaveRequest[]> => {
      let q = supabase
        .from("leave_requests")
        .select("id, leave_type, start_date, end_date, status, reason, employee:employees(full_name)")
        .eq("organization_id", organizationId)
        .order("created_at", { ascending: false })
        .limit(300);
      if (status) q = q.eq("status", status);
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []) as unknown as LeaveRequest[];
    },
  });
}

export function useCreateLeaveRequest(organizationId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      employee_id: string;
      leave_type: string;
      start_date: string;
      end_date: string;
      reason?: string;
    }) => {
      const { error } = await supabase
        .from("leave_requests")
        .insert({ ...input, organization_id: organizationId, status: "pending" });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["leave", organizationId] }),
  });
}

export function useSetLeaveStatus(organizationId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, status, approvedBy }: { id: string; status: string; approvedBy?: string }) => {
      const { error } = await supabase
        .from("leave_requests")
        .update({ status, approved_by: approvedBy })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["leave", organizationId] }),
  });
}
