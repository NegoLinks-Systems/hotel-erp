import { useState } from "react";
import { useGuests, useCreateGuest, useToggleVip } from "@/hooks/useGuests";
import { useAuth } from "@/contexts/AuthContext";
import { Star, Search } from "lucide-react";

export function GuestsPage() {
  const { can, organizationId } = useAuth();
  const [search, setSearch] = useState("");
  const [showAdd, setShowAdd] = useState(false);

  const { data: guests, isLoading } = useGuests(organizationId ?? "", search);
  const toggleVip = useToggleVip(organizationId ?? "");
  const writable = can("guests:write");

  if (!organizationId) {
    return <div className="text-slate-500">No organization linked to your account.</div>;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-tight">Guests</h1>
        {writable && (
          <button
            onClick={() => setShowAdd(true)}
            className="rounded-lg bg-brand px-3 py-1.5 text-sm font-medium text-brand-fg hover:opacity-90"
          >
            Add guest
          </button>
        )}
      </div>

      <div className="relative max-w-sm">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by name, phone, or email"
          className="w-full rounded-lg border border-slate-300 bg-transparent py-2 pl-9 pr-3 text-sm outline-none focus:border-brand dark:border-slate-700"
        />
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-slate-500 dark:bg-slate-900">
            <tr>
              <th className="px-4 py-3 font-medium">Name</th>
              <th className="px-4 py-3 font-medium">Contact</th>
              <th className="px-4 py-3 font-medium">Nationality</th>
              <th className="px-4 py-3 text-right font-medium">Loyalty</th>
              <th className="px-4 py-3 text-center font-medium">VIP</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {isLoading && (
              <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-400">Loading…</td></tr>
            )}
            {!isLoading && (guests ?? []).length === 0 && (
              <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                {search ? "No guests match your search." : "No guests yet."}
              </td></tr>
            )}
            {(guests ?? []).map((g) => (
              <tr key={g.id} className="hover:bg-slate-50 dark:hover:bg-slate-900">
                <td className="px-4 py-3 font-medium">{g.full_name}</td>
                <td className="px-4 py-3 text-slate-500">
                  {g.phone ?? g.email ?? "—"}
                  {g.whatsapp && <span className="ml-2 text-xs text-emerald-600">WhatsApp</span>}
                </td>
                <td className="px-4 py-3 text-slate-500">{g.nationality ?? "—"}</td>
                <td className="px-4 py-3 text-right tabular-nums">{g.loyalty_points.toLocaleString()}</td>
                <td className="px-4 py-3 text-center">
                  <button
                    disabled={!writable}
                    onClick={() => toggleVip.mutate({ id: g.id, is_vip: !g.is_vip })}
                    aria-label={g.is_vip ? "Remove VIP" : "Mark VIP"}
                    className="inline-grid place-items-center disabled:cursor-default"
                  >
                    <Star
                      size={18}
                      className={g.is_vip ? "fill-amber-400 text-amber-400" : "text-slate-300 dark:text-slate-600"}
                    />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {showAdd && (
        <AddGuestModal organizationId={organizationId} onClose={() => setShowAdd(false)} />
      )}
    </div>
  );
}

function AddGuestModal({ organizationId, onClose }: { organizationId: string; onClose: () => void }) {
  const create = useCreateGuest(organizationId);
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [nationality, setNationality] = useState("");
  const [vip, setVip] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit() {
    setErr(null);
    if (!fullName.trim()) return setErr("Full name is required.");
    try {
      await create.mutateAsync({
        full_name: fullName.trim(),
        phone: phone.trim() || undefined,
        email: email.trim() || undefined,
        whatsapp: whatsapp.trim() || undefined,
        nationality: nationality.trim() || undefined,
        is_vip: vip,
      });
      onClose();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not create guest.");
    }
  }

  const input = "w-full rounded-lg border border-slate-300 bg-transparent px-3 py-2 text-sm outline-none focus:border-brand dark:border-slate-700";

  return (
    <div className="fixed inset-0 z-40 grid place-items-center bg-black/40 p-4" onClick={onClose}>
      <div className="w-full max-w-md space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-lg font-semibold">Add guest</h2>
        <label className="block space-y-1">
          <span className="text-xs font-medium text-slate-500">Full name</span>
          <input value={fullName} onChange={(e) => setFullName(e.target.value)} className={input} placeholder="e.g. Adaeze Okafor" />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-500">Phone</span>
            <input value={phone} onChange={(e) => setPhone(e.target.value)} className={input} placeholder="+234…" />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-500">WhatsApp</span>
            <input value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} className={input} placeholder="+234…" />
          </label>
        </div>
        <label className="block space-y-1">
          <span className="text-xs font-medium text-slate-500">Email</span>
          <input value={email} onChange={(e) => setEmail(e.target.value)} className={input} placeholder="guest@email.com" />
        </label>
        <label className="block space-y-1">
          <span className="text-xs font-medium text-slate-500">Nationality</span>
          <input value={nationality} onChange={(e) => setNationality(e.target.value)} className={input} placeholder="Nigerian" />
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={vip} onChange={(e) => setVip(e.target.checked)} className="rounded border-slate-300" />
          Mark as VIP
        </label>
        {err && <p className="text-sm text-rose-600">{err}</p>}
        <div className="flex justify-end gap-2 pt-1">
          <button onClick={onClose} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800">Cancel</button>
          <button onClick={submit} disabled={create.isPending} className="rounded-lg bg-brand px-3 py-2 text-sm font-medium text-brand-fg hover:opacity-90 disabled:opacity-50">
            {create.isPending ? "Saving…" : "Add guest"}
          </button>
        </div>
      </div>
    </div>
  );
}
