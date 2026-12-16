import React, { useCallback, useEffect, useState } from "react";
import { Building2, Pencil } from "lucide-react";
import { useParams } from "react-router-dom";
import { toast } from "sonner";
import CrmRoute from "@/components/crm/CrmRoute";
import PageHeader, { Stat } from "@/components/crm/PageHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import axiosInstance from "@/utils/axiosConfig";
import { money, day, errMsg } from "@/lib/publicApi";
import { SEATS } from "@/lib/saasBilling";
import SaasClientEditor from "./SaasClientEditor";
import { StatusBadge } from "./SaasClients";

const Row = ({ label, children }) => (
  <div className="grid grid-cols-[160px_1fr] gap-2 py-2 border-b last:border-0 text-sm">
    <span className="text-muted-foreground">{label}</span>
    <span className="break-words">{children || children === 0 ? children : "—"}</span>
  </div>
);

const SaasClientDetail = () => {
  const { id } = useParams();
  const [c, setC] = useState(null);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);

  const load = useCallback(async () => {
    try {
      const { data } = await axiosInstance.get(`/v1/saas-clients/${id}`);
      setC(data.client);
    } catch (err) {
      setError(errMsg(err, "Could not load this client"));
      if (![403, 404].includes(err?.response?.status)) toast.error(errMsg(err, "Could not load this client"));
    }
  }, [id]);
  useEffect(() => {
    load();
  }, [load]);

  const hasSeats = c && SEATS.some((s) => (c.seats?.[s.key] || 0) > 0);

  return (
    <CrmRoute>
      <div className="p-4 md:p-6 space-y-4 max-w-5xl">
        <PageHeader icon={Building2} title={c ? c.businessName || c.clientName : "Client"} subtitle={c ? `${c.clientName}${c.businessType ? ` · ${c.businessType}` : ""}` : ""} back="/crm/billing">
          {c && (
            <Button onClick={() => setEditing(true)}>
              <Pencil className="h-4 w-4 mr-1" /> Edit
            </Button>
          )}
        </PageHeader>
        {error && !c ? (
          <Card><CardContent className="p-6 text-sm text-muted-foreground">{error}</CardContent></Card>
        ) : !c ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : (
          <>
            <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
              <Stat label="Months billed" value={c.monthsBilled} sub={c.status === "Trial" ? "On free trial" : `Since ${day(c.billingStartsOn)}`} />
              <Stat label="Total billed" value={money(c.totalBilled, c.currency)} sub={c.setupFee && c.monthsBilled ? `Incl. ${money(c.setupFee, c.currency)} setup` : "Months × fee + setup"} />
              <Stat label="Next billing date" value={c.nextBillingDate ? day(c.nextBillingDate) : "—"} sub={c.status === "Active" ? `Billing day ${c.billingDayUsed}` : "Only for Active clients"} />
              <Stat label="Monthly fee" value={money(c.monthlyFee, c.currency)} sub={`${money(c.monthlyFee * 12, c.currency)} a year`} />
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <Card>
                <CardHeader className="pb-2"><CardTitle className="text-base">Client</CardTitle></CardHeader>
                <CardContent>
                  <Row label="Client name">{c.clientName}</Row>
                  <Row label="Business name">{c.businessName}</Row>
                  <Row label="Business type">{c.businessType}</Row>
                  <Row label="Phone">{c.phone && <a className="text-brand hover:underline" href={`tel:${c.phone}`}>{c.phone}</a>}</Row>
                  <Row label="Email">{c.email && <a className="text-brand hover:underline" href={`mailto:${c.email}`}>{c.email}</a>}</Row>
                  <Row label="Status"><StatusBadge status={c.status} /></Row>
                  <Row label="Notes"><span className="whitespace-pre-wrap">{c.notes}</span></Row>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-2"><CardTitle className="text-base">Billing</CardTitle></CardHeader>
                <CardContent>
                  <Row label="Start date">{day(c.startDate)}</Row>
                  <Row label="Free trial">{c.trialEndsOn ? `Until ${day(c.trialEndsOn)}` : "None"}</Row>
                  <Row label="Billing starts">{day(c.billingStartsOn)}</Row>
                  <Row label="Billing day">{c.billingDay ? `${c.billingDay} of each month` : `${c.billingDayUsed} (day billing started)`}</Row>
                  {hasSeats && (
                    <Row label="Logins">
                      {SEATS.filter((s) => c.seats?.[s.key] > 0).map((s) => (
                        <span key={s.key} className="block">
                          {c.seats[s.key]} × {s.label} at {money(c.seatRates?.[s.key], c.currency)} = {money(c.seats[s.key] * (c.seatRates?.[s.key] || 0), c.currency)}
                        </span>
                      ))}
                    </Row>
                  )}
                  <Row label="Monthly fee">{money(c.monthlyFee, c.currency)}</Row>
                  <Row label="Setup fee">{c.setupFee ? money(c.setupFee, c.currency) : "None"}</Row>
                  <Row label="Currency">{c.currency}</Row>
                  <Row label="End date">{c.endDate ? day(c.endDate) : ""}</Row>
                  <Row label="Added">{c.createdAt ? `${day(c.createdAt)}${c.createdBy ? ` by ${c.createdBy}` : ""}` : ""}</Row>
                  <Row label="Last updated">{day(c.updatedAt)}</Row>
                </CardContent>
              </Card>
            </div>
          </>
        )}
        <SaasClientEditor open={editing} onOpenChange={setEditing} client={c} onSaved={(x) => x && setC(x)} />
      </div>
    </CrmRoute>
  );
};

export default SaasClientDetail;
