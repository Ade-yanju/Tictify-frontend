/* Payment receipt for a billboard booking, as a PDF.
   Every amount comes from what Paystack confirmed on the booking
   (payment.amountKobo), never from the plan price. Used by the
   advertiser's private page and by the admin billboard page.
   jsPDF's built-in fonts have no naira sign, so amounts read "NGN". */
import jsPDF from "jspdf";

const ISSUER = ["Tictify", "www.tictify.ng", "tictify@gmail.com"];

const money = (n) => `NGN ${Number(n || 0).toLocaleString("en-NG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const lagos = (d) => (d ? new Date(d).toLocaleString("en-NG", { dateStyle: "long", timeStyle: "short", timeZone: "Africa/Lagos" }) : "");
const clean = (v) => String(v ?? "").trim();

/* True when Paystack confirmed money for this booking */
export function hasReceipt(b) {
  return Number(b?.payment?.amountKobo || 0) > 0 && String(b?.payment?.currency || "NGN").toUpperCase() === "NGN";
}

function refundNote(b) {
  const status = String(b.refundStatus ?? b.refund?.status ?? "").toLowerCase();
  if (b.status !== "REJECTED") return "";
  if (status === "processed") return "This advert was not approved and the payment has been refunded through Paystack.";
  if (status && !["failed", "manual"].includes(status)) return "This advert was not approved. A refund through Paystack is in progress.";
  return "This advert was not approved.";
}

export function buildAdvertReceipt(b) {
  if (!hasReceipt(b)) throw new Error("No payment has been confirmed for this booking yet.");
  const paid = Number(b.payment.amountKobo) / 100;
  const price = Number(b.plan?.price || b.amount || 0);
  const contact = b.contact || {};
  const doc = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4" });
  const PW = doc.internal.pageSize.getWidth();
  const L = 48;
  const R = PW - 48;

  // Header band
  doc.setFillColor(55, 22, 99);
  doc.rect(0, 0, PW, 108, "F");
  doc.setFont("helvetica", "bold");
  doc.setTextColor("#FFFFFF");
  doc.setFontSize(26);
  doc.text("TICTIFY", L, 56);
  doc.setFontSize(11);
  doc.setTextColor("#C9B2F7");
  doc.text("PAYMENT RECEIPT", L, 80);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor("#E9DEFF");
  ISSUER.forEach((line, i) => doc.text(line, R, 44 + i * 15, { align: "right" }));

  // Receipt facts
  let y = 148;
  const fact = (label, value, x) => {
    doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.setTextColor("#8A7F99");
    doc.text(label.toUpperCase(), x, y);
    doc.setFont("helvetica", "bold"); doc.setFontSize(11); doc.setTextColor("#1A1226");
    doc.text(clean(value) || "-", x, y + 16, { maxWidth: 240 });
  };
  fact("Receipt number", b.reference, L);
  fact("Date paid", lagos(b.paidAt) || "Recorded by Paystack", PW / 2);
  y += 44;
  fact("Paystack transaction", b.payment.transactionId ? `#${b.payment.transactionId}` : "-", L);
  fact("Paid by", clean(b.payment.channel).replaceAll("_", " ") || "Paystack", PW / 2);

  // Billed to
  y += 56;
  doc.setDrawColor(230, 221, 242);
  doc.line(L, y - 20, R, y - 20);
  doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.setTextColor("#8A7F99");
  doc.text("BILLED TO", L, y);
  y += 18;
  doc.setFont("helvetica", "bold"); doc.setFontSize(13); doc.setTextColor("#1A1226");
  doc.text(clean(contact.company || b.company) || "-", L, y);
  doc.setFont("helvetica", "normal"); doc.setFontSize(10); doc.setTextColor("#4A3F5A");
  const billed = [
    contact.rcNumber && `CAC ${contact.rcNumber}`,
    contact.address,
    [contact.name, contact.email || b.contactEmail, contact.phone].filter(Boolean).join("  ·  "),
    contact.website,
    contact.industry && `Industry: ${contact.industry}`,
  ].filter(Boolean);
  for (const line of billed) {
    const lines = doc.splitTextToSize(clean(line), R - L);
    y += 15;
    doc.text(lines, L, y);
    y += (lines.length - 1) * 12;
  }

  // Line item
  y += 34;
  doc.setFillColor(246, 242, 251);
  doc.rect(L, y - 16, R - L, 26, "F");
  doc.setFont("helvetica", "bold"); doc.setFontSize(9); doc.setTextColor("#6B5E7B");
  doc.text("DESCRIPTION", L + 12, y);
  doc.text("AMOUNT", R - 12, y, { align: "right" });
  y += 30;
  doc.setFont("helvetica", "normal"); doc.setFontSize(11); doc.setTextColor("#1A1226");
  const who = b.audience === "business" ? "Businesses & brands" : "Event organizers";
  doc.text(`Billboard advert: ${clean(b.plan?.name)} plan, ${Number(b.plan?.days || 0)} days`, L + 12, y);
  doc.text(money(price), R - 12, y, { align: "right" });
  doc.setFontSize(9); doc.setTextColor("#8A7F99");
  doc.text(`${who}  ·  "${clean(b.creative?.headline).slice(0, 60)}"`, L + 12, y + 15, { maxWidth: R - L - 140 });

  // Totals
  y += 44;
  doc.setDrawColor(230, 221, 242);
  doc.line(PW / 2, y, R, y);
  y += 22;
  const total = (label, value, strong) => {
    doc.setFont("helvetica", strong ? "bold" : "normal");
    doc.setFontSize(strong ? 13 : 11);
    doc.setTextColor(strong ? "#1A1226" : "#4A3F5A");
    doc.text(label, PW / 2, y);
    doc.text(value, R - 12, y, { align: "right" });
    y += strong ? 24 : 20;
  };
  total("Plan price", money(price));
  total("Amount paid", money(paid), true);
  if (paid < price) total("Still to pay", money(price - paid));

  // Notes
  y += 20;
  doc.setFont("helvetica", "normal"); doc.setFontSize(10); doc.setTextColor("#4A3F5A");
  const notes = [
    paid >= price ? "Paid in full." : "Part payment: the plan price has not been paid in full.",
    refundNote(b),
    "Payment was processed by Paystack. Check the transaction number above against your bank or Paystack records.",
    `Questions about this receipt: ${ISSUER[2]}`,
  ].filter(Boolean);
  for (const note of notes) {
    const lines = doc.splitTextToSize(note, R - L);
    doc.text(lines, L, y);
    y += lines.length * 13 + 4;
  }

  doc.setFontSize(8); doc.setTextColor("#9B90A8");
  doc.text(`Generated ${lagos(new Date())} (Lagos time)`, L, doc.internal.pageSize.getHeight() - 32);
  return doc;
}

export function downloadAdvertReceipt(b) {
  buildAdvertReceipt(b).save(`tictify-receipt-${b.reference}.pdf`);
}
