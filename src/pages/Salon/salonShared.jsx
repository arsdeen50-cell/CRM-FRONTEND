import React, { useEffect, useState } from "react";
import { useSelector } from "react-redux";
import { Link } from "react-router-dom";
import { Lock } from "lucide-react";
import axiosInstance from "@/utils/axiosConfig";

/* Shared bits for the salon pages (SALON_MODE copies).
   level: "super" (role admin) | "admin" (role manager) | "staff" (everyone else). */
export const api = {
  get: (p, params) => axiosInstance.get(`/v1/salon${p}`, { params }).then((r) => r.data),
  post: (p, body) => axiosInstance.post(`/v1/salon${p}`, body).then((r) => r.data),
  put: (p, body) => axiosInstance.put(`/v1/salon${p}`, body).then((r) => r.data),
  del: (p) => axiosInstance.delete(`/v1/salon${p}`).then((r) => r.data),
};

export const levelOfRole = (role) => (role === "admin" ? "super" : role === "manager" ? "admin" : "staff");
export const LEVEL_LABEL = { super: "Super Admin", admin: "Admin", staff: "Staff" };

export const useLevel = () => {
  const { user } = useSelector((s) => s.auth);
  return levelOfRole(user?.role);
};

// Salon settings + the current person's staff record, cached for the page load
let meCache = null;
let mePromise = null;
let meToken = null;
export const refreshSalonMe = () => {
  meCache = null;
  mePromise = null;
};
export const useSalonMe = (enabled = true) => {
  const token = localStorage.getItem("token");
  if (meToken !== token) {
    refreshSalonMe();
    meToken = token;
  }
  const [data, setData] = useState(meCache);
  useEffect(() => {
    let alive = true;
    if (!enabled) return undefined;
    if (!mePromise) mePromise = api.get("/me").then((d) => (meCache = d)).catch(() => (meCache = { settings: {}, options: {} }));
    mePromise.then((d) => alive && setData(d));
    return () => {
      alive = false;
    };
  }, [enabled]);
  return data || { settings: {}, options: {}, loading: true };
};

export const STAFF_ROLES = ["Hairstylist", "Beautician", "Cosmetologist", "Nurse", "Nail technician", "Receptionist", "Other"];
export const SERVICE_CATEGORIES = ["Hair", "Skin", "Beauty", "Nails", "Clinic", "Other"];
export const APPT_STATUSES = ["Booked", "Confirmed", "In progress", "Completed", "Cancelled", "No-show"];
export const PAYMENT_METHODS = ["Cash", "UPI", "Card", "Other"];
export const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const STAFF_COLORS = ["#8b5cf6", "#ec4899", "#f59e0b", "#10b981", "#3b82f6", "#ef4444", "#14b8a6", "#6366f1", "#84cc16"];

export const STATUS_CLS = {
  Booked: "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-200",
  Confirmed: "bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200",
  "In progress": "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200",
  Completed: "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-200",
  Cancelled: "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300",
  "No-show": "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-200",
  Paid: "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-200",
  "Partially paid": "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200",
  Unpaid: "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-200",
  Void: "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300",
};

export const rupees = (n) => `₹${(Math.round((Number(n) || 0) * 100) / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
export const pad = (n) => String(n).padStart(2, "0");
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const shiftDay = (key, n) => {
  const [y, m, d] = key.split("-").map(Number);
  return dayKey(new Date(y, m - 1, d + n));
};
export const timeOf = (d) => new Date(d).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
export const hhmm = (d) => `${pad(new Date(d).getHours())}:${pad(new Date(d).getMinutes())}`;
export const longDay = (key) => {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" });
};
export const toMin = (t = "") => {
  const [h, m] = String(t).split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
};
export const minutesLabel = (m) => (m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ""}` : `${m}m`);

export const Field = ({ label, children, className = "" }) => (
  <label className={`grid gap-1 text-sm ${className}`}>
    <span className="text-muted-foreground">{label}</span>
    {children}
  </label>
);

export const NativeSelect = ({ value, onChange, children, className = "", ...rest }) => (
  <select value={value} onChange={(e) => onChange(e.target.value)} className={`h-9 rounded-md border border-input bg-background px-2 text-sm ${className}`} {...rest}>
    {children}
  </select>
);

export const NoAccess = ({ text = "This page is for the salon's admins." }) => (
  <div className="flex min-h-[50vh] items-center justify-center p-6">
    <div className="max-w-sm space-y-2 text-center">
      <Lock className="mx-auto h-8 w-8 text-muted-foreground/70" />
      <p className="font-medium">{text}</p>
      <Link to="/" className="text-sm text-brand underline">Back to today</Link>
    </div>
  </div>
);

// Shows children only to the given levels
// perm: an Admin the Super Admin has given this right (e.g. "settings") may also open the page
export const LevelRoute = ({ allow, perm, children, text }) => {
  const level = useLevel();
  const me = useSalonMe(!!perm && level === "admin");
  if (allow.includes(level)) return children;
  if (perm && level === "admin" && me.loading) return <div className="p-6 text-sm text-muted-foreground">Loading…</div>;
  return perm && level === "admin" && (me.perms || []).includes(perm) ? children : <NoAccess text={text} />;
};
