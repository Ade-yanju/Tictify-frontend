/* OrganizerTransactions.jsx — Account ledger page.
   Built on the organizer design system; the ledger itself is
   components/OrganizerTransactionHistory. Data loading unchanged. */
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import OrganizerChrome from "../../components/OrganizerChrome";
import OrganizerTransactionHistory from "../../components/OrganizerTransactionHistory";
import TictifyLoader from "../../components/TictifyLoader";
import Icon from "../../components/Icon";
import { PageHead, Empty, Skeleton } from "../../components/OrganizerDS";
import { fetchOrganizerDashboard } from "../../services/dashboardService";

export default function OrganizerTransactions() {
  const navigate = useNavigate();
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    fetchOrganizerDashboard()
      .then((data) => {
        if (active) setTransactions(Array.isArray(data?.transactions) ? data.transactions : []);
      })
      .catch((err) => {
        if (active && err?.type !== "AUTH") setError("We could not load your transaction history. Please try again.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <OrganizerChrome active="/organizer/transactions" legacyPrefix="ledger">
      {loading ? (
        <>
          <TictifyLoader compact label="Loading your transactions…" />
          <Skeleton blocks={[96, [112, 112, 112], 48, 360]} />
        </>
      ) : (
        <div className="ds-page">
          <PageHead
            kicker="Account ledger"
            title="Transactions"
            sub="Every ticket sale, withdrawal and fee recorded against your organizer wallet."
          >
            <button type="button" className="ds-btn is-primary" onClick={() => navigate("/organizer/withdraw")}>
              <Icon name="wallet" size={16} /> Withdraw
            </button>
          </PageHead>
          {error ? (
            <Empty icon="alert" title="Couldn’t load your ledger"
              action={<button type="button" className="ds-btn is-primary" onClick={() => window.location.reload()}>Try again</button>}>
              {error}
            </Empty>
          ) : (
            <OrganizerTransactionHistory transactions={transactions} />
          )}
        </div>
      )}
    </OrganizerChrome>
  );
}
