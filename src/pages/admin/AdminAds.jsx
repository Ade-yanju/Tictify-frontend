/* ═══════════════════════════════════════════════════════════
   AdminAds.jsx — Pop-up ads (admin)
   Built on the shared design system (components/OrganizerDS).
   Frame
     head       kicker · title · create
     composer   fields · live pop-up preview · upload
     grid       ad cards (image · status · link · views / clicks / rate)
     pager
   Every load, upload, save, pause and delete call is unchanged.
═══════════════════════════════════════════════════════════ */
import { useCallback, useEffect, useState } from "react";
import AdminChrome from "../../components/AdminChrome";
import Icon from "../../components/Icon";
import Pagination from "../../components/Pagination";
import { Empty, PageHead, Skeleton, Stamp } from "../../components/OrganizerDS";
import { getToken, logout } from "../../services/authService";
import "../../styles/admin-ads.css";

/* adStatus() label → stamp tone */
const STAMP = { Live: "LIVE", Paused: "DRAFT", Scheduled: "PENDING", Ended: "ENDED" };

const API = import.meta.env.VITE_API_URL || "";

/* Priority levels for pop-ups. When several are live at once, each level
   gets this many shares of the showings: Top is shown 8 times as often as
   Low. The server uses the same numbers. */
const LEVELS = [
  { value: "low", label: "Low", shares: 1 },
  { value: "normal", label: "Normal", shares: 2 },
  { value: "high", label: "High", shares: 4 },
  { value: "top", label: "Top", shares: 8 },
];
const levelLabel = (level) => (LEVELS.find((l) => l.value === level) || LEVELS[1]).label;

