/* Shared helpers for the top-of-page billboard (components/Billboard.jsx)
   and the advertise pages. */

/* Order the cards so each appears in proportion to its plan's weight
   (smooth weighted round robin: 3,2,1 → A B A C B A, never bunched). */
export function rotationOrder(ads) {
  const weights = ads.map((a) => Math.max(1, Number(a.weight) || 1));
  const total = weights.reduce((s, w) => s + w, 0);
  const current = weights.map(() => 0);
  const order = [];
  for (let n = 0; n < total; n += 1) {
    let best = 0;
    for (let i = 0; i < weights.length; i += 1) {
      current[i] += weights[i];
      if (current[i] > current[best]) best = i;
    }
    current[best] -= total;
    order.push(best);
  }
  return order;
}

/* Where a click goes: in-app path, or an outside link in a new tab */
const OWN_HOSTS = ["tictify.ng", "www.tictify.ng", "tictify.vercel.app"];
export function billboardTarget(link) {
  const text = String(link || "").trim();
  if (text.startsWith("/") && !text.startsWith("//")) return { internal: true, path: text };
  try {
    const url = new URL(text);
    if (!["http:", "https:"].includes(url.protocol)) return null;
    if (url.origin === window.location.origin || OWN_HOSTS.includes(url.hostname)) {
      return { internal: true, path: `${url.pathname}${url.search}${url.hash}` || "/" };
    }
    return { internal: false, url: url.toString() };
  } catch {
    return null;
  }
}

export const naira = (n) => `₦${Number(n || 0).toLocaleString("en-NG")}`;

export const bookingTokenKey = (reference) => `tf-adbook:${reference}`;

/* Smaller, modern-format copies of Cloudinary images (others unchanged) */
export function billboardImage(url, width = 640) {
  const text = String(url || "");
  if (!/^https:\/\/res\.cloudinary\.com\/.+\/image\/upload\//.test(text)) return text;
  return text.replace("/image/upload/", `/image/upload/f_auto,q_auto,c_limit,w_${width}/`);
}
