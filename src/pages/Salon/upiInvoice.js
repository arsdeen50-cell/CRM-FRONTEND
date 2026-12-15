import QRCode from "qrcode";
import { BRAND } from "@/constants/brand";

/* UPI QR codes and the printable invoice for salon bills.
   The QR is a standard upi://pay link with the amount filled in, so any UPI app opens it ready to pay.
   Nothing here can tell when the money arrives: staff mark the bill paid after they see or hear it. */

const money = (n) => (Math.round((Number(n) || 0) * 100) / 100).toFixed(2);
const inr = (n) => `₹${(Math.round((Number(n) || 0) * 100) / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const upiPayee = (settings) => String(settings?.upiName || settings?.salonName || BRAND.name || "").trim();

export const upiLink = (settings, amount, note) => {
  const params = [
    ["pa", settings.upiId],
    ["pn", upiPayee(settings)],
    ["am", money(amount)],
    ["cu", "INR"],
    ["tn", note],
  ].filter(([, v]) => v);
  // Keep the "@" of the UPI ID as it is: some UPI apps don't decode %40
  return `upi://pay?${params.map(([k, v]) => `${k}=${encodeURIComponent(v).replace(/%40/g, "@")}`).join("&")}`;
};

export const upiQr = (settings, amount, note, size = 320) =>
  QRCode.toDataURL(upiLink(settings, amount, note), { errorCorrectionLevel: "M", margin: 1, width: size, color: { dark: "#000000", light: "#ffffff" } });

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const dateTime = (d) => new Date(d).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });
const dateOnly = (d) => new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

/* A self-contained invoice page: logo, salon details, items, GST split, payments, and a pay-by-UPI QR
   for whatever is still due. A4 and receipt printers both work (it is one column, at most 180 mm wide). */
export const invoiceHtml = async (bill, settings) => {
  const due = Math.max(Math.round((bill.total - bill.paid) * 100) / 100, 0);
  const isVoid = bill.status === "Void";
  const qr = due > 0 && !isVoid && settings.upiId ? await upiQr(settings, due, bill.billNo, 360) : "";
  const logo = BRAND.logo ? new URL(BRAND.logo, window.location.origin).href : "";
  const gst = bill.tax > 0;
  const title = gst && settings.gstin ? "Tax Invoice" : "Invoice";
  const rows = (bill.items || [])
    .map(
      (i, k) => `<tr><td>${k + 1}</td><td>${esc(i.name)}${i.staffName ? `<div class="sub">${esc(i.staffName)}</div>` : ""}</td><td class="r">${i.qty || 1}</td><td class="r">${inr(i.price)}</td><td class="r">${inr((i.price || 0) * (i.qty || 1))}</td></tr>`,
    )
    .join("");
  const pays = (bill.payments || [])
    .map((p) => `<tr class="muted"><td>Paid by ${esc(p.method)} · ${dateOnly(p.at)}${p.ref ? ` · Ref ${esc(p.ref)}` : ""}</td><td class="r">${inr(p.amount)}</td></tr>`)
    .join("");
  const status = isVoid ? "VOID" : due <= 0 ? "PAID" : bill.paid > 0 ? "PART PAID" : "UNPAID";

  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(bill.billNo)}</title>
