/* Guest list document (PDF) for one event: every guest's name, email,
   phone and ticket in a clean table, with the event details and totals
   on top. Used by the organizer's guest page and the admin events page.
   Data comes from /guests/:eventId/document (utils/guestList.js on the
   server). jsPDF's built-in fonts cover Latin-1 only, so accents are
   folded (Ọlá → Ola) and other characters dropped rather than garbled. */
import jsPDF from "jspdf";

const INK = "#1A1226";
const MUTED = "#8A7F99";
const SOFT = "#4A3F5A";
const PURPLE = [55, 22, 99];
const ZEBRA = [248, 245, 253];
const RULE = [230, 221, 242];

const lagos = (d, opts = { dateStyle: "medium", timeStyle: "short" }) =>
  d ? new Date(d).toLocaleString("en-NG", { ...opts, timeZone: "Africa/Lagos" }) : "";

/* Latin-1 safe text: fold accents, drop what the PDF font can't draw. */
export function pdfText(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

const FILTER_LABELS = {
  kind: { PAID: "Paid guests", INVITED: "Invited guests", INVITE: "Invited", COMPLIMENTARY: "Complimentary", PARTNER: "Partners" },
  status: { admitted: "Checked in", not_admitted: "Not checked in", inside: "Inside now", revoked: "Revoked tickets" },
};

export function filterNote(filters = {}) {
  const parts = [];
  const kind = String(filters.kind || "").toUpperCase();
  if (kind) parts.push(FILTER_LABELS.kind[kind] || kind);
  if (filters.ticketType) parts.push(`${filters.ticketType} tickets`);
  if (filters.status) parts.push(FILTER_LABELS.status[filters.status] || filters.status);
  if (filters.q) parts.push(`matching "${filters.q}"`);
  if (filters.answer) parts.push(String(filters.answer).replace(":", ": "));
  return parts.length ? `Filtered: ${parts.join(" · ")}` : "All guests";
}

export function buildGuestListPdf(data) {
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  const PW = doc.internal.pageSize.getWidth();
  const PH = doc.internal.pageSize.getHeight();
  const L = 36;
  const R = PW - 36;
  const ev = data.event || {};
  const s = data.summary || {};
  const guests = data.guests || [];

  /* Cut text to fit a width, with "..." */
  const fit = (text, width) => {
    let t = pdfText(text);
    if (!t) return "";
    if (doc.getTextWidth(t) <= width) return t;
    while (t.length > 1 && doc.getTextWidth(`${t}...`) > width) t = t.slice(0, -1);
    return `${t.trimEnd()}...`;
  };

  // ── Header band ──
  doc.setFillColor(...PURPLE);
  doc.rect(0, 0, PW, 92, "F");
  doc.setFont("helvetica", "bold");
  doc.setTextColor("#FFFFFF");
  doc.setFontSize(22);
  doc.text("TICTIFY", L, 42);
  doc.setFontSize(10);
  doc.setTextColor("#C9B2F7");
  doc.text("GUEST LIST", L, 62);
  doc.setFont("helvetica", "normal");
  doc.setTextColor("#E9DEFF");
  doc.setFontSize(9);
  doc.text(`Generated ${pdfText(lagos(data.generatedAt || new Date()))} (Lagos time)`, R, 40, { align: "right" });
  doc.text(pdfText(filterNote(data.filters)), R, 56, { align: "right" });
  doc.text("Confidential: contains guests' personal details", R, 72, { align: "right" });

  // ── Event ──
  let y = 126;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.setTextColor(INK);
  doc.text(fit(ev.title || "Event", R - L), L, y);
  y += 18;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(SOFT);
  const when = ev.date ? lagos(ev.date, { weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "2-digit" }) : "";
  const meta = [when, [ev.location, ev.city].filter(Boolean).join(", "), ev.organizerName && `Organizer: ${ev.organizerName}`].filter(Boolean).join("   |   ");
  doc.text(fit(meta, R - L), L, y);

  // ── Totals ──
  y += 20;
  const kinds = Object.entries(s.byKind || {}).map(([k, n]) => `${n} ${k.toLowerCase()}`).join(", ");
  const stats = [
    ["Tickets", Number(s.tickets || 0).toLocaleString("en-NG"), kinds],
    ["People admitted", Number(s.admits || 0).toLocaleString("en-NG"), "group tickets admit more than one"],
    ["Checked in", Number(s.checkedIn || 0).toLocaleString("en-NG"), `of ${Number(s.admits || 0).toLocaleString("en-NG")} people`],
    ["With phone number", Number(s.withPhone || 0).toLocaleString("en-NG"), `${Number(s.uniqueEmails || 0).toLocaleString("en-NG")} different emails`],
  ];
  const gap = 10;
  const boxW = (R - L - gap * (stats.length - 1)) / stats.length;
  stats.forEach(([label, value, note], i) => {
    const x = L + i * (boxW + gap);
    doc.setDrawColor(...RULE);
    doc.setFillColor(252, 250, 255);
    doc.roundedRect(x, y, boxW, 52, 6, 6, "FD");
    doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.setTextColor(MUTED);
    doc.text(label.toUpperCase(), x + 10, y + 15);
    doc.setFont("helvetica", "bold"); doc.setFontSize(15); doc.setTextColor(INK);
    doc.text(value, x + 10, y + 33);
    doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.setTextColor(MUTED);
    doc.text(fit(note, boxW - 20), x + 10, y + 45);
  });
  y += 72;

  // ── Table ──
  const cols = [
    { key: "no", label: "#", w: 28, align: "right" },
    { key: "name", label: "Name", w: 150 },
    { key: "email", label: "Email", w: 160 },
    { key: "phone", label: "Phone", w: 96 },
    { key: "ticketType", label: "Ticket", w: 92 },
    { key: "kind", label: "Type", w: 70 },
    { key: "admits", label: "Admits", w: 38, align: "right" },
    { key: "status", label: "Status", w: 94 },
    { key: "check", label: "Check", w: 0 },
  ];
  const fixed = cols.reduce((sum, c) => sum + c.w, 0);
  cols[cols.length - 1].w = Math.max(34, R - L - fixed);
  const ROW = 20;
  const HEAD = 22;
  const FOOT = 30;

  const drawHead = () => {
    doc.setFillColor(...PURPLE);
    doc.rect(L, y, R - L, HEAD, "F");
    doc.setFont("helvetica", "bold"); doc.setFontSize(8.5); doc.setTextColor("#FFFFFF");
    let x = L;
    for (const c of cols) {
      const tx = c.align === "right" ? x + c.w - 6 : x + 6;
      doc.text(c.label.toUpperCase(), tx, y + 14.5, { align: c.align === "right" ? "right" : "left" });
      x += c.w;
    }
    y += HEAD;
  };

  drawHead();
  if (!guests.length) {
    doc.setFont("helvetica", "normal"); doc.setFontSize(11); doc.setTextColor(MUTED);
    doc.text("No guests match this list yet.", L + 6, y + 24);
  }
  guests.forEach((g, i) => {
    if (y + ROW > PH - FOOT) {
      doc.addPage();
      y = 36;
      drawHead();
    }
    if (i % 2 === 1) {
      doc.setFillColor(...ZEBRA);
      doc.rect(L, y, R - L, ROW, "F");
    }
    let x = L;
    for (const c of cols) {
      if (c.key === "check") {
        doc.setDrawColor(170, 160, 190);
        doc.rect(x + c.w / 2 - 5, y + 5, 10, 10);
      } else {
        const raw = c.key === "name" ? (g.name || "(no name given)") : g[c.key];
        doc.setFont("helvetica", c.key === "name" ? "bold" : "normal");
        doc.setFontSize(8.5);
        doc.setTextColor(c.key === "name" && !g.name ? MUTED : c.key === "status" && g.status === "Revoked" ? "#B42318" : INK);
        const text = fit(raw ?? "", c.w - 12);
        const tx = c.align === "right" ? x + c.w - 6 : x + 6;
        doc.text(text, tx, y + 13.5, { align: c.align === "right" ? "right" : "left" });
      }
      x += c.w;
    }
    doc.setDrawColor(...RULE);
    doc.line(L, y + ROW, R, y + ROW);
    y += ROW;
  });

  // ── Footer on every page ──
  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p += 1) {
    doc.setPage(p);
    doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.setTextColor(MUTED);
    doc.text(fit(`${ev.title || "Event"} - guest list`, 360), L, PH - 16);
    doc.text(`Page ${p} of ${pages}`, R, PH - 16, { align: "right" });
    doc.text("Tictify  |  www.tictify.ng", PW / 2, PH - 16, { align: "center" });
  }
  return doc;
}

export function guestListFileName(data) {
  const tier = data?.filters?.ticketType ? ` ${data.filters.ticketType}` : "";
  const slug = pdfText(`${data?.event?.title || "event"}${tier}`).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "event";
  const day = new Date(data?.generatedAt || Date.now()).toISOString().slice(0, 10);
  return `guest-list-${slug}-${day}.pdf`;
}

/* Fetch the document data and save the PDF. `url` is the full endpoint. */
export async function downloadGuestListPdf(url, token) {
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || "Could not load the guest list");
  buildGuestListPdf(data).save(guestListFileName(data));
  return data;
}
