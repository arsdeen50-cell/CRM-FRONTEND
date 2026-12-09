import React, { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Scissors, Plus, Pencil, Trash2 } from "lucide-react";
import PageHeader, { Pill } from "@/components/crm/PageHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { confirmDialog } from "@/components/ui/app-dialogs";
import { api, useLevel, Field, NativeSelect, rupees, minutesLabel, SERVICE_CATEGORIES, STAFF_ROLES, LevelRoute } from "./salonShared";

const errMsg = (e, f = "Something went wrong") => e?.response?.data?.message || f;

/* The service menu. Everyone in the salon admin team can see it; only the Super Admin sets services and prices. */
const ServicesPage = () => {
  const level = useLevel();
  const canEdit = level === "super";
  const [services, setServices] = useState([]);
  const [form, setForm] = useState(null);
  const load = useCallback(() => api.get("/services", { all: canEdit ? "1" : undefined }).then((d) => setServices(d.services || [])).catch((e) => toast.error(errMsg(e))), [canEdit]);
  useEffect(() => {
    load();
  }, [load]);

  const save = async () => {
    if (!form.name.trim()) return toast.error("Give the service a name");
    const body = { ...form, price: Number(form.price) || 0, durationMin: Number(form.durationMin) || 30 };
    try {
      if (form._id) await api.put(`/services/${form._id}`, body);
      else await api.post("/services", body);
      toast.success("Service saved");
      setForm(null);
      load();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };
  const remove = async (s) => {
    if (!(await confirmDialog(`Delete "${s.name}"? If it's on past appointments it's switched off instead.`))) return;
    try {
      const d = await api.del(`/services/${s._id}`);
      toast.success(d.message || "Deleted");
      load();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  const byCat = services.reduce((m, s) => ((m[s.category] = m[s.category] || []).push(s), m), {});
  return (
    <div className="space-y-4 p-4 md:p-6">
      <PageHeader icon={Scissors} title="Services & prices" subtitle={canEdit ? "The menu used for booking and billing." : "The menu used for booking and billing. Only the Super Admin can change it."} back="/">
        {canEdit && <Button onClick={() => setForm({ name: "", category: "Hair", durationMin: 30, price: 0, staffRoles: [], description: "", active: true })}><Plus className="mr-1 h-4 w-4" /> Add service</Button>}
      </PageHeader>
      {services.length === 0 && <Card><CardContent className="p-8 text-center text-sm text-muted-foreground">{canEdit ? "No services yet. Add your menu to start booking." : "No services yet."}</CardContent></Card>}
      <div className="grid gap-4 md:grid-cols-2">
        {Object.entries(byCat).map(([cat, list]) => (
          <Card key={cat}>
            <CardContent className="p-0">
              <p className="border-b border-border p-3 font-medium">{cat}</p>
              {list.map((s) => (
                <div key={s._id} className={`flex items-center justify-between gap-2 border-b border-border p-3 text-sm last:border-0 ${s.active ? "" : "opacity-50"}`}>
                  <div className="min-w-0">
                    <p className="font-medium">{s.name} {!s.active && <Pill className="bg-gray-100 text-gray-600">Off</Pill>}</p>
                    <p className="truncate text-xs text-muted-foreground">{minutesLabel(s.durationMin)}{s.staffRoles?.length ? ` · ${s.staffRoles.join(", ")}` : ""}{s.description ? ` · ${s.description}` : ""}</p>
                  </div>
                  <div className="flex items-center gap-1">
                    <span className="mr-2 whitespace-nowrap font-medium">{rupees(s.price)}</span>
                    {canEdit && <Button size="icon" variant="ghost" title="Edit" onClick={() => setForm({ ...s })}><Pencil className="h-4 w-4" /></Button>}
                    {canEdit && <Button size="icon" variant="ghost" className="text-red-600" title="Delete" onClick={() => remove(s)}><Trash2 className="h-4 w-4" /></Button>}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        ))}
      </div>
      <Dialog open={!!form} onOpenChange={(o) => !o && setForm(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>{form?._id ? "Edit service" : "Add service"}</DialogTitle><DialogDescription>Price and time are used when booking and billing.</DialogDescription></DialogHeader>
          {form && (
            <div className="grid gap-3">
              <Field label="Name"><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Haircut" /></Field>
              <div className="grid grid-cols-3 gap-2">
                <Field label="Category"><NativeSelect value={form.category} onChange={(v) => setForm({ ...form, category: v })}>{SERVICE_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</NativeSelect></Field>
                <Field label="Minutes"><Input type="number" min="5" step="5" value={form.durationMin} onChange={(e) => setForm({ ...form, durationMin: e.target.value })} /></Field>
                <Field label="Price (₹)"><Input type="number" min="0" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} /></Field>
              </div>
              <div className="grid gap-1 text-sm">
                <span className="text-muted-foreground">Usually done by</span>
                <div className="flex flex-wrap gap-2">
                  {STAFF_ROLES.filter((r) => r !== "Receptionist").map((r) => (
                    <label key={r} className="flex items-center gap-1 rounded-md border border-border px-2 py-1">
                      <input type="checkbox" checked={form.staffRoles?.includes(r)} onChange={() => setForm({ ...form, staffRoles: form.staffRoles?.includes(r) ? form.staffRoles.filter((x) => x !== r) : [...(form.staffRoles || []), r] })} /> {r}
                    </label>
                  ))}
                </div>
              </div>
              <Field label="Description (optional)"><Textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} /> Available for booking</label>
              <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setForm(null)}>Cancel</Button><Button onClick={save}>Save</Button></div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

const Services = () => (
  <LevelRoute allow={["super", "admin"]}>
    <ServicesPage />
  </LevelRoute>
);
export default Services;
