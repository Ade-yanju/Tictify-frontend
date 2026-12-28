const API = `${import.meta.env.VITE_API_URL || "https://tictify-backend.onrender.com"}/api/auth`;

/* ================= REGISTER (ORGANIZER ONLY) ================= */
export async function register(data) {
  const res = await fetch(`${API}/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });

  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.message || "Registration failed");
  }

  const result = await res.json();

  // Fail-open path (total email outage): the server auto-verified the
  // account and returned a session — persist it exactly like login does.
  if (result.token) {
    localStorage.setItem("token", result.token);
    localStorage.setItem("user", JSON.stringify(result.user));
  }

  return result;
}

/* ================= LOGIN ================= */
export async function login(data) {
  const res = await fetch(`${API}/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    const error = new Error(err.message || "Invalid credentials");
    // 403 { requiresVerification: true } → the pages show the OTP step
    error.status = res.status;
    error.requiresVerification = !!err.requiresVerification;
    // 403 { requiresAdminCode, challenge } → admins enter the emailed code
    error.requiresAdminCode = !!err.requiresAdminCode;
    error.challenge = err.challenge || null;
    throw error;
  }

  const result = await res.json();

  // ✅ Persist session
  localStorage.setItem("token", result.token);
  localStorage.setItem("user", JSON.stringify(result.user));

  return result;
}

/* ================= ADMIN LOGIN CODE (second step) ================= */
export async function verifyAdminLogin({ challenge, code }) {
  const res = await fetch(`${API}/admin-verify`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ challenge, code }),
  });

  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const error = new Error(body.message || "Could not check the code");
    error.status = res.status;
    // true when the password has to be entered again
    error.expired = !!body.expired;
    throw error;
  }

  localStorage.setItem("token", body.token);
  localStorage.setItem("user", JSON.stringify(body.user));
  return body;
}

/* ================= EMAIL VERIFICATION (OTP at signup) ================= */
export async function verifyEmail(data) {
  const res = await fetch(`${API}/verify-email`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || "Verification failed");
  }

  const result = await res.json();

  // ✅ Same response shape + persistence as a successful login
  localStorage.setItem("token", result.token);
  localStorage.setItem("user", JSON.stringify(result.user));

  return result;
}

export async function resendVerification(email) {
  const res = await fetch(`${API}/resend-verification`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email }),
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || "Could not resend the code");
  }

  return res.json();
}

/* ================= SESSION HELPERS ================= */
export function getToken() {
  return localStorage.getItem("token");
}

/* Gate sessions live in their own storage keys so a scanner device never
   overwrites an organiser session (and a gate token cannot be used as one). */
export function getGateToken() {
  return localStorage.getItem("gateToken");
}

export function getScanToken() {
  return getToken() || getGateToken();
}

export function getGateStaff() {
  const stored = localStorage.getItem("gateStaff");
  if (!stored) return null;
  try {
    return JSON.parse(stored);
  } catch {
    localStorage.removeItem("gateStaff");
    return null;
  }
}

export function setGateSession(result) {
  localStorage.setItem("gateToken", result.token);
  localStorage.setItem("gateStaff", JSON.stringify(result.staff || {}));
  localStorage.setItem("gateEvent", JSON.stringify(result.event || {}));
}

export function clearGateSession() {
  localStorage.removeItem("gateToken");
  localStorage.removeItem("gateStaff");
  localStorage.removeItem("gateEvent");
}

export function getUser() {
  const stored = localStorage.getItem("user");
  if (!stored) return null;
  try {
    return JSON.parse(stored);
  } catch {
    localStorage.removeItem("user");
    return null;
  }
}

/* ================= UPDATE PROFILE =================
   Supports organizer name/avatar edits and the WhatsApp backfill banner.
   The stored user is patched in place on success so the shell and banner
   update without a reload. */
export async function updateProfile(data) {
  const res = await fetch(`${API}/me`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${getToken()}`,
    },
    body: JSON.stringify(data),
  });

  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const error = new Error(body.message || "Could not update your profile");
    error.status = res.status;
    throw error;
  }

  if (body.user) {
    localStorage.setItem(
      "user",
      JSON.stringify({ ...(getUser() || {}), ...body.user }),
    );
    window.dispatchEvent(new Event("tictify:user-updated"));
  }
  return body;
}

export function isAuthenticated() {
  return !!getToken();
}

export function isAdmin() {
  const user = getUser();
  return user?.role === "admin";
}

export function isOrganizer() {
  const user = getUser();
  return user?.role === "organizer";
}

export function logout() {
  localStorage.removeItem("token");
  localStorage.removeItem("user");
  window.location.href = "/login";
}
