import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api, Field, NativeSelect, rupees, PAYMENT_METHODS } from "./salonShared";

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

/* New bill, either for an appointment (`appt`) or a walk-in. Menu prices are fixed by the Super Admin;
   only the Super Admin can change a menu price on a bill. Custom lines take any price. */
const BillDialog = ({ open, appt, staff, services, settings, level, onClose, onSaved }) => {
  const [form, setForm] = useState(null);
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState([]);

  useEffect(() => {
    if (!open) return setForm(null);
    const items = appt
      ? (appt.services || []).map((s) => ({ serviceId: String(s.service || ""), name: s.name, price: s.price, qty: 1, staffId: String(appt.staff || "") }))
      : [{ serviceId: "", name: "", price: 0, qty: 1, staffId: String(staff[0]?._id || "") }];
    setForm({ customerId: appt?.customer || "", customerName: appt?.customerName || "", customerPhone: appt?.customerPhone || "", items, discount: 0, method: "Cash", amount: "", notes: "", scanQr: true });
    setQuery("");
  }, [open, appt, staff]);

  useEffect(() => {
    if (query.trim().length < 2) return setMatches([]);
    const t = setTimeout(() => api.get("/customers", { q: query.trim() }).then((d) => setMatches(d.customers || [])).catch(() => setMatches([])), 250);
    return () => clearTimeout(t);
  }, [query]);

  if (!open || !form) return null;
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const setItem = (i, patch) => set("items", form.items.map((it, j) => (j === i ? { ...it, ...patch } : it)));
  const pickService = (i, id) => {
    const s = services.find((x) => String(x._id) === id);
    setItem(i, s ? { serviceId: id, name: s.name, price: s.price } : { serviceId: "", name: "", price: 0 });
  };

  const subtotal = round2(form.items.reduce((s, it) => s + (Number(it.price) || 0) * (Number(it.qty) || 1), 0));
  const discount = Math.min(Math.max(Number(form.discount) || 0, 0), subtotal);
  const taxPercent = Number(settings?.taxPercent) || 0;
  const tax = round2(((subtotal - discount) * taxPercent) / 100);
  const total = round2(subtotal - discount + tax);
  // UPI with a salon UPI ID set: by default the bill is saved unpaid and opens on its QR; staff mark it paid when the money lands
  const viaQr = form.method === "UPI" && !!settings?.upiId && form.scanQr;
  const amount = viaQr ? 0 : form.amount === "" ? total : Number(form.amount) || 0;

  const save = async () => {
    const items = form.items.filter((it) => it.serviceId || it.name.trim());
    if (!items.length) return toast.error("Add at least one item");
    if (!form.customerId && !form.customerName.trim()) return toast.error("Pick or enter the customer");
    try {
      const d = await api.post("/bills", {
        appointmentId: appt?._id,
        ...(form.customerId ? { customerId: form.customerId } : { customerName: form.customerName.trim(), customerPhone: form.customerPhone.trim() }),
        items: items.map((it) => ({ serviceId: it.serviceId || undefined, name: it.name, price: Number(it.price) || 0, qty: Number(it.qty) || 1, staffId: it.staffId || undefined })),
        discount,
        payments: amount > 0 ? [{ method: form.method, amount: Math.min(amount, total) }] : [],
        notes: form.notes,
      });
      toast.success(`Bill ${d.bill.billNo} saved`);
      onSaved?.(d.bill);
    } catch (err) {
      toast.error(err?.response?.data?.message || "Could not save the bill");
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{appt ? "Bill this appointment" : "New bill"}</DialogTitle>
          <DialogDescription>{appt ? `${appt.customerName} · ${appt.staffName}` : "For walk-ins and product sales."}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          {!appt && (form.customerId ? (
            <div className="flex items-center justify-between rounded-md border border-border p-2 text-sm">
              <span className="font-medium">{form.customerName} <span className="font-normal text-muted-foreground">{form.customerPhone}</span></span>
              <Button size="sm" variant="ghost" onClick={() => setForm({ ...form, customerId: "", customerName: "", customerPhone: "" })}>Change</Button>
            </div>
          ) : (
            <div className="grid gap-2">
              <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search customer by name or phone" />
              {matches.length > 0 && (
                <div className="max-h-32 overflow-y-auto rounded-md border border-border">
                  {matches.map((c) => (
                    <button key={c._id} type="button" onClick={() => setForm({ ...form, customerId: c._id, customerName: c.name, customerPhone: c.phone })} className="flex w-full justify-between px-3 py-1.5 text-left text-sm hover:bg-accent"><span>{c.name}</span><span className="text-muted-foreground">{c.phone}</span></button>
                  ))}
                </div>
              )}
              <div className="grid grid-cols-2 gap-2">
                <Input value={form.customerName} onChange={(e) => set("customerName", e.target.value)} placeholder="New customer name" />
                <Input value={form.customerPhone} onChange={(e) => set("customerPhone", e.target.value)} placeholder="Phone" inputMode="tel" />
              </div>
            </div>
          ))}

          <div className="space-y-2">
            {form.items.map((it, i) => {
              const fromMenu = !!it.serviceId;
              return (
                <div key={i} className="grid grid-cols-12 items-end gap-2 rounded-md border border-border p-2">
                  <Field label="Service" className="col-span-12 sm:col-span-4">
                    <NativeSelect value={it.serviceId} onChange={(v) => pickService(i, v)}>
                      <option value="">Custom item…</option>
                      {services.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
                    </NativeSelect>
                  </Field>
                  <Field label="By" className="col-span-5 sm:col-span-3">
                    <NativeSelect value={it.staffId} onChange={(v) => setItem(i, { staffId: v })}>
                      <option value="">—</option>
                      {staff.map((s) => <option key={s._id} value={s._id}>{s.name}</option>)}
                    </NativeSelect>
                  </Field>
                  <Field label="Price" className="col-span-3 sm:col-span-2">
                    <Input type="number" min="0" value={it.price} disabled={fromMenu && level !== "super"} onChange={(e) => setItem(i, { price: e.target.value })} />
                  </Field>
                  <Field label="Qty" className="col-span-3 sm:col-span-2"><Input type="number" min="1" value={it.qty} onChange={(e) => setItem(i, { qty: e.target.value })} /></Field>
                  <Button size="icon" variant="ghost" className="col-span-1 text-red-600" title="Remove" onClick={() => set("items", form.items.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" /></Button>
                  {!fromMenu && <Field label="Item name" className="col-span-12"><Input value={it.name} onChange={(e) => setItem(i, { name: e.target.value })} placeholder="e.g. Hair serum" /></Field>}
                </div>
              );
            })}
            <Button size="sm" variant="outline" onClick={() => set("items", [...form.items, { serviceId: "", name: "", price: 0, qty: 1, staffId: form.items[form.items.length - 1]?.staffId || "" }])}><Plus className="mr-1 h-4 w-4" /> Add item</Button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-2">
              <Field label="Discount (₹)"><Input type="number" min="0" value={form.discount} onChange={(e) => set("discount", e.target.value)} /></Field>
              <div className="grid grid-cols-2 gap-2">
                <Field label="Paid by"><NativeSelect value={form.method} onChange={(v) => set("method", v)}>{PAYMENT_METHODS.map((m) => <option key={m}>{m}</option>)}</NativeSelect></Field>
                {viaQr ? (
                  <Field label="Amount received"><div className="flex h-9 items-center text-sm text-muted-foreground">After the scan</div></Field>
                ) : (
                  <Field label="Amount received"><Input type="number" min="0" value={form.amount === "" ? total : form.amount} onChange={(e) => set("amount", e.target.value)} /></Field>
                )}
              </div>
              {form.method === "UPI" && settings?.upiId && (
                <label className="flex items-start gap-2 text-sm">
                  <input type="checkbox" className="mt-0.5" checked={form.scanQr} onChange={(e) => set("scanQr", e.target.checked)} />
                  <span>Show a QR for the customer to scan<span className="block text-xs text-muted-foreground">Untick if the UPI money has already come in.</span></span>
                </label>
              )}
              <Field label="Note on bill"><Input value={form.notes} onChange={(e) => set("notes", e.target.value)} /></Field>
            </div>
            <div className="space-y-1 rounded-md bg-muted/50 p-3 text-sm">
              <div className="flex justify-between"><span>Subtotal</span><span>{rupees(subtotal)}</span></div>
              {discount > 0 && <div className="flex justify-between"><span>Discount</span><span>- {rupees(discount)}</span></div>}
              {taxPercent > 0 && <div className="flex justify-between"><span>GST ({taxPercent}%)</span><span>{rupees(tax)}</span></div>}
              <div className="flex justify-between border-t border-border pt-1 text-base font-semibold"><span>Total</span><span>{rupees(total)}</span></div>
              <div className="flex justify-between text-muted-foreground"><span>{viaQr ? "To pay by QR" : "Balance after this payment"}</span><span>{rupees(Math.max(total - amount, 0))}</span></div>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onClose}>Cancel</Button>
            <Button onClick={save}>{viaQr ? "Save & show QR" : "Save bill"}</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default BillDialog;
