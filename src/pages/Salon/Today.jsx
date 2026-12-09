import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { CalendarDays, ChevronLeft, ChevronRight, Plus, Receipt, LayoutGrid, List, Play, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { confirmDialog } from "@/components/ui/app-dialogs";
import { Pill } from "@/components/crm/PageHeader";
import AppointmentDialog from "./AppointmentDialog";
import BillDialog from "./BillDialog";
import { api, useLevel, useSalonMe, dayKey, shiftDay, longDay, timeOf, toMin, rupees, STATUS_CLS, APPT_STATUSES, minutesLabel } from "./salonShared";

const PX_PER_MIN = 1.3;
const errMsg = (e, f = "Something went wrong") => e?.response?.data?.message || f;

const Stat = ({ label, value, sub }) => (
  <Card><CardContent className="p-3"><p className="text-xs text-muted-foreground">{label}</p><p className="text-xl font-semibold">{value}</p>{sub && <p className="text-xs text-muted-foreground">{sub}</p>}</CardContent></Card>
);

/* The salon's home page: the day's schedule. Admins see every chair and can book and bill;
   staff see only their own appointments and can start / finish them. */
const Today = () => {
  const level = useLevel();
  const me = useSalonMe();
  const navigate = useNavigate();
  const isAdmin = level !== "staff";
  const [date, setDate] = useState(dayKey());
  const [data, setData] = useState(null);
  const [staff, setStaff] = useState([]);
  const [services, setServices] = useState([]);
  const [view, setView] = useState(() => (window.innerWidth < 768 ? "list" : "grid"));
  const [editing, setEditing] = useState(null);
  const [selected, setSelected] = useState(null);
  const [billing, setBilling] = useState(null); // { appt } or { appt: null } for walk-in

  const load = useCallback(() => api.get("/today", { date }).then(setData).catch((e) => toast.error(errMsg(e, "Could not load the schedule"))), [date]);
  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    api.get("/staff").then((d) => setStaff(d.staff || [])).catch(() => {});
    if (isAdmin) api.get("/services").then((d) => setServices(d.services || [])).catch(() => {});
  }, [isAdmin]);

  const settings = me.settings || {};
  const open = toMin(settings.openTime || "10:00");
  const close = Math.max(toMin(settings.closeTime || "21:00"), open + 60);
  const appts = data?.appointments || [];
  const active = appts.filter((a) => !["Cancelled", "No-show"].includes(a.status));
  const dayNo = new Date(`${date}T12:00`).getDay();
  const columns = useMemo(() => {
    const working = staff.filter((s) => !s.workingDays || s.workingDays.includes(dayNo) || appts.some((a) => String(a.staff) === String(s._id)));
    return working.length ? working : staff;
  }, [staff, appts, dayNo]);

  const setStatus = async (a, status) => {
    try {
      await api.post(`/appointments/${a._id}/status`, { status });
      toast.success(`Marked ${status.toLowerCase()}`);
      setSelected(null);
      load();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };
  const remove = async (a) => {
    if (!(await confirmDialog(`Delete ${a.customerName}'s appointment? This can't be undone. (To keep a record, mark it Cancelled instead.)`))) return;
    try {
      await api.del(`/appointments/${a._id}`);
      setSelected(null);
      load();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  const svcText = (a) => (a.services || []).map((s) => s.name).join(", ");
  const color = (a) => staff.find((s) => String(s._id) === String(a.staff))?.color || "#8b5cf6";

  const hours = [];
  for (let m = Math.ceil(open / 60) * 60; m < close; m += 60) hours.push(m);

  return (
    <div className="space-y-4 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-semibold md:text-2xl"><CalendarDays className="h-6 w-6 text-brand" /> {level === "staff" ? "My appointments" : "Schedule"}</h1>
          <p className="text-sm text-muted-foreground">{longDay(date)}{date === dayKey() ? " · Today" : ""}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="icon" variant="outline" onClick={() => setDate(shiftDay(date, -1))} title="Previous day"><ChevronLeft className="h-4 w-4" /></Button>
          <Button variant="outline" onClick={() => setDate(dayKey())}>Today</Button>
          <Button size="icon" variant="outline" onClick={() => setDate(shiftDay(date, 1))} title="Next day"><ChevronRight className="h-4 w-4" /></Button>
          <Input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} className="w-[150px]" />
          {isAdmin && (
            <>
              <Button variant="outline" size="icon" onClick={() => setView(view === "grid" ? "list" : "grid")} title={view === "grid" ? "List view" : "Chair view"}>{view === "grid" ? <List className="h-4 w-4" /> : <LayoutGrid className="h-4 w-4" />}</Button>
              <Button variant="outline" onClick={() => setBilling({ appt: null })}><Receipt className="mr-1 h-4 w-4" /> Walk-in bill</Button>
              <Button onClick={() => setEditing({ date, time: settings.openTime || "11:00", staffId: columns[0]?._id })}><Plus className="mr-1 h-4 w-4" /> Book</Button>
            </>
          )}
        </div>
      </div>

      {data?.notLinked && (
        <Card><CardContent className="p-4 text-sm">Your login isn’t linked to a staff profile yet. Ask a salon admin to give you a login from the Staff page.</CardContent></Card>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-5">
        <Stat label="Appointments" value={active.length} sub={`${data?.counts?.Cancelled || 0} cancelled · ${data?.counts?.["No-show"] || 0} no-show`} />
        <Stat label="In progress" value={data?.counts?.["In progress"] || 0} />
        <Stat label="Completed" value={data?.counts?.Completed || 0} />
        <Stat label="Still to come" value={active.filter((a) => ["Booked", "Confirmed"].includes(a.status)).length} />
        {level === "super" && data?.revenue && <Stat label="Collected" value={rupees(data.revenue.collected)} sub={`${data.revenue.bills} bills · ${rupees(data.revenue.billed)} billed`} />}
      </div>

      {isAdmin && view === "grid" && columns.length > 0 ? (
        <Card>
          <CardContent className="overflow-x-auto p-0">
            <div className="flex min-w-max">
              <div className="sticky left-0 z-10 w-14 shrink-0 border-r border-border bg-card">
                <div className="h-10 border-b border-border" />
                <div className="relative" style={{ height: (close - open) * PX_PER_MIN }}>
                  {hours.map((m) => <div key={m} className="absolute right-1 -translate-y-2 text-[11px] text-muted-foreground" style={{ top: (m - open) * PX_PER_MIN }}>{`${((Math.floor(m / 60) + 11) % 12) + 1}${m < 720 ? "am" : "pm"}`}</div>)}
                </div>
              </div>
              {columns.map((s) => {
                const mine = appts.filter((a) => String(a.staff) === String(s._id));
                return (
                  <div key={s._id} className="w-44 shrink-0 border-r border-border">
                    <div className="flex h-10 items-center gap-2 border-b border-border px-2 text-sm">
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: s.color }} />
                      <span className="truncate font-medium">{s.name}</span>
                    </div>
                    <div
                      className="relative cursor-copy"
                      style={{ height: (close - open) * PX_PER_MIN, backgroundImage: `repeating-linear-gradient(to bottom, hsl(var(--border)) 0 1px, transparent 1px ${30 * PX_PER_MIN}px)` }}
                      onClick={(e) => {
                        const y = e.clientY - e.currentTarget.getBoundingClientRect().top;
                        const m = Math.floor((open + y / PX_PER_MIN) / 15) * 15;
                        setEditing({ date, time: `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`, staffId: s._id });
                      }}
                      title="Click an empty spot to book"
                    >
                      {mine.map((a) => {
                        const st = new Date(a.start);
                        const top = (st.getHours() * 60 + st.getMinutes() - open) * PX_PER_MIN;
                        const h = Math.max(((new Date(a.end) - st) / 60000) * PX_PER_MIN, 26);
                        const faded = ["Cancelled", "No-show"].includes(a.status);
                        return (
                          <button
                            key={a._id}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelected(a);
                            }}
                            className={`absolute left-1 right-1 overflow-hidden rounded-md border-l-4 bg-card px-1.5 py-1 text-left text-xs shadow-sm ring-1 ring-border hover:ring-brand ${faded ? "opacity-50 line-through" : ""}`}
                            style={{ top: Math.max(top, 0), height: h, borderLeftColor: color(a) }}
                          >
                            <p className="truncate font-medium">{a.customerName}</p>
                            <p className="truncate text-muted-foreground">{timeOf(a.start)} · {svcText(a)}</p>
                            {a.status !== "Booked" && <p className="truncate text-[10px] text-muted-foreground">{a.status}{a.bill ? " · billed" : ""}</p>}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-2">
          {appts.length === 0 && <Card><CardContent className="p-8 text-center text-sm text-muted-foreground">No appointments on this day.</CardContent></Card>}
          {appts.map((a) => (
            <Card key={a._id} className="cursor-pointer hover:ring-1 hover:ring-brand" onClick={() => setSelected(a)}>
              <CardContent className="flex flex-wrap items-center justify-between gap-3 p-3">
                <div className="flex items-center gap-3">
                  <div className="w-16 text-sm font-medium">{timeOf(a.start)}</div>
                  <span className="h-8 w-1 rounded-full" style={{ background: color(a) }} />
                  <div>
                    <p className="font-medium">{a.customerName} {a.customerPhone && <span className="text-xs font-normal text-muted-foreground">{a.customerPhone}</span>}</p>
                    <p className="text-sm text-muted-foreground">{svcText(a)}{level !== "staff" ? ` · ${a.staffName}` : ""}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Pill className={STATUS_CLS[a.status]}>{a.status}</Pill>
                  {level === "staff" && ["Booked", "Confirmed"].includes(a.status) && <Button size="sm" variant="outline" onClick={(e) => { e.stopPropagation(); setStatus(a, "In progress"); }}><Play className="mr-1 h-3.5 w-3.5" /> Start</Button>}
                  {level === "staff" && a.status === "In progress" && <Button size="sm" onClick={(e) => { e.stopPropagation(); setStatus(a, "Completed"); }}><CheckCircle2 className="mr-1 h-3.5 w-3.5" /> Done</Button>}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Appointment details + actions */}
      <Dialog open={!!selected} onOpenChange={(o) => !o && setSelected(null)}>
        <DialogContent className="max-w-md">
          {selected && (
            <>
              <DialogHeader>
                <DialogTitle>{selected.customerName}</DialogTitle>
                <DialogDescription>{timeOf(selected.start)}–{timeOf(selected.end)} with {selected.staffName}</DialogDescription>
              </DialogHeader>
              <div className="space-y-3 text-sm">
                <div className="space-y-1">
                  {(selected.services || []).map((s, i) => <div key={i} className="flex justify-between"><span>{s.name}</span><span className="text-muted-foreground">{minutesLabel(s.durationMin)}{isAdmin ? ` · ${rupees(s.price)}` : ""}</span></div>)}
                </div>
                {selected.customerPhone && <p>Phone: <a className="text-brand underline" href={`tel:${selected.customerPhone}`}>{selected.customerPhone}</a></p>}
                {selected.notes && <p className="rounded-md bg-muted/50 p-2">{selected.notes}</p>}
                <p className="text-xs text-muted-foreground">Status: {selected.status}{selected.source ? ` · via ${selected.source}` : ""}{selected.createdBy ? ` · booked by ${selected.createdBy}` : ""}</p>
                <div className="flex flex-wrap gap-2">
                  {(isAdmin ? APPT_STATUSES : ["In progress", "Completed"]).filter((s) => s !== selected.status && !(selected.bill && ["Cancelled", "No-show"].includes(s))).map((s) => (
                    <Button key={s} size="sm" variant="outline" onClick={() => setStatus(selected, s)}>{s}</Button>
                  ))}
                </div>
                {isAdmin && (
                  <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-3">
                    {level === "super" && !selected.bill && <Button variant="ghost" className="text-red-600" onClick={() => remove(selected)}>Delete</Button>}
                    {selected.customer && <Button variant="outline" onClick={() => navigate(`/salon/customers/${selected.customer}`)}>Customer</Button>}
                    {!selected.bill && <Button variant="outline" onClick={() => { setEditing(selected); setSelected(null); }}>Change</Button>}
                    {selected.bill ? (
                      <Button onClick={() => navigate(`/salon/bills/${selected.bill}`)}>View bill</Button>
                    ) : (
                      !["Cancelled", "No-show"].includes(selected.status) && <Button onClick={() => { setBilling({ appt: selected }); setSelected(null); }}><Receipt className="mr-1 h-4 w-4" /> Bill</Button>
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {editing && <AppointmentDialog appt={editing} staff={staff} services={services} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />}
      <BillDialog open={!!billing} appt={billing?.appt} staff={staff} services={services} settings={settings} level={level} onClose={() => setBilling(null)} onSaved={(b) => { setBilling(null); load(); navigate(`/salon/bills/${b._id}`); }} />
    </div>
  );
};

export default Today;
