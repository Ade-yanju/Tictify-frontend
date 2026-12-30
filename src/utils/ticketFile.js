/* Ticket files for guests: the PDF ticket, the QR image, and the
   reference tidy-up. Kept out of the page so each piece can fail on its
   own without taking the others down. */
import jsPDF from "jspdf";

const API = import.meta.env.VITE_API_URL || "https://tictify-backend.onrender.com";

/* Same rules as the server (utils/ticketReference.js): guests type
   references with spaces ("TICTIFY - 902f…"), in any case, or without the
   hyphen. */
export function normalizeTicketReference(value) {
  const compact = String(value ?? "").replace(/\s+/g, "");
  if (!compact) return "";
  const tictify = compact.match(/^tictify-?(inst-?)?([a-f0-9]{8,})$/i);
  if (tictify) return `TICTIFY-${tictify[1] ? "INST-" : ""}${tictify[2].toLowerCase()}`;
  const free = compact.match(/^free-?([a-f0-9]{8,})$/i);
  if (free) return `FREE-${free[1].toLowerCase()}`;
  const inv = compact.match(/^inv-?([a-f0-9]{8,})$/i);
  if (inv) return `INV-${inv[1].toUpperCase()}`;
  return compact;
}

/* Browsers built into other apps (Instagram, Facebook, TikTok, Android
   web views…) often ignore generated downloads, so a PDF "download"
   silently does nothing there. */
export function isInAppBrowser(ua = typeof navigator !== "undefined" ? navigator.userAgent : "") {
  return /FBAN|FBAV|FB_IAB|Instagram|Line\/|WhatsApp|Twitter|TikTok|musical_ly|Snapchat|MicroMessenger|; wv\)/i.test(ua);
}

export function isAndroid(ua = typeof navigator !== "undefined" ? navigator.userAgent : "") {
  return /Android/i.test(ua);
}

/* Opens the current page in Chrome from an Android in-app browser */
export function chromeIntentUrl(href) {
  try {
    const url = new URL(href);
    return `intent://${url.host}${url.pathname}${url.search}#Intent;scheme=${url.protocol.replace(":", "")};package=com.android.chrome;end`;
  } catch {
    return null;
  }
}

/* A real file link to the QR picture: works where generated downloads don't */
export function qrImageDownloadUrl(reference) {
  return `${API}/api/tickets/qr/${encodeURIComponent(reference)}?download=1`;
}

function withTimeout(promise, ms) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), ms)),
  ]);
}

/* Loads any image the browser can show (JPEG, PNG, WebP, AVIF…) and
   returns it as a JPEG data URL, scaled down to keep the PDF small. */
function imageAsJpeg(url, maxWidth = 1200) {
  return new Promise((resolve, reject) => {
    if (!url) return reject(new Error("no image"));
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const scale = Math.min(1, maxWidth / (img.naturalWidth || maxWidth));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
        canvas.height = Math.max(1, Math.round((img.naturalHeight || 1) * scale));
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#0A0A10";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve({ data: canvas.toDataURL("image/jpeg", 0.85), w: canvas.width, h: canvas.height });
      } catch (err) {
        reject(err);
      }
    };
    img.onerror = () => reject(new Error("image failed to load"));
    img.src = url;
  });
}

/* The QR is a PNG data URL from the server; fall back to the image link */
async function qrAsDataUrl(ticket, reference) {
  if (typeof ticket?.qrImage === "string" && ticket.qrImage.startsWith("data:image/")) {
    return ticket.qrImage;
  }
  const res = await fetch(`${API}/api/tickets/qr/${encodeURIComponent(reference)}`);
  if (!res.ok) throw new Error("QR unavailable");
  const blob = await res.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("QR unreadable"));
    reader.readAsDataURL(blob);
  });
}

const text = (value, fallback = "—") => {
  const s = value === undefined || value === null ? "" : String(value).trim();
  return s || fallback;
};

/* Builds the PDF ticket. Only the QR code is required: a missing or
   unloadable banner gets a plain header instead of failing the file. */
