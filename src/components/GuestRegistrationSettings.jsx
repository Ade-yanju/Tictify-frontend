/* Guest registration & guest-management settings for an event.
   Controlled component: value = {
     registrationQuestions, ticketEmailMessage, allowReentry,
     oneTicketPerEmail, inviteAllocations: { invite, complimentary, partner }
   } — exactly the fields the events API accepts. */

export const WRAP_PRESET = [
  { key: "meal", label: "Meal preference", type: "select", options: ["Breakfast", "Lunch", "Neither"], required: true },
  { key: "arrival", label: "Expected arrival period", type: "select", options: ["Morning", "Afternoon", "Evening"], required: true },
  { key: "grills", label: "Will you attend the evening live grills?", type: "select", options: ["Yes", "No", "Undecided"], required: true },
  { key: "allergies", label: "Food allergies or dietary requirements", type: "textarea", options: [], required: false },
];

export const EMPTY_GUEST_SETTINGS = {
  registrationQuestions: [],
  ticketEmailMessage: "",
  allowReentry: false,
  oneTicketPerEmail: false,
  inviteAllocations: { invite: 0, complimentary: 0, partner: 0 },
};

export function guestSettingsFromEvent(event = {}) {
  return {
    registrationQuestions: (event.registrationQuestions || []).map((q) => ({ ...q, options: q.options || [] })),
    ticketEmailMessage: event.ticketEmailMessage || "",
    allowReentry: Boolean(event.allowReentry),
    oneTicketPerEmail: Boolean(event.oneTicketPerEmail),
    inviteAllocations: { invite: 0, complimentary: 0, partner: 0, ...(event.inviteAllocations || {}) },
  };
}

/* Shape sent to the API (options typed as comma text become arrays). */
export function guestSettingsPayload(value) {
  return {
    registrationQuestions: value.registrationQuestions.map((q) => ({
      key: q.key,
      label: q.label,
      type: q.type,
      required: Boolean(q.required),
      options: q.type === "select"
        ? (Array.isArray(q.options) ? q.options : String(q.options || "").split(",")).map((o) => String(o).trim()).filter(Boolean)
        : [],
    })),
    ticketEmailMessage: value.ticketEmailMessage,
    allowReentry: value.allowReentry,
    oneTicketPerEmail: value.oneTicketPerEmail,
    inviteAllocations: {
      invite: Math.max(0, parseInt(value.inviteAllocations.invite, 10) || 0),
      complimentary: Math.max(0, parseInt(value.inviteAllocations.complimentary, 10) || 0),
      partner: Math.max(0, parseInt(value.inviteAllocations.partner, 10) || 0),
    },
  };
}

