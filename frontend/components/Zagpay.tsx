"use client";
import { useCallback, useEffect, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import {
  ArrowDownLeft,
  ArrowRightLeft,
  ArrowUpRight,
  Check,
  Eye,
  EyeOff,
  Home,
  LogOut,
  Plus,
  RefreshCw,
  Search,
  UserRound,
  Users,
  Wallet,
} from "lucide-react";
import { BankProvider, useBank } from "@/lib/bank";
import { initials, mapTransaction, money } from "@/lib/domain";
import type { AdminOverview, Transaction } from "@/lib/domain";
import { Auth, CompleteAccount } from "./Auth";
import { Detail, PaymentFlow } from "./PaymentFlow";
import {
  Dialog,
  Empty,
  Field,
  FormError,
  Loading,
  Logo,
  TransactionRow,
} from "./ui";

export default function Zagpay() {
  return (
    <BankProvider>
      <AccountRouter />
    </BankProvider>
  );
}
export function AccountRouter() {
  const bank = useBank();
  if (bank.loading) return <Loading />;
  if (!bank.session) return <Auth />;
  if (bank.error && !bank.snapshot)
    return (
      <div className="service-state">
        <Logo />
        <h1>Let’s get you connected</h1>
        <FormError message={bank.error} />
        <button className="primary" onClick={() => void bank.refresh()}>
          Try again
        </button>
        <button className="text-button" onClick={() => void bank.signOut()}>
          Sign out
        </button>
      </div>
    );
  if (!bank.snapshot) return <Loading />;
  if (bank.snapshot.role === "admin") return <AdminDashboard />;
  if (!bank.snapshot.wallet) return <CompleteAccount />;
  return <CustomerDashboard />;
}
type View = "home" | "activity" | "profile";
const navigation = [
  { id: "home", label: "Overview", mobile: "Home", icon: Home },
  {
    id: "activity",
    label: "Transactions",
    mobile: "Activity",
    icon: ArrowRightLeft,
  },
  { id: "profile", label: "Your profile", mobile: "Profile", icon: UserRound },
] as const;
export function CustomerDashboard() {
  const bank = useBank(),
    profile = bank.snapshot!.profile!,
    wallet = bank.snapshot!.wallet!;
  const [view, setView] = useState<View>("home"),
    [flow, setFlow] = useState<"transfer" | "topup">(),
    [receipt, setReceipt] = useState<Transaction>(),
    [showBalance, setShowBalance] = useState(true),
    [query, setQuery] = useState(""),
    [filter, setFilter] = useState("all"),
    [notice, setNotice] = useState("");
  const titles = {
    home: "Overview",
    activity: "Transactions",
    profile: "Your profile",
  };
  async function signOut() {
    try {
      await bank.signOut();
    } catch {
      setNotice("Sign out could not finish. Please try again.");
    }
  }
  const rows = wallet.transactions.filter(
    (t) =>
      (filter === "all" || t.direction === filter) &&
      `${t.recipient} ${t.note} ${t.reference}`
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  return (
    <>
      <div className={"workspace view-" + view} inert={!!flow || !!receipt}>
        <aside className="sidebar">
          <button
            className="brand-button"
            aria-label="Zagpay home"
            onClick={() => setView("home")}
          >
            <Logo />
          </button>
          <span className="sidebar-label">YOUR ACCOUNT</span>
          <nav aria-label="Desktop navigation">
            {navigation.map((n) => (
              <button
                key={n.id}
                aria-current={view === n.id ? "page" : undefined}
                className={view === n.id ? "active" : ""}
                onClick={() => setView(n.id)}
              >
                <n.icon size={21} />
                {n.label}
              </button>
            ))}
          </nav>
          <div className="sidebar-bottom">
            <span className="demo-label">Demo account</span>
            <div className="user-summary">
              <Avatar name={profile.fullName} />
              <span>
                <strong>{profile.fullName}</strong>
                <small>Personal account</small>
              </span>
            </div>
            <button className="signout" onClick={() => void signOut()}>
              <LogOut size={18} />
              Sign out
            </button>
          </div>
        </aside>
        <div className="workspace-main">
          <header className="app-header">
            <div>
              <span className="eyebrow">YOUR POCKET, AT A GLANCE</span>
              <h1>{titles[view]}</h1>
            </div>
            <div className="header-actions">
              <button
                className="icon-button"
                aria-label="Refresh account"
                onClick={() => void bank.refresh()}
              >
                <RefreshCw size={20} />
              </button>
              <Avatar name={profile.fullName} />
            </div>
          </header>
          <main className="page-content">
            {(bank.error || notice) && (
              <div className="connection-message" role="status">
                {bank.error || notice}
                <button
                  className="text-button"
                  onClick={() => {
                    setNotice("");
                    if (bank.error) void bank.refresh();
                  }}
                >
                  {bank.error ? "Retry" : "Dismiss"}
                </button>
              </div>
            )}
            {view === "home" && (
              <>
                <div className="greeting">
                  <h2>Welcome back, {profile.fullName.split(" ")[0]}.</h2>
                  <p>Your account, all in one place.</p>
                </div>
                <div className="overview-grid">
                  <div>
                    <section className="balance-card">
                      <div className="mobile-welcome">
                        <Avatar name={profile.fullName} />
                        <span>
                          <small>Welcome back</small>
                          <strong>{profile.fullName.split(" ")[0]}</strong>
                        </span>
                        <span className="balance-demo">DEMO</span>
                      </div>
                      <div className="balance-label">
                        <span>Available balance</span>
                        <button
                          aria-label={
                            showBalance ? "Hide balance" : "Show balance"
                          }
                          onClick={() => setShowBalance(!showBalance)}
                        >
                          {showBalance ? (
                            <Eye size={19} />
                          ) : (
                            <EyeOff size={19} />
                          )}
                        </button>
                        <small>GHS ACCOUNT</small>
                      </div>
                      <h2>
                        {showBalance ? money(wallet.balance) : "GH₵ ••••"}
                      </h2>
                      <p>{wallet.accountNumber}</p>
                      <span className="balance-rings" />
                    </section>
                    <div className="quick-actions">
                      <button onClick={() => setFlow("transfer")}>
                        <span>
                          <ArrowUpRight size={25} />
                        </span>
                        <strong>Send money</strong>
                      </button>
                      <button onClick={() => setFlow("topup")}>
                        <span>
                          <Plus size={25} />
                        </span>
                        <strong>Top up</strong>
                      </button>
                    </div>
                    <section className="panel recent-panel">
                      <div className="section-heading">
                        <h2>Recent transactions</h2>
                        <button
                          className="text-button"
                          onClick={() => setView("activity")}
                        >
                          View all
                        </button>
                      </div>
                      {wallet.transactions.slice(0, 5).map((t) => (
                        <TransactionRow
                          key={t.id}
                          transaction={t}
                          onClick={() => setReceipt(t)}
                        />
                      ))}
                      {!wallet.transactions.length && (
                        <Empty title="Your activity starts here">
                          Send money or top up to see a transaction.
                        </Empty>
                      )}
                    </section>
                  </div>
                  <aside className="overview-aside">
                    <section className="panel account-panel">
                      <div className="section-heading">
                        <h2>Your account</h2>
                        <Wallet size={23} />
                      </div>
                      <Avatar name={profile.fullName} />
                      <h3>{profile.fullName}</h3>
                      <p>Personal · Ghana cedis</p>
                      <div className="detail-card">
                        <Detail label="Account" value={wallet.accountNumber} />
                        <Detail label="Phone" value={profile.phone} />
                      </div>
                      <p>
                        Use your phone or account number to receive demo
                        transfers.
                      </p>
                    </section>
                    <section className="demo-panel">
                      <span className="eyebrow">SIMPLE BANKING DEMO</span>
                      <h3>A little room to try things.</h3>
                      <p>
                        Send test funds, check your activity and come back to
                        the same saved account.
                      </p>
                    </section>
                  </aside>
                </div>
              </>
            )}
            {view === "activity" && (
              <section className="panel activity-panel">
                <div className="section-heading">
                  <div>
                    <h2>Your activity</h2>
                    <p>Find a payment and check its details.</p>
                  </div>
                </div>
                <div className="activity-tools">
                  <label className="search-field">
                    <Search size={19} />
                    <input
                      aria-label="Search transactions"
                      placeholder="Search name, note or reference"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                    />
                  </label>
                  <div className="filters">
                    {[
                      { id: "all", label: "All" },
                      { id: "in", label: "Money in" },
                      { id: "out", label: "Money out" },
                    ].map((f) => (
                      <button
                        key={f.id}
                        aria-pressed={filter === f.id}
                        className={filter === f.id ? "active" : ""}
                        onClick={() => setFilter(f.id)}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>
                {rows.map((t) => (
                  <TransactionRow
                    key={t.id}
                    transaction={t}
                    onClick={() => setReceipt(t)}
                  />
                ))}
                {!rows.length && (
                  <Empty title="No transactions found">
                    Try another search or filter.
                  </Empty>
                )}
                {wallet.transactions.length === 1000 && (
                  <p className="muted">
                    Showing your latest 1,000 transactions.
                  </p>
                )}
              </section>
            )}
            {view === "profile" && (
              <Profile
                onSaved={() => setNotice("Your profile has been saved.")}
                onSignOut={() => void signOut()}
              />
            )}
          </main>
          <footer className="app-footer">Zagpay · Demo funds only</footer>
        </div>
        <nav className="bottom-nav" aria-label="Mobile navigation">
          {navigation.map((n) => (
            <button
              key={n.id}
              className={view === n.id ? "active" : ""}
              onClick={() => setView(n.id)}
            >
              <n.icon size={22} />
              <span>{n.mobile}</span>
            </button>
          ))}
        </nav>
      </div>
      {flow && <PaymentFlow kind={flow} onClose={() => setFlow(undefined)} />}{" "}
      {receipt && (
        <Dialog
          title="Transaction details"
          onClose={() => setReceipt(undefined)}
        >
          <div className="receipt-heading">
            <Check size={22} />
            <span>Completed</span>
            <h3>
              {receipt.direction === "in" ? "+" : "−"}
              {money(receipt.amount)}
            </h3>
          </div>
          <div className="detail-card">
            <Detail
              label={receipt.direction === "in" ? "From" : "To"}
              value={receipt.recipient}
            />
            <Detail label="Account" value={receipt.account} />
            <Detail label="Reference" value={receipt.reference} />
            <Detail
              label="Date"
              value={new Date(receipt.date).toLocaleString("en-GB")}
            />
            <Detail label="Balance after" value={money(receipt.balanceAfter)} />
            {receipt.note && <Detail label="Note" value={receipt.note} />}
          </div>
          <button className="primary" onClick={() => setReceipt(undefined)}>
            Done
          </button>
        </Dialog>
      )}
    </>
  );
}
function Profile({
  onSaved,
  onSignOut,
}: {
  onSaved: () => void;
  onSignOut: () => void;
}) {
  const bank = useBank(),
    p = bank.snapshot!.profile!;
  const [name, setName] = useState(p.fullName),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function save(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await bank.update("profile", { fullName: name });
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel profile-panel">
      <div className="profile-heading">
        <Avatar name={p.fullName} />
        <div>
          <h2>{p.fullName}</h2>
          <p>Personal demo account</p>
        </div>
      </div>
      <form onSubmit={save}>
        <Field
          label="Full name"
          minLength={2}
          maxLength={80}
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
        />
        <Field
          label="Email address"
          value={bank.session?.user.email || ""}
          readOnly
        />
        <Field label="Phone number" value={p.phone} readOnly />
        <Field
          label="Account number"
          value={bank.snapshot!.wallet!.accountNumber}
          readOnly
        />
        <FormError message={error} />
        <button className="primary" disabled={busy}>
          {busy ? "Saving…" : "Save changes"}
        </button>
      </form>
      <button className="text-button profile-signout" onClick={onSignOut}>
        Sign out
      </button>
    </section>
  );
}
export function AdminDashboard() {
  const bank = useBank(),
    [data, setData] = useState<AdminOverview>(),
    [busy, setBusy] = useState(true),
    [error, setError] = useState(""),
    [query, setQuery] = useState("");
  const api = bank.api;
  const load = useCallback(async () => {
    setBusy(true);
    setError("");
    try {
      setData(await api<AdminOverview>("admin/overview"));
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "The admin dashboard could not be loaded.",
      );
    } finally {
      setBusy(false);
    }
  }, [api]);
  useEffect(() => {
    void load();
  }, [load]);
  const customers =
    data?.customers.filter((c) =>
      `${c.fullName} ${c.phone} ${c.accountNumber}`
        .toLowerCase()
        .includes(query.toLowerCase()),
    ) || [];
  async function signOut() {
    try {
      await bank.signOut();
    } catch {
      setError("Sign out could not finish. Please try again.");
    }
  }
  return (
    <div className="admin-workspace">
      <header className="admin-header">
        <Logo />
        <span className="demo-label">Admin account</span>
        <button className="secondary" onClick={() => void signOut()}>
          <LogOut size={17} />
          Sign out
        </button>
      </header>
      <main className="admin-content">
        <div className="admin-title">
          <div>
            <span className="eyebrow">ZAGPAY DEMO</span>
            <h1>Admin dashboard</h1>
            <p>Customer accounts and demo activity.</p>
          </div>
          <button
            className="secondary"
            disabled={busy}
            onClick={() => void load()}
          >
            <RefreshCw size={18} />
            {busy ? "Refreshing…" : "Refresh"}
          </button>
        </div>
        <FormError message={error} />
        {busy && !data && (
          <p className="loading-note" role="status">
            Loading your dashboard…
          </p>
        )}
        {!busy && !data && (
          <button className="primary retry-button" onClick={() => void load()}>
            Try again
          </button>
        )}
        {data && (
          <>
            <div className="admin-stats">
              <Stat
                icon={<Users size={23} />}
                label="Customer accounts"
                value={String(data.totals.customers)}
              />
              <Stat
                icon={<Wallet size={23} />}
                label="Total demo balance"
                value={money(data.totals.balance)}
              />
              <Stat
                icon={<ArrowRightLeft size={23} />}
                label="Completed transfers"
                value={String(data.totals.transfers)}
              />
            </div>
            <section className="panel">
              <div className="section-heading">
                <div>
                  <h2>Customers</h2>
                  <p>Latest 200 customer accounts.</p>
                </div>
                <label className="search-field">
                  <Search size={18} />
                  <input
                    aria-label="Search customers"
                    placeholder="Search customers"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                </label>
              </div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Phone</th>
                      <th>Account</th>
                      <th>Demo balance</th>
                    </tr>
                  </thead>
                  <tbody>
                    {customers.map((c) => (
                      <tr key={c.id}>
                        <td>{c.fullName}</td>
                        <td>{c.phone}</td>
                        <td>{c.accountNumber}</td>
                        <td>{money(c.balance)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {!customers.length && <Empty title="No matching customers" />}
            </section>
            <section className="panel admin-activity">
              <div className="section-heading">
                <div>
                  <h2>Recent activity</h2>
                  <p>Latest 50 customer transactions.</p>
                </div>
              </div>
              {data.transactions.map((raw) => (
                <TransactionRow
                  key={String(raw.id)}
                  transaction={mapTransaction(raw)}
                  owner={raw.customer_name}
                />
              ))}
              {!data.transactions.length && (
                <Empty title="No transactions yet" />
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
function Stat({
  icon,
  label,
  value,
}: {
  icon: ReactNode;
  label: string;
  value: string;
}) {
  return (
    <section className="stat-card">
      <span>{icon}</span>
      <div>
        <p>{label}</p>
        <strong>{value}</strong>
      </div>
    </section>
  );
}
function Avatar({ name }: { name: string }) {
  return (
    <span className="avatar" aria-hidden="true">
      {initials(name)}
    </span>
  );
}
