import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Building2, Plus, Search, ArrowUp, ArrowDown, ArrowUpDown, Pencil } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import CrmRoute from "@/components/crm/CrmRoute";
import PageHeader, { Stat, Pill } from "@/components/crm/PageHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import axiosInstance from "@/utils/axiosConfig";
import { money, day, errMsg } from "@/lib/publicApi";
import { STATUSES, STATUS_STYLE } from "@/lib/saasBilling";
import SaasClientEditor from "./SaasClientEditor";

const COLUMNS = [
  { key: "clientName", label: "Client" },
  { key: "businessName", label: "Business" },
  { key: "startDate", label: "Start date" },
  { key: "monthlyFee", label: "Monthly fee", num: true },
  { key: "status", label: "Status" },
  { key: "monthsBilled", label: "Months billed", num: true },
  { key: "totalBilled", label: "Total billed", num: true },
  { key: "nextBillingDate", label: "Next billing" },
];

const sortValue = (c, key) => {
  const v = c[key];
  if (key === "startDate" || key === "nextBillingDate") return v ? new Date(v).getTime() : null;
  if (typeof v === "number") return v;
  return String(v || "").toLowerCase() || null;
};

export const StatusBadge = ({ status }) => <Pill className={STATUS_STYLE[status] || ""}>{status}</Pill>;

const SaasClients = () => {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [denied, setDenied] = useState("");
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("all");
  const [sort, setSort] = useState({ key: "clientName", dir: 1 });
  const [editor, setEditor] = useState({ open: false, client: null });

  const load = useCallback(async () => {
    try {
      const { data } = await axiosInstance.get("/v1/saas-clients");
      setData(data);
    } catch (err) {
      if ([403, 404].includes(err?.response?.status)) setDenied(errMsg(err, "This section isn't available."));
      else toast.error(errMsg(err, "Could not load clients"));
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const currency = data?.currency || "INR";
  const rows = useMemo(() => {
    const term = q.trim().toLowerCase();
    const list = (data?.clients || [])
      .filter((c) => status === "all" || c.status === status)
      .filter((c) => !term || [c.clientName, c.businessName].some((v) => String(v || "").toLowerCase().includes(term)));
    // Empty values always sort last, whichever way
    return [...list].sort((a, b) => {
      const x = sortValue(a, sort.key);
      const y = sortValue(b, sort.key);
      if (x === null && y === null) return 0;
      if (x === null) return 1;
      if (y === null) return -1;
      return (x < y ? -1 : x > y ? 1 : 0) * sort.dir;
    });
  }, [data, q, status, sort]);

  const toggleSort = (key) => setSort((s) => (s.key === key ? { key, dir: -s.dir } : { key, dir: 1 }));
  const s = data?.summary;

  return (
    <CrmRoute>
      <div className="p-4 md:p-6 space-y-4">
        <PageHeader icon={Building2} title="Clients & Billing" subtitle="Businesses paying for Arsdeen CRM. Only you can see this.">
          {!denied && (
            <Button onClick={() => setEditor({ open: true, client: null })}>
              <Plus className="h-4 w-4 mr-1" /> Add client
            </Button>
          )}
        </PageHeader>

        {denied ? (
          <Card><CardContent className="p-6 text-sm text-muted-foreground">{denied}</CardContent></Card>
        ) : (
          <>
            <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
              <Stat label="Active clients" value={s ? s.activeClients : "…"} />
              <Stat label="Monthly recurring revenue" value={s ? money(s.mrr, currency) : "…"} sub="Active clients only" />
              <Stat label="Annual run-rate" value={s ? money(s.annualRunRate, currency) : "…"} sub="MRR × 12" />
              <Stat label="Total billed to date" value={s ? money(s.totalBilled, currency) : "…"} sub="All clients, incl. setup fees" />
            </div>

            <div className="flex flex-wrap gap-2">
              <div className="relative flex-1 min-w-[200px] max-w-sm">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input className="pl-8" placeholder="Search by name or business" value={q} onChange={(e) => setQ(e.target.value)} />
              </div>
              <Select value={status} onValueChange={setStatus}>
                <SelectTrigger className="w-[160px]"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All statuses</SelectItem>
                  {STATUSES.map((x) => <SelectItem key={x} value={x}>{x}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            <Card>
              <CardContent className="p-0 overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      {COLUMNS.map((c) => (
                        <TableHead key={c.key} className={c.num ? "text-right" : ""} aria-sort={sort.key === c.key ? (sort.dir === 1 ? "ascending" : "descending") : "none"}>
                          <button type="button" onClick={() => toggleSort(c.key)} className={`inline-flex items-center gap-1 hover:text-foreground ${c.num ? "flex-row-reverse" : ""}`}>
                            {c.label}
                            {sort.key === c.key ? (sort.dir === 1 ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />) : <ArrowUpDown className="h-3 w-3 opacity-40" />}
                          </button>
                        </TableHead>
                      ))}
                      <TableHead className="w-10"><span className="sr-only">Edit</span></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {!data ? (
                      <TableRow><TableCell colSpan={9} className="text-center text-muted-foreground py-8">Loading…</TableCell></TableRow>
                    ) : !rows.length ? (
                      <TableRow>
                        <TableCell colSpan={9} className="text-center text-muted-foreground py-8">
                          {data.clients.length ? "No clients match." : "No clients yet. Add your first one."}
                        </TableCell>
                      </TableRow>
                    ) : (
                      rows.map((c) => (
                        <TableRow key={c._id} className="cursor-pointer" onClick={() => navigate(`/crm/billing/${c._id}`)}>
                          <TableCell className="font-medium">{c.clientName}</TableCell>
                          <TableCell>
                            {c.businessName || "—"}
                            {c.businessType && <span className="block text-xs text-muted-foreground">{c.businessType}</span>}
                          </TableCell>
                          <TableCell className="whitespace-nowrap">{day(c.startDate)}</TableCell>
                          <TableCell className="text-right whitespace-nowrap">{money(c.monthlyFee, c.currency)}</TableCell>
                          <TableCell>
                            <StatusBadge status={c.status} />
                            {c.status === "Trial" && c.trialEndsOn && <span className="block text-xs text-muted-foreground mt-0.5">until {day(c.trialEndsOn)}</span>}
                          </TableCell>
                          <TableCell className="text-right">{c.monthsBilled}</TableCell>
                          <TableCell className="text-right whitespace-nowrap">{money(c.totalBilled, c.currency)}</TableCell>
                          <TableCell className="whitespace-nowrap">{c.nextBillingDate ? day(c.nextBillingDate) : "—"}</TableCell>
                          <TableCell>
                            <Button variant="ghost" size="icon" title="Edit" onClick={(e) => { e.stopPropagation(); setEditor({ open: true, client: c }); }}>
                              <Pencil className="h-4 w-4" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </>
        )}
        <SaasClientEditor open={editor.open} onOpenChange={(open) => setEditor((x) => ({ ...x, open }))} client={editor.client} currency={currency} onSaved={load} />
      </div>
    </CrmRoute>
  );
};

export default SaasClients;