<style>
  @page { margin: 12mm; }
  * { box-sizing: border-box; }
  body { font-family: -apple-system, "Segoe UI", Roboto, Arial, sans-serif; color: #111; margin: 0; font-size: 12.5px; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .page { max-width: 180mm; margin: 0 auto; padding: 4mm 0; }
  .head { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; padding-bottom: 10px; border-bottom: 2px solid ${esc(BRAND.color || "#111")}; }
  .head img { max-height: 64px; max-width: 220px; }
  .salon { font-size: 18px; font-weight: 700; }
  .who { text-align: right; font-size: 11.5px; color: #444; line-height: 1.5; }
  h1 { font-size: 15px; letter-spacing: .08em; text-transform: uppercase; margin: 14px 0 8px; display: flex; justify-content: space-between; align-items: center; }
  .stamp { font-size: 11px; letter-spacing: .1em; padding: 3px 8px; border: 1.5px solid currentColor; border-radius: 4px; }
  .PAID { color: #0a7a3d; } .UNPAID, .PART { color: #b42318; } .VOID { color: #b42318; }
  .meta { display: flex; justify-content: space-between; gap: 16px; font-size: 12px; margin-bottom: 10px; line-height: 1.55; }
  .meta b { display: inline-block; min-width: 70px; color: #555; font-weight: 500; }
  table { width: 100%; border-collapse: collapse; }
  .items th { text-align: left; font-size: 11px; text-transform: uppercase; letter-spacing: .04em; color: #555; border-bottom: 1px solid #999; padding: 6px 4px; }
  .items td { padding: 6px 4px; border-bottom: 1px solid #e5e5e5; vertical-align: top; }
  .r, .items th.r { text-align: right; white-space: nowrap; }
  .sub { font-size: 10.5px; color: #666; }
  .bottom { display: flex; justify-content: space-between; align-items: flex-start; gap: 18px; margin-top: 10px; }
  .totals { width: 62mm; margin-left: auto; }
  .totals td { padding: 3px 4px; }
  .grand td { font-size: 15px; font-weight: 700; border-top: 1.5px solid #111; padding-top: 6px; }
  .muted td { color: #555; font-size: 11px; }
  .due td { color: #b42318; font-weight: 700; font-size: 13.5px; border-top: 1px dashed #999; padding-top: 6px; }
  .qr { text-align: center; border: 1px solid #ddd; border-radius: 8px; padding: 8px 10px; width: 52mm; }
  .qr img { width: 44mm; height: 44mm; display: block; margin: 4px auto; }
  .qr .amt { font-size: 15px; font-weight: 700; }
  .qr .small { font-size: 10px; color: #555; word-break: break-all; }
  .void { color: #b42318; font-weight: 600; margin: 6px 0; }
  .notes { margin-top: 12px; font-size: 11.5px; color: #444; }
  .foot { margin-top: 18px; padding-top: 8px; border-top: 1px solid #e5e5e5; text-align: center; color: #555; font-size: 11.5px; }
  .gen { margin-top: 4px; font-size: 9.5px; color: #999; text-align: center; }
</style></head><body><div class="page">
  <div class="head">
    <div>${logo ? `<img src="${esc(logo)}" alt="">` : `<div class="salon">${esc(settings.salonName || BRAND.name)}</div>`}</div>
    <div class="who">
      ${logo ? `<div style="font-weight:700;color:#111;font-size:13px">${esc(settings.salonName || BRAND.name)}</div>` : ""}
      ${settings.address ? `<div>${esc(settings.address)}</div>` : ""}
      ${settings.phone ? `<div>Phone ${esc(settings.phone)}</div>` : ""}
      ${settings.gstin ? `<div>GSTIN ${esc(settings.gstin)}</div>` : ""}
    </div>
  </div>
  <h1><span>${title}</span><span class="stamp ${status.split(" ")[0]}">${status}</span></h1>
  <div class="meta">
    <div><div><b>Invoice no.</b> ${esc(bill.billNo)}</div><div><b>Date</b> ${dateTime(bill.date)}</div></div>
    <div style="text-align:right"><div><b>Billed to</b> ${esc(bill.customerName || "-")}</div>${bill.customerPhone ? `<div>${esc(bill.customerPhone)}</div>` : ""}</div>
  </div>
  ${isVoid ? `<div class="void">This invoice was voided${bill.voidReason ? `: ${esc(bill.voidReason)}` : ""}.</div>` : ""}
  <table class="items"><thead><tr><th style="width:24px">#</th><th>Service / item</th><th class="r">Qty</th><th class="r">Rate</th><th class="r">Amount</th></tr></thead><tbody>${rows}</tbody></table>
  <div class="bottom">
    ${qr ? `<div class="qr"><div style="font-weight:600">Scan to pay with any UPI app</div><img src="${qr}" alt="UPI QR"><div class="amt">${inr(due)}</div><div class="small">${esc(upiPayee(settings))}<br>${esc(settings.upiId)}</div></div>` : "<div></div>"}
    <table class="totals"><tbody>
      <tr><td>Subtotal</td><td class="r">${inr(bill.subtotal)}</td></tr>
      ${bill.discount > 0 ? `<tr><td>Discount</td><td class="r">- ${inr(bill.discount)}</td></tr>` : ""}
      ${gst ? `<tr><td>CGST (${bill.taxPercent / 2}%)</td><td class="r">${inr(bill.tax / 2)}</td></tr><tr><td>SGST (${bill.taxPercent / 2}%)</td><td class="r">${inr(bill.tax / 2)}</td></tr>` : ""}
      <tr class="grand"><td>Total</td><td class="r">${inr(bill.total)}</td></tr>
      ${pays}
      ${due > 0 && !isVoid ? `<tr class="due"><td>Balance due</td><td class="r">${inr(due)}</td></tr>` : ""}
    </tbody></table>
  </div>
  ${bill.notes ? `<div class="notes">${esc(bill.notes)}</div>` : ""}
  ${settings.billFooter ? `<div class="foot">${esc(settings.billFooter)}</div>` : ""}
  <div class="gen">Computer-generated invoice.</div>
</div></body></html>`;
};

/* Prints the invoice from a hidden frame, so the app's menus never end up on paper. */
export const printInvoice = async (bill, settings) => {
  const html = await invoiceHtml(bill, settings);
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden";
  document.body.appendChild(frame);
  const doc = frame.contentDocument;
  doc.open();
  doc.write(html);
  doc.close();
  // Wait for the logo and QR images before printing
  await Promise.all([...doc.images].map((img) => (img.complete ? null : new Promise((r) => { img.onload = img.onerror = r; }))));
  frame.contentWindow.focus();
  frame.contentWindow.print();
  setTimeout(() => frame.remove(), 60000);
};
