/* Kept for existing imports: every admin page now renders inside the
   shared control-room chrome (components/AdminChrome.jsx). */
import AdminChrome from "./AdminChrome";

export default function AdminShell({ active, children, onLogout }) {
  return <AdminChrome active={active} onLogout={onLogout}>{children}</AdminChrome>;
}
