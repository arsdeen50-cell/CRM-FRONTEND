import React, { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Settings, Plus, ShieldCheck, MapPin, LocateFixed, QrCode } from "lucide-react";
import PageHeader, { Pill } from "@/components/crm/PageHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { confirmDialog } from "@/components/ui/app-dialogs";
import { CredentialsDialog } from "./Staff";
import { api, Field, NativeSelect, refreshSalonMe, LevelRoute, useLevel } from "./salonShared";

const errMsg = (e, f = "Something went wrong") => e?.response?.data?.message || f;

/* Super Admin (or an Admin they allowed): salon details, opening hours, GST, bill numbering, UPI, location.
   The Admins list stays Super Admin only. */
const SettingsPage = () => {
  const isSuper = useLevel() === "super";
  const [s, setS] = useState(null);
  const [admins, setAdmins] = useState([]);
  const [adding, setAdding] = useState(null);
  const [creds, setCreds] = useState(null);
  const loadAdmins = useCallback(() => api.get("/admins").then((d) => setAdmins(d.admins || [])).catch((e) => toast.error(errMsg(e))), []);
  useEffect(() => {
    api.get("/me").then((d) => setS(d.settings)).catch((e) => toast.error(errMsg(e)));
    if (isSuper) loadAdmins();
  }, [loadAdmins, isSuper]);

  const [locating, setLocating] = useState(false);
  const useHere = () => {
    if (!navigator.geolocation) return toast.error("This browser can’t share its location");
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setLocating(false);
        setS((x) => ({ ...x, geoLat: Number(p.coords.latitude.toFixed(6)), geoLng: Number(p.coords.longitude.toFixed(6)) }));
        toast.success(`Location found (accurate to about ${Math.round(p.coords.accuracy)} m). Tap Save settings.`);
      },
      (err) => {
        setLocating(false);
        toast.error(err.code === 1 ? "Location is blocked for this site. Allow it in the browser settings." : "Couldn’t get the location. Try again near a window.");
      },
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 },
    );
  };
  const save = async () => {
    try {
      const d = await api.put("/settings", s);
      setS(d.settings);
      refreshSalonMe();
      toast.success("Settings saved");
    } catch (e) {
      toast.error(errMsg(e));
    }
  };
  const addAdmin = async () => {
    try {
      const d = await api.post("/admins", adding);
      setAdding(null);
      setCreds(d);
      loadAdmins();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };
  const act = async (a, action) => {
    if (action === "disable" && !(await confirmDialog(`Switch off ${a.fullname}'s login? They won't be able to sign in.`))) return;
    if (action === "allow-settings" && !(await confirmDialog({ title: "Allow settings", description: `Let ${a.fullname} change salon settings, including the UPI ID that customers pay? You’ll get an alert whenever an Admin changes the UPI ID.`, confirmText: "Allow", destructive: false }))) return;
    if (action === "reset" && !(await confirmDialog({ title: "Reset password", description: `Give ${a.fullname} a new temporary password?`, confirmText: "Reset", destructive: false }))) return;
    try {
      const d = await api.post(`/admins/${a._id}/${action}`);
      if (d.temporaryPassword) setCreds(d);
      else toast.success("Done");
      loadAdmins();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  if (!s) return <div className="p-6 text-sm text-muted-foreground">Loading…</div>;
  const set = (k, v) => setS({ ...s, [k]: v });
  return (
    <div className="space-y-4 p-4 md:p-6">
      <PageHeader icon={Settings} title="Salon settings" subtitle={isSuper ? "Only you and Admins you allow can change these." : "The Super Admin has allowed you to change these."} back="/" />
      <Card>
        <CardContent className="grid gap-3 p-4 md:grid-cols-2">
          <Field label="Salon name (on bills)"><Input value={s.salonName} onChange={(e) => set("salonName", e.target.value)} /></Field>
          <Field label="Phone (on bills)"><Input value={s.phone} onChange={(e) => set("phone", e.target.value)} /></Field>
          <Field label="Address (on bills)" className="md:col-span-2"><Input value={s.address} onChange={(e) => set("address", e.target.value)} /></Field>
          <Field label="Opens"><Input type="time" value={s.openTime} onChange={(e) => set("openTime", e.target.value)} /></Field>
          <Field label="Closes"><Input type="time" value={s.closeTime} onChange={(e) => set("closeTime", e.target.value)} /></Field>
          <Field label="GST on bills (%)"><NativeSelect value={String(s.taxPercent)} onChange={(v) => set("taxPercent", Number(v))}>{[0, 5, 12, 18].map((t) => <option key={t} value={t}>{t === 0 ? "No GST" : `${t}%`}</option>)}</NativeSelect></Field>
          <Field label="GSTIN"><Input value={s.gstin} onChange={(e) => set("gstin", e.target.value.toUpperCase())} /></Field>
          <Field label="Bill number prefix"><Input value={s.billPrefix} onChange={(e) => set("billPrefix", e.target.value)} /></Field>
          <Field label="Line at the bottom of bills"><Input value={s.billFooter} onChange={(e) => set("billFooter", e.target.value)} /></Field>
          <div className="mt-2 md:col-span-2">
            <p className="flex items-center gap-2 font-medium"><QrCode className="h-4 w-4 text-brand" /> UPI payments</p>
            <p className="text-xs text-muted-foreground">Each bill shows a QR with its exact amount, for any UPI app. Money goes straight to this UPI ID. The CRM can’t see it arrive, so staff mark the bill paid once the phone or speaker confirms it.</p>
          </div>
          <Field label="UPI ID"><Input value={s.upiId || ""} onChange={(e) => set("upiId", e.target.value.trim())} placeholder="e.g. yourname@okhdfcbank" autoCapitalize="none" spellCheck={false} /></Field>
          <Field label="Name customers see when paying"><Input value={s.upiName || ""} maxLength={50} onChange={(e) => set("upiName", e.target.value)} placeholder={s.salonName || "Salon name"} /></Field>
          <div className="flex justify-end md:col-span-2"><Button onClick={save}>Save settings</Button></div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="grid gap-3 p-4 md:grid-cols-2">
          <div className="md:col-span-2">
            <p className="flex items-center gap-2 font-medium"><MapPin className="h-4 w-4 text-brand" /> Attendance location</p>
            <p className="text-xs text-muted-foreground">Staff punch in with a selfie. Punches further than this from the salon are flagged and you get an alert. Stand inside the salon and tap the button to set it.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2 md:col-span-2">
            <Button type="button" variant="outline" disabled={locating} onClick={useHere}><LocateFixed className="mr-1 h-4 w-4" /> {locating ? "Finding you…" : "Use this phone’s location"}</Button>
            {Number.isFinite(s.geoLat) && s.geoLat !== null ? (
              <>
                <a className="text-sm text-brand underline" href={`https://www.google.com/maps?q=${s.geoLat},${s.geoLng}`} target="_blank" rel="noreferrer">Check on map</a>
                <span className="text-xs text-muted-foreground">{Number(s.geoLat).toFixed(5)}, {Number(s.geoLng).toFixed(5)}</span>
                <Button type="button" size="sm" variant="ghost" onClick={() => setS({ ...s, geoLat: null, geoLng: null })}>Clear</Button>
              </>
            ) : <span className="text-sm text-amber-700">Not set yet: punches can’t be checked against the salon.</span>}
          </div>
          <Field label="Allowed distance (metres)"><Input type="number" min="30" max="2000" value={s.geoRadius ?? 100} onChange={(e) => set("geoRadius", e.target.value)} /></Field>
          <Field label="Late after opening by (minutes)"><Input type="number" min="0" max="120" value={s.graceMinutes ?? 15} onChange={(e) => set("graceMinutes", e.target.value)} /></Field>
          <div className="flex justify-end md:col-span-2"><Button onClick={save}>Save settings</Button></div>
        </CardContent>
      </Card>

      {isSuper && <Card>
        <CardContent className="p-0">
          <div className="flex items-center justify-between border-b border-border p-3">
            <div>
              <p className="flex items-center gap-2 font-medium"><ShieldCheck className="h-4 w-4 text-brand" /> Admins</p>
              <p className="text-xs text-muted-foreground">Admins run the day: bookings, customers, staff and billing. They can’t see revenue or reports, delete records, change prices or see staff pay. They can change settings only if you allow it.</p>
            </div>
            <Button size="sm" onClick={() => setAdding({ fullname: "", username: "", email: "", phone: "" })}><Plus className="mr-1 h-4 w-4" /> Add admin</Button>
          </div>
          {admins.map((a) => (
            <div key={a._id} className="flex flex-wrap items-center justify-between gap-2 border-b border-border p-3 text-sm last:border-0">
              <div>
                <p className="font-medium">{a.fullname} {a.isMe && <span className="text-xs text-muted-foreground">(you)</span>}</p>
                <p className="text-xs text-muted-foreground">{a.username || a.email}</p>
              </div>
              <div className="flex items-center gap-2">
                <Pill className={a.level === "Super Admin" ? "bg-brand/15" : "bg-muted"}>{a.level}</Pill>
                {a.isActive === false && <Pill className="bg-gray-100 text-gray-600">Off</Pill>}
                {a.level === "Admin" && (a.salonPerms || []).includes("settings") && <Pill className="bg-amber-100 text-amber-800">Can change settings</Pill>}
                {a.level === "Admin" && (
                  <>
                    <Button size="sm" variant="ghost" onClick={() => act(a, (a.salonPerms || []).includes("settings") ? "deny-settings" : "allow-settings")}>{(a.salonPerms || []).includes("settings") ? "Remove settings" : "Allow settings"}</Button>
                    <Button size="sm" variant="ghost" onClick={() => act(a, "reset")}>Reset password</Button>
                    <Button size="sm" variant="ghost" onClick={() => act(a, a.isActive === false ? "enable" : "disable")}>{a.isActive === false ? "Switch on" : "Switch off"}</Button>
                  </>
                )}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>}

      <Dialog open={!!adding} onOpenChange={(o) => !o && setAdding(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Add an admin</DialogTitle><DialogDescription>They’ll sign in with the username or email and pick their own password the first time.</DialogDescription></DialogHeader>
          {adding && (
            <div className="grid gap-3">
              <Field label="Name"><Input value={adding.fullname} onChange={(e) => setAdding({ ...adding, fullname: e.target.value })} /></Field>
              <Field label="Username"><Input value={adding.username} onChange={(e) => setAdding({ ...adding, username: e.target.value.toLowerCase() })} /></Field>
              <Field label="Email (optional)"><Input value={adding.email} onChange={(e) => setAdding({ ...adding, email: e.target.value })} /></Field>
              <Field label="Phone (optional)"><Input value={adding.phone} inputMode="tel" onChange={(e) => setAdding({ ...adding, phone: e.target.value })} /></Field>
              <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setAdding(null)}>Cancel</Button><Button onClick={addAdmin}>Create login</Button></div>
            </div>
          )}
        </DialogContent>
      </Dialog>
      <CredentialsDialog creds={creds} onClose={() => setCreds(null)} />
    </div>
  );
};

const SalonSettings = () => (
  <LevelRoute allow={["super"]} perm="settings" text="Settings are only for the Super Admin and Admins they allow.">
    <SettingsPage />
  </LevelRoute>
);
export default SalonSettings;
