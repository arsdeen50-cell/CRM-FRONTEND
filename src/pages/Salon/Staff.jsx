import React, { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { UserCog, Plus, Pencil, Trash2, KeyRound, Copy } from "lucide-react";
import PageHeader, { Pill } from "@/components/crm/PageHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { confirmDialog } from "@/components/ui/app-dialogs";
import { api, useLevel, Field, NativeSelect, rupees, WEEKDAYS, STAFF_ROLES, STAFF_COLORS, LevelRoute } from "./salonShared";

const errMsg = (e, f = "Something went wrong") => e?.response?.data?.message || f;

// Shows a new sign-in once, so it can be passed on in person
export const CredentialsDialog = ({ creds, onClose }) => (
  <Dialog open={!!creds} onOpenChange={(o) => !o && onClose()}>
    <DialogContent className="max-w-sm">
      <DialogHeader><DialogTitle>Login ready</DialogTitle><DialogDescription>Shown only once. Share it in person; they’ll choose their own password when they first sign in.</DialogDescription></DialogHeader>
      {creds && (
        <div className="space-y-2 text-sm">
          <p>Sign in as: <span className="font-mono font-medium">{creds.signIn}</span></p>
          <p>Temporary password: <span className="font-mono font-medium">{creds.temporaryPassword}</span></p>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => navigator.clipboard.writeText(`Sign in: ${creds.signIn}\nTemporary password: ${creds.temporaryPassword}\n${window.location.origin}/login`).then(() => toast.success("Copied"))}><Copy className="mr-1 h-4 w-4" /> Copy</Button>
            <Button onClick={onClose}>Done</Button>
          </div>
        </div>
      )}
    </DialogContent>
  </Dialog>
);

