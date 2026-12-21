import { useCallback, useEffect, useState } from "react";
import AdminShell from "../../components/AdminShell";
import Pagination from "../../components/Pagination";
import { getToken, logout } from "../../services/authService";

const API = import.meta.env.VITE_API_URL || "";

const EMPTY = {
  title: "",
  description: "",
  imageUrl: "",
  destinationUrl: "",
  ctaLabel: "Learn more",
  active: true,
  priority: 0,
  audience: "public",
  startsAt: "",
  endsAt: "",
};

/* datetime-local wants local time, not UTC. */
const toInputDate = (value) => {
  if (!value) return "";
  const d = new Date(value);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
const fmt = (value) => (value ? new Date(value).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" }) : "—");

async function api(path, options = {}) {
  const token = getToken();
  if (!token) {
    logout();
    window.location.assign("/login");
    throw new Error("Signed out");
  }
  const isForm = options.body instanceof FormData;
  const response = await fetch(`${API}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(isForm || !options.body ? {} : { "Content-Type": "application/json" }),
    },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.message || "Request failed");
  return body;
}

function adStatus(ad) {
  const now = Date.now();
  if (!ad.active) return ["Paused", "is-paused"];
  if (ad.startsAt && new Date(ad.startsAt).getTime() > now) return ["Scheduled", "is-scheduled"];
  if (ad.endsAt && new Date(ad.endsAt).getTime() < now) return ["Ended", "is-paused"];
  return ["Live", "is-live"];
}

export default function AdminAds() {
  const [ads, setAds] = useState([]);
  const [meta, setMeta] = useState({ total: 0 });
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [form, setForm] = useState(EMPTY);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [showForm, setShowForm] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const body = await api(`/api/admin/ads?page=${page}&perPage=${perPage}`);
      setAds(body.ads || []);
      setMeta(body.meta || { total: 0 });
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [page, perPage]);

  useEffect(() => { load(); }, [load]);

  const set = (key) => (e) => {
    const value = e.target.type === "checkbox" ? e.target.checked : e.target.value;
    setForm((f) => ({ ...f, [key]: value }));
  };

  const startCreate = () => { setForm(EMPTY); setEditingId(null); setShowForm(true); setNotice(""); setError(""); };
  const startEdit = (ad) => {
    setForm({
      ...EMPTY,
      ...ad,
      startsAt: toInputDate(ad.startsAt),
      endsAt: toInputDate(ad.endsAt),
    });
    setEditingId(ad._id);
    setShowForm(true);
    setNotice("");
    setError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const uploadImage = async (file) => {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) { setError("Image must be 5MB or smaller"); return; }
    setUploading(true);
    setError("");
    try {
      const data = new FormData();
      data.append("image", file);
      const body = await api("/api/admin/ads/upload", { method: "POST", body: data });
      setForm((f) => ({ ...f, imageUrl: body.url }));
    } catch (e) {
      setError(e.message);
    } finally {
      setUploading(false);
    }
  };

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const payload = {
        title: form.title,
        description: form.description,
        imageUrl: form.imageUrl,
        destinationUrl: form.destinationUrl,
        ctaLabel: form.ctaLabel,
        active: form.active,
        priority: Number(form.priority) || 0,
        audience: form.audience,
        startsAt: form.startsAt ? new Date(form.startsAt).toISOString() : null,
        endsAt: form.endsAt ? new Date(form.endsAt).toISOString() : null,
      };
      if (editingId) await api(`/api/admin/ads/${editingId}`, { method: "PATCH", body: JSON.stringify(payload) });
      else await api("/api/admin/ads", { method: "POST", body: JSON.stringify(payload) });
      setNotice(editingId ? "Ad updated." : "Ad created. Visitors will see it the next time they open Tictify.");
      setShowForm(false);
      setEditingId(null);
      setForm(EMPTY);
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const toggle = async (ad) => {
    try {
      await api(`/api/admin/ads/${ad._id}`, { method: "PATCH", body: JSON.stringify({ active: !ad.active }) });
      load();
    } catch (e) { setError(e.message); }
  };

  const remove = async (ad) => {
    if (!window.confirm(`Delete the ad "${ad.title}"? This cannot be undone.`)) return;
    try {
      await api(`/api/admin/ads/${ad._id}`, { method: "DELETE" });
      setNotice("Ad deleted.");
      load();
    } catch (e) { setError(e.message); }
  };

  return (
    <AdminShell active="/admin/ads">
      <style>{CSS}</style>
      <div className="aad-page">
        <header className="aad-head">
          <div>
            <p className="aad-eyebrow">MARKETING</p>
            <h1>Ads</h1>
            <p className="aad-sub">Create pop-up adverts. When someone opens Tictify, the live ad with the highest priority pops up once per visit. Clicking the image sends them to your link.</p>
          </div>
          {!showForm && <button className="aad-primary" onClick={startCreate}>+ Create ad</button>}
        </header>

        {error && <div className="aad-alert is-error" role="alert">{error}</div>}
        {notice && <div className="aad-alert" role="status">{notice}</div>}

        {showForm && (
          <form className="aad-card aad-form" onSubmit={save}>
            <h2>{editingId ? "Edit ad" : "New ad"}</h2>
            <div className="aad-form-grid">
              <div className="aad-fields">
                <label>Title *<input value={form.title} onChange={set("title")} maxLength={120} required placeholder="e.g. THE WRAP ’26 — tickets on sale" /></label>
                <label>Description<textarea value={form.description} onChange={set("description")} maxLength={1000} rows={4} placeholder="Tell people what the ad is about" /></label>
                <label>Destination link * <span className="aad-hint">Full link (https://…) or a Tictify page like /events/my-event</span>
                  <input value={form.destinationUrl} onChange={set("destinationUrl")} required placeholder="https://… or /events/…" />
                </label>
                <div className="aad-row">
                  <label>Button text<input value={form.ctaLabel} onChange={set("ctaLabel")} maxLength={40} /></label>
                  <label>Priority<input type="number" value={form.priority} onChange={set("priority")} /></label>
                </div>
                <div className="aad-row">
                  <label>Starts (optional)<input type="datetime-local" value={form.startsAt} onChange={set("startsAt")} /></label>
                  <label>Ends (optional)<input type="datetime-local" value={form.endsAt} onChange={set("endsAt")} /></label>
                </div>
                <div className="aad-row">
                  <label>Show to
                    <select value={form.audience} onChange={set("audience")}>
                      <option value="public">Public pages only</option>
                      <option value="all">Everyone (incl. organizer pages)</option>
                    </select>
                  </label>
                  <label className="aad-check"><input type="checkbox" checked={form.active} onChange={set("active")} /> Active</label>
                </div>
              </div>

              <div className="aad-image-col">
                <span className="aad-label">Image *</span>
                <div className="aad-preview">
                  {form.imageUrl ? <img src={form.imageUrl} alt="Ad preview" /> : <span>No image yet</span>}
                </div>
                <label className="aad-upload">
                  {uploading ? "Uploading…" : form.imageUrl ? "Replace image" : "Upload image"}
                  <input type="file" accept="image/*" onChange={(e) => uploadImage(e.target.files?.[0])} disabled={uploading} />
                </label>
                <label>…or paste an image URL<input value={form.imageUrl} onChange={set("imageUrl")} placeholder="https://…" /></label>
              </div>
            </div>
            <div className="aad-actions">
              <button type="submit" className="aad-primary" disabled={saving || uploading || !form.imageUrl}>{saving ? "Saving…" : editingId ? "Save changes" : "Publish ad"}</button>
              <button type="button" className="aad-ghost" onClick={() => { setShowForm(false); setEditingId(null); }}>Cancel</button>
            </div>
          </form>
        )}

        <section className="aad-card">
          <h2>All ads</h2>
          {loading ? (
            <p className="aad-muted">Loading ads…</p>
          ) : ads.length === 0 ? (
            <p className="aad-muted">No ads yet. Create one to show a pop-up to visitors.</p>
          ) : (
            <div className="aad-list">
              {ads.map((ad) => {
                const [label, cls] = adStatus(ad);
                const ctr = ad.views ? ((ad.clicks / ad.views) * 100).toFixed(1) : "0.0";
                return (
                  <article key={ad._id} className="aad-item">
                    <img src={ad.imageUrl} alt="" />
                    <div className="aad-item-body">
                      <div className="aad-item-top">
                        <h3>{ad.title}</h3>
                        <span className={`aad-status ${cls}`}>{label}</span>
                      </div>
                      {ad.description && <p>{ad.description}</p>}
                      <a href={ad.destinationUrl} target="_blank" rel="noopener noreferrer" className="aad-link">{ad.destinationUrl}</a>
                      <div className="aad-stats">
                        <span><strong>{ad.views || 0}</strong> views</span>
                        <span><strong>{ad.clicks || 0}</strong> clicks</span>
                        <span><strong>{ctr}%</strong> click rate</span>
                        <span>Priority {ad.priority || 0}</span>
                        <span>{fmt(ad.startsAt)} → {fmt(ad.endsAt)}</span>
                      </div>
                      <div className="aad-item-actions">
                        <button className="aad-ghost" onClick={() => startEdit(ad)}>Edit</button>
                        <button className="aad-ghost" onClick={() => toggle(ad)}>{ad.active ? "Pause" : "Activate"}</button>
                        <button className="aad-danger" onClick={() => remove(ad)}>Delete</button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
          <Pagination
            page={page}
            total={meta.total || 0}
            perPage={perPage}
            perPageOptions={[10, 20, 50]}
            onPage={setPage}
            onPerPage={(n) => { setPerPage(n); setPage(1); }}
            disabled={loading}
            label="ads"
          />
        </section>
      </div>
    </AdminShell>
  );
}

const CSS = `
.aad-page { max-width:1100px; margin:0 auto; color:#F5F1FB; }
.aad-head { display:flex; justify-content:space-between; align-items:flex-end; gap:18px; flex-wrap:wrap; margin-bottom:22px; }
.aad-eyebrow { margin:0 0 8px; color:#C9B2F7; font-size:13px; font-weight:800; letter-spacing:.14em; }
.aad-head h1 { margin:0; font:800 clamp(28px,4.8vw,46px)/1.1 'Inter Tight',sans-serif; }
.aad-sub { margin:10px 0 0; max-width:640px; color:#DDD5EA; font-size:16px; line-height:1.6; }
.aad-primary { min-height:46px; padding:12px 20px; border:0; border-radius:12px; background:#6320AE; color:#fff; font:800 15px 'Inter Tight',sans-serif; cursor:pointer; }
.aad-primary:disabled { opacity:.55; cursor:not-allowed; }
.aad-ghost { min-height:44px; padding:9px 14px; border:1px solid rgba(255,255,255,.25); border-radius:10px; background:transparent; color:#F5F1FB; font:700 14px 'Inter Tight',sans-serif; cursor:pointer; }
.aad-ghost:hover { border-color:#C9B2F7; color:#DCCBFA; }
.aad-danger { min-height:44px; padding:9px 14px; border:1px solid rgba(255,120,110,.55); border-radius:10px; background:transparent; color:#ffb3b0; font:700 14px 'Inter Tight',sans-serif; cursor:pointer; }
.aad-alert { margin-bottom:14px; padding:13px 16px; border:1px solid rgba(107,240,160,.45); border-radius:12px; background:rgba(107,240,160,.1); color:#9ff7c5; font-size:15px; }
.aad-alert.is-error { border-color:rgba(255,120,110,.5); background:rgba(224,92,92,.12); color:#ffc2bf; }
.aad-card { margin-bottom:18px; padding:20px; border:1px solid rgba(255,255,255,.14); border-radius:18px; background:#150F22; }
.aad-card h2 { margin:0 0 14px; font:700 20px 'Inter Tight',sans-serif; }
.aad-muted { color:#DDD5EA; }
.aad-form-grid { display:grid; grid-template-columns:minmax(0,1.4fr) minmax(0,1fr); gap:22px; }
.aad-fields { display:flex; flex-direction:column; gap:14px; }
.aad-form label { display:flex; flex-direction:column; gap:6px; color:#ECE6F5; font-size:14px; font-weight:700; }
.aad-hint { color:#D3CAE3; font-weight:500; font-size:13px; }
.aad-form input, .aad-form textarea, .aad-form select { width:100%; min-height:46px; padding:10px 12px; border:1px solid rgba(255,255,255,.22); border-radius:10px; background:#0F0A18; color:#F5F1FB; font:500 16px 'Inter Tight',sans-serif; color-scheme:dark; }
.aad-form textarea { resize:vertical; }
.aad-row { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:12px; }
.aad-form .aad-check { flex-direction:row; align-items:center; align-self:end; min-height:46px; gap:10px; }
.aad-form .aad-check input { width:22px; height:22px; min-height:0; accent-color:#C9B2F7; }
.aad-image-col { display:flex; flex-direction:column; gap:12px; }
.aad-label { color:#ECE6F5; font-size:14px; font-weight:700; }
.aad-preview { display:grid; place-items:center; min-height:200px; border:1px dashed rgba(255,255,255,.25); border-radius:14px; background:#0F0A18; overflow:hidden; color:#D3CAE3; }
.aad-preview img { width:100%; height:auto; max-height:320px; object-fit:contain; }
.aad-form .aad-upload { position:relative; align-items:center; justify-content:center; min-height:46px; border:1px solid #C9B2F7; border-radius:10px; color:#DCCBFA; cursor:pointer; }
.aad-form .aad-upload input { position:absolute; inset:0; opacity:0; cursor:pointer; }
.aad-actions { display:flex; gap:10px; flex-wrap:wrap; margin-top:20px; }
.aad-list { display:flex; flex-direction:column; gap:14px; }
.aad-item { display:grid; grid-template-columns:180px minmax(0,1fr); gap:16px; padding:14px; border:1px solid rgba(255,255,255,.12); border-radius:14px; background:#0a0c13; }
.aad-item img { width:100%; aspect-ratio:4/3; object-fit:cover; border-radius:10px; background:#0F0A18; }
.aad-item-top { display:flex; justify-content:space-between; align-items:flex-start; gap:10px; }
.aad-item h3 { margin:0; font:700 18px 'Inter Tight',sans-serif; }
.aad-item p { margin:6px 0; color:#DDD5EA; font-size:15px; }
.aad-link { display:block; color:#d9b8ff; font-size:14px; overflow-wrap:anywhere; }
.aad-stats { display:flex; flex-wrap:wrap; gap:8px 16px; margin-top:10px; color:#DDD5EA; font-size:14px; }
.aad-stats strong { color:#F5F1FB; }
.aad-item-actions { display:flex; gap:8px; flex-wrap:wrap; margin-top:12px; }
.aad-status { flex:0 0 auto; padding:4px 11px; border-radius:999px; font-size:13px; font-weight:800; }
.aad-status.is-live { background:rgba(107,240,160,.16); color:#7df5b0; }
.aad-status.is-paused { background:rgba(255,255,255,.1); color:#ECE6F5; }
.aad-status.is-scheduled { background:rgba(201,178,247,.16); color:#DCCBFA; }
@media (max-width:760px) {
  .aad-form-grid, .aad-row { grid-template-columns:minmax(0,1fr); }
  .aad-item { grid-template-columns:minmax(0,1fr); }
  .aad-card { padding:16px; }
}
`;
