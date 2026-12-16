import { useEffect, useState } from "react";
import axiosInstance from "@/utils/axiosConfig";

/* Clients & Billing (Arsdeen CRM subscriptions). The server decides who can see it
   (SAAS_BILLING=true on that copy, admins only, optionally only BILLING_OWNER_EMAILS). */
export const STATUSES = ["Active", "Trial", "Paused", "Cancelled"];
export const STATUS_STYLE = {
  Active: "bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300",
  Trial: "bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300",
  Paused: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300",
  Cancelled: "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400",
};
export const SEATS = [
  { key: "superAdmin", label: "Super Admin" },
  { key: "manager", label: "Admin / manager" },
  { key: "staff", label: "Staff" },
];

// One check per page load; a 403/404 simply hides the menu item
let accessPromise = null;
export const useBillingAccess = (enabled) => {
  const [ok, setOk] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    accessPromise ||= axiosInstance.get("/v1/saas-clients/access").then(() => true, () => false);
    accessPromise.then((v) => alive && setOk(v));
    return () => {
      alive = false;
    };
  }, [enabled]);
  return enabled && ok;
};
