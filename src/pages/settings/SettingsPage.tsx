import { type ReactNode, useEffect, useRef, useState } from "react";
import {
  useProperty, useUpdateProperty, useUploadBrandingAsset,
  useDocumentTemplates, useUpsertDocumentTemplate, useToggleTemplate,
  PROPERTY_TYPES, type Property, type DocTemplate, type BrandingKind,
} from "@/hooks/useSettings";
import { useAuth } from "@/contexts/AuthContext";
import { Building2, Palette, FileText, Upload, Plus, Image as ImageIcon, Database } from "lucide-react";
import { DemoDataTab } from "@/pages/settings/DemoDataTab";

type Tab = "property" | "branding" | "templates" | "demo";
const input = "w-full rounded-lg border border-slate-300 bg-transparent px-3 py-2 text-sm outline-none focus:border-brand dark:border-slate-700";
const label2 = (s: string) => s.replace(/_/g, " ");

export function SettingsPage({ propertyId }: { propertyId: string | null }) {
  const { can, roles } = useAuth();
  const [tab, setTab] = useState<Tab>("property");
  const writable = can("settings:write");
  const isSuperAdmin = roles.includes("super_admin");

  if (!propertyId) {
    return <div className="text-slate-500">No property linked to your account.</div>;
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <h1 className="text-xl font-semibold tracking-tight">Settings</h1>
      <div className="flex flex-wrap gap-2">
        <TabBtn active={tab === "property"} onClick={() => setTab("property")} icon={<Building2 size={16} />} label="Property" />
        <TabBtn active={tab === "branding"} onClick={() => setTab("branding")} icon={<Palette size={16} />} label="Branding" />
        <TabBtn active={tab === "templates"} onClick={() => setTab("templates")} icon={<FileText size={16} />} label="Templates" />
        {isSuperAdmin && <TabBtn active={tab === "demo"} onClick={() => setTab("demo")} icon={<Database size={16} />} label="Demo Data" />}
      </div>
      {tab === "property" && <PropertyTab propertyId={propertyId} writable={writable} />}
      {tab === "branding" && <BrandingTab propertyId={propertyId} writable={writable} />}
      {tab === "templates" && <TemplatesTab writable={writable} />}
      {tab === "demo" && isSuperAdmin && <DemoDataTab propertyId={propertyId} />}
    </div>
  );
}

