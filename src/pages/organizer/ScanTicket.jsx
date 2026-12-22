/* ═══════════════════════════════════════════════════════════
   ScanTicket.jsx — Gate scanner
   Built on the organizer design system (components/OrganizerDS).
   Frame (≥1024: 7/5 · below: one column, scanner first)
     head      kicker · event title · connection stamp · change event
     scanner   ink console: mode switch · viewfinder · camera CTA · manual code
     side      live gate count · offline readiness · honesty note
   Scanner lifecycle (html5-qrcode) and the offline queue are unchanged;
   /gate/scan (standalone) renders the same console for gate staff.
═══════════════════════════════════════════════════════════ */
import { useEffect, useRef, useState } from "react";
import { Html5Qrcode } from "html5-qrcode";
import {
  scanTicket,
  fetchGateManifest,
  syncGateAdmits,
} from "../../services/ticketService";
import {
  getDeviceId,
  newScanId,
  saveManifest,
  loadCached,
  localScan,
  recordOnlineAdmit,
  pendingCount,
  getPending,
  markSynced,
} from "../../services/gateOffline";
import {
  getToken,
  getGateToken,
  getGateStaff,
  clearGateSession,
} from "../../services/authService";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import Icon from "../../components/Icon";
import OrganizerChrome from "../../components/OrganizerChrome";
import { num } from "../../utils/organizerFormat";
import "../../styles/organizer-scan-console.css";

/* ── Shell: organizer chrome, or a slim branded bar for gate staff ── */
function Shell({ standalone = false, eventId, children }) {
  if (standalone) {
    return (
      <div className="ds-scope sx-gate-shell">
        <header className="sx-gate-bar">
          <div className="sx-gate-brand">
            <img src="/logo.png" alt="" onError={(e) => { e.currentTarget.style.display = "none"; }} />
            <span><strong>Tictify gate</strong><small>Scanner access</small></span>
          </div>
          <div className="sx-gate-who">
            <span>{getGateStaff()?.name || "Gate staff"}</span>
            <button type="button" onClick={() => { clearGateSession(); window.location.href = `/gate/login?event=${encodeURIComponent(eventId || "")}`; }}>
              <Icon name="signOut" size={15} />
              Log out
            </button>
          </div>
        </header>
        <main className="sx-gate-main">{children}</main>
      </div>
    );
  }
  return <OrganizerChrome active="/organizer/scan/select" legacyPrefix="console">{children}</OrganizerChrome>;
}

