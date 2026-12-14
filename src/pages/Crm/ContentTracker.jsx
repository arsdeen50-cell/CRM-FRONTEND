import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { ListChecks, ChevronLeft, ChevronRight, Minus, Plus, Search, X } from "lucide-react";
import PageHeader, { Pill } from "@/components/crm/PageHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useAccess } from "@/components/crm/AccessRoute";
import axiosInstance from "@/utils/axiosConfig";
import { errMsg } from "@/lib/publicApi";

const pad = (n) => String(n).padStart(2, "0");
const monthKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
const shiftMonth = (key, n) => {
  const [y, m] = key.split("-").map(Number);
  return monthKey(new Date(y, m - 1 + n, 1));
};
const monthLabel = (key) => {
  const [y, m] = key.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("en-IN", { month: "long", year: "numeric" });
};
// How far through the month we are: 1 for past months, 0 for future ones
const monthProgress = (key) => {
  const now = new Date();
  const cur = monthKey(now);
  if (key < cur) return 1;
  if (key > cur) return 0;
  const days = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  return now.getDate() / days;
};
const sum = (rows, k) => rows.reduce((s, r) => s + (Number(r[k]) || 0), 0);

/* One card per client: for each content type, tap − / + to change how many are done.
   Admins can change the promised number for the month right in the box. */
