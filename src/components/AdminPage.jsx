/* One frame for every admin screen: control-room chrome, page header,
   and the shared loading / error states. Pages pass their content only. */
import { useNavigate } from "react-router-dom";
import AdminChrome from "./AdminChrome";
import { Empty, PageHead, Skeleton } from "./OrganizerDS";
import { logout } from "../services/authService";

export default function AdminPage({
  active,
  kicker,
  title,
  sub,
  actions,
  className = "",
  loading = false,
  error = "",
  skeleton = [64, [110, 110, 110, 110], 380],
  children,
}) {
  const navigate = useNavigate();
  const relogin = () => {
    logout();
    navigate("/login", { replace: true });
  };

  return (
    <AdminChrome active={active}>
      <div className={`ds-page adm-page ${className}`}>
        <PageHead kicker={kicker} title={title} sub={sub}>{actions}</PageHead>
        {loading ? (
          <Skeleton blocks={skeleton} />
        ) : error ? (
          <Empty
            icon="alertTriangle"
            title="Couldn't load this page"
            action={<button type="button" className="ds-btn is-primary" onClick={relogin}>Log in again</button>}
          >
            {error}
          </Empty>
        ) : (
          children
        )}
      </div>
    </AdminChrome>
  );
}