// ---- Property ---------------------------------------------------------------
function PropertyTab({ propertyId, writable }: { propertyId: string; writable: boolean }) {
  const { data: property, isLoading } = useProperty(propertyId);
  const update = useUpdateProperty(propertyId);
  const [f, setF] = useState<Partial<Property>>({});
  const [saved, setSaved] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const set = (k: keyof Property, v: string) => { setF((p) => ({ ...p, [k]: v })); setSaved(false); };

  useEffect(() => { if (property) setF(property); }, [property]);
  const t = (k: keyof Property) => (f[k] as string) ?? "";

  async function save() {
    setErr(null); setSaved(false);
    if (!t("name").trim()) return setErr("Property name is required.");
    try {
      await update.mutateAsync({
        name: t("name"), type: t("type") || "hotel",
        email: t("email") || null, phone: t("phone") || null, whatsapp: t("whatsapp") || null, website: t("website") || null,
        address_line1: t("address_line1") || null, address_line2: t("address_line2") || null,
        city: t("city") || null, state: t("state") || null, country: t("country") || null,
        currency: t("currency") || null, timezone: t("timezone") || null,
        check_in_time: t("check_in_time") || null, check_out_time: t("check_out_time") || null,
      });
      setSaved(true);
    } catch (e) { setErr(e instanceof Error ? e.message : "Could not save."); }
  }

  if (isLoading) return <div className="py-10 text-center text-slate-400">Loading…</div>;

  const bookingLink = `${window.location.origin}/book?p=${propertyId}`;

  return (
    <>
    {/* Public booking link — the admin's shareable URL for the online booking engine */}
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-brand/30 bg-brand/5 p-4">
      <div className="min-w-0">
        <div className="text-sm font-medium">Your public booking link</div>
        <div className="truncate font-mono text-xs text-slate-500">{bookingLink}</div>
      </div>
      <button
        type="button"
        onClick={() => navigator.clipboard?.writeText(bookingLink)}
        className="rounded-lg bg-brand px-3 py-1.5 text-sm font-medium text-brand-fg hover:opacity-90"
      >
        Copy link
      </button>
    </div>
    <Card>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Property name"><input className={input} value={t("name")} onChange={(e) => set("name", e.target.value)} disabled={!writable} /></Field>
        <Field label="Type">
          <select className={`${input} capitalize`} value={t("type")} onChange={(e) => set("type", e.target.value)} disabled={!writable}>
            {PROPERTY_TYPES.map((p) => <option key={p} value={p}>{label2(p)}</option>)}
          </select>
        </Field>
        <Field label="Email"><input className={input} value={t("email")} onChange={(e) => set("email", e.target.value)} disabled={!writable} /></Field>
        <Field label="Phone"><input className={input} value={t("phone")} onChange={(e) => set("phone", e.target.value)} disabled={!writable} /></Field>
        <Field label="WhatsApp"><input className={input} value={t("whatsapp")} onChange={(e) => set("whatsapp", e.target.value)} disabled={!writable} /></Field>
        <Field label="Website"><input className={input} value={t("website")} onChange={(e) => set("website", e.target.value)} disabled={!writable} /></Field>
      </div>

      <Field label="Address line 1"><input className={input} value={t("address_line1")} onChange={(e) => set("address_line1", e.target.value)} disabled={!writable} /></Field>
      <Field label="Address line 2"><input className={input} value={t("address_line2")} onChange={(e) => set("address_line2", e.target.value)} disabled={!writable} /></Field>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Field label="City"><input className={input} value={t("city")} onChange={(e) => set("city", e.target.value)} disabled={!writable} /></Field>
        <Field label="State"><input className={input} value={t("state")} onChange={(e) => set("state", e.target.value)} disabled={!writable} /></Field>
        <Field label="Country"><input className={input} value={t("country")} onChange={(e) => set("country", e.target.value)} disabled={!writable} /></Field>
      </div>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Field label="Currency"><input className={input} value={t("currency")} onChange={(e) => set("currency", e.target.value)} placeholder="NGN" maxLength={3} disabled={!writable} /></Field>
        <Field label="Timezone"><input className={input} value={t("timezone")} onChange={(e) => set("timezone", e.target.value)} placeholder="Africa/Lagos" disabled={!writable} /></Field>
        <Field label="Check-in"><input type="time" className={input} value={t("check_in_time").slice(0, 5)} onChange={(e) => set("check_in_time", e.target.value)} disabled={!writable} /></Field>
        <Field label="Check-out"><input type="time" className={input} value={t("check_out_time").slice(0, 5)} onChange={(e) => set("check_out_time", e.target.value)} disabled={!writable} /></Field>
      </div>

      {err && <p className="text-sm text-rose-600">{err}</p>}
      {saved && <p className="text-sm text-emerald-600">Saved.</p>}
      {writable && <SaveBar onSave={save} loading={update.isPending} />}
    </Card>
    </>
  );
}

// ---- Branding ---------------------------------------------------------------
function BrandingTab({ propertyId, writable }: { propertyId: string; writable: boolean }) {
  const { data: property, isLoading } = useProperty(propertyId);
  const update = useUpdateProperty(propertyId);
  const [urls, setUrls] = useState<Record<BrandingKind, string>>({ logo: "", banner: "", letterhead: "", stamp: "" });
  const [social, setSocial] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (property) {
      setUrls({
        logo: property.logo_url ?? "", banner: property.banner_url ?? "",
        letterhead: property.letterhead_url ?? "", stamp: property.stamp_url ?? "",
      });
      setSocial(property.social_links ?? {});
    }
  }, [property]);

  async function save() {
    setErr(null); setSaved(false);
    try {
      await update.mutateAsync({
        logo_url: urls.logo || null, banner_url: urls.banner || null,
        letterhead_url: urls.letterhead || null, stamp_url: urls.stamp || null,
        social_links: social,
      } as Partial<Property>);
      setSaved(true);
    } catch (e) { setErr(e instanceof Error ? e.message : "Could not save."); }
  }

  if (isLoading) return <div className="py-10 text-center text-slate-400">Loading…</div>;

  const setUrl = (k: BrandingKind, v: string) => { setUrls((p) => ({ ...p, [k]: v })); setSaved(false); };

  return (
    <Card>
      <p className="text-sm text-slate-500">
        These assets brand the sidebar, the login screen, and every generated invoice, receipt, and document — with the hotel's identity only.
      </p>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <AssetField propertyId={propertyId} kind="logo" label="Logo" value={urls.logo} onChange={(v) => setUrl("logo", v)} writable={writable} />
        <AssetField propertyId={propertyId} kind="banner" label="Banner" value={urls.banner} onChange={(v) => setUrl("banner", v)} writable={writable} />
        <AssetField propertyId={propertyId} kind="letterhead" label="Letterhead" value={urls.letterhead} onChange={(v) => setUrl("letterhead", v)} writable={writable} />
        <AssetField propertyId={propertyId} kind="stamp" label="Stamp / seal" value={urls.stamp} onChange={(v) => setUrl("stamp", v)} writable={writable} />
      </div>

      <div className="space-y-2">
        <span className="text-xs font-medium text-slate-500">Social links</span>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {["facebook", "instagram", "twitter", "tiktok"].map((net) => (
            <Field key={net} label={net}>
              <input className={input} value={social[net] ?? ""} onChange={(e) => { setSocial((p) => ({ ...p, [net]: e.target.value })); setSaved(false); }} placeholder={`https://${net}.com/...`} disabled={!writable} />
            </Field>
          ))}
        </div>
      </div>

      {err && <p className="text-sm text-rose-600">{err}</p>}
      {saved && <p className="text-sm text-emerald-600">Branding saved.</p>}
      {writable && <SaveBar onSave={save} loading={update.isPending} />}
    </Card>
  );
}

