import React, { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { ShieldAlert, Smartphone, Check, Ban, Trash2 } from "lucide-react";
import PageHeader, { Pill } from "@/components/crm/PageHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { confirmDialog } from "@/components/ui/app-dialogs";
import { api, LevelRoute, NativeSelect } from "./salonShared";

const errMsg = (e, f = "Something went wrong") => e?.response?.data?.message || f;
const when = (d) => (d ? new Date(d).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "");
const FLAG = {
  "new-device": { label: "New device", cls: "bg-amber-100 text-amber-800" },
  "two-devices": { label: "Two devices within minutes", cls: "bg-red-100 text-red-700" },
  "after-hours": { label: "Outside opening hours", cls: "bg-amber-100 text-amber-800" },
};
const RESULT = {
  ok: { label: "Signed in", cls: "bg-green-100 text-green-800" },
  pending: { label: "Waiting for approval", cls: "bg-amber-100 text-amber-800" },
  blocked: { label: "Blocked device", cls: "bg-red-100 text-red-700" },
  "wrong-password": { label: "Wrong password", cls: "bg-gray-100 text-gray-700" },
};
const STATUS = { approved: "bg-green-100 text-green-800", pending: "bg-amber-100 text-amber-800", blocked: "bg-red-100 text-red-700" };

/* Super Admin: approve new phones, see every login, spot shared logins. */
const SecurityPage = () => {
  const [data, setData] = useState(null);
  const [person, setPerson] = useState("all");
  const [flaggedOnly, setFlaggedOnly] = useState(false);
  const load = useCallback(() => api.get("/security").then(setData).catch((e) => toast.error(errMsg(e))), []);
  useEffect(() => {
    load();
  }, [load]);

  const act = async (d, action) => {
    if (action === "block" && !(await confirmDialog(`Block ${d.label} for ${d.userName}? If they’re signed in on it, they’ll be signed out.`))) return;
    if (action === "remove" && !(await confirmDialog(`Forget ${d.label} for ${d.userName}? If they sign in on it again it will need approval (unless it’s their only device).`))) return;
    try {
      await api.post(`/security/devices/${d._id}/${action}`);
      toast.success(action === "approve" ? "Approved. They can sign in now." : action === "block" ? "Blocked" : "Removed");
      load();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  const pending = (data?.devices || []).filter((d) => d.status === "pending");
  const byPerson = useMemo(() => {
    const m = new Map();
    for (const d of data?.devices || []) {
      if (d.status === "pending") continue;
      const k = String(d.user);
      if (!m.has(k)) m.set(k, { name: d.userName, devices: [] });
      m.get(k).devices.push(d);
    }
    return [...m.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [data]);
  const events = (data?.events || []).filter((e) => (person === "all" || String(e.user) === person) && (!flaggedOnly || e.flags?.length || e.result !== "ok"));

  if (!data) return <div className="p-6 text-sm text-muted-foreground">Loading…</div>;
  return (
    <div className="space-y-4 p-4 md:p-6">
      <PageHeader icon={ShieldAlert} title="Security" subtitle="Each login works on the person’s own phone. New devices need your OK, and every sign-in is recorded." back="/" />

      <div className="grid gap-3 sm:grid-cols-2">
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Waiting for approval</p><p className="text-2xl font-semibold">{data.counts.pending}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Flagged sign-ins (last 7 days)</p><p className="text-2xl font-semibold">{data.counts.flaggedWeek}</p></CardContent></Card>
      </div>

      {pending.length > 0 && (
        <Card className="border-amber-300">
          <CardContent className="p-0">
            <p className="border-b border-border p-3 font-medium">New devices waiting for you</p>
            {pending.map((d) => (
              <div key={d._id} className="flex flex-wrap items-center justify-between gap-2 border-b border-border p-3 last:border-0">
                <div><p className="font-medium">{d.userName}</p><p className="text-xs text-muted-foreground">{d.label} · tried {when(d.lastSeen)}</p></div>
                <div className="flex gap-2">
                  <Button size="sm" onClick={() => act(d, "approve")}><Check className="mr-1 h-4 w-4" /> Approve</Button>
                  <Button size="sm" variant="outline" className="text-red-600" onClick={() => act(d, "block")}><Ban className="mr-1 h-4 w-4" /> Block</Button>
                </div>
              </div>
            ))}
            <p className="p-3 text-xs text-muted-foreground">Approve only if you know it’s their own phone, or the salon’s shared device. If someone else is trying their login, block it.</p>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent className="p-0">
          <p className="border-b border-border p-3 font-medium">Devices by person</p>
          {byPerson.length === 0 && <p className="p-4 text-sm text-muted-foreground">Nobody has signed in yet.</p>}
          {byPerson.map((p) => (
            <div key={p.name} className="border-b border-border p-3 last:border-0">
              <p className="mb-1 font-medium">{p.name}</p>
              {p.devices.map((d) => (
                <div key={d._id} className="flex flex-wrap items-center gap-2 py-1 text-sm">
                  <Smartphone className="h-4 w-4 text-muted-foreground" />
                  <span>{d.label}</span>
                  <Pill className={STATUS[d.status]}>{d.status === "approved" ? "Allowed" : "Blocked"}</Pill>
                  {d.current && <Pill className="bg-brand/15">Signed in now</Pill>}
                  <span className="text-xs text-muted-foreground">last used {when(d.lastSeen)}</span>
                  <span className="ml-auto flex gap-1">
                    {d.status === "blocked" ? (
                      <Button size="sm" variant="ghost" onClick={() => act(d, "approve")}>Allow</Button>
                    ) : (
                      <Button size="sm" variant="ghost" className="text-red-600" onClick={() => act(d, "block")}>Block</Button>
                    )}
                    <Button size="icon" variant="ghost" className="h-8 w-8" title="Forget this device" onClick={() => act(d, "remove")}><Trash2 className="h-4 w-4" /></Button>
                  </span>
                </div>
              ))}
            </div>
          ))}
          <p className="p-3 text-xs text-muted-foreground">Someone got a new phone? Forget their old one here: their new phone is then approved the first time they sign in.</p>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          <div className="flex flex-wrap items-center gap-2 border-b border-border p-3">
            <p className="mr-auto font-medium">Sign-in history</p>
            <NativeSelect value={person} onChange={setPerson} className="w-44">
              <option value="all">Everyone</option>
              {data.people.map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}
            </NativeSelect>
            <Button size="sm" variant={flaggedOnly ? "default" : "outline"} onClick={() => setFlaggedOnly(!flaggedOnly)}>Flagged only</Button>
          </div>
          {events.length === 0 && <p className="p-4 text-sm text-muted-foreground">Nothing to show.</p>}
          {events.map((e) => (
            <div key={e._id} className="flex flex-wrap items-center gap-2 border-b border-border p-3 text-sm last:border-0">
              <span className="w-32 shrink-0 text-xs text-muted-foreground">{when(e.at)}</span>
              <span className="min-w-[120px] font-medium">{e.userName}</span>
              <span className="text-muted-foreground">{e.label}</span>
              <Pill className={RESULT[e.result]?.cls}>{RESULT[e.result]?.label}</Pill>
              {(e.flags || []).map((f) => <Pill key={f} className={FLAG[f]?.cls}>{FLAG[f]?.label || f}</Pill>)}
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
};

const Security = () => (
  <LevelRoute allow={["super"]} text="Security is only for the Super Admin.">
    <SecurityPage />
  </LevelRoute>
);
export default Security;