export default function GuestRegistrationSettings({ value, onChange, showAllocations = true }) {
  const set = (patch) => onChange({ ...value, ...patch });
  const questions = value.registrationQuestions;
  const setQuestion = (index, patch) =>
    set({ registrationQuestions: questions.map((q, i) => (i === index ? { ...q, ...patch } : q)) });
  const move = (index, delta) => {
    const next = [...questions];
    const target = index + delta;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    set({ registrationQuestions: next });
  };
  const loadPreset = () => {
    const existing = new Set(questions.map((q) => q.key));
    set({ registrationQuestions: [...questions, ...WRAP_PRESET.filter((q) => !existing.has(q.key)).map((q) => ({ ...q, options: [...q.options] }))] });
  };

  return (
    <div className="grs">
      <style>{CSS}</style>

      <section className="grs-block">
        <div className="grs-head">
          <div>
            <h3>Registration questions</h3>
            <p>Every guest (paid or invited) gives their <strong>full name as on a government ID, email and phone/WhatsApp</strong>. Add any extra questions below.</p>
          </div>
          <button type="button" className="grs-btn grs-btn-soft" onClick={loadPreset}>Load meal / arrival / grills set</button>
        </div>

        {questions.length === 0 && <p className="grs-empty">No extra questions yet.</p>}

        {questions.map((q, index) => (
          <div className="grs-question" key={`${q.key || "q"}-${index}`}>
            <div className="grs-row">
              <label className="grs-field grs-grow">
                <span>Question</span>
                <input value={q.label} maxLength={160} onChange={(e) => setQuestion(index, { label: e.target.value })} placeholder="e.g. Meal preference" />
              </label>
              <label className="grs-field">
                <span>Answer type</span>
                <select value={q.type} onChange={(e) => setQuestion(index, { type: e.target.value })}>
                  <option value="select">Choose one option</option>
                  <option value="text">Short text</option>
                  <option value="textarea">Long text</option>
                </select>
              </label>
            </div>
            {q.type === "select" && (
              <label className="grs-field">
                <span>Options (separate with commas)</span>
                <input
                  value={Array.isArray(q.options) ? q.options.join(", ") : q.options}
                  onChange={(e) => setQuestion(index, { options: e.target.value.split(",").map((o) => o.trimStart()) })}
                  placeholder="Breakfast, Lunch, Neither"
                />
              </label>
            )}
            <div className="grs-question-foot">
              <label className="grs-check">
                <input type="checkbox" checked={Boolean(q.required)} onChange={(e) => setQuestion(index, { required: e.target.checked })} />
                Required
              </label>
              <div className="grs-actions">
                <button type="button" className="grs-icon" onClick={() => move(index, -1)} disabled={index === 0} aria-label="Move up">↑</button>
                <button type="button" className="grs-icon" onClick={() => move(index, 1)} disabled={index === questions.length - 1} aria-label="Move down">↓</button>
                <button type="button" className="grs-btn grs-btn-danger" onClick={() => set({ registrationQuestions: questions.filter((_, i) => i !== index) })}>Remove</button>
              </div>
            </div>
          </div>
        ))}

        <button
          type="button"
          className="grs-btn"
          onClick={() => set({ registrationQuestions: [...questions, { key: "", label: "", type: "select", options: [], required: true }] })}
          disabled={questions.length >= 20}
        >
          + Add question
        </button>
      </section>

      <section className="grs-block">
        <h3>Message in the ticket email</h3>
        <p>Shown above the QR code in every guest's ticket email.</p>
        <textarea
          className="grs-textarea"
          rows={4}
          maxLength={2000}
          value={value.ticketEmailMessage}
          onChange={(e) => set({ ticketEmailMessage: e.target.value })}
          placeholder="e.g. Please bring a valid government-issued ID that matches your registered name. Gates open at 9am."
        />
        <small className="grs-count">{value.ticketEmailMessage.length}/2000</small>
      </section>

      <section className="grs-block">
        <h3>Check-in rules</h3>
        <label className="grs-switch">
          <input type="checkbox" checked={value.allowReentry} onChange={(e) => set({ allowReentry: e.target.checked })} />
          <span><strong>Allow re-entry</strong> — guests can leave and come back on the same QR code. Gate staff scan them in <em>Exit</em> mode on the way out; every exit and re-entry is logged.</span>
        </label>
        <label className="grs-switch">
          <input type="checkbox" checked={value.oneTicketPerEmail} onChange={(e) => set({ oneTicketPerEmail: e.target.checked })} />
          <span><strong>One registration per email</strong> — blocks the same email from buying or registering twice for this event.</span>
        </label>
      </section>

      {showAllocations && (
        <section className="grs-block">
          <h3>Private allocations</h3>
          <p>Caps for private invitations. These are separate from public tickets and never appear on the public page. Use 0 for no limit.</p>
          <div className="grs-row">
            {[
              ["invite", "Invited guests"],
              ["complimentary", "Complimentary"],
              ["partner", "Partners"],
            ].map(([key, label]) => (
              <label className="grs-field" key={key}>
                <span>{label}</span>
                <input
                  type="number"
                  min="0"
                  value={value.inviteAllocations[key]}
                  onChange={(e) => set({ inviteAllocations: { ...value.inviteAllocations, [key]: e.target.value } })}
                />
              </label>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

const CSS = `
.grs { display:flex; flex-direction:column; gap:16px; color:#1d1428; }
.grs-block { padding:18px; border:1px solid #e6dff0; border-radius:14px; background:#fff; }
.grs-block h3 { margin:0 0 6px; color:#1d1428; font:700 17px 'Inter Tight', sans-serif; }
.grs-block p { margin:0 0 12px; color:#4a3d5a; font-size:14px; line-height:1.55; }
.grs-head { display:flex; justify-content:space-between; align-items:flex-start; gap:12px; flex-wrap:wrap; }
.grs-empty { color:#5c4e6c !important; font-style:italic; }
.grs-question { display:flex; flex-direction:column; gap:10px; margin-bottom:12px; padding:14px; border:1px solid #ece6f3; border-radius:12px; background:#fbfaff; }
.grs-row { display:flex; gap:12px; flex-wrap:wrap; }
.grs-field { display:flex; flex-direction:column; gap:6px; min-width:150px; flex:1 1 150px; color:#2b203a; font-size:14px; font-weight:700; }
.grs-grow { flex:3 1 240px; }
.grs-field input, .grs-field select, .grs-textarea { width:100%; min-height:44px; padding:10px 12px; border:1px solid #d9cfe6; border-radius:10px; background:#fff; color:#1d1428; font:500 15px 'Inter Tight', sans-serif; }
.grs-textarea { resize:vertical; }
.grs-field input:focus, .grs-field select:focus, .grs-textarea:focus { outline:2px solid #6320AE; outline-offset:1px; }
.grs-count { display:block; text-align:right; color:#5c4e6c; font-size:13px; margin-top:4px; }
.grs-question-foot { display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; }
.grs-actions { display:flex; gap:8px; }
.grs-check { display:flex; align-items:center; gap:8px; color:#2b203a; font-size:14px; font-weight:700; }
.grs-check input, .grs-switch input { width:20px; height:20px; min-height:0; accent-color:#6320AE; flex:0 0 auto; }
.grs-switch { display:flex; align-items:flex-start; gap:12px; padding:10px 0; color:#2b203a; font-size:14px; line-height:1.5; cursor:pointer; }
.grs-switch input { margin-top:2px; }
.grs-btn { min-height:44px; padding:10px 16px; border:1px solid #6320AE; border-radius:10px; background:#6320AE; color:#fff; font:700 14px 'Inter Tight', sans-serif; cursor:pointer; }
.grs-btn:disabled { opacity:.5; cursor:not-allowed; }
.grs-btn-soft { background:#f0e7ff; color:#561C9B; border-color:#d8c4fb; }
.grs-btn-danger { background:#fff; color:#b3455d; border-color:#efccd5; }
.grs-icon { width:44px; height:44px; border:1px solid #d9cfe6; border-radius:10px; background:#fff; color:#2b203a; font-size:18px; cursor:pointer; }
.grs-icon:disabled { opacity:.4; cursor:not-allowed; }
@media (max-width:600px) { .grs-block { padding:14px; } .grs-head .grs-btn { width:100%; } }
`;
