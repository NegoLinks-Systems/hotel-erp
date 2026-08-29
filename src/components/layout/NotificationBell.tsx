import { useEffect, useRef, useState } from "react";
import { useNotifications, useMarkNotifications } from "@/hooks/useNotifications";
import { useAuth } from "@/contexts/AuthContext";
import { Bell } from "lucide-react";

function timeAgo(iso: string): string {
  const s = Math.floor((Date.now() - Date.parse(iso)) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

export function NotificationBell() {
  const { user } = useAuth();
  const { data: notifications } = useNotifications(user?.id);
  const mark = useMarkNotifications(user?.id);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const unread = (notifications ?? []).filter((n) => !n.is_read).length;

  useEffect(() => {
    function onDoc(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((o) => !o)}
        aria-label="Notifications"
        className="relative rounded-xl p-2 transition hover:bg-white/5"
        style={{ color: "var(--text-secondary)" }}
      >
        <Bell size={18} />
        {unread > 0 && (
          <span className="absolute right-1 top-1 grid h-4 min-w-4 place-items-center rounded-full px-1 text-[10px] font-bold text-white"
            style={{ background: "var(--accent-primary)", color: "var(--bg-primary)" }}>
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 z-50 mt-2 w-80 overflow-hidden rounded-2xl shadow-xl"
          style={{ background: "var(--bg-card)", border: "1px solid var(--bg-border)" }}>
          <div className="flex items-center justify-between px-4 py-2.5"
            style={{ borderBottom: "1px solid var(--bg-border)" }}>
            <span className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>Notifications</span>
            {unread > 0 && (
              <button onClick={() => mark.mutate("all")} className="text-xs hover:underline"
                style={{ color: "var(--accent-primary)" }}>Mark all read</button>
            )}
          </div>
          <div className="max-h-96 overflow-y-auto">
            {(notifications ?? []).length === 0 ? (
              <div className="px-4 py-10 text-center text-sm" style={{ color: "var(--text-muted)" }}>You're all caught up.</div>
            ) : (
              (notifications ?? []).map((n) => (
                <button
                  key={n.id}
                  onClick={() => { if (!n.is_read) mark.mutate([n.id]); }}
                  className="block w-full px-4 py-3 text-left transition hover:bg-white/5"
                  style={{ borderBottom: "1px solid rgba(255,255,255,0.04)", background: n.is_read ? "transparent" : "var(--accent-glow)" }}
                >
                  <div className="flex items-start gap-2">
                    {!n.is_read && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full" style={{ background: "var(--accent-primary)" }} />}
                    <div className={n.is_read ? "pl-4" : ""}>
                      <div className="text-sm font-medium leading-tight" style={{ color: "var(--text-primary)" }}>{n.title}</div>
                      {n.body && <div className="mt-0.5 text-xs" style={{ color: "var(--text-secondary)" }}>{n.body}</div>}
                      <div className="mt-1 text-[11px]" style={{ color: "var(--text-muted)" }}>{timeAgo(n.created_at)}</div>
                    </div>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
