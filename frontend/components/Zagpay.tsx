"use client";
import { useEffect, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import {
  ArrowDownLeft,
  ArrowRightLeft,
  ArrowUp,
  ArrowUpRight,
  Bell,
  Check,
  ChevronRight,
  Copy,
  CreditCard,
  Download,
  Droplets,
  Ellipsis,
  Eye,
  EyeOff,
  FileText,
  Fingerprint,
  GraduationCap,
  HelpCircle,
  Home,
  LockKeyhole,
  LogOut,
  Plus,
  RefreshCw,
  ScanLine,
  Search,
  Send,
  ShieldCheck,
  Smartphone,
  Snowflake,
  Trash2,
  Tv,
  UserRound,
  Wallet,
  Wifi,
  Zap,
} from "lucide-react";
import { BankProvider, useBank } from "@/lib/bank";
import { registerDevice } from "@/lib/devices";
import { initials, money } from "@/lib/domain";
import type { FlowOptions, Transaction } from "@/lib/domain";
import { Auth, Onboarding } from "./Auth";
import {
  CodeInput,
  DemoPill,
  Dialog,
  Field,
  FormError,
  Logo,
  OfflineIndicator,
  PageHeading,
  Toggle,
  TransactionRow,
  downloadFile,
} from "./ui";
import { BeneficiaryButton, PaymentFlow, ReceiptDialog } from "./PaymentFlow";
import { Scanner } from "./Scanner";

type View =
  | "home"
  | "transfers"
  | "payments"
  | "cards"
  | "transactions"
  | "notifications"
  | "more"
  | "profile"
  | "security"
  | "help";
const VIEWS: View[] = [
  "home",
  "transfers",
  "payments",
  "cards",
  "transactions",
  "notifications",
  "more",
  "profile",
  "security",
  "help",
];
const titles: Record<View, string> = {
  home: "Overview",
  transfers: "Transfers",
  payments: "Payments",
  cards: "Cards",
  transactions: "Transactions",
  notifications: "Notifications",
  more: "Your account",
  profile: "Your profile",
  security: "Security",
  help: "Help & support",
};
export default function Zagpay() {
  return (
    <BankProvider>
      <Gate />
    </BankProvider>
  );
}
function Gate() {
  const bank = useBank();
  if (bank.recovery) return <Auth key="reset" resetOnly />;
  if (bank.loading)
    return (
      <div className="service-state">
        <Logo />
        <span className="spinner" />
        <p>Getting your account ready…</p>
      </div>
    );
  if (!bank.session) return <Auth />;
  if (bank.error && !bank.snapshot)
    return (
      <div className="service-state">
        <Logo />
        <ShieldCheck size={38} />
        <h1>Let’s get you connected.</h1>
        <p role="alert">{bank.error}</p>
        <button className="primary" onClick={() => void bank.refresh()}>
          Try again
        </button>
        <button className="text-button" onClick={() => void bank.signOut()}>
          Log out
        </button>
      </div>
    );
  if (!bank.snapshot)
    return (
      <div className="service-state">
        <span className="spinner" />
        <p>Opening your account…</p>
      </div>
    );
  if (!bank.snapshot.wallet) return <Onboarding />;
  return <Workspace />;
}
function Workspace() {
  const bank = useBank(),
    profile = bank.snapshot!.profile!,
    wallet = bank.snapshot!.wallet!;
  const [view, setView] = useState<View>("home"),
    [flow, setFlow] = useState<FlowOptions | null>(null),
    [scan, setScan] = useState(false),
    [receipt, setReceipt] = useState<Transaction>(),
    [toast, setToast] = useState(""),
    [accountOpen, setAccountOpen] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    const update = () => {
      const v = location.hash.slice(1) as View;
      if (VIEWS.includes(v)) setView(v);
    };
    update();
    window.addEventListener("hashchange", update);
    return () => {
      window.removeEventListener("hashchange", update);
      clearTimeout(timer.current);
    };
  }, []);
  function navigate(v: View) {
    setView(v);
    location.hash = v;
    window.scrollTo({ top: 0 });
  }
  function notify(s: string) {
    setToast(s);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(""), 3500);
  }
  function attempt(action: () => Promise<unknown>, success?: string) {
    void action()
      .then(() => {
        if (success) notify(success);
      })
      .catch((e) =>
        notify(e instanceof Error ? e.message : "Please try again."),
      );
  }
  const back = () =>
    navigate(["profile", "security", "help"].includes(view) ? "more" : "home");
  const modal = !!flow || scan || !!receipt || accountOpen;
  const nav = [
    { id: "home", label: "Overview", icon: Home },
    { id: "transfers", label: "Transfers", icon: ArrowRightLeft },
    { id: "payments", label: "Payments", icon: Wallet },
    { id: "cards", label: "Cards", icon: CreditCard },
    { id: "transactions", label: "Transactions", icon: FileText },
  ] as const;
  const unread = wallet.notifications.filter((n) => !n.read_at).length;
  async function copy() {
    if (navigator.clipboard) {
      await navigator.clipboard.writeText(wallet.accountNumber);
      notify("Account number copied.");
    } else setAccountOpen(true);
  }
  return (
    <>
      <div className="workspace" inert={modal}>
        <aside className="sidebar">
          <button
            className="sidebar-brand"
            onClick={() => navigate("home")}
            aria-label="Zagpay home"
          >
            <Logo compact />
          </button>
          <span className="sidebar-eyebrow">YOUR EVERYDAY</span>
          <nav aria-label="Desktop navigation">
            {nav.map((item) => (
              <button
                key={item.id}
                className={view === item.id ? "active" : ""}
                onClick={() => navigate(item.id)}
              >
                <item.icon size={21} />
                <span>{item.label}</span>
                {view === item.id && <i />}
              </button>
            ))}
          </nav>
          <div className="sidebar-divider" />
          <span className="sidebar-eyebrow">YOUR ACCOUNT</span>
          <nav>
            <button
              className={view === "profile" ? "active" : ""}
              onClick={() => navigate("profile")}
            >
              <UserRound size={21} />
              Profile
            </button>
            <button
              className={view === "security" ? "active" : ""}
              onClick={() => navigate("security")}
            >
              <ShieldCheck size={21} />
              Security
            </button>
            <button
              className={view === "help" ? "active" : ""}
              onClick={() => navigate("help")}
            >
              <HelpCircle size={21} />
              Help & support
            </button>
          </nav>
          <div className="sidebar-bottom">
            <DemoPill />
            <button className="sidebar-user" onClick={() => navigate("more")}>
              <Avatar />
              <span>
                <strong>{profile.fullName}</strong>
                <small>Personal account</small>
              </span>
              <Ellipsis size={18} />
            </button>
          </div>
        </aside>
        <div className="workspace-main">
          <header className="workspace-header">
            <div className="desktop-page-title">
              <span>YOUR POCKET, AT A GLANCE</span>
              <h1>{titles[view]}</h1>
            </div>
            <button className="mobile-brand" onClick={() => navigate("home")}>
              <Logo compact />
            </button>
            <div className="header-actions">
              <span className="header-date">
                {new Date().toLocaleDateString("en-GB", {
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                })}
              </span>
              <button
                className="icon-button"
                aria-label="Refresh account"
                onClick={() => attempt(bank.refresh)}
              >
                <RefreshCw size={19} />
              </button>
              <button
                className="notification-button"
                aria-label="Notifications"
                onClick={() => navigate("notifications")}
              >
                <Bell size={21} />
                {unread > 0 && wallet.preferences.notifications && <i />}
              </button>
              <button
                className="header-avatar"
                aria-label="Your profile"
                onClick={() => navigate("profile")}
              >
                <Avatar />
              </button>
            </div>
          </header>
          <OfflineIndicator />
          {bank.error && (
            <div className="connection-message" role="status">
              {bank.error}
              <button
                className="text-button"
                onClick={() => void bank.refresh()}
              >
                Retry
              </button>
            </div>
          )}
          <main className={"page-content view-" + view}>
            {view === "home" && (
              <>
                <div className="overview-greeting">
                  <div>
                    <h2>
                      Welcome back, {profile.fullName.split(" ")[0]}
                      <span>.</span>
                    </h2>
                    <p>Here’s what’s happening in your pocket.</p>
                  </div>
                  <DemoPill />
                </div>
                <div className="overview-grid">
                  <div className="overview-primary">
                    <section className="balance-card">
                      <div className="mobile-welcome">
                        <span className="mobile-welcome-person">
                          <Avatar />
                          <span>
                            <small>Welcome Back</small>
                            <strong>{profile.fullName.split(" ")[0]}</strong>
                          </span>
                        </span>
                        <button
                          aria-label="Open notifications"
                          onClick={() => navigate("notifications")}
                        >
                          <Bell size={20} />
                        </button>
                      </div>
                      <div className="balance-card-top">
                        <span>Available Balance</span>
                        <button
                          aria-label={
                            wallet.preferences.show_balance
                              ? "Hide balance"
                              : "Show balance"
                          }
                          onClick={() =>
                            attempt(() =>
                              bank.update("preferences", {
                                showBalance: !wallet.preferences.show_balance,
                              }),
                            )
                          }
                        >
                          {wallet.preferences.show_balance ? (
                            <Eye size={18} />
                          ) : (
                            <EyeOff size={18} />
                          )}
                        </button>
                        <span className="balance-currency">GHS ACCOUNT</span>
                      </div>
                      <h2>
                        {wallet.preferences.show_balance
                          ? money(wallet.balance)
                          : "GH₵ ***"}
                      </h2>
                      <div className="balance-account">
                        <span>
                          <Wallet size={15} />
                          {wallet.accountNumber}
                        </span>
                        <button
                          onClick={() => attempt(copy)}
                          aria-label="Copy account number"
                        >
                          <Copy size={15} />
                        </button>
                      </div>
                      <div className="balance-ring balance-ring-left" />
                      <div className="balance-ring balance-ring-right" />
                      <div className="balance-desktop-note">
                        <ShieldCheck size={14} />
                        <span>Zagpay sandbox account</span>
                      </div>
                    </section>
                    <div className="quick-actions">
                      {[
                        {
                          title: "Send",
                          icon: ArrowUpRight,
                          action: () =>
                            setFlow({ kind: "transfer", network: "Zagpay" }),
                        },
                        {
                          title: "Top Up",
                          icon: ArrowUp,
                          action: () => setFlow({ kind: "topup" }),
                        },
                        {
                          title: "Manage Cards",
                          icon: CreditCard,
                          action: () => navigate("cards"),
                        },
                        {
                          title: "Scan To Pay",
                          icon: ScanLine,
                          action: () => setScan(true),
                        },
                      ].map((a) => (
                        <button key={a.title} onClick={a.action}>
                          <span>
                            <a.icon size={23} strokeWidth={1.7} />
                          </span>
                          <strong>{a.title}</strong>
                        </button>
                      ))}
                    </div>
                    <div className="recent-panel">
                      <div className="section-heading">
                        <div>
                          <h2>Recent Transactions</h2>
                          <p>Your latest account activity.</p>
                        </div>
                        <button
                          className="view-all"
                          onClick={() => navigate("transactions")}
                        >
                          View All
                        </button>
                      </div>
                      <div className="transaction-list">
                        {wallet.transactions.length ? (
                          wallet.transactions
                            .slice(0, 5)
                            .map((t) => (
                              <TransactionRow
                                key={t.id}
                                transaction={t}
                                onClick={() => setReceipt(t)}
                              />
                            ))
                        ) : (
                          <Empty
                            icon={<ArrowRightLeft size={29} />}
                            title="Your first move starts here"
                            text="Send money or top up to see your activity."
                          />
                        )}
                      </div>
                    </div>
                  </div>
                  <aside className="overview-secondary">
                    <section className="account-summary">
                      <div className="section-heading">
                        <h2>Your Zagpay account</h2>
                        <span className="small-logo">Z</span>
                      </div>
                      <span className="account-kind">PERSONAL · GHS</span>
                      <strong className="summary-name">
                        {profile.fullName}
                      </strong>
                      <div className="account-number">
                        <span>{wallet.accountNumber}</span>
                        <button
                          className="icon-button"
                          onClick={() => attempt(copy)}
                          aria-label="Copy your account number"
                        >
                          <Copy size={16} />
                        </button>
                      </div>
                      <p>Receive funds from another Zagpay account.</p>
                      <button
                        className="secondary"
                        onClick={() => setAccountOpen(true)}
                      >
                        Account details
                      </button>
                    </section>
                    <Cashflow />
                    <section className="security-summary">
                      <div>
                        <ShieldCheck size={25} />
                        <span>IN YOUR CONTROL</span>
                      </div>
                      <h3>Your card, your rules.</h3>
                      <p>
                        {wallet.card.frozen
                          ? "Your card is currently paused."
                          : "Manage your card and payment settings."}
                      </p>
                      <button
                        className="text-button"
                        onClick={() => navigate("cards")}
                      >
                        Manage card <ChevronRight size={15} />
                      </button>
                    </section>
                  </aside>
                </div>
              </>
            )}
            {view === "transfers" && (
              <Transfers back={back} pay={setFlow} notify={notify} />
            )}
            {view === "payments" && (
              <Payments back={back} pay={setFlow} scan={() => setScan(true)} />
            )}
            {view === "cards" && <Cards back={back} notify={notify} />}
            {view === "transactions" && (
              <Transactions
                back={back}
                onReceipt={setReceipt}
                notify={notify}
              />
            )}
            {view === "notifications" && (
              <Notifications
                back={back}
                onReceipt={setReceipt}
                notify={notify}
              />
            )}
            {view === "profile" && <Profile back={back} notify={notify} />}
            {view === "security" && <Security back={back} notify={notify} />}
            {view === "help" && <Help back={back} />}
            {view === "more" && (
              <More back={back} navigate={navigate} notify={notify} />
            )}
          </main>
          <footer className="workspace-footer">
            <span>© {new Date().getFullYear()} Zagpay</span>
            <span>Simple. Personal. In your pocket.</span>
          </footer>
        </div>
        <nav className="bottom-nav" aria-label="Main navigation">
          {[
            { id: "home", text: "Home", icon: Home },
            { id: "transfers", text: "Transfers", icon: ArrowRightLeft },
            { id: "payments", text: "Payments", icon: Wallet },
            { id: "more", text: "More", icon: Ellipsis },
          ].map((n) => (
            <button
              key={n.id}
              className={
                view === n.id ||
                (n.id === "more" &&
                  [
                    "profile",
                    "security",
                    "help",
                    "cards",
                    "transactions",
                    "notifications",
                  ].includes(view))
                  ? "active"
                  : ""
              }
              onClick={() => navigate(n.id as View)}
            >
              <n.icon size={22} />
              <span>{n.text}</span>
            </button>
          ))}
        </nav>
      </div>
      {toast && (
        <div className="toast" role="status">
          <Check size={17} />
          {toast}
        </div>
      )}
      {flow && (
        <PaymentFlow
          options={flow}
          onClose={() => setFlow(null)}
          onComplete={() => {
            setFlow(null);
            navigate("home");
          }}
        />
      )}
      {scan && (
        <Scanner
          onClose={() => setScan(false)}
          onPayment={(o) => {
            setScan(false);
            setFlow(o);
          }}
        />
      )}
      {receipt && (
        <ReceiptDialog
          transaction={receipt}
          onClose={() => setReceipt(undefined)}
        />
      )}
      {accountOpen && (
        <Dialog
          title="Your account details"
          onClose={() => setAccountOpen(false)}
        >
          <div className="account-details-dialog">
            <Avatar />
            <h3>{profile.fullName}</h3>
            <p>Personal GHS account</p>
            <div className="detail-card">
              <div className="detail-row">
                <span>Account number</span>
                <strong>{wallet.accountNumber}</strong>
              </div>
              <div className="detail-row">
                <span>Phone number</span>
                <strong>{profile.phone}</strong>
              </div>
              <div className="detail-row">
                <span>Currency</span>
                <strong>Ghana cedis (GHS)</strong>
              </div>
            </div>
            <p className="small-note">
              Share your Zagpay account number to receive sandbox funds.
            </p>
            <button className="primary" onClick={() => attempt(copy)}>
              Copy account number
            </button>
          </div>
        </Dialog>
      )}
    </>
  );
}
function Avatar() {
  const { snapshot } = useBank();
  return (
    <span className="avatar">{initials(snapshot!.profile!.fullName)}</span>
  );
}
function Cashflow() {
  const { snapshot } = useBank();
  const rows = snapshot!.wallet!.transactions.filter(
    (t) => new Date(t.date).getTime() > Date.now() - 30 * 86400000,
  );
  const incoming = rows
      .filter((t) => t.direction === "in")
      .reduce((sum, t) => sum + t.amount, 0),
    outgoing = rows
      .filter((t) => t.direction === "out")
      .reduce((sum, t) => sum + t.amount, 0);
  return (
    <section className="cashflow-card">
      <div className="section-heading">
        <h2>Your cash flow</h2>
        <span>30 days</span>
      </div>
      <div>
        <span className="cashflow-icon">
          <ArrowDownLeft size={20} />
        </span>
        <span>
          <small>Money in</small>
          <strong>{money(incoming)}</strong>
        </span>
      </div>
      <div>
        <span className="cashflow-icon outgoing">
          <ArrowUpRight size={20} />
        </span>
        <span>
          <small>Money out</small>
          <strong>{money(outgoing)}</strong>
        </span>
      </div>
      <div className="cashflow-bar">
        <span
          style={{
            width:
              incoming + outgoing
                ? `${(incoming / (incoming + outgoing)) * 100}%`
                : "0%",
          }}
        />
      </div>
    </section>
  );
}
function Transfers({
  back,
  pay,
  notify,
}: {
  back: () => void;
  pay: (o: FlowOptions) => void;
  notify: (s: string) => void;
}) {
  const bank = useBank(),
    saved = bank.snapshot!.wallet!.beneficiaries;
  return (
    <>
      <PageHeading
        title="Transfers"
        subtitle="Send money in a few simple steps."
        onBack={back}
      />
      <div className="subpage-grid">
        <section className="content-panel">
          <button
            className="send-feature"
            onClick={() => pay({ kind: "transfer", network: "Zagpay" })}
          >
            <span>
              <Send size={25} />
            </span>
            <div>
              <strong>Send money</strong>
              <small>Choose a recipient, check the details, and confirm.</small>
            </div>
            <ChevronRight size={23} />
          </button>
          <div className="section-heading">
            <h2>Quick send</h2>
            <span>{saved.length} saved</span>
          </div>
          <div className="beneficiaries">
            {saved.map((b) => (
              <BeneficiaryButton
                key={b.id}
                beneficiary={b}
                onClick={() =>
                  pay({
                    kind: "transfer",
                    recipient: b.name,
                    account: b.account,
                    network: b.network,
                  })
                }
              />
            ))}
            <button
              className="beneficiary-button"
              onClick={() => pay({ kind: "transfer", network: "Zagpay" })}
            >
              <span className="add-recipient">
                <Plus size={22} />
              </span>
              <strong>New</strong>
              <small>Recipient</small>
            </button>
          </div>
          <div className="section-heading">
            <h2>Ways to send</h2>
          </div>
          <div className="menu-card">
            {[
              {
                network: "Zagpay",
                hint: "To another Zagpay account",
                icon: Wallet,
              },
              {
                network: "Mobile money",
                hint: "MTN, Telecel and AT · Sandbox",
                icon: Smartphone,
              },
              {
                network: "Bank",
                hint: "Bank transfer · Sandbox",
                icon: CreditCard,
              },
            ].map((m) => (
              <MenuItem
                key={m.network}
                icon={<m.icon size={22} />}
                title={m.network}
                subtitle={m.hint}
                onClick={() =>
                  pay({
                    kind: "transfer",
                    network: m.network as FlowOptions["network"],
                  })
                }
              />
            ))}
          </div>
        </section>
        <aside className="content-panel saved-panel">
          <div className="section-heading">
            <h2>Saved recipients</h2>
          </div>
          {saved.length ? (
            saved.map((b) => (
              <div className="saved-recipient" key={b.id}>
                <span className="recipient-initials">{initials(b.name)}</span>
                <div>
                  <strong>{b.name}</strong>
                  <small>{b.account}</small>
                </div>
                <button
                  className="icon-button"
                  aria-label={"Remove " + b.name}
                  onClick={() =>
                    void bank
                      .api("beneficiaries/" + b.id, { method: "DELETE" })
                      .then(bank.apply)
                      .catch((e) => notify(e.message))
                  }
                >
                  <Trash2 size={17} />
                </button>
              </div>
            ))
          ) : (
            <Empty
              icon={<UserRound size={27} />}
              title="Keep your people close"
              text="Save a recipient when you make a transfer."
            />
          )}
          <div className="info-note">
            <ShieldCheck size={19} />
            <p>
              We’ll show the registered name before you confirm a Zagpay
              transfer.
            </p>
          </div>
        </aside>
      </div>
    </>
  );
}
function Payments({
  back,
  pay,
  scan,
}: {
  back: () => void;
  pay: (o: FlowOptions) => void;
  scan: () => void;
}) {
  const services = [
    {
      title: "Airtime",
      hint: "MTN, Telecel, AT",
      icon: Smartphone,
      color: "violet",
      action: () => pay({ kind: "airtime", note: "Airtime" }),
    },
    {
      title: "Data bundles",
      hint: "Stay connected",
      icon: Wifi,
      color: "blue",
      action: () => pay({ kind: "airtime", note: "Data bundle" }),
    },
    {
      title: "Electricity",
      hint: "ECG prepaid",
      icon: Zap,
      color: "yellow",
      action: () => pay({ kind: "bill", provider: "ECG Electricity" }),
    },
    {
      title: "Water",
      hint: "Ghana Water",
      icon: Droplets,
      color: "aqua",
      action: () => pay({ kind: "bill", provider: "Ghana Water" }),
    },
    {
      title: "TV subscription",
      hint: "DStv",
      icon: Tv,
      color: "pink",
      action: () => pay({ kind: "bill", provider: "DStv" }),
    },
    {
      title: "School fees",
      hint: "GCTU",
      icon: GraduationCap,
      color: "green",
      action: () => pay({ kind: "bill", provider: "GCTU Fees" }),
    },
  ];
  return (
    <>
      <PageHeading
        title="Payments"
        subtitle="Take care of your everyday essentials."
        onBack={back}
      />
      <div className="payments-layout">
        <button className="scan-feature" onClick={scan}>
          <div>
            <span className="eyebrow">A FEW TAPS. ALL DONE.</span>
            <h2>Scan. Pay. Carry on.</h2>
            <p>Scan a Zagpay QR code to get started.</p>
            <span className="scan-cta">Scan to pay</span>
          </div>
          <ScanLine size={90} strokeWidth={1} />
        </button>
        <section className="content-panel">
          <div className="section-heading">
            <h2>What would you like to pay?</h2>
            <DemoPill />
          </div>
          <div className="service-grid">
            {services.map((s) => (
              <button className="service-card" key={s.title} onClick={s.action}>
                <span className={"service-icon " + s.color}>
                  <s.icon size={26} />
                </span>
                <strong>{s.title}</strong>
                <small>{s.hint}</small>
              </button>
            ))}
          </div>
        </section>
      </div>
    </>
  );
}
function Cards({
  back,
  notify,
}: {
  back: () => void;
  notify: (s: string) => void;
}) {
  const bank = useBank(),
    w = bank.snapshot!.wallet!,
    p = bank.snapshot!.profile!,
    card = w.card;
  const [show, setShow] = useState(false),
    [busy, setBusy] = useState(false);
  async function patch(data: unknown) {
    setBusy(true);
    try {
      await bank.update("card", data);
      notify("Your card settings have been updated.");
    } catch (e) {
      notify(e instanceof Error ? e.message : "Try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <PageHeading
        title="Your cards"
        subtitle="Your card. Your control."
        onBack={back}
      />
      <div className="subpage-grid cards-grid">
        <section className="content-panel">
          <div className={"virtual-card " + (card.frozen ? "frozen-card" : "")}>
            <div className="virtual-card-top">
              <Logo compact />
              <span>{card.frozen ? "FROZEN" : "SANDBOX VIRTUAL CARD"}</span>
            </div>
            <div className="card-chip" />
            <p className="card-number">
              •••• &nbsp; •••• &nbsp; •••• &nbsp; {card.last4}
            </p>
            <div className="virtual-card-bottom">
              <div>
                <small>CARDHOLDER</small>
                <strong>{p.fullName}</strong>
              </div>
              <div>
                <small>VALID THRU</small>
                <strong>
                  {new Date(card.expires_at).toLocaleDateString("en-GB", {
                    month: "2-digit",
                    year: "2-digit",
                  })}
                </strong>
              </div>
              <span className="card-circles">
                <i />
                <i />
              </span>
            </div>
          </div>
          <div className="card-actions">
            <button className="secondary" onClick={() => setShow(!show)}>
              <Eye size={17} />
              {show ? "Hide details" : "Card details"}
            </button>
            <button
              className="secondary"
              disabled={busy}
              onClick={() => void patch({ frozen: !card.frozen })}
            >
              <Snowflake size={17} />
              {card.frozen ? "Unfreeze" : "Freeze card"}
            </button>
          </div>
          {show && (
            <div className="detail-card">
              <Detail label="Linked account" value={w.accountNumber} />
              <Detail label="Card ending" value={card.last4} />
              <Detail label="Currency" value="GHS" />
              <Detail
                label="Status"
                value={card.frozen ? "Paused" : "Active"}
              />
            </div>
          )}
        </section>
        <section className="content-panel">
          <div className="section-heading">
            <h2>Payment controls</h2>
          </div>
          <div className="settings-card">
            <Toggle
              label="Online payments"
              description="Allow sandbox card and QR payments"
              checked={card.online_payments}
              onChange={() => {
                if (!busy)
                  void patch({ onlinePayments: !card.online_payments });
              }}
            />
            <div className="settings-description">
              <ShieldCheck size={21} />
              <p>
                Freezing your card pauses card payments. Your wallet transfers
                remain available.
              </p>
            </div>
          </div>
          <div className="info-note">
            <LockKeyhole size={21} />
            <p>
              Your four-digit PIN is required before a card payment is
              completed.
            </p>
          </div>
        </section>
      </div>
    </>
  );
}
function Transactions({
  back,
  onReceipt,
  notify,
}: {
  back: () => void;
  onReceipt: (t: Transaction) => void;
  notify: (s: string) => void;
}) {
  const bank = useBank();
  const [query, setQuery] = useState(""),
    [filter, setFilter] = useState("all");
  const rows = bank.snapshot!.wallet!.transactions.filter(
    (t) =>
      (filter === "all" || t.direction === filter) &&
      `${t.recipient} ${t.reference} ${t.note}`
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  async function exportRows() {
    try {
      const csv = await bank.api<string>("statement");
      downloadFile("zagpay-statement.csv", csv, "text/csv;charset=utf-8");
    } catch (e) {
      notify(e instanceof Error ? e.message : "Could not export statement.");
    }
  }
  return (
    <>
      <PageHeading
        title="Transactions"
        subtitle="A clear picture of your account activity."
        onBack={back}
        right={
          <button
            className="secondary export-button"
            onClick={() => void exportRows()}
          >
            <Download size={16} />
            Export statement
          </button>
        }
      />
      <section className="content-panel transactions-panel">
        <div className="transaction-tools">
          <div className="search-box">
            <Search size={19} />
            <input
              aria-label="Search transactions"
              placeholder="Search name, note or reference"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <div className="segmented">
            {[
              { id: "all", text: "All" },
              { id: "in", text: "Money in" },
              { id: "out", text: "Money out" },
            ].map((f) => (
              <button
                className={filter === f.id ? "selected" : ""}
                key={f.id}
                aria-pressed={filter === f.id}
                onClick={() => setFilter(f.id)}
              >
                {f.text}
              </button>
            ))}
          </div>
        </div>
        <div className="transaction-summary">
          <span>{rows.length} transactions</span>
          <span>AMOUNT · GHS</span>
        </div>
        <div className="transaction-list">
          {rows.length ? (
            rows.map((t) => (
              <TransactionRow
                key={t.id}
                transaction={t}
                onClick={() => onReceipt(t)}
              />
            ))
          ) : (
            <Empty
              icon={<Search size={29} />}
              title="No transactions found"
              text="Try another search or clear your filters."
              action={
                <button
                  className="text-button"
                  onClick={() => {
                    setQuery("");
                    setFilter("all");
                  }}
                >
                  Clear filters
                </button>
              }
            />
          )}
        </div>
        {bank.snapshot!.wallet!.transactions.length === 1000 && (
          <p className="small-note">
            Showing your latest 1,000 transactions. Export your statement for
            the complete history.
          </p>
        )}
      </section>
    </>
  );
}
function Notifications({
  back,
  onReceipt,
  notify,
}: {
  back: () => void;
  onReceipt: (t: Transaction) => void;
  notify: (s: string) => void;
}) {
  const bank = useBank(),
    w = bank.snapshot!.wallet!;
  async function mark(id?: string) {
    try {
      await bank.update("notifications/read", id ? { id } : {}, "POST");
    } catch (e) {
      notify(e instanceof Error ? e.message : "Try again.");
    }
  }
  return (
    <>
      <PageHeading
        title="Notifications"
        subtitle="Your account updates, all together."
        onBack={back}
      />
      <section className="content-panel notifications-panel">
        <div className="section-heading">
          <h2>{w.notifications.filter((n) => !n.read_at).length} unread</h2>
          <button className="text-button" onClick={() => void mark()}>
            Mark all read
          </button>
        </div>
        {w.notifications.map((n) => (
          <button
            className={"notification-item " + (!n.read_at ? "unread" : "")}
            key={n.id}
            onClick={() => {
              void mark(n.id);
              const t = w.transactions.find((t) => t.id === n.transaction_id);
              if (t) onReceipt(t);
            }}
          >
            <span className="notification-icon">
              <Bell size={20} />
            </span>
            <div>
              <strong>{n.title}</strong>
              <p>{n.body}</p>
              <small>
                {new Date(n.created_at).toLocaleString("en-GB", {
                  dateStyle: "medium",
                  timeStyle: "short",
                })}
              </small>
            </div>
            {!n.read_at && <i />}
          </button>
        ))}
      </section>
    </>
  );
}
function Profile({
  back,
  notify,
}: {
  back: () => void;
  notify: (s: string) => void;
}) {
  const bank = useBank(),
    p = bank.snapshot!.profile!;
  const [name, setName] = useState(p.fullName),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await bank.update("profile", { fullName: name });
      notify("Your profile has been updated.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <PageHeading
        title="My profile"
        subtitle="A little more you."
        onBack={back}
      />
      <section className="content-panel profile-panel">
        <div className="profile-banner">
          <Avatar />
          <div>
            <strong>{p.fullName}</strong>
            <span>Personal account</span>
          </div>
          <span className="verified-label">
            <ShieldCheck size={15} />
            Email verified
          </span>
        </div>
        <form onSubmit={save}>
          <Field
            label="Full name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={80}
            required
          />
          <Field
            label="Email address"
            value={bank.session!.user.email || ""}
            readOnly
          />
          <Field label="Phone number" value={p.phone} readOnly />
          <Field
            label="Zagpay account number"
            value={bank.snapshot!.wallet!.accountNumber}
            readOnly
          />
          <FormError message={error} />
          <button className="primary" disabled={busy}>
            {busy ? "Saving…" : "Save changes"}
          </button>
        </form>
      </section>
    </>
  );
}
function Security({
  back,
  notify,
}: {
  back: () => void;
  notify: (s: string) => void;
}) {
  const bank = useBank();
  const [open, setOpen] = useState(false),
    [oldPin, setOld] = useState(""),
    [newPin, setNew] = useState(""),
    [confirm, setConfirm] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function save(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      if (newPin !== confirm) throw new Error("Your new PINs do not match.");
      await bank.api("pin", {
        method: "PATCH",
        body: JSON.stringify({ oldPin, newPin }),
      });
      setOpen(false);
      setOld("");
      setNew("");
      setConfirm("");
      notify("Your transaction PIN has been updated.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Try again.");
    } finally {
      setBusy(false);
    }
  }
  async function passkey() {
    setError("");
    setBusy(true);
    try {
      await registerDevice();
      notify("Device sign-in has been added.");
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Device sign-in is unavailable.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <PageHeading
        title="Security"
        subtitle="Keep your account in your control."
        onBack={back}
      />
      <div className="subpage-grid">
        <section className="content-panel">
          <div className="security-hero">
            <ShieldCheck size={46} strokeWidth={1.4} />
            <h2>Account protection</h2>
            <p>
              Your password protects your login. Your PIN confirms your
              payments.
            </p>
          </div>
          <div className="menu-card">
            <MenuItem
              icon={<LockKeyhole size={21} />}
              title="Change transaction PIN"
              subtitle="Update your four-digit payment PIN"
              onClick={() => {
                setError("");
                setOpen(true);
              }}
            />
            <MenuItem
              icon={<Fingerprint size={23} />}
              title="Add device sign-in"
              subtitle="Use your fingerprint, face or screen lock"
              onClick={() => void passkey()}
            />
          </div>
          <FormError message={open ? "" : error} />
        </section>
        <aside className="content-panel">
          <h3>Before you confirm</h3>
          <ul className="security-tips">
            <li>Check the recipient’s name and account.</li>
            <li>Review the amount and any fee.</li>
            <li>Keep your password and PIN private.</li>
            <li>Log out when using a shared computer.</li>
          </ul>
          <div className="info-note">
            <ShieldCheck size={20} />
            <p>
              Three incorrect transaction PINs pause payment confirmation for
              one minute.
            </p>
          </div>
        </aside>
      </div>
      {open && (
        <Dialog
          title="Change transaction PIN"
          onClose={() => {
            if (!busy) setOpen(false);
          }}
        >
          <form onSubmit={save} className="change-pin-form">
            <label className="code-label">Current PIN</label>
            <CodeInput
              value={oldPin}
              onChange={setOld}
              length={4}
              secret
              label="Current transaction PIN"
            />
            <label className="code-label">New PIN</label>
            <CodeInput
              value={newPin}
              onChange={setNew}
              length={4}
              secret
              label="New transaction PIN"
            />
            <label className="code-label">Confirm new PIN</label>
            <CodeInput
              value={confirm}
              onChange={setConfirm}
              length={4}
              secret
              label="Confirm new transaction PIN"
            />
            <FormError message={error} />
            <button className="primary" disabled={busy}>
              {busy ? "Updating…" : "Update PIN"}
            </button>
          </form>
        </Dialog>
      )}
    </>
  );
}
function More({
  back,
  navigate,
  notify,
}: {
  back: () => void;
  navigate: (v: View) => void;
  notify: (s: string) => void;
}) {
  const bank = useBank();
  async function exportStatement() {
    try {
      downloadFile(
        "zagpay-statement.csv",
        await bank.api<string>("statement"),
        "text/csv;charset=utf-8",
      );
    } catch (e) {
      notify(e instanceof Error ? e.message : "Try again.");
    }
  }
  return (
    <>
      <PageHeading
        title="Your account"
        subtitle="Everything you need, in one place."
        onBack={back}
      />
      <section className="content-panel more-panel">
        <div className="profile-preview">
          <Avatar />
          <div>
            <strong>{bank.snapshot!.profile!.fullName}</strong>
            <small>{bank.session!.user.email}</small>
          </div>
        </div>
        <div className="menu-card">
          {[
            {
              title: "My profile",
              hint: "Your personal details",
              icon: UserRound,
              view: "profile",
            },
            {
              title: "Your cards",
              hint: "Card and payment controls",
              icon: CreditCard,
              view: "cards",
            },
            {
              title: "Transactions",
              hint: "Your account activity",
              icon: FileText,
              view: "transactions",
            },
            {
              title: "Notifications",
              hint: "Account updates",
              icon: Bell,
              view: "notifications",
            },
            {
              title: "Security",
              hint: "PIN and device sign-in",
              icon: ShieldCheck,
              view: "security",
            },
            {
              title: "Help & support",
              hint: "Answers to common questions",
              icon: HelpCircle,
              view: "help",
            },
          ].map((m) => (
            <MenuItem
              key={m.view}
              icon={<m.icon size={21} />}
              title={m.title}
              subtitle={m.hint}
              onClick={() => navigate(m.view as View)}
            />
          ))}
          <MenuItem
            icon={<Download size={21} />}
            title="Download statement"
            subtitle="Export your complete transaction history"
            onClick={() => void exportStatement()}
          />
          <MenuItem
            icon={<LogOut size={21} />}
            title="Log out"
            onClick={() => void bank.signOut().catch((e) => notify(e.message))}
          />
        </div>
        <div className="center-note">
          <DemoPill />
        </div>
      </section>
    </>
  );
}
function Help({ back }: { back: () => void }) {
  return (
    <>
      <PageHeading
        title="Help & support"
        subtitle="A little help for your everyday."
        onBack={back}
      />
      <section className="content-panel help-panel">
        <Logo />
        {[
          [
            "Where is my account saved?",
            "Your account and activity are saved in Zagpay’s shared database. Log in with the same email and password to access them from another device.",
          ],
          [
            "How do I send to another Zagpay user?",
            "Choose Send, select Zagpay and enter the recipient’s phone or account number. Review the registered name and amount before confirming with your PIN.",
          ],
          [
            "What is a sandbox account?",
            "Sandbox balances are test funds. Zagpay transfers update the connected accounts, but external banks, card providers and mobile money networks do not receive real payments.",
          ],
          [
            "How do I verify my account?",
            "Follow the confirmation link sent to your email after signing up. If the email contains a verification code, you can enter it on the verification screen.",
          ],
          [
            "Can I use my fingerprint?",
            "Choose Add device sign-in in Security. Supported devices can use a fingerprint, face recognition or screen lock through a passkey. Availability depends on your device and the account service settings.",
          ],
          [
            "What happens if I enter a wrong PIN?",
            "The payment will not go through. After three incorrect PINs, wait one minute before trying again.",
          ],
          [
            "How do I get a receipt?",
            "Open Transactions, select the payment and download its receipt. You can also export a CSV statement containing your complete activity.",
          ],
        ].map(([q, a]) => (
          <details key={q}>
            <summary>
              {q}
              <Plus size={18} />
            </summary>
            <p>{a}</p>
          </details>
        ))}
      </section>
    </>
  );
}
function MenuItem({
  icon,
  title,
  subtitle,
  onClick,
}: {
  icon: ReactNode;
  title: string;
  subtitle?: string;
  onClick: () => void;
}) {
  return (
    <button className="menu-item" onClick={onClick}>
      <span className="menu-icon">{icon}</span>
      <span className="menu-text">
        <strong>{title}</strong>
        {subtitle && <small>{subtitle}</small>}
      </span>
      <ChevronRight size={19} />
    </button>
  );
}
function Empty({
  icon,
  title,
  text,
  action,
}: {
  icon: ReactNode;
  title: string;
  text: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty-state">
      <span>{icon}</span>
      <h3>{title}</h3>
      <p>{text}</p>
      {action}
    </div>
  );
}
function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div className="detail-row">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}
