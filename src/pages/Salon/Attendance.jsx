import React, { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { CalendarCheck, Camera, ChevronLeft, ChevronRight, LogIn, LogOut, MapPin, RefreshCw } from "lucide-react";
import PageHeader, { Pill } from "@/components/crm/PageHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import axiosInstance from "@/utils/axiosConfig";
import { api, useLevel } from "./salonShared";

const errMsg = (e, f = "Something went wrong") => e?.response?.data?.message || f;
const time = (d) => (d ? new Date(d).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" }) : "");
const localKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const shiftDay = (key, n) => {
  const [y, m, d] = key.split("-").map(Number);
  return localKey(new Date(y, m - 1, d + n));
};
const dayLabel = (key) => {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
};
const hoursBetween = (a, b) => {
  if (!a || !b) return "";
  const min = Math.round((new Date(b) - new Date(a)) / 60000);
  return `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, "0")}m`;
};

const PLACE = {
  inside: { label: "At salon", cls: "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-200" },
  outside: { label: "Away from salon", cls: "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-200" },
  "not-set": { label: "Salon location not set", cls: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200" },
  "no-location": { label: "No location", cls: "bg-amber-100 text-amber-800" },
};
const PlacePill = ({ p }) => (p ? <Pill className={PLACE[p.place]?.cls}>{PLACE[p.place]?.label}{p.place === "outside" && p.distance ? ` · ${p.distance >= 1000 ? `${(p.distance / 1000).toFixed(1)} km` : `${p.distance} m`}` : ""}</Pill> : null);

// Selfies are private: fetch with the login token, show as a blob
const Selfie = ({ id, which, size = 56 }) => {
  const [src, setSrc] = useState("");
  const [big, setBig] = useState(false);
  useEffect(() => {
    let url = "";
    axiosInstance.get(`/v1/salon/attendance/${id}/photo/${which}`, { responseType: "blob" }).then((r) => setSrc((url = URL.createObjectURL(r.data)))).catch(() => setSrc(""));
    return () => url && URL.revokeObjectURL(url);
  }, [id, which]);
  if (!src) return <div className="rounded-md bg-muted" style={{ width: size, height: size }} />;
  return (
    <>
      <button type="button" onClick={() => setBig(true)} title="Open selfie"><img src={src} alt="Selfie" className="rounded-md object-cover" style={{ width: size, height: size }} /></button>
      <Dialog open={big} onOpenChange={setBig}>
        <DialogContent className="max-w-sm p-2"><DialogTitle className="sr-only">Selfie</DialogTitle><img src={src} alt="Selfie" className="w-full rounded-md" /></DialogContent>
      </Dialog>
    </>
  );
};

/* Live camera -> photo, plus the phone's location. Gallery photos aren't possible: the picture comes
   straight from the camera stream. */
const PunchDialog = ({ type, onClose, onDone }) => {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [camErr, setCamErr] = useState("");
  const [shot, setShot] = useState(null); // { blob, url }
  const [loc, setLoc] = useState(null); // { lat, lng, accuracy } | { error }
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    navigator.mediaDevices?.getUserMedia?.({ video: { facingMode: "user", width: { ideal: 720 } }, audio: false })
      .then((stream) => {
        if (!alive) return stream.getTracks().forEach((t) => t.stop());
        streamRef.current = stream;
        if (videoRef.current) videoRef.current.srcObject = stream;
      })
      .catch((e) => setCamErr(e?.name === "NotAllowedError" ? "Camera is blocked for this site. Allow it in the browser settings, then try again." : "Couldn’t open the camera on this device."));
    if (!navigator.mediaDevices?.getUserMedia) setCamErr("This browser can’t open the camera. Use Chrome or Safari on your phone.");
    navigator.geolocation?.getCurrentPosition(
      (p) => alive && setLoc({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy }),
      (e) => alive && setLoc({ error: e.code === 1 ? "Location is blocked for this site. Allow it in the browser settings." : "Couldn’t get your location. Try again." }),
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 },
    );
    return () => {
      alive = false;
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const take = () => {
    const v = videoRef.current;
    if (!v?.videoWidth) return;
    const w = 480;
    const h = Math.round((v.videoHeight / v.videoWidth) * w);
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d");
    ctx.translate(w, 0); // mirror like the preview
    ctx.scale(-1, 1);
    ctx.drawImage(v, 0, 0, w, h);
    c.toBlob((blob) => blob && setShot({ blob, url: URL.createObjectURL(blob) }), "image/jpeg", 0.75);
  };
  const send = async () => {
    if (!shot) return;
    if (!loc || loc.error) return toast.error(loc?.error || "Still finding your location…");
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append("type", type);
      fd.append("lat", loc.lat);
      fd.append("lng", loc.lng);
      fd.append("accuracy", loc.accuracy);
      fd.append("photo", shot.blob, "selfie.jpg");
      const r = await axiosInstance.post("/v1/salon/attendance/punch", fd);
      toast.success(r.data.message);
      onDone();
    } catch (e) {
      toast.error(errMsg(e, "Not saved"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-sm">
        <DialogHeader><DialogTitle>Punch {type}</DialogTitle><DialogDescription>Take a selfie. Your location is checked against the salon.</DialogDescription></DialogHeader>
        <div className="grid gap-3">
          {camErr ? (
            <p className="rounded-md bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">{camErr}</p>
          ) : shot ? (
            <img src={shot.url} alt="Your selfie" className="w-full rounded-lg" />
          ) : (
            <video ref={videoRef} autoPlay playsInline muted className="w-full -scale-x-100 rounded-lg bg-black" />
          )}
          <p className="flex items-center gap-1 text-xs text-muted-foreground"><MapPin className="h-3.5 w-3.5" />{!loc ? "Finding your location…" : loc.error ? <span className="text-red-600">{loc.error}</span> : `Location found (about ${Math.round(loc.accuracy)} m)`}</p>
          <div className="flex justify-end gap-2">
            {shot ? (
              <>
                <Button variant="outline" onClick={() => setShot(null)}><RefreshCw className="mr-1 h-4 w-4" /> Retake</Button>
                <Button onClick={send} disabled={busy || !loc || !!loc.error}>{busy ? "Saving…" : `Punch ${type}`}</Button>
              </>
            ) : (
              <>
                <Button variant="outline" onClick={onClose}>Cancel</Button>
                <Button onClick={take} disabled={!!camErr}><Camera className="mr-1 h-4 w-4" /> Take selfie</Button>
              </>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

const MyPunch = ({ onChange }) => {
  const [me, setMe] = useState(null);
  const [punching, setPunching] = useState(null);
  const load = useCallback(() => api.get("/attendance/me").then(setMe).catch((e) => toast.error(errMsg(e))), []);
  useEffect(() => {
    load();
  }, [load]);
  const r = me?.record;
  return (
    <Card>
      <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex items-center gap-3">
          {r?.hasInPhoto && <Selfie id={r._id} which="in" size={48} />}
          <div>
            <p className="text-sm text-muted-foreground">Today</p>
            <p className="text-lg font-semibold">{!r?.in ? "Not punched in" : !r.out ? `In since ${time(r.in.at)}` : `${time(r.in.at)} – ${time(r.out.at)} · ${hoursBetween(r.in.at, r.out.at)}`}</p>
            <div className="mt-1 flex flex-wrap gap-1"><PlacePill p={r?.in} />{r?.lateMinutes > 0 && <Pill className="bg-amber-100 text-amber-800">Late {r.lateMinutes} min</Pill>}</div>
          </div>
        </div>
        {!r?.in ? (
          <Button size="lg" onClick={() => setPunching("in")}><LogIn className="mr-2 h-5 w-5" /> Punch in</Button>
        ) : !r.out ? (
          <Button size="lg" variant="outline" onClick={() => setPunching("out")}><LogOut className="mr-2 h-5 w-5" /> Punch out</Button>
        ) : (
          <Pill className="bg-green-100 text-green-800">Done for today</Pill>
        )}
      </CardContent>
      {punching && <PunchDialog type={punching} onClose={() => setPunching(null)} onDone={() => { setPunching(null); load(); onChange?.(); }} />}
    </Card>
  );
};

const DayView = ({ refreshKey }) => {
  const [params, setParams] = useSearchParams();
  const today = localKey();
  const day = /^\d{4}-\d{2}-\d{2}$/.test(params.get("day") || "") ? params.get("day") : today;
  const setDay = (d) => setParams(d === today ? {} : { day: d });
  const [data, setData] = useState(null);
  useEffect(() => {
    setData(null);
    api.get("/attendance", { day }).then(setData).catch((e) => toast.error(errMsg(e)));
  }, [day, refreshKey]);
  const rows = data?.rows || [];
  const present = rows.filter((r) => r.record?.in).length;
  const flagged = rows.filter((r) => r.record?.in?.place === "outside" || r.record?.out?.place === "outside").length;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button size="icon" variant="outline" onClick={() => setDay(shiftDay(day, -1))} title="Previous day"><ChevronLeft className="h-4 w-4" /></Button>
        <span className="min-w-[170px] text-center font-semibold">{dayLabel(day)}</span>
        <Button size="icon" variant="outline" disabled={day >= today} onClick={() => setDay(shiftDay(day, 1))} title="Next day"><ChevronRight className="h-4 w-4" /></Button>
        {day !== today && <Button size="sm" variant="ghost" onClick={() => setDay(today)}>Today</Button>}
        <span className="ml-auto text-sm text-muted-foreground">{present} of {rows.length} in{flagged ? ` · ${flagged} flagged` : ""}</span>
      </div>
      {data && !data.locationSet && <p className="rounded-md bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-950 dark:text-amber-200">The salon’s location isn’t set, so punches can’t be checked. The Super Admin can set it in Salon settings.</p>}
      <Card>
        <CardContent className="p-0">
          {!data && <p className="p-4 text-sm text-muted-foreground">Loading…</p>}
          {data && rows.length === 0 && <p className="p-6 text-center text-sm text-muted-foreground">No staff logins yet.</p>}
          {rows.map((row) => {
            const r = row.record;
            return (
              <div key={row.user} className="flex flex-wrap items-center gap-3 border-b border-border p-3 last:border-0">
                <div className="min-w-[140px] flex-1">
                  <p className="font-medium">{row.name}</p>
                  <p className="text-xs text-muted-foreground">{row.role === "manager" ? "Admin" : "Staff"}</p>
                </div>
                {!r?.in ? (
                  <Pill className="bg-gray-100 text-gray-600">{day < today ? "Absent" : "Not in yet"}</Pill>
                ) : (
                  <>
                    <div className="flex items-center gap-2">
                      {r.hasInPhoto && <Selfie id={r._id} which="in" />}
                      <div className="text-sm"><p>In {time(r.in.at)}</p><div className="flex flex-wrap gap-1"><PlacePill p={r.in} />{r.lateMinutes > 0 && <Pill className="bg-amber-100 text-amber-800">Late {r.lateMinutes} min</Pill>}</div></div>
                    </div>
                    <div className="flex items-center gap-2">
                      {r.hasOutPhoto && <Selfie id={r._id} which="out" />}
                      <div className="text-sm">{r.out ? <><p>Out {time(r.out.at)} · {hoursBetween(r.in.at, r.out.at)}</p><PlacePill p={r.out} /></> : <p className="text-muted-foreground">{day < today ? "Didn’t punch out" : "Still in"}</p>}</div>
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
};

const Attendance = () => {
  const level = useLevel();
  const [refreshKey, setRefreshKey] = useState(0);
  return (
    <div className="space-y-4 p-4 md:p-6">
      <PageHeader icon={CalendarCheck} title="Attendance" subtitle={level === "staff" ? "Punch in when you arrive and out when you leave, with a selfie." : "Who came in, when, and from where, with their selfie."} />
      {level !== "super" && <MyPunch onChange={() => setRefreshKey((k) => k + 1)} />}
      {level !== "staff" && <DayView refreshKey={refreshKey} />}
    </div>
  );
};

export default Attendance;
