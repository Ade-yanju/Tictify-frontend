/* ═══════════════════════════════════════════════════════════
   OrganizerProfile.jsx — Public organizer identity
   Built on the organizer design system (components/OrganizerDS).
   Frame: header · form (7) + live "Hosted by" preview (5).
   Upload + save logic is unchanged.
═══════════════════════════════════════════════════════════ */
import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import Icon from "../../components/Icon";
import OrganizerChrome from "../../components/OrganizerChrome";
import TictifyLoader from "../../components/TictifyLoader";
import { PageHead, Panel } from "../../components/OrganizerDS";
import { getToken, getUser, updateProfile } from "../../services/authService";
import { formatWhatsApp } from "../../utils/phone";
import "../../styles/organizer-profile-page.css";

function initials(name = "Organizer") {
  return String(name)
    .split(" ")
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

export default function OrganizerProfile() {
  const navigate = useNavigate();
  const storedUser = useMemo(() => getUser() || {}, []);
  const [name, setName] = useState(storedUser.name || "");
  const [avatar, setAvatar] = useState(storedUser.avatar || "");
  const [selectedFile, setSelectedFile] = useState(null);
  const [preview, setPreview] = useState(storedUser.avatar || "");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const handleFile = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setMessage("");
    setError("");
    if (!/^image\/(png|jpe?g|webp)$/.test(file.type)) {
      setError("Choose a JPG, PNG or WebP image.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("Your profile picture must be 5MB or smaller.");
      return;
    }
    setSelectedFile(file);
    setPreview(URL.createObjectURL(file));
  };

  const uploadAvatar = async (file) => {
    const formData = new FormData();
    formData.append("image", file);
    const response = await fetch(`${import.meta.env.VITE_API_URL}/api/uploads/avatar`, {
      method: "POST",
      headers: { Authorization: `Bearer ${getToken()}` },
      body: formData,
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok || !body.url) throw new Error(body.message || "Profile picture upload failed");
    return body.url;
  };

  const save = async (event) => {
    event.preventDefault();
    setMessage("");
    setError("");
    const cleanName = name.trim();
    if (cleanName.length < 2) {
      setError("Enter a name with at least 2 characters.");
      return;
    }
    setSaving(true);
    try {
      const uploadedAvatar = selectedFile ? await uploadAvatar(selectedFile) : avatar || null;
      const result = await updateProfile({ name: cleanName, avatar: uploadedAvatar });
      const nextUser = result.user || { ...storedUser, name: cleanName, avatar: uploadedAvatar };
      setName(nextUser.name || cleanName);
      setAvatar(nextUser.avatar || "");
      setPreview(nextUser.avatar || "");
      setSelectedFile(null);
      setMessage("Your organizer profile has been updated.");
    } catch (err) {
      setError(err.message || "Could not save your profile.");
    } finally {
      setSaving(false);
    }
  };

  const removeAvatar = () => {
    setSelectedFile(null);
    setAvatar("");
    setPreview("");
  };

  const shownName = name.trim() || "Your name";

  return (
    <OrganizerChrome active="/organizer/profile" legacyPrefix="pf">
      <div className="ds-page pf-page">
        <PageHead kicker="Profile" title="How guests see you" sub="Your name and picture appear on every event you publish, as “Hosted by”." />

        <div className="pf-grid">
          <form className="pf-form" onSubmit={save} noValidate>
            <Panel label="Public identity" title="Organizer details">
              <div className="pf-avatar-row">
                <div className="pf-avatar" aria-hidden="true">
                  {preview ? <img src={preview} alt="" /> : <span>{initials(name)}</span>}
                </div>
                <div className="pf-avatar-text">
                  <strong>Profile picture</strong>
                  <span className="ds-hint">A clear square image. JPG, PNG or WebP, up to 5MB.</span>
                  <div className="pf-avatar-actions">
                    <label className="ds-btn is-secondary pf-upload">
                      <Icon name="image" size={16} /> {preview ? "Change image" : "Upload image"}
                      <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleFile} />
                    </label>
                    {preview && <button type="button" className="ds-btn is-secondary pf-remove" onClick={removeAvatar}>Remove</button>}
                  </div>
                </div>
              </div>

              <label className="ds-field">
                <span className="ds-field-label">Organizer name</span>
                <input value={name} onChange={(event) => setName(event.target.value)} maxLength={80} autoComplete="name" aria-invalid={Boolean(error && name.trim().length < 2)} />
                <span className="ds-hint">Shown as “Hosted by …” on your event pages. {80 - name.length} characters left.</span>
              </label>

              <div className="ds-field">
                <span className="ds-field-label">WhatsApp number</span>
                <div className="ds-input-icon">
                  <Icon name="lock" size={15} />
                  <input value={formatWhatsApp(storedUser.whatsapp) || "Not linked"} readOnly aria-readonly="true" aria-label="WhatsApp number (locked)" />
                  <b>Locked</b>
                </div>
                <span className="ds-hint">Locked because it links your account to Tictify’s WhatsApp services.</span>
              </div>

              {(message || error) && (
                <p className={`ds-alert ${error ? "is-bad" : "is-good"}`} role="status">
                  <Icon name={error ? "alert" : "checkCircle"} size={16} /> {error || message}
                </p>
              )}

              <div className="ds-actions">
                <button type="button" className="ds-btn is-secondary" onClick={() => navigate(-1)}>Cancel</button>
                <button type="submit" className="ds-btn is-primary" disabled={saving}>
                  {saving ? <TictifyLoader inline label="Saving" /> : <><Icon name="check" size={16} /> Save profile</>}
                </button>
              </div>
            </Panel>
          </form>

          <aside className="pf-preview" aria-label="Live preview">
            <span className="ds-label">Live preview</span>
            <div className="pf-ticket">
              <div className="pf-ticket-art" aria-hidden="true">
                <span className="ds-stamp is-live">On sale</span>
              </div>
              <div className="pf-ticket-body">
                <span className="pf-ticket-kicker">Concert · Sat 14 Feb</span>
                <strong className="pf-ticket-title">Your next event</strong>
                <div className="pf-host">
                  <span className="pf-host-avatar">{preview ? <img src={preview} alt="" /> : initials(name)}</span>
                  <span><small>Hosted by</small><b>{shownName}</b></span>
                </div>
              </div>
            </div>
            <p className="ds-hint">This is how your name appears on event cards and pages. Changes show here as you type.</p>
          </aside>
        </div>
      </div>
    </OrganizerChrome>
  );
}
