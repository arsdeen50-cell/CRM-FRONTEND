import React, { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { confirmDialog } from "@/components/ui/app-dialogs";
import { api, Field, NativeSelect, rupees, minutesLabel, hhmm, dayKey, WEEKDAYS } from "./salonShared";

const SOURCES = ["Walk-in", "Phone", "WhatsApp", "Instagram", "Regular", "Other"];

/* Book or change an appointment. `appt` is an existing one, or a draft like { date, time, staffId }. */
const AppointmentDialog = ({ appt, staff, services, onClose, onSaved }) => {
  const editing = !!appt?._id;
  const [form, setForm] = useState(null);
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState([]);

  useEffect(() => {
    if (!appt) return setForm(null);
    setForm({
      customerId: appt.customer || "",
      customerName: appt.customerName || "",
      customerPhone: appt.customerPhone || "",
      staffId: appt.staff || appt.staffId || staff[0]?._id || "",
      services: (appt.services || []).map((s) => String(s.service)).filter(Boolean),
      date: appt.start ? dayKey(new Date(appt.start)) : appt.date || dayKey(),
      time: appt.start ? hhmm(appt.start) : appt.time || "11:00",
      source: appt.source || "Phone",
      notes: appt.notes || "",
    });
    setQuery("");
    setMatches([]);
  }, [appt, staff]);

  // Customer search by name or phone
  useEffect(() => {
    if (!query.trim() || query.trim().length < 2) return setMatches([]);
    const t = setTimeout(() => api.get("/customers", { q: query.trim() }).then((d) => setMatches(d.customers || [])).catch(() => setMatches([])), 250);
    return () => clearTimeout(t);
  }, [query]);

  const chosen = useMemo(() => services.filter((s) => form?.services.includes(String(s._id))), [services, form]);
  const total = chosen.reduce((s, x) => s + (x.price || 0), 0);
  const minutes = chosen.reduce((s, x) => s + (x.durationMin || 0), 0);
  const person = staff.find((s) => String(s._id) === String(form?.staffId));
  const dayNo = form ? new Date(`${form.date}T12:00`).getDay() : 0;
  const offDay = person && person.workingDays && !person.workingDays.includes(dayNo);

  if (!form) return null;
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const toggleService = (id) => set("services", form.services.includes(id) ? form.services.filter((x) => x !== id) : [...form.services, id]);

  const save = async (force = false) => {
    if (!form.customerId && !form.customerName.trim()) return toast.error("Pick a customer or type a new customer's name");
    if (!form.services.length) return toast.error("Pick at least one service");
    const body = {
      ...(form.customerId ? { customerId: form.customerId } : { customerName: form.customerName.trim(), customerPhone: form.customerPhone.trim() }),
      staffId: form.staffId,
      services: form.services,
      start: new Date(`${form.date}T${form.time}`).toISOString(),
      source: form.source,
      notes: form.notes,
      force,
    };
    try {
      const d = editing ? await api.put(`/appointments/${appt._id}`, body) : await api.post("/appointments", body);
      toast.success(editing ? "Appointment updated" : "Appointment booked");
      onSaved?.(d.appointment);
    } catch (err) {
      const data = err?.response?.data;
      if (data?.code === "CLASH") {
        if (await confirmDialog({ title: "Double booking", description: `${data.message} Book anyway?`, confirmText: "Book anyway", destructive: false })) save(true);
        return;
      }
      toast.error(data?.message || "Could not save");
    }
  };

  // Group services by category for the picker
  const byCat = services.reduce((m, s) => ((m[s.category] = m[s.category] || []).push(s), m), {});

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{editing ? "Change appointment" : "Book an appointment"}</DialogTitle>
          <DialogDescription>{editing ? `${appt.customerName} with ${appt.staffName}` : "Pick the customer, services, who does it and when."}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          {/* Customer */}
          {form.customerId ? (
            <div className="flex items-center justify-between rounded-md border border-border p-2 text-sm">
              <div><p className="font-medium">{form.customerName}</p><p className="text-xs text-muted-foreground">{form.customerPhone || "No phone"}</p></div>
              <Button size="sm" variant="ghost" onClick={() => setForm({ ...form, customerId: "", customerName: "", customerPhone: "" })}>Change</Button>
            </div>
          ) : (
            <div className="grid gap-2">
              <Field label="Customer (search by name or phone)">
                <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Type 2+ letters or digits" />
              </Field>
              {matches.length > 0 && (
                <div className="max-h-40 overflow-y-auto rounded-md border border-border">
                  {matches.map((c) => (
                    <button key={c._id} type="button" onClick={() => setForm({ ...form, customerId: c._id, customerName: c.name, customerPhone: c.phone })} className="flex w-full justify-between px-3 py-2 text-left text-sm hover:bg-accent">
                      <span>{c.name}</span><span className="text-muted-foreground">{c.phone}</span>
                    </button>
                  ))}
                </div>
              )}
              <p className="text-xs text-muted-foreground">New customer? Enter their details and they’ll be saved.</p>
              <div className="grid grid-cols-2 gap-2">
                <Input value={form.customerName} onChange={(e) => set("customerName", e.target.value)} placeholder="Name" />
                <Input value={form.customerPhone} onChange={(e) => set("customerPhone", e.target.value)} placeholder="Phone" inputMode="tel" />
              </div>
            </div>
          )}

          {/* Services */}
          <div className="grid gap-1 text-sm">
            <span className="text-muted-foreground">Services</span>
            {services.length === 0 && <p className="text-xs text-muted-foreground">No services yet. The Super Admin adds them under Services.</p>}
            <div className="max-h-48 space-y-2 overflow-y-auto rounded-md border border-border p-2">
              {Object.entries(byCat).map(([cat, list]) => (
                <div key={cat}>
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{cat}</p>
                  {list.map((s) => (
                    <label key={s._id} className="flex cursor-pointer items-center justify-between gap-2 rounded px-1 py-1 hover:bg-accent">
                      <span className="flex items-center gap-2"><input type="checkbox" checked={form.services.includes(String(s._id))} onChange={() => toggleService(String(s._id))} />{s.name}</span>
                      <span className="whitespace-nowrap text-xs text-muted-foreground">{minutesLabel(s.durationMin)} · {rupees(s.price)}</span>
                    </label>
                  ))}
                </div>
              ))}
            </div>
            {chosen.length > 0 && <p className="text-xs text-muted-foreground">{minutesLabel(minutes)} in total · {rupees(total)}</p>}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <Field label="Who">
              <NativeSelect value={form.staffId} onChange={(v) => set("staffId", v)}>
                {staff.map((s) => <option key={s._id} value={s._id}>{s.name} ({s.role})</option>)}
              </NativeSelect>
            </Field>
            <Field label="Booked via">
              <NativeSelect value={form.source} onChange={(v) => set("source", v)}>
                {SOURCES.map((s) => <option key={s}>{s}</option>)}
              </NativeSelect>
            </Field>
            <Field label="Date"><Input type="date" value={form.date} onChange={(e) => set("date", e.target.value)} /></Field>
            <Field label="Time"><Input type="time" step="300" value={form.time} onChange={(e) => set("time", e.target.value)} /></Field>
          </div>
          {offDay && <p className="text-xs text-amber-700">{person.name} doesn’t normally work on {WEEKDAYS[dayNo]}s.</p>}
          <Field label="Notes"><Textarea rows={2} value={form.notes} onChange={(e) => set("notes", e.target.value)} placeholder="Preferences, allergies, reference photo…" /></Field>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onClose}>Cancel</Button>
            <Button onClick={() => save(false)}>{editing ? "Save" : "Book"}</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default AppointmentDialog;