function AssetField({
  propertyId, kind, label, value, onChange, writable,
}: { propertyId: string; kind: BrandingKind; label: string; value: string; onChange: (v: string) => void; writable: boolean }) {
  const { organizationId } = useAuth();
  const upload = useUploadBrandingAsset(propertyId);
  const fileRef = useRef<HTMLInputElement>(null);
  const [err, setErr] = useState<string | null>(null);

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setErr(null);
    try {
      const url = await upload.mutateAsync({ kind, file, organizationId: organizationId ?? "" });
      onChange(url);
    } catch {
      setErr("Upload failed — paste a URL instead, or set up the hotel-media bucket.");
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  return (
    <div className="space-y-1.5">
      <span className="text-xs font-medium text-slate-500">{label}</span>
      <div className="flex items-center gap-3">
        <div className="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-lg border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900">
          {value
            ? <img src={value} alt={label} className="h-full w-full object-contain" onError={(ev) => ((ev.target as HTMLImageElement).style.display = "none")} />
            : <ImageIcon size={18} className="text-slate-300" />}
        </div>
        <div className="flex-1 space-y-1.5">
          <input className={input} value={value} onChange={(e) => onChange(e.target.value)} placeholder="Image URL" disabled={!writable} />
          {writable && (
            <button type="button" onClick={() => fileRef.current?.click()} disabled={upload.isPending} className="inline-flex items-center gap-1.5 text-xs text-brand hover:underline disabled:opacity-50">
              <Upload size={12} /> {upload.isPending ? "Uploading…" : "Upload file"}
            </button>
          )}
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={onFile} />
        </div>
      </div>
      {err && <p className="text-[11px] text-amber-600">{err}</p>}
    </div>
  );
}

// ---- Templates --------------------------------------------------------------
function TemplatesTab({ writable }: { writable: boolean }) {
  const { organizationId } = useAuth();
  const { data: templates, isLoading } = useDocumentTemplates(organizationId ?? "");
  const toggle = useToggleTemplate(organizationId ?? "");
  const [editing, setEditing] = useState<DocTemplate | null>(null);
  const [creating, setCreating] = useState(false);

  return (
    <div className="space-y-3">
      {writable && (
        <div className="flex justify-end">
          <button onClick={() => setCreating(true)} className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3 py-1.5 text-sm font-medium text-brand-fg hover:opacity-90">
            <Plus size={15} /> New template
          </button>
        </div>
      )}
      <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-slate-500 dark:bg-slate-900">
            <tr>
              <th className="px-4 py-3 font-medium">Template</th>
              <th className="px-4 py-3 font-medium">Category</th>
              <th className="px-4 py-3 font-medium">Active</th>
              {writable && <th className="px-4 py-3" />}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {isLoading && <tr><td colSpan={4} className="px-4 py-8 text-center text-slate-400">Loading…</td></tr>}
            {!isLoading && (templates ?? []).length === 0 && (
              <tr><td colSpan={4} className="px-4 py-8 text-center text-slate-400">No templates yet. Create one with {"{{placeholders}}"} like {"{{guest_name}}"}.</td></tr>
            )}
            {(templates ?? []).map((t) => (
              <tr key={t.id} className="hover:bg-slate-50 dark:hover:bg-slate-900">
                <td className="px-4 py-3 font-medium">{t.name}</td>
                <td className="px-4 py-3 capitalize text-slate-500">{t.category ?? "—"}</td>
                <td className="px-4 py-3">
                  <button
                    type="button"
                    disabled={!writable}
                    onClick={() => toggle.mutate({ id: t.id, is_active: !t.is_active })}
                    className={`relative h-5 w-9 rounded-full transition ${t.is_active ? "bg-brand" : "bg-slate-300 dark:bg-slate-700"} disabled:opacity-60`}
                  >
                    <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition ${t.is_active ? "left-[18px]" : "left-0.5"}`} />
                  </button>
                </td>
                {writable && (
                  <td className="px-4 py-3 text-right">
                    <button onClick={() => setEditing(t)} className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800">Edit</button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {(creating || editing) && (
        <TemplateModal template={editing} onClose={() => { setCreating(false); setEditing(null); }} />
      )}
    </div>
  );
}

function TemplateModal({ template, onClose }: { template: DocTemplate | null; onClose: () => void }) {
  const { organizationId } = useAuth();
  const save = useUpsertDocumentTemplate(organizationId ?? "");
  const [name, setName] = useState(template?.name ?? "");
  const [category, setCategory] = useState(template?.category ?? "");
  const [body, setBody] = useState(template?.body ?? "");
  const [err, setErr] = useState<string | null>(null);

  async function submit() {
    setErr(null);
    if (!name.trim()) return setErr("Name is required.");
    if (!body.trim()) return setErr("Body is required.");
    try {
      await save.mutateAsync({ id: template?.id, name: name.trim(), category: category.trim() || undefined, body });
      onClose();
    } catch (e) { setErr(e instanceof Error ? e.message : "Could not save template."); }
  }

  return (
    <div className="fixed inset-0 z-40 grid place-items-center overflow-y-auto bg-black/40 p-4" onClick={onClose}>
      <div className="my-8 w-full max-w-xl space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-lg font-semibold">{template ? "Edit template" : "New template"}</h2>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Name"><input className={input} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Booking confirmation" /></Field>
          <Field label="Category"><input className={input} value={category} onChange={(e) => setCategory(e.target.value)} placeholder="letter / invoice / email" /></Field>
        </div>
        <Field label="Body">
          <textarea className={`${input} font-mono`} rows={10} value={body} onChange={(e) => setBody(e.target.value)} placeholder={"Dear {{guest_name}},\n\nThank you for booking {{room_type}} at {{hotel_name}}..."} />
        </Field>
        <p className="text-[11px] text-slate-400">Use {"{{placeholders}}"} (e.g. {"{{guest_name}}"}, {"{{hotel_name}}"}, {"{{total}}"}) — the document generator substitutes them at render time.</p>
        {err && <p className="text-sm text-rose-600">{err}</p>}
        <div className="flex justify-end gap-2 pt-1">
          <button onClick={onClose} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800">Cancel</button>
          <button onClick={submit} disabled={save.isPending} className="rounded-lg bg-brand px-3 py-2 text-sm font-medium text-brand-fg hover:opacity-90 disabled:opacity-50">{save.isPending ? "Saving…" : "Save template"}</button>
        </div>
      </div>
    </div>
  );
}

// ---- Shared primitives ------------------------------------------------------
function TabBtn({ active, onClick, icon, label }: { active: boolean; onClick: () => void; icon: ReactNode; label: string }) {
  return (
    <button onClick={onClick} className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-sm ${active ? "bg-brand text-brand-fg" : "border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"}`}>
      {icon}{label}
    </button>
  );
}

function Card({ children }: { children: ReactNode }) {
  return <div className="space-y-4 rounded-2xl border border-slate-200 p-5 dark:border-slate-800">{children}</div>;
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="block space-y-1"><span className="text-xs font-medium capitalize text-slate-500">{label}</span>{children}</label>;
}

function SaveBar({ onSave, loading }: { onSave: () => void; loading: boolean }) {
  return (
    <div className="flex justify-end pt-1">
      <button onClick={onSave} disabled={loading} className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-brand-fg hover:opacity-90 disabled:opacity-50">
        {loading ? "Saving…" : "Save changes"}
      </button>
    </div>
  );
}
