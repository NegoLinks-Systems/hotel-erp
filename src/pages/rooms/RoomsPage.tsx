import { type ReactNode, useState } from "react";
import {
  useRooms, useRoomTypes, useCreateRoom, useCreateRoomType,
  useUpdateRoomStatus, ROOM_STATUSES, type Room,
} from "@/hooks/useRooms";
import { useAuth } from "@/contexts/AuthContext";

// Status → swatch. Operational colour language: green free, blue in-use,
// amber needs-attention, rose/ grey unavailable.
const statusBadge: Record<string, string> = {
  available: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
  occupied: "bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300",
  reserved: "bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300",
  dirty: "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300",
  cleaning: "bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300",
  inspected: "bg-teal-100 text-teal-700 dark:bg-teal-950 dark:text-teal-300",
  out_of_service: "bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
  blocked: "bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
  maintenance: "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300",
};

export function RoomsPage({ propertyId }: { propertyId: string | null }) {
  const { can, organizationId } = useAuth();
  const [filter, setFilter] = useState<string | undefined>();
  const [showRoom, setShowRoom] = useState(false);
  const [showType, setShowType] = useState(false);

  const { data: rooms, isLoading } = useRooms(propertyId ?? "", filter);
  const { data: roomTypes } = useRoomTypes(propertyId ?? "");
  const updateStatus = useUpdateRoomStatus(propertyId ?? "");
  const writable = can("rooms:write");

  if (!propertyId) {
    return <div className="text-slate-500">No property linked to your account.</div>;
  }

  // Status counts for the board header (computed from the unfiltered intent —
  // we re-query all to keep counts honest regardless of the active filter).
  const all = rooms ?? [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-tight">Rooms</h1>
        {writable && (
          <div className="flex gap-2">
            <button
              onClick={() => setShowType(true)}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
            >
              Add room type
            </button>
            <button
              onClick={() => setShowRoom(true)}
              className="rounded-lg bg-brand px-3 py-1.5 text-sm font-medium text-brand-fg hover:opacity-90"
            >
              Add room
            </button>
          </div>
        )}
      </div>

      {/* Filter chips */}
      <div className="flex flex-wrap gap-2">
        <Chip active={!filter} onClick={() => setFilter(undefined)} label="All" />
        {ROOM_STATUSES.map((s) => (
          <Chip key={s} active={filter === s} onClick={() => setFilter(s)} label={s.replace(/_/g, " ")} />
        ))}
      </div>

      {/* Room grid */}
      {isLoading ? (
        <div className="py-10 text-center text-slate-400">Loading rooms…</div>
      ) : all.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 py-12 text-center text-slate-400 dark:border-slate-700">
          {filter ? "No rooms in this status." : "No rooms yet. Add a room type, then add rooms."}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {all.map((room) => (
            <RoomCard
              key={room.id}
              room={room}
              writable={writable}
              onStatus={(status) => updateStatus.mutate({ id: room.id, status })}
            />
          ))}
        </div>
      )}

      {/* Room types reference panel */}
      <section className="space-y-2 pt-2">
        <h2 className="text-sm font-medium text-slate-500">Room types &amp; rates</h2>
        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-slate-500 dark:bg-slate-900">
              <tr>
                <th className="px-4 py-2.5 font-medium">Type</th>
                <th className="px-4 py-2.5 font-medium">Bed</th>
                <th className="px-4 py-2.5 text-center font-medium">Max occ.</th>
                <th className="px-4 py-2.5 text-right font-medium">Base rate / night</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {(roomTypes ?? []).length === 0 && (
                <tr><td colSpan={4} className="px-4 py-6 text-center text-slate-400">No room types defined.</td></tr>
              )}
              {(roomTypes ?? []).map((t) => (
                <tr key={t.id}>
                  <td className="px-4 py-2.5 font-medium">{t.name}</td>
                  <td className="px-4 py-2.5 text-slate-500">{t.bed_type ?? "—"}</td>
                  <td className="px-4 py-2.5 text-center tabular-nums">{t.max_occupancy}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">₦{Number(t.base_rate).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {showRoom && (
        <AddRoomModal
          propertyId={propertyId}
          organizationId={organizationId ?? ""}
          roomTypes={roomTypes ?? []}
          onClose={() => setShowRoom(false)}
        />
      )}
      {showType && (
        <AddRoomTypeModal
          propertyId={propertyId}
          organizationId={organizationId ?? ""}
          onClose={() => setShowType(false)}
        />
      )}
    </div>
  );
}

// ---- Room card with inline status changer ----------------------------------
function RoomCard({
  room, writable, onStatus,
}: { room: Room; writable: boolean; onStatus: (status: string) => void }) {
  return (
    <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-800">
      <div className="flex items-start justify-between">
        <div>
          <div className="font-semibold">{room.room_number}</div>
          <div className="text-xs text-slate-500">{room.room_type?.name ?? "—"}</div>
        </div>
        <span className={`rounded-full px-2 py-0.5 text-[11px] capitalize ${statusBadge[room.status] ?? statusBadge.blocked}`}>
          {room.status.replace(/_/g, " ")}
        </span>
      </div>
      <div className="mt-2 text-xs text-slate-400">
        {room.floor ? `Floor ${room.floor}` : "—"}
        {room.room_type ? ` · ₦${Number(room.room_type.base_rate).toLocaleString()}` : ""}
      </div>
      {writable && (
        <select
          value={room.status}
          onChange={(e) => onStatus(e.target.value)}
          className="mt-3 w-full rounded-lg border border-slate-200 bg-transparent px-2 py-1.5 text-xs capitalize dark:border-slate-700"
        >
          {ROOM_STATUSES.map((s) => (
            <option key={s} value={s}>{s.replace(/_/g, " ")}</option>
          ))}
        </select>
      )}
    </div>
  );
}