const ContentTracker = () => {
  const { isAdmin } = useAccess();
  const [month, setMonth] = useState(monthKey());
  const [clients, setClients] = useState(null);
  const [types, setTypes] = useState([]);
  const [q, setQ] = useState("");
  const [behindOnly, setBehindOnly] = useState(false);
  const [adding, setAdding] = useState(null); // { clientId, type }

  const load = useCallback(() => {
    setClients(null);
    axiosInstance.get("/v1/active-clients/tracker/month", { params: { month } }).then((r) => { setClients(r.data.clients || []); setTypes(r.data.types || []); }).catch((e) => { setClients([]); toast.error(errMsg(e, "Could not load")); });
  }, [month]);
  useEffect(() => {
    load();
  }, [load]);

  const progress = monthProgress(month);
  const isBehind = (rows) => rows.some((r) => r.promised > 0 && r.done < Math.floor(r.promised * progress));
  const patchClient = (id, rows) => setClients((list) => list.map((c) => (String(c._id) === String(id) ? { ...c, rows, saved: true } : c)));

  const bump = async (c, type, delta) => {
    const before = c.rows;
    patchClient(c._id, c.rows.map((r) => (r.type === type ? { ...r, done: Math.max(0, r.done + delta) } : r)));
    try {
      const r = await axiosInstance.post(`/v1/active-clients/tracker/${c._id}/${month}/bump`, { type, delta });
      patchClient(c._id, r.data.rows);
    } catch (e) {
      patchClient(c._id, before);
      toast.error(errMsg(e, "Not saved"));
    }
  };
  const putRows = async (c, rows, msg) => {
    const before = c.rows;
    patchClient(c._id, rows);
    try {
      const r = await axiosInstance.put(`/v1/active-clients/tracker/${c._id}/${month}`, { rows });
      patchClient(c._id, r.data.rows);
      if (msg) toast.success(msg);
    } catch (e) {
      patchClient(c._id, before);
      toast.error(errMsg(e, "Not saved"));
    }
  };
  const setNumber = (c, type, field, value) => {
    const n = Math.min(Math.max(Math.round(Number(value) || 0), 0), 999);
    const row = c.rows.find((r) => r.type === type);
    if (!row || row[field] === n) return;
    putRows(c, c.rows.map((r) => (r.type === type ? { ...r, [field]: n } : r)));
  };
  const addType = (c) => {
    const type = (adding?.type || "").trim();
    if (!type) return setAdding(null);
    if (c.rows.some((r) => r.type.toLowerCase() === type.toLowerCase())) return toast.error("Already tracked");
    putRows(c, [...c.rows, { type, promised: 0, done: 0 }]);
    setAdding(null);
  };
  const removeType = (c, type) => putRows(c, c.rows.filter((r) => r.type !== type), `${type} removed for ${monthLabel(month)}`);

  const shown = useMemo(() => {
    const term = q.trim().toLowerCase();
    return (clients || []).filter((c) => (!term || c.name.toLowerCase().includes(term) || (c.accountManager || "").toLowerCase().includes(term)) && (!behindOnly || isBehind(c.rows)));
  }, [clients, q, behindOnly, progress]); // eslint-disable-line react-hooks/exhaustive-deps

  // Totals per type across all clients
  const totals = useMemo(() => {
    const m = new Map();
    for (const c of clients || []) for (const r of c.rows) {
      const k = r.type.toLowerCase();
      const t = m.get(k) || { type: r.type, promised: 0, done: 0 };
      t.promised += r.promised;
      t.done += r.done;
      m.set(k, t);
    }
    return [...m.values()].filter((t) => t.promised || t.done).sort((a, b) => b.promised - a.promised);
  }, [clients]);
  const allRows = (clients || []).flatMap((c) => c.rows);
  const behindCount = (clients || []).filter((c) => isBehind(c.rows)).length;

  return (
    <div className="space-y-4 p-4 md:p-6">
      <PageHeader icon={ListChecks} title="Content tracker" subtitle="Tap + when a piece goes live. Numbers save as you tap." />

      <div className="flex flex-wrap items-center gap-2">
        <Button size="icon" variant="outline" onClick={() => setMonth(shiftMonth(month, -1))} title="Previous month"><ChevronLeft className="h-4 w-4" /></Button>
        <span className="min-w-[150px] text-center text-lg font-semibold">{monthLabel(month)}</span>
        <Button size="icon" variant="outline" onClick={() => setMonth(shiftMonth(month, 1))} title="Next month"><ChevronRight className="h-4 w-4" /></Button>
        {month !== monthKey() && <Button size="sm" variant="ghost" onClick={() => setMonth(monthKey())}>This month</Button>}
        <div className="ml-auto flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <Button size="sm" variant={behindOnly ? "default" : "outline"} onClick={() => setBehindOnly(!behindOnly)}>Behind {behindCount > 0 && <span className="ml-1 rounded-full bg-red-600 px-1.5 text-[10px] text-white">{behindCount}</span>}</Button>
          <div className="relative flex-1 sm:w-56 sm:flex-none">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input className="pl-8" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search client" />
          </div>
        </div>
      </div>

      {/* Month totals */}
      {totals.length > 0 && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          <Card><CardContent className="p-3"><p className="text-xs text-muted-foreground">All content</p><p className="text-xl font-semibold">{sum(allRows, "done")}<span className="text-sm font-normal text-muted-foreground"> / {sum(allRows, "promised")}</span></p><p className="text-xs text-muted-foreground">{Math.max(sum(allRows, "promised") - sum(allRows, "done"), 0)} left</p></CardContent></Card>
          {totals.map((t) => (
            <Card key={t.type}><CardContent className="p-3"><p className="text-xs text-muted-foreground">{t.type}</p><p className="text-xl font-semibold">{t.done}<span className="text-sm font-normal text-muted-foreground"> / {t.promised}</span></p><p className="text-xs text-muted-foreground">{Math.max(t.promised - t.done, 0)} left</p></CardContent></Card>
          ))}
        </div>
      )}

      {clients === null && <p className="text-sm text-muted-foreground">Loading…</p>}
      {clients?.length === 0 && (
        <Card><CardContent className="p-8 text-center text-sm text-muted-foreground">No active clients yet. <Link to="/crm/active-clients" className="text-brand underline">Add your clients</Link> with what you promise each month, and they&apos;ll show up here.</CardContent></Card>
      )}
      {clients?.length > 0 && shown.length === 0 && <p className="text-sm text-muted-foreground">Nothing matches.</p>}

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {shown.map((c) => {
          const promised = sum(c.rows, "promised");
          const done = sum(c.rows, "done");
          const behind = isBehind(c.rows);
          const complete = promised > 0 && done >= promised;
          return (
            <Card key={c._id} className={behind ? "border-red-300 dark:border-red-900" : ""}>
              <CardContent className="space-y-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{c.name}</p>
                    <p className="text-xs text-muted-foreground">{c.accountManager || " "}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-semibold">{done}/{promised}</p>
                    {complete ? <Pill className="bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-200">All done</Pill> : behind ? <Pill className="bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-200">Behind</Pill> : c.status !== "Active" ? <Pill className="bg-gray-100 text-gray-600">{c.status}</Pill> : null}
                  </div>
                </div>
                {c.rows.length === 0 && <p className="text-xs text-muted-foreground">Nothing promised for this month.</p>}
                {c.rows.map((r) => {
                  const left = Math.max(r.promised - r.done, 0);
                  const pct = r.promised ? Math.min(100, (r.done / r.promised) * 100) : 0;
                  return (
                    <div key={r.type} className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="min-w-0 flex-1 truncate text-sm font-medium" title={r.type}>{r.type}</span>
                        <Button size="icon" variant="outline" className="h-9 w-9 shrink-0" disabled={r.done <= 0} onClick={() => bump(c, r.type, -1)} title="One less"><Minus className="h-4 w-4" /></Button>
                        <span className="w-8 shrink-0 text-center text-lg font-semibold tabular-nums">{r.done}</span>
                        <Button size="icon" className="h-9 w-9 shrink-0" onClick={() => bump(c, r.type, 1)} title="One more done"><Plus className="h-4 w-4" /></Button>
                        <span className="shrink-0 text-sm text-muted-foreground">of</span>
                        {isAdmin ? (
                          <Input key={`${c._id}-${r.type}-${r.promised}`} type="number" min="0" max="999" defaultValue={r.promised} onBlur={(e) => setNumber(c, r.type, "promised", e.target.value)} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} className="h-9 w-14 shrink-0 px-1 text-center" title="Promised this month" />
                        ) : (
                          <span className="w-8 shrink-0 text-sm font-medium">{r.promised}</span>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="h-1 flex-1 overflow-hidden rounded-full bg-muted"><div className={`h-full rounded-full ${pct >= 100 ? "bg-green-600" : "bg-brand"}`} style={{ width: `${pct}%` }} /></div>
                        <span className={`whitespace-nowrap text-xs ${left ? "text-muted-foreground" : "text-green-700"}`}>{left ? `${left} left` : r.promised ? "Done" : ""}</span>
                        {isAdmin && <button type="button" className="text-muted-foreground/60 hover:text-red-600" title={`Stop tracking ${r.type} this month`} onClick={() => removeType(c, r.type)}><X className="h-3.5 w-3.5" /></button>}
                      </div>
                    </div>
                  );
                })}
                {isAdmin && (adding?.clientId === c._id ? (
                  <div className="flex gap-2">
                    <Input autoFocus list="tracker-types" value={adding.type} onChange={(e) => setAdding({ ...adding, type: e.target.value })} onKeyDown={(e) => { if (e.key === "Enter") addType(c); if (e.key === "Escape") setAdding(null); }} placeholder="e.g. Stories" className="h-8" />
                    <Button size="sm" onClick={() => addType(c)}>Add</Button>
                  </div>
                ) : (
                  <button type="button" className="text-xs text-muted-foreground hover:text-foreground" onClick={() => setAdding({ clientId: c._id, type: "" })}>+ Track another type this month</button>
                ))}
                {c.updatedBy && <p className="text-[11px] text-muted-foreground/70">Last updated by {c.updatedBy}{c.updatedAt ? ` · ${new Date(c.updatedAt).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}` : ""}</p>}
              </CardContent>
            </Card>
          );
        })}
      </div>
      <datalist id="tracker-types">{types.map((t) => <option key={t} value={t} />)}</datalist>
    </div>
  );
};

export default ContentTracker;
