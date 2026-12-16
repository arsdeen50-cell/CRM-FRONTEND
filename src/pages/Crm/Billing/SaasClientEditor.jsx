import React, { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import axiosInstance from "@/utils/axiosConfig";
import { money, errMsg } from "@/lib/publicApi";
import { STATUSES, SEATS } from "@/lib/saasBilling";

const BUSINESS_TYPES = ["Salon", "Spa", "Clinic", "Gym", "Studio", "Retail", "Agency", "Other"];
// Stored dates are calendar days at UTC midnight: read the first 10 characters, never shift by time zone
const dateIn = (d) => (d ? String(d).slice(0, 10) : "");
const todayStr = () => {
  const x = new Date();
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
};
const plusDays = (s, n) => {
  const x = new Date(`${s}T00:00:00Z`);
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
};
const blankSeats = { superAdmin: "", manager: "", staff: "" };
const num = (v) => (v === "" || v === null || v === undefined ? NaN : Number(v));

export const validate = (f) => {
  const e = {};
  if (!f.clientName.trim()) e.clientName = "Enter the client's name";
  if (!f.startDate) e.startDate = "Pick the start date";
  if (f.perLogin) {
    const counts = SEATS.map((s) => num(f.seats[s.key]) || 0);
    if (counts.some((n) => n < 0 || !Number.isInteger(n))) e.seats = "Logins must be whole numbers";
    else if (!counts.some((n) => n > 0)) e.seats = "Add at least one login";
    if (SEATS.some((s) => (num(f.seats[s.key]) || 0) > 0 && !(num(f.seatRates[s.key]) >= 0))) e.seats = "Add a price for each login type you count";
  } else if (!(num(f.monthlyFee) >= 0)) e.monthlyFee = "Enter the monthly fee";
  if (f.setupFee !== "" && !(num(f.setupFee) >= 0)) e.setupFee = "Setup fee can't be negative";
  if (f.billingDay !== "" && !(Number.isInteger(num(f.billingDay)) && num(f.billingDay) >= 1 && num(f.billingDay) <= 31)) e.billingDay = "A day from 1 to 31";
  if (f.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) e.email = "Email doesn't look right";
  if (!/^[A-Za-z]{3}$/.test(f.currency || "")) e.currency = "3-letter code, e.g. INR";
  if (f.trialEndsOn && f.startDate && f.trialEndsOn < f.startDate) e.trialEndsOn = "Trial can't end before the start date";
  if (f.status === "Cancelled" && !f.endDate) e.endDate = "When did they cancel?";
  if (f.endDate && f.startDate && f.endDate < f.startDate) e.endDate = "End date can't be before the start date";
  return e;
};

const Field = ({ label, error, hint, children, className = "" }) => (
  <div className={`space-y-1 ${className}`}>
    <Label>{label}</Label>
    {children}
    {error ? <p className="text-xs text-red-600">{error}</p> : hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
  </div>
);

const SaasClientEditor = ({ open, onOpenChange, client, currency = "INR", onSaved }) => {
  const [f, setF] = useState(null);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const endRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    setErrors({});
    const c = client || {};
    const hasSeats = SEATS.some((s) => (c.seats?.[s.key] || 0) > 0);
    setF({
      clientName: c.clientName || "",
      businessName: c.businessName || "",
      businessType: c.businessType || "Salon",
      phone: c.phone || "",
      email: c.email || "",
      startDate: dateIn(c.startDate) || todayStr(),
      trialEndsOn: dateIn(c.trialEndsOn),
      perLogin: client ? hasSeats : true,
      seats: { ...blankSeats, ...(hasSeats ? c.seats : {}) },
      seatRates: { superAdmin: 800, manager: 500, staff: 350, ...(hasSeats ? c.seatRates : {}) },
      monthlyFee: client ? c.monthlyFee : "",
      currency: c.currency || currency,
      setupFee: c.setupFee ? c.setupFee : "",
      billingDay: c.billingDay || "",
      status: c.status || "Active",
      endDate: dateIn(c.endDate),
      notes: c.notes || "",
    });
  }, [open, client, currency]);

  if (!f) return null;
  // Editing a field clears its error message
  const set = (k, v) => {
    setF((x) => ({ ...x, [k]: v }));
    setErrors((e) => (e[k] ? { ...e, [k]: undefined } : e));
  };
  const setSeat = (group, k, v) => {
    setF((x) => ({ ...x, [group]: { ...x[group], [k]: v } }));
    setErrors((e) => (e.seats ? { ...e, seats: undefined } : e));
  };
  const seatTotal = SEATS.reduce((s, t) => s + (Number(f.seats[t.key]) || 0) * (Number(f.seatRates[t.key]) || 0), 0);

  const changeStatus = (v) => {
    // Cancelling asks for the end date straight away
    setF((x) => ({ ...x, status: v, endDate: v === "Cancelled" ? x.endDate || todayStr() : "" }));
    if (v === "Cancelled") setTimeout(() => endRef.current?.focus(), 50);
  };

  const save = async () => {
    const e = validate(f);
    setErrors(e);
    if (Object.keys(e).length) return toast.error(Object.values(e)[0]);
    const payload = {
      clientName: f.clientName.trim(),
      businessName: f.businessName.trim(),
      businessType: f.businessType.trim(),
      phone: f.phone.trim(),
      email: f.email.trim(),
      startDate: f.startDate,
      trialEndsOn: f.trialEndsOn || "",
      currency: f.currency.toUpperCase(),
      setupFee: f.setupFee === "" ? 0 : Number(f.setupFee),
      billingDay: f.billingDay === "" ? "" : Number(f.billingDay),
      status: f.status,
      endDate: f.status === "Cancelled" ? f.endDate : "",
      notes: f.notes,
      ...(f.perLogin
        ? {
            seats: Object.fromEntries(SEATS.map((s) => [s.key, Number(f.seats[s.key]) || 0])),
            seatRates: Object.fromEntries(SEATS.map((s) => [s.key, Number(f.seatRates[s.key]) || 0])),
            monthlyFee: seatTotal,
          }
        : { seats: { superAdmin: 0, manager: 0, staff: 0 }, monthlyFee: Number(f.monthlyFee) }),
    };
    setSaving(true);
    try {
      const { data } = client ? await axiosInstance.put(`/v1/saas-clients/${client._id}`, payload) : await axiosInstance.post("/v1/saas-clients", payload);
      toast.success(client ? "Client updated" : "Client added");
      onSaved?.(data.client);
      onOpenChange(false);
    } catch (err) {
      toast.error(errMsg(err, "Could not save"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{client ? "Edit client" : "Add client"}</DialogTitle>
          <DialogDescription>A business that pays for Arsdeen CRM.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Client name *" error={errors.clientName}>
            <Input value={f.clientName} onChange={(e) => set("clientName", e.target.value)} autoFocus={!client} />
          </Field>
          <Field label="Business name">
            <Input value={f.businessName} onChange={(e) => set("businessName", e.target.value)} />
          </Field>
          <Field label="Business type">
            <Input list="saas-business-types" value={f.businessType} onChange={(e) => set("businessType", e.target.value)} />
            <datalist id="saas-business-types">{BUSINESS_TYPES.map((t) => <option key={t} value={t} />)}</datalist>
          </Field>
          <Field label="Status">
            <Select value={f.status} onValueChange={changeStatus}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{STATUSES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
            </Select>
          </Field>
          {f.status === "Cancelled" && (
            <Field label="End date *" error={errors.endDate} hint="The last day they were billed for." className="sm:col-span-2 rounded-md border border-amber-300 bg-amber-50 p-3 dark:border-amber-700 dark:bg-amber-950/30">
              <Input ref={endRef} type="date" value={f.endDate} min={f.startDate} onChange={(e) => set("endDate", e.target.value)} className="max-w-[200px]" />
            </Field>
          )}
          <Field label="Phone">
            <Input value={f.phone} onChange={(e) => set("phone", e.target.value)} inputMode="tel" />
          </Field>
          <Field label="Email" error={errors.email}>
            <Input type="email" value={f.email} onChange={(e) => set("email", e.target.value)} />
          </Field>
          <Field label="Start date *" error={errors.startDate}>
            <Input type="date" value={f.startDate} onChange={(e) => set("startDate", e.target.value)} />
          </Field>
          <Field label="Free trial ends on" error={errors.trialEndsOn} hint={f.trialEndsOn ? `Billing starts ${plusDays(f.trialEndsOn, 1)}` : "Leave empty for no trial."}>
            <div className="flex gap-2">
              <Input type="date" value={f.trialEndsOn} min={f.startDate} onChange={(e) => set("trialEndsOn", e.target.value)} />
              {f.startDate && (
                <Button type="button" variant="outline" size="sm" className="shrink-0 h-10" onClick={() => set("trialEndsOn", plusDays(f.startDate, 29))} title="30 days including the start day">
                  30 days
                </Button>
              )}
            </div>
          </Field>
        </div>

        <div className="mt-2 rounded-md border p-3 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Label className="text-sm font-semibold">Monthly fee *</Label>
            <div className="flex rounded-md border p-0.5 text-xs">
              {[[true, "Per login"], [false, "Fixed amount"]].map(([v, l]) => (
                <button key={l} type="button" onClick={() => set("perLogin", v)} className={`rounded px-2 py-1 ${f.perLogin === v ? "bg-brand text-white" : "text-muted-foreground"}`}>
                  {l}
                </button>
              ))}
            </div>
          </div>
          {f.perLogin ? (
            <>
              <div className="grid grid-cols-[1fr_80px_100px] gap-2 text-xs text-muted-foreground">
                <span>Login type</span><span>Logins</span><span>Price each</span>
              </div>
              {SEATS.map((s) => (
                <div key={s.key} className="grid grid-cols-[1fr_80px_100px] items-center gap-2">
                  <span className="text-sm">{s.label}</span>
                  <Input type="number" min="0" step="1" value={f.seats[s.key]} onChange={(e) => setSeat("seats", s.key, e.target.value)} aria-label={`${s.label} logins`} />
                  <Input type="number" min="0" value={f.seatRates[s.key]} onChange={(e) => setSeat("seatRates", s.key, e.target.value)} aria-label={`${s.label} price`} />
                </div>
              ))}
              {errors.seats && <p className="text-xs text-red-600">{errors.seats}</p>}
              <p className="text-sm">
                Monthly fee: <span className="font-semibold">{money(seatTotal, f.currency)}</span>
              </p>
            </>
          ) : (
            <Field label="" error={errors.monthlyFee}>
              <Input type="number" min="0" value={f.monthlyFee} onChange={(e) => set("monthlyFee", e.target.value)} className="max-w-[200px]" placeholder="e.g. 2999" />
            </Field>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-3 mt-2">
          <Field label="Currency" error={errors.currency}>
            <Input value={f.currency} maxLength={3} onChange={(e) => set("currency", e.target.value.toUpperCase())} />
          </Field>
          <Field label="Setup fee (one-time)" error={errors.setupFee}>
            <Input type="number" min="0" value={f.setupFee} onChange={(e) => set("setupFee", e.target.value)} placeholder="0" />
          </Field>
          <Field label="Billing day of month" error={errors.billingDay} hint="Empty = the day billing starts">
            <Input type="number" min="1" max="31" value={f.billingDay} onChange={(e) => set("billingDay", e.target.value)} />
          </Field>
        </div>
        <Field label="Notes" className="mt-2">
          <Textarea rows={3} value={f.notes} onChange={(e) => set("notes", e.target.value)} />
        </Field>
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={save} disabled={saving}>{saving ? "Saving…" : client ? "Save changes" : "Add client"}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default SaasClientEditor;
