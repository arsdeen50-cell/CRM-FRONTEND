import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { BadgeCheck, Plus, Pencil, Trash2, Search, ListChecks, X } from "lucide-react";
import PageHeader, { Pill } from "@/components/crm/PageHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { confirmDialog } from "@/components/ui/app-dialogs";
import { useAccess } from "@/components/crm/AccessRoute";
import axiosInstance from "@/utils/axiosConfig";
import { day, errMsg } from "@/lib/publicApi";

const STATUS_CLS = { Active: "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-200", Paused: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200", Ended: "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300" };
const TABS = ["Active", "Paused", "Ended", "All"];
const toInputDate = (d) => (d ? new Date(d).toISOString().slice(0, 10) : "");

/* Who we are working for right now, what we do for them, and what we promised each month. */
const ActiveClients = () => {
  const { isAdmin } = useAccess();
  const [data, setData] = useState({ clients: [] });
  const [opts, setOpts] = useState({ services: [], types: [] });
  const [crmClients, setCrmClients] = useState([]);
  const [tab, setTab] = useState("Active");
  const [q, setQ] = useState("");
  const [form, setForm] = useState(null);
  const [customService, setCustomService] = useState("");

  const load = useCallback(() => axiosInstance.get("/v1/active-clients").then((r) => setData(r.data)).catch((e) => toast.error(errMsg(e, "Could not load"))), []);
  useEffect(() => {
    load();
    axiosInstance.get("/v1/active-clients/options").then((r) => setOpts(r.data)).catch(() => {});
    axiosInstance.get("/v1/time/options").then((r) => setCrmClients(r.data.clients || [])).catch(() => {});
  }, [load]);

  const shown = useMemo(() => {
    const term = q.trim().toLowerCase();
    return (data.clients || []).filter((c) => (tab === "All" || c.status === tab) && (!term || [c.name, c.work, c.accountManager, ...(c.services || [])].join(" ").toLowerCase().includes(term)));
  }, [data, tab, q]);
  const counts = TABS.reduce((o, t) => ({ ...o, [t]: (data.clients || []).filter((c) => t === "All" || c.status === t).length }), {});

  const blank = () => ({ name: "", clientId: "", status: "Active", services: [], work: "", accountManager: "", contactPerson: "", phone: "", startDate: toInputDate(new Date()), monthly: (opts.types?.length ? opts.types.slice(0, 3) : ["Reels", "Posts", "Creatives"]).map((t) => ({ type: t, promised: 0 })) });
  const open = (c) => {
    if (!c) return setForm(blank());
    const monthly = [...(c.monthly || [])];
    for (const t of (opts.types || []).slice(0, 3)) if (!monthly.some((m) => m.type.toLowerCase() === t.toLowerCase())) monthly.push({ type: t, promised: 0 });
    setForm({ ...c, clientId: c.clientId || "", startDate: toInputDate(c.startDate), monthly });
  };
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const pickName = (name) => {
    const hit = crmClients.find((c) => (c.brandName || "").toLowerCase() === name.trim().toLowerCase());
    setForm((f) => ({ ...f, name, clientId: hit?._id || "" }));
  };
  const toggleService = (s) => set("services", form.services.includes(s) ? form.services.filter((x) => x !== s) : [...form.services, s]);
  const setRow = (i, patch) => set("monthly", form.monthly.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  const save = async () => {
    if (!form.name.trim()) return toast.error("Enter the client's name");
    const body = { ...form, monthly: form.monthly.filter((r) => r.type.trim() && Number(r.promised) > 0).map((r) => ({ type: r.type, promised: Number(r.promised) })) };
    try {
      if (form._id) await axiosInstance.put(`/v1/active-clients/${form._id}`, body);
      else await axiosInstance.post("/v1/active-clients", body);
      toast.success("Saved");
      setForm(null);
      load();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };
  const remove = async (c) => {
    if (!(await confirmDialog(`Remove ${c.name} from active clients? Their content tracker numbers are deleted too. To keep the history, set them to Ended instead.`))) return;
    try {
      await axiosInstance.delete(`/v1/active-clients/${c._id}`);
      toast.success("Removed");
      load();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  return (
    <div className="space-y-4 p-4 md:p-6">
      <PageHeader icon={BadgeCheck} title="Active clients" subtitle="Who we're working for right now and what we do for them.">
        <Button variant="outline" asChild><Link to="/crm/content-tracker"><ListChecks className="mr-1 h-4 w-4" /> Content tracker</Link></Button>
        {isAdmin && <Button onClick={() => open(null)}><Plus className="mr-1 h-4 w-4" /> Add client</Button>}
      </PageHeader>

      <div className="flex flex-wrap items-center gap-2">
        {TABS.map((t) => <Button key={t} size="sm" variant={tab === t ? "default" : "outline"} onClick={() => setTab(t)}>{t} <span className="ml-1 opacity-70">{counts[t]}</span></Button>)}
        <div className="relative ml-auto w-full sm:w-64">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input className="pl-8" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search client, service, person" />
        </div>
      </div>

      {shown.length === 0 && <Card><CardContent className="p-8 text-center text-sm text-muted-foreground">{(data.clients || []).length ? "Nothing matches." : isAdmin ? "No active clients yet. Add the clients you're working for." : "No active clients yet."}</CardContent></Card>}
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {shown.map((c) => {
          const pct = c.thisMonth?.promised ? Math.min(100, Math.round((c.thisMonth.done / c.thisMonth.promised) * 100)) : 0;
          return (
            <Card key={c._id} className={c.status === "Ended" ? "opacity-60" : ""}>
              <CardContent className="flex h-full flex-col gap-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-base font-semibold">{c.clientId ? <Link className="hover:underline" to={`/crm/clients/${c.clientId}`}>{c.name}</Link> : c.name}</p>
                    <p className="text-xs text-muted-foreground">{[c.accountManager && `Handled by ${c.accountManager}`, c.startDate && `since ${day(c.startDate)}`].filter(Boolean).join(" · ") || "—"}</p>
                  </div>
                  <div className="flex items-center gap-1">
                    <Pill className={STATUS_CLS[c.status]}>{c.status}</Pill>
                    {isAdmin && <Button size="icon" variant="ghost" className="h-8 w-8" title="Edit" onClick={() => open(c)}><Pencil className="h-4 w-4" /></Button>}
                    {isAdmin && <Button size="icon" variant="ghost" className="h-8 w-8 text-red-600" title="Remove" onClick={() => remove(c)}><Trash2 className="h-4 w-4" /></Button>}
                  </div>
                </div>
                {c.services?.length > 0 && <div className="flex flex-wrap gap-1">{c.services.map((s) => <span key={s} className="rounded-full bg-brand/10 px-2 py-0.5 text-xs">{s}</span>)}</div>}
                {c.work && <p className="line-clamp-4 whitespace-pre-wrap text-sm text-muted-foreground">{c.work}</p>}
                {(c.contactPerson || c.phone) && <p className="text-xs text-muted-foreground">Contact: {[c.contactPerson, c.phone].filter(Boolean).join(" · ")}</p>}
                <div className="mt-auto space-y-1 border-t border-border pt-3">
                  {c.monthly?.length ? (
                    <>
                      <p className="text-xs text-muted-foreground">Every month: {c.monthly.map((m) => `${m.promised} ${m.type.toLowerCase()}`).join(" · ")}</p>
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-brand" style={{ width: `${pct}%` }} /></div>
                        <Link to="/crm/content-tracker" className="whitespace-nowrap text-xs font-medium hover:underline">{c.thisMonth.done}/{c.thisMonth.promised} done this month</Link>
                      </div>
                    </>
                  ) : (
                    <p className="text-xs text-muted-foreground">No monthly content promised.</p>
                  )}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Dialog open={!!form} onOpenChange={(o) => !o && setForm(null)}>
        <DialogContent className="max-h-[92vh] max-w-lg overflow-y-auto">
          <DialogHeader><DialogTitle>{form?._id ? `Edit ${form.name}` : "Add an active client"}</DialogTitle><DialogDescription>What you do for them and what you promised each month.</DialogDescription></DialogHeader>
          {form && (
            <div className="grid gap-3">
              <div className="grid gap-1">
                <Label>Client</Label>
                <Input list="crm-client-names" value={form.name} onChange={(e) => pickName(e.target.value)} placeholder="Type or pick from your Clients list" />
                <datalist id="crm-client-names">{crmClients.map((c) => <option key={c._id} value={c.brandName} />)}</datalist>
                {form.clientId && <p className="text-xs text-green-700">Linked to the client in your Clients list.</p>}
              </div>
              <div className="grid gap-1">
                <Label>What we do for them</Label>
                <div className="flex flex-wrap gap-1.5">
                  {[...new Set([...(opts.services || []), ...form.services])].map((s) => (
                    <button key={s} type="button" onClick={() => toggleService(s)} className={`rounded-full border px-2.5 py-1 text-xs ${form.services.includes(s) ? "border-brand bg-brand/15 font-medium" : "border-border text-muted-foreground"}`}>{s}</button>
                  ))}
                </div>
                <div className="flex gap-2">
                  <Input value={customService} onChange={(e) => setCustomService(e.target.value)} placeholder="Other service" onKeyDown={(e) => { if (e.key === "Enter" && customService.trim()) { e.preventDefault(); toggleService(customService.trim()); setCustomService(""); } }} />
                  <Button type="button" variant="outline" disabled={!customService.trim()} onClick={() => { toggleService(customService.trim()); setCustomService(""); }}>Add</Button>
                </div>
              </div>
              <div className="grid gap-1"><Label>Work in progress / notes</Label><Textarea rows={3} value={form.work} onChange={(e) => set("work", e.target.value)} placeholder="e.g. Running Diwali campaign, monthly shoot on the 5th, Meta ads ₹20k/month budget" /></div>
              <div className="grid gap-1">
                <Label>Promised every month</Label>
                {form.monthly.map((r, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <Input className="w-24" type="number" min="0" max="999" value={r.promised} onChange={(e) => setRow(i, { promised: e.target.value })} />
                    <Input list="content-types" value={r.type} onChange={(e) => setRow(i, { type: e.target.value })} placeholder="Reels, Posts…" />
                    <Button size="icon" variant="ghost" title="Remove" onClick={() => set("monthly", form.monthly.filter((_, j) => j !== i))}><X className="h-4 w-4" /></Button>
                  </div>
                ))}
                <datalist id="content-types">{(opts.types || []).map((t) => <option key={t} value={t} />)}</datalist>
                <Button type="button" size="sm" variant="outline" className="justify-self-start" onClick={() => set("monthly", [...form.monthly, { type: "", promised: 0 }])}><Plus className="mr-1 h-4 w-4" /> Add type</Button>
                <p className="text-xs text-muted-foreground">Rows left at 0 aren&apos;t tracked. You can still change a single month in the tracker.</p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="grid gap-1"><Label>Handled by</Label><Input value={form.accountManager} onChange={(e) => set("accountManager", e.target.value)} /></div>
                <div className="grid gap-1"><Label>Working since</Label><Input type="date" value={form.startDate} onChange={(e) => set("startDate", e.target.value)} /></div>
                <div className="grid gap-1"><Label>Contact person</Label><Input value={form.contactPerson} onChange={(e) => set("contactPerson", e.target.value)} /></div>
                <div className="grid gap-1"><Label>Phone</Label><Input value={form.phone} inputMode="tel" onChange={(e) => set("phone", e.target.value)} /></div>
              </div>
              <div className="grid gap-1">
                <Label>Status</Label>
                <div className="flex gap-1.5">{["Active", "Paused", "Ended"].map((s) => <Button key={s} type="button" size="sm" variant={form.status === s ? "default" : "outline"} onClick={() => set("status", s)}>{s}</Button>)}</div>
              </div>
              <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setForm(null)}>Cancel</Button><Button onClick={save}>Save</Button></div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default ActiveClients;
