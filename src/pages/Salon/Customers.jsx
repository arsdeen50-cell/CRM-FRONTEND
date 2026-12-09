import React, { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { Users, Plus, Search, Phone, Pencil, Trash2 } from "lucide-react";
import PageHeader, { Pill } from "@/components/crm/PageHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { confirmDialog } from "@/components/ui/app-dialogs";
import { api, useLevel, Field, NativeSelect, rupees, timeOf, STATUS_CLS, LevelRoute } from "./salonShared";

const errMsg = (e, f = "Something went wrong") => e?.response?.data?.message || f;
const dateOnly = (d) => (d ? new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—");
const toInputDate = (d) => (d ? new Date(d).toISOString().slice(0, 10) : "");

export const CustomerForm = ({ customer, onClose, onSaved }) => {
  const [form, setForm] = useState(null);
  useEffect(() => {
    setForm(customer ? { name: "", phone: "", email: "", gender: "", allergies: "", notes: "", source: "", ...customer, birthday: toInputDate(customer.birthday) } : null);
  }, [customer]);
  if (!form) return null;
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const save = async () => {
    if (!form.name.trim()) return toast.error("Enter the customer's name");
    const body = { name: form.name, phone: form.phone, email: form.email, gender: form.gender, birthday: form.birthday || null, allergies: form.allergies, notes: form.notes, source: form.source };
    try {
      const d = form._id ? await api.put(`/customers/${form._id}`, body) : await api.post("/customers", body);
      toast.success("Customer saved");
      onSaved?.(d.customer);
    } catch (e) {
      toast.error(errMsg(e));
    }
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] max-w-md overflow-y-auto">
        <DialogHeader><DialogTitle>{form._id ? "Edit customer" : "Add customer"}</DialogTitle><DialogDescription>Phone numbers must be unique, so the same person isn’t added twice.</DialogDescription></DialogHeader>
        <div className="grid gap-3">
          <Field label="Name"><Input value={form.name} onChange={(e) => set("name", e.target.value)} /></Field>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Phone"><Input value={form.phone} inputMode="tel" onChange={(e) => set("phone", e.target.value)} /></Field>
            <Field label="Email"><Input value={form.email} onChange={(e) => set("email", e.target.value)} /></Field>
            <Field label="Gender"><NativeSelect value={form.gender} onChange={(v) => set("gender", v)}><option value="">—</option><option>Female</option><option>Male</option><option>Other</option></NativeSelect></Field>
            <Field label="Birthday"><Input type="date" value={form.birthday} onChange={(e) => set("birthday", e.target.value)} /></Field>
          </div>
          <Field label="How they found us"><Input value={form.source} onChange={(e) => set("source", e.target.value)} placeholder="Instagram, referral, walk-in…" /></Field>
          <Field label="Allergies / skin sensitivities"><Input value={form.allergies} onChange={(e) => set("allergies", e.target.value)} /></Field>
          <Field label="Notes"><Textarea rows={3} value={form.notes} onChange={(e) => set("notes", e.target.value)} placeholder="Hair colour formula, preferences…" /></Field>
          <div className="flex justify-end gap-2"><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={save}>Save</Button></div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

const CustomersList = () => {
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [customers, setCustomers] = useState([]);
  const [editing, setEditing] = useState(null);
  const load = useCallback(() => api.get("/customers", { q: q.trim() || undefined }).then((d) => setCustomers(d.customers || [])).catch((e) => toast.error(errMsg(e))), [q]);
  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);
  return (
    <div className="space-y-4 p-4 md:p-6">
      <PageHeader icon={Users} title="Customers" subtitle="Everyone who has booked or been billed, with their visit history." back="/">
        <Button onClick={() => setEditing({})}><Plus className="mr-1 h-4 w-4" /> Add customer</Button>
      </PageHeader>
      <div className="relative max-w-sm">
        <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
        <Input className="pl-8" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name or phone" />
      </div>
      <Card>
        <CardContent className="overflow-x-auto p-0">
          <Table>
            <TableHeader><TableRow><TableHead>Name</TableHead><TableHead>Phone</TableHead><TableHead>Visits</TableHead><TableHead>Last visit</TableHead><TableHead>Notes</TableHead></TableRow></TableHeader>
            <TableBody>
              {customers.length === 0 && <TableRow><TableCell colSpan={5} className="py-10 text-center text-muted-foreground">{q ? "No match." : "No customers yet. They're added automatically when you book or bill someone new."}</TableCell></TableRow>}
              {customers.map((c) => (
                <TableRow key={c._id} className="cursor-pointer" onClick={() => navigate(`/salon/customers/${c._id}`)}>
                  <TableCell className="font-medium">{c.name}</TableCell>
                  <TableCell className="text-sm">{c.phone || "—"}</TableCell>
                  <TableCell className="text-sm">{c.visits}</TableCell>
                  <TableCell className="text-sm">{dateOnly(c.lastVisit)}</TableCell>
                  <TableCell className="max-w-[240px] truncate text-sm text-muted-foreground">{c.allergies ? `⚠ ${c.allergies}` : c.notes}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      {editing && <CustomerForm customer={editing} onClose={() => setEditing(null)} onSaved={(c) => { setEditing(null); navigate(`/salon/customers/${c._id}`); }} />}
    </div>
  );
};

export const CustomerDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const level = useLevel();
  const [data, setData] = useState(null);
  const [editing, setEditing] = useState(null);
  const load = useCallback(() => api.get(`/customers/${id}`).then(setData).catch((e) => toast.error(errMsg(e))), [id]);
  useEffect(() => {
    load();
  }, [load]);
  if (!data) return <div className="p-6 text-sm text-muted-foreground">Loading…</div>;
  const { customer, appointments, bills, totalSpent } = data;
  const remove = async () => {
    if (!(await confirmDialog(`Delete ${customer.name}? Their upcoming and cancelled appointments are deleted too. This can't be undone.`))) return;
    try {
      await api.del(`/customers/${id}`);
      toast.success("Customer deleted");
      navigate("/salon/customers");
    } catch (e) {
      toast.error(errMsg(e));
    }
  };
  return (
    <div className="space-y-4 p-4 md:p-6">
      <PageHeader icon={Users} title={customer.name} subtitle={[customer.phone, customer.email].filter(Boolean).join(" · ") || "No contact details"} back="/salon/customers">
        {customer.phone && <Button variant="outline" asChild><a href={`tel:${customer.phone}`}><Phone className="mr-1 h-4 w-4" /> Call</a></Button>}
        <Button variant="outline" onClick={() => setEditing(customer)}><Pencil className="mr-1 h-4 w-4" /> Edit</Button>
        {level === "super" && <Button variant="ghost" className="text-red-600" onClick={remove}><Trash2 className="mr-1 h-4 w-4" /> Delete</Button>}
      </PageHeader>
      <div className="grid gap-3 sm:grid-cols-4">
        <Card><CardContent className="p-3"><p className="text-xs text-muted-foreground">Visits</p><p className="text-xl font-semibold">{appointments.filter((a) => a.status === "Completed").length}</p></CardContent></Card>
        <Card><CardContent className="p-3"><p className="text-xs text-muted-foreground">Total paid</p><p className="text-xl font-semibold">{rupees(totalSpent)}</p></CardContent></Card>
        <Card><CardContent className="p-3"><p className="text-xs text-muted-foreground">Birthday</p><p className="text-xl font-semibold">{customer.birthday ? new Date(customer.birthday).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : "—"}</p></CardContent></Card>
        <Card><CardContent className="p-3"><p className="text-xs text-muted-foreground">Customer since</p><p className="text-xl font-semibold">{dateOnly(customer.createdAt)}</p></CardContent></Card>
      </div>
      {(customer.allergies || customer.notes) && (
        <Card><CardContent className="space-y-1 p-4 text-sm">
          {customer.allergies && <p className="text-red-700 dark:text-red-300">⚠ Allergies: {customer.allergies}</p>}
          {customer.notes && <p className="whitespace-pre-wrap">{customer.notes}</p>}
        </CardContent></Card>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardContent className="p-0">
            <p className="border-b border-border p-3 font-medium">Appointments</p>
            {appointments.length === 0 && <p className="p-4 text-sm text-muted-foreground">None yet.</p>}
            {appointments.map((a) => (
              <div key={a._id} className="flex items-center justify-between gap-2 border-b border-border p-3 text-sm last:border-0">
                <div>
                  <p>{dateOnly(a.start)} · {timeOf(a.start)}</p>
                  <p className="text-muted-foreground">{(a.services || []).map((s) => s.name).join(", ")} · {a.staffName}</p>
                </div>
                <Pill className={STATUS_CLS[a.status]}>{a.status}</Pill>
              </div>
            ))}
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-0">
            <p className="border-b border-border p-3 font-medium">Bills</p>
            {bills.length === 0 && <p className="p-4 text-sm text-muted-foreground">None yet.</p>}
            {bills.map((b) => (
              <button key={b._id} type="button" onClick={() => navigate(`/salon/bills/${b._id}`)} className="flex w-full items-center justify-between gap-2 border-b border-border p-3 text-left text-sm last:border-0 hover:bg-accent">
                <div><p>{b.billNo} · {dateOnly(b.date)}</p><p className="text-muted-foreground">{(b.items || []).map((i) => i.name).join(", ")}</p></div>
                <div className="text-right"><p className="font-medium">{rupees(b.total)}</p><Pill className={STATUS_CLS[b.status]}>{b.status}</Pill></div>
              </button>
            ))}
          </CardContent>
        </Card>
      </div>
      {editing && <CustomerForm customer={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />}
    </div>
  );
};

const Customers = () => (
  <LevelRoute allow={["super", "admin"]}>
    <CustomersList />
  </LevelRoute>
);

export const CustomerDetailPage = () => (
  <LevelRoute allow={["super", "admin"]}>
    <CustomerDetail />
  </LevelRoute>
);

export default Customers;