export async function buildTicketPdf({ event = {}, ticket = {}, reference }) {
  const qr = await qrAsDataUrl(ticket, reference);
  let banner = null;
  try {
    banner = await withTimeout(imageAsJpeg(event.banner), 8000);
  } catch {
    banner = null;
  }

  const doc = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4" });
  const PW = doc.internal.pageSize.getWidth();
  const PH = doc.internal.pageSize.getHeight();

  doc.setFillColor(10, 10, 16);
  doc.rect(0, 0, PW, PH, "F");

  const bannerH = Math.round(PW * (5 / 16));
  if (banner) {
    // Cover the 16:5 strip without stretching the picture
    const ratio = banner.w / banner.h;
    const drawW = ratio > 16 / 5 ? bannerH * ratio : PW;
    const drawH = ratio > 16 / 5 ? bannerH : PW / ratio;
    doc.addImage(banner.data, "JPEG", (PW - drawW) / 2, (bannerH - drawH) / 2, drawW, drawH, undefined, "FAST");
    doc.setFillColor(10, 10, 16);
    doc.rect(0, bannerH, PW, PH - bannerH, "F");
  } else {
    doc.setFillColor(55, 22, 99);
    doc.rect(0, 0, PW, bannerH, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(34);
    doc.setTextColor("#F5F1FB");
    doc.text("TICTIFY", PW / 2, bannerH / 2 + 12, { align: "center" });
  }

  /* Long names wrap; everything below moves down to make room. At most
     three lines, smaller type when it needs more than two. */
  const titleY = bannerH + 36;
  doc.setFont("helvetica", "bold");
  let titleSize = 22;
  doc.setFontSize(titleSize);
  let titleLines = doc.splitTextToSize(text(event.title, "Your event"), PW - 80);
  if (titleLines.length > 2) {
    titleSize = 17;
    doc.setFontSize(titleSize);
    titleLines = doc.splitTextToSize(text(event.title, "Your event"), PW - 80).slice(0, 3);
  }
  const lineH = titleSize * 1.2;
  doc.setTextColor("#EEEAE0");
  doc.text(titleLines, PW / 2, titleY, { align: "center", lineHeightFactor: 1.2 });
  const titleBottom = titleY + (titleLines.length - 1) * lineH;

  const when = new Date(event.date);
  const whenText = Number.isNaN(when.getTime()) ? "Date to be announced" : when.toDateString();
  doc.setFont("helvetica", "normal");
  doc.setFontSize(12);
  doc.setTextColor("#9C9790");
  doc.text(`${whenText}  ·  ${text(event.location, "Venue to be announced")}`, PW / 2, titleBottom + 24, {
    align: "center",
    maxWidth: PW - 80,
  });

  const boxX = 40;
  const boxY = titleBottom + 52;
  const boxW = PW - 80;
  const boxH = 104;
  doc.setFillColor(22, 24, 32);
  doc.roundedRect(boxX, boxY, boxW, boxH, 10, 10, "F");
  doc.setDrawColor(50, 54, 70);
  doc.roundedRect(boxX, boxY, boxW, boxH, 10, 10, "S");

  doc.setFontSize(11);
  doc.setTextColor("#6E6A62");
  doc.text("TICKET TYPE", boxX + 20, boxY + 26);
  doc.text("ADMITS", boxX + 20, boxY + 54);
  doc.text("REFERENCE", boxX + 20, boxY + 82);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.setTextColor("#EEE9E0");
  doc.text(text(ticket.ticketType, "Ticket"), boxX + 148, boxY + 26);
  const admits = Math.max(1, Number(ticket.groupSize) || 1);
  doc.text(`${admits} ${admits === 1 ? "person" : "people"}`, boxX + 148, boxY + 54);
  doc.text(text(reference), boxX + 148, boxY + 82);

  doc.setLineDash([4, 4]);
  doc.setDrawColor(40, 44, 58);
  doc.line(40, boxY + boxH + 24, PW - 40, boxY + boxH + 24);
  doc.setLineDash([]);

  const qrSize = 200;
  const qrX = (PW - qrSize) / 2;
  const qrY = boxY + boxH + 48;
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(qrX - 12, qrY - 12, qrSize + 24, qrSize + 24, 10, 10, "F");
  doc.addImage(qr, "PNG", qrX, qrY, qrSize, qrSize);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor("#9C9790");
  doc.text("Show this QR code at the entrance", PW / 2, qrY + qrSize + 36, { align: "center" });

  doc.setFontSize(9);
  doc.setTextColor("#5C5A54");
  doc.text("Powered by Tictify  ·  tictify.ng", PW / 2, PH - 24, { align: "center" });

  return doc;
}

/* Saves the PDF. In-app browsers get the file opened in a new view
   instead, because they ignore downloads; the page then shows the other
   ways to keep the ticket. Returns "saved" or "opened". */
export function deliverPdf(doc, filename) {
  if (!isInAppBrowser()) {
    doc.save(filename);
    return "saved";
  }
  const url = URL.createObjectURL(doc.output("blob"));
  const view = window.open(url, "_blank");
  if (!view) window.location.href = url;
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return "opened";
}