const StaffPage = () => {
  const level = useLevel();
  const isSuper = level === "super";
  const [staff, setStaff] = useState(null);
  const [form, setForm] = useState(null);
  const [loginFor, setLoginFor] = useState(null);
  const [creds, setCreds] = useState(null);
  const load = useCallback(() => api.get("/staff", { all: "1" }).then((d) => setStaff(d.staff || [])).catch((e) => { setStaff([]); toast.error(errMsg(e)); }), []);
  useEffect(() => {
    load();
  }, [load]);

  const blank = () => ({ name: "", role: "Hairstylist", phone: "", email: "", color: STAFF_COLORS[(staff?.length || 0) % STAFF_COLORS.length], workingDays: [0, 1, 2, 3, 4, 5, 6], startTime: "", endTime: "", notes: "", active: true, commissionPercent: 0, monthlySalary: 0 });
  const save = async () => {
    if (!form.name.trim()) return toast.error("Enter their name");
    const { _id, ...rest } = form;
    const body = Object.fromEntries(Object.entries(rest).filter(([k]) => !["user", "createdAt", "updatedAt", "__v"].includes(k)));
    if (!isSuper) {
      delete body.commissionPercent;
      delete body.monthlySalary;
    }
    try {
      if (_id) await api.put(`/staff/${_id}`, body);
      else await api.post("/staff", body);
      toast.success("Saved");
      setForm(null);
      load();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };
  const remove = async (s) => {
    if (!(await confirmDialog(`Remove ${s.name}? Their login stops working. If they have past appointments they're kept as inactive.`))) return;
    try {
      const d = await api.del(`/staff/${s._id}`);
      toast.success(d.message || "Removed");
      load();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };
  const createLogin = async () => {
    try {
      const d = await api.post(`/staff/${loginFor.staff._id}/login`, { username: loginFor.username.trim(), email: loginFor.email.trim() });
      setLoginFor(null);
      setCreds(d);
      load();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };
  const loginAction = async (s, action) => {
    if (action === "reset" && !(await confirmDialog({ title: "Reset password", description: `Give ${s.name} a new temporary password? Their old one stops working.`, confirmText: "Reset", destructive: false }))) return;
    if (action === "disable" && !(await confirmDialog(`Switch off ${s.name}'s login? They won't be able to sign in until it's switched back on.`))) return;
    try {
      const d = await api.post(`/staff/${s._id}/login/${action}`);
      if (d.temporaryPassword) setCreds(d);
      else toast.success(action === "disable" ? "Login switched off" : "Login switched on");
      load();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  return (
    <div className="space-y-4 p-4 md:p-6">
      <PageHeader icon={UserCog} title="Staff" subtitle="Your team, their working days and their logins. Staff with a login see only their own appointments." back="/">
        <Button onClick={() => setForm(blank())}><Plus className="mr-1 h-4 w-4" /> Add staff</Button>
      </PageHeader>
      {staff === null && <p className="text-sm text-muted-foreground">Loading…</p>}
      {staff?.length === 0 && <Card><CardContent className="p-8 text-center text-sm text-muted-foreground">No staff yet. Add your stylists, beauticians and the rest of the team.</CardContent></Card>}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {(staff || []).map((s) => (
          <Card key={s._id} className={s.active ? "" : "opacity-60"}>
            <CardContent className="space-y-3 p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-full text-sm font-semibold text-white" style={{ background: s.color }}>{s.name.slice(0, 1).toUpperCase()}</span>
                  <div>
                    <p className="font-medium">{s.name} {!s.active && <Pill className="bg-gray-100 text-gray-600">Inactive</Pill>}</p>
                    <p className="text-sm text-muted-foreground">{s.role}{s.phone ? ` · ${s.phone}` : ""}</p>
                  </div>
                </div>
                <div className="flex">
                  <Button size="icon" variant="ghost" title="Edit" onClick={() => setForm({ ...s, joinedOn: s.joinedOn ? String(s.joinedOn).slice(0, 10) : "" })}><Pencil className="h-4 w-4" /></Button>
                  {isSuper && <Button size="icon" variant="ghost" className="text-red-600" title="Remove" onClick={() => remove(s)}><Trash2 className="h-4 w-4" /></Button>}
                </div>
              </div>
              <div className="flex flex-wrap gap-1">
                {WEEKDAYS.map((d, i) => <span key={d} className={`rounded px-1.5 py-0.5 text-[11px] ${s.workingDays?.includes(i) ? "bg-brand/15 text-foreground" : "bg-muted text-muted-foreground line-through"}`}>{d}</span>)}
                {(s.startTime || s.endTime) && <span className="text-[11px] text-muted-foreground">{s.startTime || "open"}–{s.endTime || "close"}</span>}
              </div>
              {isSuper && <p className="text-xs text-muted-foreground">Commission {s.commissionPercent || 0}% · Salary {rupees(s.monthlySalary)}/month</p>}
              <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3 text-sm">
                <KeyRound className="h-4 w-4 text-muted-foreground" />
                {s.user ? (
                  <>
                    <span className="font-mono text-xs">{s.user.username || s.user.email}</span>
                    {s.user.isActive === false ? <Pill className="bg-gray-100 text-gray-600">Off</Pill> : <Pill className="bg-green-100 text-green-700">Active</Pill>}
                    <span className="ml-auto flex gap-1">
                      <Button size="sm" variant="ghost" onClick={() => loginAction(s, "reset")}>Reset</Button>
                      <Button size="sm" variant="ghost" onClick={() => loginAction(s, s.user.isActive === false ? "enable" : "disable")}>{s.user.isActive === false ? "Switch on" : "Switch off"}</Button>
                    </span>
                  </>
                ) : (
                  <>
                    <span className="text-muted-foreground">No login</span>
                    {s.active && <Button size="sm" variant="outline" className="ml-auto" onClick={() => setLoginFor({ staff: s, username: s.name.split(/\s+/)[0].toLowerCase().replace(/[^a-z0-9]/g, ""), email: "" })}>Give login</Button>}
                  </>
                )}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Dialog open={!!form} onOpenChange={(o) => !o && setForm(null)}>
        <DialogContent className="max-h-[92vh] max-w-md overflow-y-auto">
          <DialogHeader><DialogTitle>{form?._id ? `Edit ${form.name}` : "Add staff"}</DialogTitle><DialogDescription>Working days decide who shows on the schedule each day.</DialogDescription></DialogHeader>
          {form && (
            <div className="grid gap-3">
              <Field label="Name"><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
              <div className="grid grid-cols-2 gap-2">
                <Field label="Role"><NativeSelect value={form.role} onChange={(v) => setForm({ ...form, role: v })}>{STAFF_ROLES.map((r) => <option key={r}>{r}</option>)}</NativeSelect></Field>
                <Field label="Phone"><Input value={form.phone} inputMode="tel" onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Field>
                <Field label="Email (optional)"><Input value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
                <Field label="Joined on"><Input type="date" value={form.joinedOn || ""} onChange={(e) => setForm({ ...form, joinedOn: e.target.value })} /></Field>
              </div>
              <div className="grid gap-1 text-sm">
                <span className="text-muted-foreground">Works on</span>
                <div className="flex flex-wrap gap-1">
                  {WEEKDAYS.map((d, i) => (
                    <button key={d} type="button" onClick={() => setForm({ ...form, workingDays: form.workingDays.includes(i) ? form.workingDays.filter((x) => x !== i) : [...form.workingDays, i].sort() })} className={`rounded-md border px-2 py-1 text-xs ${form.workingDays.includes(i) ? "border-brand bg-brand/15" : "border-border text-muted-foreground"}`}>{d}</button>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Field label="Starts (blank = salon opening)"><Input type="time" value={form.startTime} onChange={(e) => setForm({ ...form, startTime: e.target.value })} /></Field>
                <Field label="Ends (blank = closing)"><Input type="time" value={form.endTime} onChange={(e) => setForm({ ...form, endTime: e.target.value })} /></Field>
              </div>
              <div className="grid gap-1 text-sm">
                <span className="text-muted-foreground">Colour on the schedule</span>
                <div className="flex flex-wrap gap-2">{STAFF_COLORS.map((c) => <button key={c} type="button" title={c} onClick={() => setForm({ ...form, color: c })} className={`h-6 w-6 rounded-full ${form.color === c ? "ring-2 ring-foreground ring-offset-2" : ""}`} style={{ background: c }} />)}</div>
              </div>
              {isSuper && (
                <div className="grid grid-cols-2 gap-2 rounded-md bg-muted/50 p-2">
                  <Field label="Commission %"><Input type="number" min="0" max="100" value={form.commissionPercent} onChange={(e) => setForm({ ...form, commissionPercent: Number(e.target.value) })} /></Field>
                  <Field label="Monthly salary (₹)"><Input type="number" min="0" value={form.monthlySalary} onChange={(e) => setForm({ ...form, monthlySalary: Number(e.target.value) })} /></Field>
                  <p className="col-span-2 text-xs text-muted-foreground">Only you (Super Admin) can see pay.</p>
                </div>
              )}
              <Field label="Notes"><Textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
              {form._id && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} /> Currently working here</label>}
              <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setForm(null)}>Cancel</Button><Button onClick={save}>Save</Button></div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!loginFor} onOpenChange={(o) => !o && setLoginFor(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Login for {loginFor?.staff.name}</DialogTitle><DialogDescription>A username is enough. Add an email only if they want password-reset emails.</DialogDescription></DialogHeader>
          {loginFor && (
            <div className="grid gap-3">
              <Field label="Username"><Input value={loginFor.username} onChange={(e) => setLoginFor({ ...loginFor, username: e.target.value.toLowerCase() })} placeholder="e.g. firstname" /></Field>
              <Field label="Email (optional)"><Input value={loginFor.email} onChange={(e) => setLoginFor({ ...loginFor, email: e.target.value })} /></Field>
              <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setLoginFor(null)}>Cancel</Button><Button onClick={createLogin}>Create login</Button></div>
            </div>
          )}
        </DialogContent>
      </Dialog>
      <CredentialsDialog creds={creds} onClose={() => setCreds(null)} />
    </div>
  );
};

const Staff = () => (
  <LevelRoute allow={["super", "admin"]}>
    <StaffPage />
  </LevelRoute>
);
export default Staff;
