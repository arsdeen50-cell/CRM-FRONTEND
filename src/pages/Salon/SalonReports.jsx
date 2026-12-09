import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { BarChart3 } from "lucide-react";
import PageHeader from "@/components/crm/PageHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api, Field, rupees, dayKey, shiftDay, LevelRoute } from "./salonShared";

const errMsg = (e, f = "Something went wrong") => e?.response?.data?.message || f;
const monthStart = (key) => `${key.slice(0, 8)}01`;
const prevMonth = () => {
  const d = new Date();
  const first = new Date(d.getFullYear(), d.getMonth() - 1, 1);
  const last = new Date(d.getFullYear(), d.getMonth(), 0);
  return [dayKey(first), dayKey(last)];
};
const Stat = ({ label, value, sub }) => (
  <Card><CardContent className="p-3"><p className="text-xs text-muted-foreground">{label}</p><p className="text-xl font-semibold">{value}</p>{sub && <p className="text-xs text-muted-foreground">{sub}</p>}</CardContent></Card>
);

/* Super Admin only: revenue, staff performance and commission, best services, payment methods, top customers. */
const ReportsPage = () => {
  const navigate = useNavigate();
  const today = dayKey();
  const [from, setFrom] = useState(monthStart(today));
  const [to, setTo] = useState(today);
  const [r, setR] = useState(null);
  const load = useCallback(() => api.get("/reports", { from, to }).then(setR).catch((e) => toast.error(errMsg(e))), [from, to]);
  useEffect(() => {
    load();
  }, [load]);
  const presets = [
    ["Today", today, today],
    ["Last 7 days", shiftDay(today, -6), today],
    ["This month", monthStart(today), today],
    ["Last month", ...prevMonth()],
  ];
  const maxDay = Math.max(1, ...(r?.byDay || []).map((d) => d.billed));
  return (
    <div className="space-y-4 p-4 md:p-6">
      <PageHeader icon={BarChart3} title="Reports" subtitle="Only you (Super Admin) can see these." back="/" />
      <div className="flex flex-wrap items-end gap-2">
        {presets.map(([label, f, t]) => <Button key={label} size="sm" variant={from === f && to === t ? "default" : "outline"} onClick={() => { setFrom(f); setTo(t); }}>{label}</Button>)}
        <Field label="From"><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
        <Field label="To"><Input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></Field>
      </div>
      {!r ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
            <Stat label="Billed" value={rupees(r.totals.billed)} sub={`${r.totals.bills} bills`} />
            <Stat label="Collected" value={rupees(r.totals.collected)} />
            <Stat label="Still due" value={rupees(r.totals.outstanding)} />
            <Stat label="Average bill" value={rupees(r.totals.avgBill)} />
            <Stat label="Discounts given" value={rupees(r.totals.discount)} />
            <Stat label="Appointments" value={r.appointments.total} sub={`${r.appointments.Completed} done · ${r.appointments["No-show"]} no-show · ${r.appointments.Cancelled} cancelled`} />
          </div>

          <Card>
            <CardContent className="p-4">
              <p className="mb-3 font-medium">Billed per day</p>
              {r.byDay.length === 0 ? <p className="text-sm text-muted-foreground">No bills in this period.</p> : (
                <div className="flex h-40 items-end gap-1 overflow-x-auto">
                  {r.byDay.map((d) => (
                    <div key={d.date} className="flex h-full min-w-[18px] flex-1 flex-col items-center justify-end gap-1" title={`${d.date}: ${rupees(d.billed)} billed, ${rupees(d.collected)} collected, ${d.bills} bills`}>
                      <div className="flex w-full flex-1 items-end justify-center"><div className="w-full max-w-[28px] rounded-t bg-brand" style={{ height: `${Math.max((d.billed / maxDay) * 100, 2)}%` }} /></div>
                      <span className="text-[10px] text-muted-foreground">{d.date.slice(8)}</span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardContent className="overflow-x-auto p-0">
              <p className="border-b border-border p-3 font-medium">Staff</p>
              <Table>
                <TableHeader><TableRow><TableHead>Name</TableHead><TableHead className="text-right">Appointments</TableHead><TableHead className="text-right">Services billed</TableHead><TableHead className="text-right">Revenue</TableHead><TableHead className="text-right">Commission</TableHead><TableHead className="text-right">Salary</TableHead></TableRow></TableHeader>
                <TableBody>
                  {r.byStaff.map((s) => (
                    <TableRow key={s._id}>
                      <TableCell className="font-medium">{s.name}<p className="text-xs font-normal text-muted-foreground">{s.role}</p></TableCell>
                      <TableCell className="text-right text-sm">{s.completed}/{s.appointments}</TableCell>
                      <TableCell className="text-right text-sm">{s.services}</TableCell>
                      <TableCell className="text-right text-sm">{rupees(s.revenue)}</TableCell>
                      <TableCell className="text-right text-sm">{rupees(s.commission)}<p className="text-xs text-muted-foreground">{s.commissionPercent}%</p></TableCell>
                      <TableCell className="text-right text-sm">{rupees(s.monthlySalary)}/mo</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardContent className="overflow-x-auto p-0">
                <p className="border-b border-border p-3 font-medium">Services</p>
                <Table>
                  <TableHeader><TableRow><TableHead>Service</TableHead><TableHead className="text-right">Times</TableHead><TableHead className="text-right">Revenue</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {r.byService.length === 0 && <TableRow><TableCell colSpan={3} className="py-6 text-center text-muted-foreground">Nothing billed yet.</TableCell></TableRow>}
                    {r.byService.map((s) => <TableRow key={s.name}><TableCell className="text-sm">{s.name}</TableCell><TableCell className="text-right text-sm">{s.count}</TableCell><TableCell className="text-right text-sm">{rupees(s.revenue)}</TableCell></TableRow>)}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-0">
                <p className="border-b border-border p-3 font-medium">Payments by method</p>
                {Object.keys(r.byMethod).length === 0 && <p className="p-3 text-sm text-muted-foreground">None.</p>}
                {Object.entries(r.byMethod).map(([m, v]) => <div key={m} className="flex justify-between border-b border-border p-3 text-sm last:border-0"><span>{m}</span><span>{rupees(v)}</span></div>)}
                <p className="border-y border-border p-3 font-medium">Top customers</p>
                {r.topCustomers.length === 0 && <p className="p-3 text-sm text-muted-foreground">None.</p>}
                {r.topCustomers.map((c) => (
                  <button key={String(c._id || c.name)} type="button" disabled={!c._id} onClick={() => navigate(`/salon/customers/${c._id}`)} className="flex w-full justify-between border-b border-border p-3 text-left text-sm last:border-0 hover:bg-accent">
                    <span>{c.name} <span className="text-xs text-muted-foreground">{c.visits} bills</span></span><span>{rupees(c.spent)}</span>
                  </button>
                ))}
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
};

const SalonReports = () => (
  <LevelRoute allow={["super"]} text="Reports are only for the Super Admin.">
    <ReportsPage />
  </LevelRoute>
);
export default SalonReports;