// ---- Modals ----------------------------------------------------------------
function AddRoomModal({
  propertyId, organizationId, roomTypes, onClose,
}: {
  propertyId: string; organizationId: string;
  roomTypes: { id: string; name: string }[]; onClose: () => void;
}) {
  const create = useCreateRoom(propertyId);
  const [roomNumber, setRoomNumber] = useState("");
  const [floor, setFloor] = useState("");
  const [typeId, setTypeId] = useState(roomTypes[0]?.id ?? "");
  const [err, setErr] = useState<string | null>(null);

  async function submit() {
    setErr(null);
    if (!roomNumber.trim()) return setErr("Room number is required.");
    if (!typeId) return setErr("Create a room type first.");
    try {
      await create.mutateAsync({
        organization_id: organizationId,
        room_type_id: typeId,
        room_number: roomNumber.trim(),
        floor: floor.trim() || undefined,
      });
      onClose();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not create room.");
    }
  }

  return (
    <Modal title="Add room" onClose={onClose}>
      <Field label="Room number">
        <input value={roomNumber} onChange={(e) => setRoomNumber(e.target.value)} className={inputCls} placeholder="e.g. 204" />
      </Field>
      <Field label="Floor (optional)">
        <input value={floor} onChange={(e) => setFloor(e.target.value)} className={inputCls} placeholder="e.g. 2" />
      </Field>
      <Field label="Room type">
        <select value={typeId} onChange={(e) => setTypeId(e.target.value)} className={inputCls}>
          {roomTypes.length === 0 && <option value="">No types yet</option>}
          {roomTypes.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
      </Field>
      {err && <p className="text-sm text-rose-600">{err}</p>}
      <ModalActions onClose={onClose} onSubmit={submit} loading={create.isPending} submitLabel="Add room" />
    </Modal>
  );
}

function AddRoomTypeModal({
  propertyId, organizationId, onClose,
}: { propertyId: string; organizationId: string; onClose: () => void }) {
  const create = useCreateRoomType(propertyId);
  const [name, setName] = useState("");
  const [rate, setRate] = useState("");
  const [occ, setOcc] = useState("2");
  const [bed, setBed] = useState("");
  const [err, setErr] = useState<string | null>(null);

  async function submit() {
    setErr(null);
    if (!name.trim()) return setErr("Name is required.");
    const rateNum = Number(rate);
    if (!rate || Number.isNaN(rateNum) || rateNum < 0) return setErr("Enter a valid base rate.");
    try {
      await create.mutateAsync({
        organization_id: organizationId,
        name: name.trim(),
        base_rate: rateNum,
        max_occupancy: Number(occ) || 1,
        bed_type: bed.trim() || undefined,
      });
      onClose();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not create room type.");
    }
  }

  return (
    <Modal title="Add room type" onClose={onClose}>
      <Field label="Name">
        <input value={name} onChange={(e) => setName(e.target.value)} className={inputCls} placeholder="e.g. Deluxe King" />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Base rate (₦)">
          <input value={rate} onChange={(e) => setRate(e.target.value)} inputMode="numeric" className={inputCls} placeholder="45000" />
        </Field>
        <Field label="Max occupancy">
          <input value={occ} onChange={(e) => setOcc(e.target.value)} inputMode="numeric" className={inputCls} />
        </Field>
      </div>
      <Field label="Bed type (optional)">
        <input value={bed} onChange={(e) => setBed(e.target.value)} className={inputCls} placeholder="e.g. King" />
      </Field>
      {err && <p className="text-sm text-rose-600">{err}</p>}
      <ModalActions onClose={onClose} onSubmit={submit} loading={create.isPending} submitLabel="Add type" />
    </Modal>
  );
}

// ---- Small shared UI primitives (kept local; matches the app's hand-rolled
// Tailwind style rather than pulling a component lib for two modals). ----------
const inputCls =
  "w-full rounded-lg border border-slate-300 bg-transparent px-3 py-2 text-sm outline-none focus:border-brand dark:border-slate-700";

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-40 grid place-items-center bg-black/40 p-4" onClick={onClose}>
      <div
        className="w-full max-w-md space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-lg font-semibold">{title}</h2>
        {children}
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="text-xs font-medium text-slate-500">{label}</span>
      {children}
    </label>
  );
}

function ModalActions({
  onClose, onSubmit, loading, submitLabel,
}: { onClose: () => void; onSubmit: () => void; loading: boolean; submitLabel: string }) {
  return (
    <div className="flex justify-end gap-2 pt-1">
      <button onClick={onClose} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800">
        Cancel
      </button>
      <button onClick={onSubmit} disabled={loading} className="rounded-lg bg-brand px-3 py-2 text-sm font-medium text-brand-fg hover:opacity-90 disabled:opacity-50">
        {loading ? "Saving…" : submitLabel}
      </button>
    </div>
  );
}

function Chip({ active, onClick, label }: { active: boolean; onClick: () => void; label: string }) {
  return (
    <button
      onClick={onClick}
      className={`rounded-full px-3 py-1.5 text-sm capitalize ${
        active
          ? "bg-brand text-brand-fg"
          : "border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
      }`}
    >
      {label}
    </button>
  );
}
