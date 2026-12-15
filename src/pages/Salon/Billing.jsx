import React, { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { Receipt, Plus, Printer, Ban, MessageCircle, IndianRupee, QrCode, CheckCircle2 } from "lucide-react";
import PageHeader, { Pill } from "@/components/crm/PageHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { promptDialog } from "@/components/ui/app-dialogs";
import BillDialog from "./BillDialog";
import { upiQr, upiPayee, printInvoice } from "./upiInvoice";
import { api, useLevel, useSalonMe, Field, NativeSelect, rupees, timeOf, dayKey, shiftDay, STATUS_CLS, PAYMENT_METHODS, LevelRoute } from "./salonShared";

const errMsg = (e, f = "Something went wrong") => e?.response?.data?.message || f;
const dateOnly = (d) => new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

const BillsList = () => {
  const level = useLevel();
  const me = useSalonMe();
  const navigate = useNavigate();
  const isSuper = level === "super";
  const [from, setFrom] = useState(shiftDay(dayKey(), -6));
  const [to, setTo] = useState(dayKey());
  const [data, setData] = useState({ bills: [] });
  const [staff, setStaff] = useState([]);
  const [services, setServices] = useState([]);
  const [newBill, setNewBill] = useState(false);
  const load = useCallback(() => api.get("/bills", isSuper ? { from, to } : {}).then(setData).catch((e) => toast.error(errMsg(e))), [from, to, isSuper]);
  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    api.get("/staff").then((d) => setStaff(d.staff || [])).catch(() => {});
    api.get("/services").then((d) => setServices(d.services || [])).catch(() => {});
  }, []);
  const bills = data.bills || [];
  const live = bills.filter((b) => b.status !== "Void");
  return (
    <div className="space-y-4 p-4 md:p-6">
      <PageHeader icon={Receipt} title="Billing" subtitle={isSuper ? "Every bill, with payments and what's still due." : "Bills from the last 3 days. Totals and older bills are in the Super Admin's reports."} back="/">
        <Button onClick={() => setNewBill(true)}><Plus className="mr-1 h-4 w-4" /> New bill</Button>
      </PageHeader>
      {isSuper && (
        <div className="flex flex-wrap items-end gap-3">
          <Field label="From"><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
          <Field label="To"><Input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></Field>
          <div className="text-sm text-muted-foreground">{live.length} bills · {rupees(live.reduce((s, b) => s + b.total, 0))} billed · {rupees(live.reduce((s, b) => s + b.paid, 0))} collected</div>
        </div>
      )}
      <Card>
        <CardContent className="overflow-x-auto p-0">
          <Table>
            <TableHeader><TableRow><TableHead>Bill</TableHead><TableHead>Customer</TableHead><TableHead>Items</TableHead><TableHead className="text-right">Total</TableHead><TableHead>Status</TableHead></TableRow></TableHeader>
            <TableBody>
              {bills.length === 0 && <TableRow><TableCell colSpan={5} className="py-10 text-center text-muted-foreground">No bills in this period.</TableCell></TableRow>}
              {bills.map((b) => (
                <TableRow key={b._id} className="cursor-pointer" onClick={() => navigate(`/salon/bills/${b._id}`)}>
                  <TableCell className="text-sm"><p className="font-medium">{b.billNo}</p><p className="text-xs text-muted-foreground">{dateOnly(b.date)} {timeOf(b.date)}</p></TableCell>
                  <TableCell className="text-sm">{b.customerName}<p className="text-xs text-muted-foreground">{b.customerPhone}</p></TableCell>
                  <TableCell className="max-w-[260px] truncate text-sm text-muted-foreground">{(b.items || []).map((i) => i.name).join(", ")}</TableCell>
                  <TableCell className="text-right text-sm font-medium">{rupees(b.total)}{b.paid < b.total && b.status !== "Void" && <p className="text-xs text-red-600">{rupees(b.total - b.paid)} due</p>}</TableCell>
                  <TableCell><Pill className={STATUS_CLS[b.status]}>{b.status}</Pill></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      <BillDialog open={newBill} staff={staff} services={services} settings={me.settings} level={level} onClose={() => setNewBill(false)} onSaved={(b) => { setNewBill(false); navigate(`/salon/bills/${b._id}`); }} />
    </div>
  );
};

/* One bill as a printable receipt, with payment and void actions. */
const BillView = () => {
  const { id } = useParams();
  const level = useLevel();
  const [data, setData] = useState(null);
  const [pay, setPay] = useState(null);
  const [upi, setUpi] = useState(null); // "UPI received" confirmation: { ref }
  const [qr, setQr] = useState("");
  const [saving, setSaving] = useState(false);
  const load = useCallback(() => api.get(`/bills/${id}`).then(setData).catch((e) => toast.error(errMsg(e))), [id]);
  useEffect(() => {
    load();
  }, [load]);
  const qrDue = data && data.bill.status !== "Void" && data.settings.upiId ? Math.max(Math.round((data.bill.total - data.bill.paid) * 100) / 100, 0) : 0;
  useEffect(() => {
    if (!qrDue) return setQr("");
    let live = true;
    upiQr(data.settings, qrDue, data.bill.billNo).then((u) => live && setQr(u)).catch(() => live && setQr(""));
    return () => {
      live = false;
    };
  }, [qrDue, data]);
  if (!data) return <div className="p-6 text-sm text-muted-foreground">Loading…</div>;
  const { bill, settings } = data;
  const due = Math.max(bill.total - bill.paid, 0);

  const addPayment = async () => {
    try {
      await api.post(`/bills/${id}/payment`, { method: pay.method, amount: Number(pay.amount) });
      toast.success("Payment recorded");
      setPay(null);
      load();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };
  const upiReceived = async () => {
    setSaving(true);
    try {
      await api.post(`/bills/${id}/payment`, { method: "UPI", amount: due, ref: upi.ref });
      toast.success(`${rupees(due)} by UPI recorded. ${bill.billNo} is paid.`);
      setUpi(null);
      load();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setSaving(false);
    }
  };
  const print = () => printInvoice(bill, settings).catch(() => toast.error("Couldn’t open the print view"));
  const voidIt = async () => {
    const reason = await promptDialog({ title: "Void this bill?", description: "It stays on record but stops counting in revenue. Why is it being voided?", placeholder: "Reason", confirmText: "Void bill", destructive: true });
    if (reason === null) return;
    try {
      await api.post(`/bills/${id}/void`, { reason });
      toast.success("Bill voided");
      load();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };
  const waText = [
    `${settings.salonName || "Your bill"} - ${bill.billNo}`,
    ...bill.items.map((i) => `${i.name}${i.qty > 1 ? ` x${i.qty}` : ""}: ${rupees(i.price * i.qty)}`),
    ...(bill.discount ? [`Discount: -${rupees(bill.discount)}`] : []),
    ...(bill.tax ? [`GST: ${rupees(bill.tax)}`] : []),
    `Total: ${rupees(bill.total)}`,
    due > 0 ? `Due: ${rupees(due)}` : "Paid in full. Thank you!",
    ...(due > 0 && settings.upiId ? [`Pay by UPI to ${settings.upiId} (${upiPayee(settings)})`] : []),
  ].join("\n");
  const waPhone = String(bill.customerPhone || "").replace(/\D/g, "");
  const waNumber = waPhone.length === 10 ? `91${waPhone}` : waPhone;

  return (
    <div className="space-y-4 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <PageHeader icon={Receipt} title={bill.billNo} subtitle={`${bill.customerName} · ${dateOnly(bill.date)}`} back="/salon/billing" />
        <div className="flex flex-wrap gap-2">
          {due > 0 && bill.status !== "Void" && <Button onClick={() => setPay({ method: "Cash", amount: due })}><IndianRupee className="mr-1 h-4 w-4" /> Record payment</Button>}
          {waNumber && <Button variant="outline" asChild><a href={`https://wa.me/${waNumber}?text=${encodeURIComponent(waText)}`} target="_blank" rel="noreferrer"><MessageCircle className="mr-1 h-4 w-4" /> WhatsApp</a></Button>}
          <Button variant="outline" onClick={print}><Printer className="mr-1 h-4 w-4" /> Print invoice</Button>
          {level === "super" && bill.status !== "Void" && <Button variant="ghost" className="text-red-600" onClick={voidIt}><Ban className="mr-1 h-4 w-4" /> Void</Button>}
        </div>
      </div>
      {qr && (
        <Card className="mx-auto max-w-md border-brand/40 print:hidden">
          <CardContent className="flex flex-col items-center gap-2 p-5 text-center">
            <p className="flex items-center gap-2 font-medium"><QrCode className="h-4 w-4 text-brand" /> Customer scans to pay</p>
            <img src={qr} alt={`UPI QR for ${rupees(due)}`} className="h-56 w-56 rounded-md border border-border bg-white p-1" />
            <p className="text-2xl font-semibold">{rupees(due)}</p>
            <p className="text-xs text-muted-foreground">to {upiPayee(settings)} · {settings.upiId}</p>
            <Button className="mt-1 w-full" onClick={() => setUpi({ ref: "" })}><CheckCircle2 className="mr-1 h-4 w-4" /> UPI received, mark paid</Button>
            <p className="text-xs text-muted-foreground">Only tap this once the money shows on the salon’s phone or speaker. A customer’s screen alone isn’t proof.</p>
          </CardContent>
        </Card>
      )}
      <Card className="mx-auto max-w-md print:border-0 print:shadow-none">
        <CardContent className="space-y-3 p-5 text-sm">
          <div className="text-center">
            <p className="text-lg font-semibold">{settings.salonName || "Salon"}</p>
            {settings.address && <p className="text-xs text-muted-foreground">{settings.address}</p>}
            {settings.phone && <p className="text-xs text-muted-foreground">{settings.phone}</p>}
            {settings.gstin && <p className="text-xs text-muted-foreground">GSTIN {settings.gstin}</p>}
          </div>
          <div className="flex justify-between border-y border-dashed border-border py-2 text-xs">
            <span>{bill.billNo}<br />{dateOnly(bill.date)} {timeOf(bill.date)}</span>
            <span className="text-right">{bill.customerName}<br />{bill.customerPhone}</span>
          </div>
          {bill.status === "Void" && <p className="rounded bg-red-50 p-2 text-center text-xs font-medium text-red-700">VOID{bill.voidReason ? ` - ${bill.voidReason}` : ""}</p>}
          <div className="space-y-1">
            {bill.items.map((i, k) => (
              <div key={k} className="flex justify-between gap-2">
                <span>{i.name}{i.qty > 1 ? ` × ${i.qty}` : ""}{i.staffName && <span className="block text-xs text-muted-foreground">{i.staffName}</span>}</span>
                <span>{rupees(i.price * i.qty)}</span>
              </div>
            ))}
          </div>
          <div className="space-y-1 border-t border-dashed border-border pt-2">
            <div className="flex justify-between"><span>Subtotal</span><span>{rupees(bill.subtotal)}</span></div>
            {bill.discount > 0 && <div className="flex justify-between"><span>Discount</span><span>- {rupees(bill.discount)}</span></div>}
            {bill.tax > 0 && <><div className="flex justify-between"><span>CGST ({bill.taxPercent / 2}%)</span><span>{rupees(bill.tax / 2)}</span></div><div className="flex justify-between"><span>SGST ({bill.taxPercent / 2}%)</span><span>{rupees(bill.tax / 2)}</span></div></>}
            <div className="flex justify-between text-base font-semibold"><span>Total</span><span>{rupees(bill.total)}</span></div>
            {bill.payments.map((p, k) => <div key={k} className="flex justify-between text-xs text-muted-foreground"><span>Paid by {p.method} · {dateOnly(p.at)}{p.ref ? ` · Ref ${p.ref}` : ""}{p.by ? ` · ${p.by}` : ""}</span><span>{rupees(p.amount)}</span></div>)}
            {due > 0 && bill.status !== "Void" && <div className="flex justify-between font-medium text-red-600"><span>Balance due</span><span>{rupees(due)}</span></div>}
          </div>
          {bill.notes && <p className="text-xs text-muted-foreground">{bill.notes}</p>}
          {settings.billFooter && <p className="pt-2 text-center text-xs text-muted-foreground">{settings.billFooter}</p>}
          <p className="text-center print:hidden"><Pill className={STATUS_CLS[bill.status]}>{bill.status}</Pill></p>
        </CardContent>
      </Card>
      <Dialog open={!!upi} onOpenChange={(o) => !o && setUpi(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>{rupees(due)} received by UPI?</DialogTitle><DialogDescription>Check the salon’s phone, bank app or speaker first. This marks {bill.billNo} as paid.</DialogDescription></DialogHeader>
          {upi && (
            <div className="grid gap-3">
              <Field label="UPI reference (optional)"><Input value={upi.ref} maxLength={40} onChange={(e) => setUpi({ ref: e.target.value })} placeholder="e.g. last 4–6 digits of the UTR" /></Field>
              <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setUpi(null)}>Not yet</Button><Button disabled={saving} onClick={upiReceived}>Yes, mark paid</Button></div>
            </div>
          )}
        </DialogContent>
      </Dialog>
      <Dialog open={!!pay} onOpenChange={(o) => !o && setPay(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Record a payment</DialogTitle><DialogDescription>{rupees(due)} is due on {bill.billNo}.</DialogDescription></DialogHeader>
          {pay && (
            <div className="grid gap-3">
              <div className="grid grid-cols-2 gap-2">
                <Field label="Paid by"><NativeSelect value={pay.method} onChange={(v) => setPay({ ...pay, method: v })}>{PAYMENT_METHODS.map((m) => <option key={m}>{m}</option>)}</NativeSelect></Field>
                <Field label="Amount"><Input type="number" min="0" value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} /></Field>
              </div>
              <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setPay(null)}>Cancel</Button><Button onClick={addPayment}>Save</Button></div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

const Billing = () => (
  <LevelRoute allow={["super", "admin"]}>
    <BillsList />
  </LevelRoute>
);
export const BillPage = () => (
  <LevelRoute allow={["super", "admin"]}>
    <BillView />
  </LevelRoute>
);
export default Billing;