const EMPTY = {
  title: "",
  description: "",
  imageUrl: "",
  destinationUrl: "",
  ctaLabel: "Learn more",
  active: true,
  level: "normal",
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
  const [liveShares, setLiveShares] = useState({});

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const body = await api(`/api/admin/ads?page=${page}&perPage=${perPage}`);
      setAds(body.ads || []);
      setMeta(body.meta || { total: 0 });
      setLiveShares(body.live?.shares || {});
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
      level: ad.level || "normal",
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
        level: form.level,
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
    <AdminChrome active="/admin/ads">
      <div className="ds-page adm-page aad-page">
        <PageHead
          kicker="Marketing"
          title="Pop-up ads"
          sub="When someone opens Tictify, one live ad pops up once per visit. With several live, higher priority levels are shown more often. Tapping the image takes them to your link."
        >
          {!showForm && (
            <button type="button" className="ds-btn is-primary" onClick={startCreate}>
              <Icon name="plus" size={16} /> Create ad
            </button>
          )}
        </PageHead>

        {error && <p className="ds-alert is-bad" role="alert"><Icon name="alertTriangle" size={16} /><span>{error}</span></p>}
        {notice && <p className="ds-alert is-good" role="status"><Icon name="checkCircle" size={16} /><span>{notice}</span></p>}

        {showForm && (
          <form className="ds-panel aad-composer" onSubmit={save}>
            <div className="ds-panel-head">
              <div>
                <span className="ds-label">{editingId ? "Editing" : "New ad"}</span>
                <h2 className="ds-panel-title">{editingId ? "Edit ad" : "Create a pop-up"}</h2>
              </div>
            </div>

            <div className="aad-composer-grid">
              <div className="aad-fields">
                <label className="ds-field">
                  <span className="ds-field-label">Title</span>
                  <input value={form.title} onChange={set("title")} maxLength={120} required placeholder="e.g. THE WRAP ’26 — tickets on sale" />
                </label>
                <label className="ds-field">
                  <span className="ds-field-label">Description <span className="adm-opt">optional</span></span>
                  <textarea value={form.description} onChange={set("description")} maxLength={1000} rows={3} placeholder="Tell people what the ad is about" />
                </label>
                <label className="ds-field">
                  <span className="ds-field-label">Destination link</span>
                  <input value={form.destinationUrl} onChange={set("destinationUrl")} required placeholder="https://… or /events/…" />
                  <span className="ds-hint">A full link (https://…) or a Tictify page like /events/my-event.</span>
                </label>
                <div className="aad-row">
                  <label className="ds-field">
                    <span className="ds-field-label">Button text</span>
                    <input value={form.ctaLabel} onChange={set("ctaLabel")} maxLength={40} />
                  </label>
                  <label className="ds-field">
                    <span className="ds-field-label">Priority level</span>
                    <select value={form.level} onChange={set("level")}>
                      {LEVELS.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
                    </select>
                    <span className="ds-hint">When several pop-ups are live, Top is shown 2× as often as High, 4× Normal, 8× Low. Separate from the billboard.</span>
                  </label>
                </div>
                <div className="aad-row">
                  <label className="ds-field">
                    <span className="ds-field-label">Starts <span className="adm-opt">optional</span></span>
                    <input type="datetime-local" value={form.startsAt} onChange={set("startsAt")} />
                  </label>
                  <label className="ds-field">
                    <span className="ds-field-label">Ends <span className="adm-opt">optional</span></span>
                    <input type="datetime-local" value={form.endsAt} onChange={set("endsAt")} />
                  </label>
                </div>
                <div className="aad-row">
                  <label className="ds-field">
                    <span className="ds-field-label">Show to</span>
                    <select value={form.audience} onChange={set("audience")}>
                      <option value="public">Public pages only</option>
                      <option value="all">Everyone (incl. organizer pages)</option>
                    </select>
                  </label>
                  <label className={`aad-switch ${form.active ? "is-on" : ""}`}>
                    <input type="checkbox" checked={form.active} onChange={set("active")} />
                    <span className="aad-switch-track" aria-hidden="true"><i /></span>
                    <span>{form.active ? "Active" : "Paused"}</span>
                  </label>
                </div>
              </div>

              <div className="aad-media">
                <span className="ds-field-label">Image</span>
                <div className="aad-popup" aria-label="Pop-up preview">
                  <span className="aad-popup-tag">Preview</span>
                  <div className="aad-popup-img">
                    {form.imageUrl ? <img src={form.imageUrl} alt="Ad preview" /> : <span><Icon name="image" size={26} />No image yet</span>}
                  </div>
                  <div className="aad-popup-body">
                    <strong>{form.title || "Your ad title"}</strong>
                    {form.description && <p>{form.description}</p>}
                    <span className="aad-popup-cta">{form.ctaLabel || "Learn more"}</span>
                  </div>
                </div>
                <label className="ds-btn is-secondary aad-upload">
                  <Icon name="image" size={16} />
                  {uploading ? "Uploading…" : form.imageUrl ? "Replace image" : "Upload image"}
                  <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={(e) => uploadImage(e.target.files?.[0])} disabled={uploading} />
                </label>
                <label className="ds-field">
                  <span className="ds-field-label">…or paste an image URL</span>
                  <input value={form.imageUrl} onChange={set("imageUrl")} placeholder="https://…" />
                </label>
              </div>
            </div>

            <div className="aad-actions">
              <button type="button" className="ds-btn is-secondary" onClick={() => { setShowForm(false); setEditingId(null); }}>Cancel</button>
              <button type="submit" className="ds-btn is-primary" disabled={saving || uploading || !form.imageUrl}>
                {saving ? "Saving…" : editingId ? "Save changes" : "Publish ad"}
              </button>
            </div>
          </form>
        )}

        <div className="adm-toolbar">
          <h2 className="aad-dir-title">All ads <small>{(meta.total || 0).toLocaleString("en-NG")}</small></h2>
        </div>

        {loading ? (
          <Skeleton blocks={[[300, 300, 300]]} />
        ) : ads.length === 0 ? (
          <Empty
            icon="image"
            title="No ads yet"
            action={!showForm && <button type="button" className="ds-btn is-primary" onClick={startCreate}><Icon name="plus" size={16} /> Create ad</button>}
          >
            Create one to show a pop-up to visitors.
          </Empty>
        ) : (
          <div className="aad-grid">
            {ads.map((ad) => {
              const [label] = adStatus(ad);
              const ctr = ad.views ? ((ad.clicks / ad.views) * 100).toFixed(1) : "0.0";
              return (
                <article key={ad._id} className={`aad-card ${editingId === ad._id ? "is-editing" : ""}`}>
                  <div className="aad-card-img">
                    <img src={ad.imageUrl} alt="" />
                    <span className="aad-card-stamp"><Stamp status={STAMP[label]}>{label.toLowerCase()}</Stamp></span>
                    <span className={`aad-card-pri is-${ad.level || "normal"}`} title={liveShares[ad._id] != null ? `Shown in ${liveShares[ad._id]}% of pop-ups right now` : "Priority level"}>
                      {levelLabel(ad.level)}{liveShares[ad._id] != null && ` · ${liveShares[ad._id]}%`}
                    </span>
                  </div>
                  <div className="aad-card-body">
                    <h3>{ad.title}</h3>
                    {ad.description && <p>{ad.description}</p>}
                    <a href={ad.destinationUrl} target="_blank" rel="noopener noreferrer" className="aad-link">
                      <Icon name="link" size={13} /> {ad.destinationUrl}
                    </a>
                    <dl className="aad-stats">
                      <div><dt>Views</dt><dd>{(ad.views || 0).toLocaleString("en-NG")}</dd></div>
                      <div><dt>Clicks</dt><dd>{(ad.clicks || 0).toLocaleString("en-NG")}</dd></div>
                      <div><dt>Click rate</dt><dd>{ctr}%</dd></div>
                    </dl>
                    <p className="aad-window"><Icon name="clock" size={13} /> {fmt(ad.startsAt)} → {fmt(ad.endsAt)}</p>
                  </div>
                  <div className="aad-card-actions">
                    <button type="button" className="adm-mini" onClick={() => startEdit(ad)}>Edit</button>
                    <button type="button" className="adm-mini" onClick={() => toggle(ad)}>{ad.active ? "Pause" : "Activate"}</button>
                    <button type="button" className="adm-mini is-danger" onClick={() => remove(ad)}>Delete</button>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        <Pagination
          light
          page={page}
          total={meta.total || 0}
          perPage={perPage}
          perPageOptions={[10, 20, 50]}
          onPage={setPage}
          onPerPage={(n) => { setPerPage(n); setPage(1); }}
          disabled={loading}
          label="ads"
        />
      </div>
    </AdminChrome>
  );
}