export default function ScanTicket({ standalone = false }) {

  const navigate = useNavigate();
  const [params] = useSearchParams();
  const eventId = params.get("event");

  const qrRegionId = "qr-reader";
  const scannerRef = useRef(null);
  const activeScanRef = useRef(false);
  const deviceIdRef = useRef(getDeviceId());
  const flushingRef = useRef(false);

  const [manualCode, setManualCode] = useState("");
  /* ENTRY admits / re-admits; EXIT logs a guest stepping out (re-entry events) */
  const [scanMode, setScanMode] = useState("ENTRY");
  const [processing, setProcessing] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [modal, setModal] = useState(null);
  const [gate, setGate] = useState(null);

  /* ── Offline state ── */
  const [online, setOnline] = useState(
    typeof navigator === "undefined" ? true : navigator.onLine,
  );
  const [manifestState, setManifestState] = useState("idle"); // idle|loading|ready|error
  const [manifestInfo, setManifestInfo] = useState(null); // { eventTitle, count, generatedAt }
  const [queued, setQueued] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [syncSummary, setSyncSummary] = useState(null); // { synced, conflicts:[...] }

  async function refreshQueued() {
    if (!eventId) return;
    try {
      setQueued(await pendingCount(eventId));
    } catch {
      /* ignore */
    }
  }

  /* ── Pull the manifest and cache it for offline use ── */
  async function loadManifest({ silent = false } = {}) {
    if (!eventId) return;
    if (!silent) setManifestState("loading");
    try {
      const data = await fetchGateManifest(
        eventId,
        standalone ? getGateToken() : getToken(),
      );
      const { record } = await saveManifest(eventId, data);
      setManifestInfo({
        eventTitle: data.eventTitle,
        count: (data.tickets || []).length,
        generatedAt: record?.manifest?.generatedAt,
      });
      setManifestState("ready");
    } catch (err) {
      // Network failure → fall back to whatever we cached earlier
      const cached = await loadCached(eventId);
      if (cached?.manifest) {
        setManifestInfo({
          eventTitle: cached.manifest.eventTitle,
          count: (cached.manifest.tickets || []).length,
          generatedAt: cached.manifest.generatedAt,
        });
        setManifestState("ready");
        if (err.offline) setOnline(false);
      } else {
        setManifestState("error");
      }
    }
  }

  /* ── Flush queued offline admits to the server, reconcile ── */
  async function flushQueue({ announce = true } = {}) {
    if (!eventId || flushingRef.current) return;
    let pending;
    try {
      pending = await getPending(eventId);
    } catch {
      return;
    }
    if (!pending.length) {
      await refreshQueued();
      return;
    }

    flushingRef.current = true;
    setSyncing(true);
    try {
      const resp = await syncGateAdmits(
        eventId,
        pending.map((p) => ({
          code: p.code,
          clientScanId: p.clientScanId,
          at: p.at,
          deviceId: p.deviceId,
        })),
        standalone ? getGateToken() : getToken(),
      );
      const results = resp.results || [];
      // admitted + already are both durably recorded server-side
      const done = results
        .filter((r) => r.result === "admitted" || r.result === "already")
        .map((r) => r.clientScanId);
      await markSynced(eventId, done);

      // A conflict = this device admitted the guest offline, but the
      // server refused (another device/online already took the seat).
      const conflicts = results
        .filter((r) => r.result === "denied")
        .map((r) => {
          const src = pending.find((p) => p.clientScanId === r.clientScanId);
          return { code: r.code || src?.code, reason: r.reason, message: r.message };
        });

      setOnline(true);
      await loadManifest({ silent: true }); // pull authoritative counts back
      await refreshQueued();
      if (announce) {
        setSyncSummary({
          synced: done.length,
          denied: results.filter((r) => r.result === "denied").length,
          conflicts,
        });
      }
    } catch (err) {
      if (err.offline) setOnline(false);
      // leave the queue intact; it retries on next reconnect
    } finally {
      flushingRef.current = false;
      setSyncing(false);
    }
  }

  /* ================= LIVE GATE STATS ================= */
  async function fetchGate() {
    if (!eventId) return;
    try {
      const res = await fetch(
        `${import.meta.env.VITE_API_URL}/api/tickets/gate/${eventId}`,
        {
          headers: {
            Authorization: `Bearer ${standalone ? getGateToken() : getToken()}`,
          },
        },
      );
      if (!res.ok) return; // keep last values
      const data = await res.json();
      setGate(data);
    } catch {
      /* silent — keep last values */
    }
  }

  useEffect(() => {
    if (!eventId) return;
    const firstFetch = window.setTimeout(fetchGate, 0);
    const interval = setInterval(fetchGate, 10000);
    return () => {
      window.clearTimeout(firstFetch);
      clearInterval(interval);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eventId]);

  /* ================= GUARD ================= */
  useEffect(() => {
    if (standalone && !getGateToken()) {
      navigate(`/gate/login?event=${encodeURIComponent(eventId || "")}`, { replace: true });
      return;
    }
    if (!eventId) {
      navigate(standalone ? "/gate/login" : "/organizer/scan/select", { replace: true });
    }
  }, [eventId, navigate, standalone]);

  /* ================= ARM OFFLINE GATE ================= */
  useEffect(() => {
    if (!eventId) return;
    const firstSync = window.setTimeout(() => {
      loadManifest();
      refreshQueued();
      flushQueue({ announce: false }); // clear any leftover queue on entry
    }, 0);

    const goOnline = () => {
      setOnline(true);
      flushQueue({ announce: true });
    };
    const goOffline = () => setOnline(false);
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    return () => {
      window.clearTimeout(firstSync);
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eventId]);

  /* ================= START CAMERA ================= */
  const startCamera = async () => {
    if (scanning || processing) return;

    try {
      const scanner = new Html5Qrcode(qrRegionId);
      scannerRef.current = scanner;

      const cameras = await Html5Qrcode.getCameras();
      if (!cameras.length) {
        throw new Error("No camera available on this device");
      }

      // 🔑 Always prefer back camera
      const camera =
        cameras.find((c) =>
          /back|rear|environment/i.test(c.label),
        ) || cameras[cameras.length - 1];

      setScanning(true);
      activeScanRef.current = true;

      await scanner.start(
        camera.id,
        {
          fps: 10,
          qrbox: { width: 240, height: 240 },
          aspectRatio: 1,
          disableFlip: true,
        },
        async (decodedText) => {
          if (!activeScanRef.current || processing) return;
          activeScanRef.current = false;
          await handleScan(decodedText);
        },
      );
    } catch {
      await stopCamera();
      setModal({
        type: "error",
        message:
          "Camera permission denied or unavailable. Please allow camera access or use manual entry.",
      });
    }
  };

  /* ================= STOP CAMERA ================= */
  const stopCamera = async () => {
    try {
      if (scannerRef.current) {
        await scannerRef.current.stop();
        await scannerRef.current.clear();
      }
    } catch {
      /* Camera teardown can race with browser permission prompts. */
    }
    scannerRef.current = null;
    setScanning(false);
    activeScanRef.current = false;
  };

  /* ── Offline validation against the cached manifest ── */
  async function doOfflineScan(code) {
    const r = await localScan(eventId, code, deviceIdRef.current);
    await refreshQueued();

    if (r.status === "VALID") {
      const groupInfo =
        r.groupSize > 1
          ? ` · ${r.remaining} of ${r.groupSize} entries left`
          : "";
      setModal({
        type: "success",
        offline: true,
        message: `${r.guestName || "Guest"} admitted${groupInfo}${
          r.cacheWarning ? ` — ${r.cacheWarning}` : ""
        }`,
      });
    } else if (r.status === "USED") {
      setModal({
        type: "error",
        offline: true,
        message: `Already admitted — all ${r.groupSize} on this ticket are in${
          r.guestName ? ` (${r.guestName})` : ""
        }`,
      });
      activeScanRef.current = true;
    } else {
      setModal({
        type: "error",
        offline: true,
        message: `Not valid — ${r.message || "this code isn't in the guest list"}`,
      });
      activeScanRef.current = true;
    }
    await stopCamera();
  }

  /* ================= SCAN HANDLER ================= */
  async function handleScan(code) {
    setProcessing(true);
    const trimmed = code.trim();

    const exitScan = scanMode === "EXIT" && gate?.allowReentry;

    // Exit scans need the server (re-entry state lives there)
    if (!online && exitScan) {
      setModal({ type: "error", message: "Exit scans need an internet connection. Switch back to Entry mode, or reconnect." });
      activeScanRef.current = true;
      setTimeout(() => setProcessing(false), 600);
      return;
    }

    // Offline (known or last-known) → validate locally, queue for sync
    if (!online) {
      try {
        await doOfflineScan(trimmed);
      } finally {
        setTimeout(() => setProcessing(false), 900);
      }
      return;
    }

    const clientScanId = newScanId();
    try {
      const res = await scanTicket(trimmed, eventId, {
        clientScanId,
        deviceId: deviceIdRef.current,
        token: standalone ? getGateToken() : getToken(),
        mode: exitScan ? "EXIT" : "ENTRY",
      });

      // keep the local manifest baseline fresh + never re-send this scan
      await recordOnlineAdmit(
        eventId,
        trimmed,
        clientScanId,
        deviceIdRef.current,
        res.admitted,
      );
      await refreshQueued();

      const groupInfo =
        res.groupSize > 1
          ? ` · ${res.remaining} of ${res.groupSize} entries left on this ticket`
          : "";

      const kindLabel = { INVITE: "Invited guest", COMPLIMENTARY: "Complimentary", PARTNER: "Partner" }[res.guestKind];
      const details = (res.answers || [])
        .filter((a) => a.value)
        .map((a) => `${a.label}: ${a.value}`)
        .join(" · ");
      setModal({
        type: "success",
        title: res.exited ? "Exit Recorded" : res.reentry ? "Welcome Back" : undefined,
        message: `${res.message || "Ticket verified successfully"}${
          res.guestName || res.attendee ? ` — ${res.guestName || res.attendee}` : ""
        }${kindLabel ? ` (${kindLabel})` : ""}${res.exited ? "" : groupInfo}${
          res.reentryCount ? ` · ${res.reentryCount} re-entr${res.reentryCount === 1 ? "y" : "ies"} so far` : ""
        }${details ? `\n${details}` : ""}`,
      });

      await stopCamera();
      fetchGate();
    } catch (err) {
      if (err.offline) {
        // Lost signal mid-scan → seamlessly fall back to offline
        setOnline(false);
        try {
          await doOfflineScan(trimmed);
        } finally {
          setTimeout(() => setProcessing(false), 900);
        }
        return;
      }
      // A real server verdict (used / wrong event / cancelled)
      setModal({
        type: "error",
        message: err.message || "Invalid, used, or wrong event ticket",
      });
      activeScanRef.current = true;
    } finally {
      setTimeout(() => setProcessing(false), 1200);
    }
  }

  /* ================= MANUAL ENTRY ================= */
  async function handleManualSubmit(e) {
    e.preventDefault();
    if (!manualCode || processing) return;
    await handleScan(manualCode);
    setManualCode("");
  }

  /* ================= CLEANUP ================= */
  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  const admitted = Number(gate?.guestsAdmitted ?? 0);
  const expected = Number(gate?.guestsExpected ?? 0);
  const fill = expected > 0 ? Math.min(100, Math.round((admitted / expected) * 100)) : 0;
  const exitMode = scanMode === "EXIT" && gate?.allowReentry;
  const eventTitle = manifestInfo?.eventTitle || gate?.eventTitle || gate?.title || "";

  return (
    <Shell standalone={standalone} eventId={eventId}>
      {modal && <Modal {...modal} onClose={() => setModal(null)} />}

      {processing && (
        <div className="ds-overlay sx-busy" role="status" aria-live="assertive">
          <span className="sx-busy-ring" aria-hidden="true" />
          <strong>Verifying ticket…</strong>
        </div>
      )}

      {syncSummary && <SyncSummary {...syncSummary} onClose={() => setSyncSummary(null)} />}

      <div className="ds-page sx-page">
        <header className="ds-head sx-head">
          <div className="ds-head-text">
            <span className="ds-kicker">Gate scanner</span>
            <h1 className="ds-title">{eventTitle || "Scan tickets"}</h1>
            <p className="ds-sub">Point the camera at a guest's QR code, or type the code under the viewfinder.</p>
          </div>
          <div className="ds-head-actions">
            <span className={`sx-conn ${online ? "is-on" : "is-off"}`} role="status">
              <span aria-hidden="true" />
              {online ? "Online" : "Offline"}
            </span>
            {!standalone && (
              <Link to="/organizer/scan/select" className="ds-btn is-secondary">
                <Icon name="calendar" size={15} />
                Change event
              </Link>
            )}
          </div>
        </header>

        {!online && (
          <div className="ds-alert is-bad sx-banner" role="status">
            <Icon name="wifi" size={16} />
            <span><strong>Offline.</strong> Validating from the guest list cached on this device.{queued > 0 ? ` ${queued} admit${queued === 1 ? "" : "s"} queued to sync.` : ""}</span>
          </div>
        )}

        {online && queued > 0 && (
          <div className="ds-alert is-warn sx-banner" role="status">
            <Icon name="clock" size={16} />
            <span>{syncing ? "Syncing queued admits…" : `${queued} offline admit${queued === 1 ? "" : "s"} waiting to sync.`}</span>
            <button type="button" className="sx-mini" onClick={() => flushQueue({ announce: true })} disabled={syncing}>
              {syncing ? "Syncing…" : "Sync now"}
            </button>
          </div>
        )}

        <div className="sx-grid">
          <section className={`sx-console ${exitMode ? "is-exit" : ""}`} aria-label="Scanner">
            {gate?.allowReentry && (
              <div className="sx-mode" role="radiogroup" aria-label="Scan mode">
                <button type="button" role="radio" aria-checked={scanMode === "ENTRY"} className={scanMode === "ENTRY" ? "is-active" : ""} onClick={() => setScanMode("ENTRY")}>
                  <Icon name="flag" size={15} />
                  Entry
                </button>
                <button type="button" role="radio" aria-checked={scanMode === "EXIT"} className={scanMode === "EXIT" ? "is-active is-exit" : ""} onClick={() => setScanMode("EXIT")}>
                  <Icon name="signOut" size={15} />
                  Exit
                </button>
              </div>
            )}

            <div className={`sx-viewport ${scanning ? "is-scanning" : ""}`}>
              <div id={qrRegionId} className="sx-camera" />
              {/* Decorative frame — never intercepts the scanner */}
              <div className="sx-frame" aria-hidden="true">
                <span className="sx-corner is-tl" />
                <span className="sx-corner is-tr" />
                <span className="sx-corner is-bl" />
                <span className="sx-corner is-br" />
                <span className="sx-scanline" />
                {!scanning && (
                  <div className="sx-idle">
                    <Icon name="qr" size={44} />
                    <p>Camera is off</p>
                  </div>
                )}
              </div>
              <span className="sx-mode-tag">{exitMode ? "Exit scan" : "Entry scan"}</span>
            </div>

            {!scanning ? (
              <button type="button" className="ds-btn is-light is-block sx-cam-btn" onClick={startCamera}>
                <Icon name="qr" size={18} />
                Start camera
              </button>
            ) : (
              <button type="button" className="ds-btn is-ghost-dark is-block sx-cam-btn" onClick={stopCamera}>
                <Icon name="x" size={18} />
                Stop camera
              </button>
            )}

            <form onSubmit={handleManualSubmit} className="sx-manual">
              <label htmlFor="sx-manual">Or type the ticket code</label>
              <div className="sx-manual-row">
                <input
                  id="sx-manual"
                  placeholder="e.g. TCT-8F2K-91QZ"
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  value={manualCode}
                  onChange={(e) => setManualCode(e.target.value)}
                />
                <button type="submit" className="ds-btn is-primary" disabled={!manualCode || processing}>Verify</button>
              </div>
            </form>
          </section>

          <div className="sx-side">
            <section className="ds-panel sx-live" aria-live="polite">
              <div className="ds-panel-head">
                <div>
                  <span className="ds-label sx-live-label"><span aria-hidden="true" />Live gate</span>
                  <h2 className="ds-panel-title">Admitted</h2>
                </div>
                <span className="sx-pct">{gate ? `${fill}%` : "—"}</span>
              </div>
              <p className="sx-count">
                <strong>{gate ? num(admitted) : "—"}</strong>
                <span>/ {gate ? num(expected) : "—"}</span>
              </p>
              <div className="ds-meter sx-meter" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={fill} aria-label="Guests admitted">
                <i style={{ width: `${fill}%` }} />
              </div>
              <dl className="sx-figs">
                <div><dt>Still outside</dt><dd>{gate ? num(gate.guestsRemaining ?? 0) : "—"}</dd></div>
                <div><dt>Inside now</dt><dd>{gate?.allowReentry ? num(gate.guestsInside ?? 0) : gate ? num(admitted) : "—"}</dd></div>
              </dl>
              {gate?.allowReentry && <p className="ds-hint">Re-entry is on — scan guests in Exit mode as they leave.</p>}
            </section>

            <section className="ds-panel sx-ready">
              <div className="ds-panel-head">
                <div>
                  <span className="ds-label">Offline readiness</span>
                  <h2 className="ds-panel-title">Guest list on this device</h2>
                </div>
              </div>
              <p className={`sx-manifest is-${manifestState}`}>
                <Icon name={manifestState === "ready" ? "checkCircle" : manifestState === "error" ? "alertTriangle" : "clock"} size={18} />
                <span>
                  {manifestState === "loading" && "Loading guest list…"}
                  {manifestState === "ready" && manifestInfo && <><strong>{num(manifestInfo.count)}</strong> tickets cached for offline scanning</>}
                  {manifestState === "error" && "No cached guest list. Connect once to enable offline scanning."}
                  {manifestState === "idle" && "Waiting for the guest list…"}
                </span>
              </p>
              <button
                type="button"
                className="ds-btn is-secondary"
                onClick={() => loadManifest()}
                disabled={manifestState === "loading" || !online}
                title={online ? "Refresh cached guest list" : "Reconnect to refresh"}
              >
                <Icon name="users" size={15} />
                Refresh list
              </button>
            </section>

            <p className="sx-note">
              <Icon name="info" size={16} />
              <span><strong>About offline mode.</strong> It checks tickets against the guest list cached on this device. Two phones that are both offline can't see each other, so they could admit the same single-entry ticket. Any clash is flagged here as soon as the devices sync.</span>
            </p>
          </div>
        </div>
      </div>
    </Shell>
  );
}

/* ================= SYNC SUMMARY / CONFLICTS ================= */
function SyncSummary({ synced, conflicts = [], onClose }) {
  const hasConflicts = conflicts.length > 0;
  return (
    <div className="ds-overlay" role="dialog" aria-modal="true" aria-labelledby="sx-sync-title">
      <div className={`ds-modal sx-result ${hasConflicts ? "is-denied" : "is-granted"}`}>
        <span className="sx-result-icon" aria-hidden="true"><Icon name={hasConflicts ? "alertTriangle" : "checkCircle"} size={26} /></span>
        <h3 id="sx-sync-title">{hasConflicts ? "Synced with conflicts" : "All synced"}</h3>
        <p>
          {synced} offline admit{synced === 1 ? "" : "s"} synced to the server.
          {hasConflicts
            ? ` ${conflicts.length} could NOT be admitted — another device or an online scan already took ${conflicts.length === 1 ? "that seat" : "those seats"}:`
            : " Everything reconciled cleanly."}
        </p>
        {hasConflicts && (
          <ul className="sx-conflicts">
            {conflicts.map((c, i) => (
              <li key={i}>
                <code>{String(c.code || "").slice(0, 22)}</code>
                <span>{c.message || c.reason}</span>
              </li>
            ))}
          </ul>
        )}
        <button type="button" className="ds-btn is-primary is-block" onClick={onClose}>OK</button>
      </div>
    </div>
  );
}

/* ================= RESULT ================= */
function Modal({ type, message, offline, onClose, title }) {
  const denied = type === "error";
  return (
    <div className="ds-overlay" role="alertdialog" aria-modal="true" aria-labelledby="sx-result-title">
      <div className={`ds-modal sx-result ${denied ? "is-denied" : "is-granted"}`}>
        <span className="sx-result-icon" aria-hidden="true"><Icon name={denied ? "closeCircle" : "checkCircle"} size={30} /></span>
        {offline && <span className="sx-result-tag">Offline check</span>}
        <h3 id="sx-result-title">{title || (denied ? "Access denied" : "Access granted")}</h3>
        <p>{message}</p>
        <button type="button" className="ds-btn is-primary is-block" onClick={onClose} autoFocus>Next guest</button>
      </div>
    </div>
  );
}
