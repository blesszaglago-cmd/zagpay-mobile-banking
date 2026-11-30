import { useEffect, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { ArrowDownLeft, ArrowRightLeft, ArrowUp, ArrowUpRight, Bell, Check, ChevronRight, CreditCard, Download, Droplets, Ellipsis, Eye, EyeOff, FileText, Fingerprint, GraduationCap, HelpCircle, Home, LockKeyhole, LogOut, Plus, RotateCcw, ScanLine, Search, Send, ShieldCheck, Smartphone, Snowflake, Trash2, Tv, UserRound, Wallet, Wifi, Zap } from 'lucide-react';
import { Auth } from './Auth.tsx';
import { BankProvider, useBank } from './bank.tsx';
import { CodeInput, DemoPill, Dialog, Field, FormError, Logo, OfflineIndicator, PageHeading, StatusBar, Toggle, TransactionRow, downloadFile } from './components.tsx';
import { initials, money, statementCSV } from './domain.ts';
import type { Transaction } from './domain.ts';
import { BeneficiaryButton, PaymentFlow, ReceiptDialog } from './PaymentFlow.tsx';
import type { FlowOptions } from './PaymentFlow.tsx';
import { Scanner } from './Scanner.tsx';
import { clearData, makeCredential, verifyCredential } from './storage.ts';

type View = 'home' | 'transfers' | 'payments' | 'more' | 'cards' | 'transactions' | 'notifications' | 'profile' | 'security' | 'help';
const VIEWS: View[] = ['home', 'transfers', 'payments', 'more', 'cards', 'transactions', 'notifications', 'profile', 'security', 'help'];
const readView = (): View => VIEWS.includes(location.hash.slice(1) as View) ? location.hash.slice(1) as View : 'home';
function AppContent() {
  const { user } = useBank();
  return user ? <MainApp /> : <Auth />;
}
export default function App() {
  return <><div className="desktop-caption"><Logo compact /><span>Your money. Your pocket.</span></div><main className="app-shell"><BankProvider><AppContent /></BankProvider></main><div className="desktop-footer">GCTU · Human Computer Interaction · Interactive prototype</div></>;
}
function MainApp() {
  const bank = useBank();
  const [view, setView] = useState<View>(readView);
  const [flow, setFlow] = useState<FlowOptions | null>(null);
  const [scanner, setScanner] = useState(false);
  const [receipt, setReceipt] = useState<Transaction>();
  const [toast, setToast] = useState('');
  const [resetOpen, setResetOpen] = useState(false);
  const scroll = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => { const change = () => setView(readView()); window.addEventListener('hashchange', change); return () => { window.removeEventListener('hashchange', change); clearTimeout(timer.current); }; }, []);
  useEffect(() => { scroll.current?.scrollTo({ top: 0 }); }, [view]);
  function navigate(next: View) { location.hash = next; setView(next); }
  function notify(message: string) { setToast(message); clearTimeout(timer.current); timer.current = setTimeout(() => setToast(''), 3500); }
  const home = () => navigate('home');
  const onBack = () => navigate(['profile', 'security', 'help'].includes(view) ? 'more' : 'home');
  const modalOpen = !!flow || scanner || !!receipt || resetOpen;
  const activeTab = ['home', 'cards', 'transactions', 'notifications'].includes(view) ? 'home' : ['profile', 'security', 'help'].includes(view) ? 'more' : view;
  return <><div className="main-screen" inert={modalOpen}><OfflineIndicator /><div className="app-scroll" ref={scroll}>
    {view === 'home' ? <Dashboard navigate={navigate} pay={setFlow} scan={() => setScanner(true)} onReceipt={setReceipt} /> : <><StatusBar /><div className="inner-page">
      {view === 'transfers' && <Transfers back={onBack} pay={setFlow} notify={notify} />}
      {view === 'payments' && <Payments back={onBack} pay={setFlow} scan={() => setScanner(true)} />}
      {view === 'cards' && <Cards back={onBack} notify={notify} />}
      {view === 'transactions' && <Transactions back={onBack} onReceipt={setReceipt} />}
      {view === 'notifications' && <Notifications back={onBack} onReceipt={setReceipt} />}
      {view === 'more' && <More back={onBack} navigate={navigate} reset={() => setResetOpen(true)} notify={notify} />}
      {view === 'profile' && <Profile back={onBack} notify={notify} />}
      {view === 'security' && <Security back={onBack} notify={notify} />}
      {view === 'help' && <Help back={onBack} />}
    </div></>}
  </div><nav className="bottom-nav" aria-label="Main navigation">{[{ id: 'home', label: 'Home', icon: Home }, { id: 'transfers', label: 'Transfers', icon: ArrowRightLeft }, { id: 'payments', label: 'Payments', icon: Wallet }, { id: 'more', label: 'More', icon: Ellipsis }].map(tab => <button key={tab.id} className={activeTab === tab.id ? 'active' : ''} aria-current={activeTab === tab.id ? 'page' : undefined} onClick={() => navigate(tab.id as View)}><tab.icon size={22} strokeWidth={activeTab === tab.id ? 2 : 1.6} /><span>{tab.label}</span></button>)}</nav><div className="home-indicator" aria-hidden="true" /></div>
    {toast && <div className="toast" role="status"><Check size={16} />{toast}</div>}
    {flow && <PaymentFlow options={flow} onClose={() => setFlow(null)} onComplete={() => { setFlow(null); home(); }} />}
    {scanner && <Scanner onClose={() => setScanner(false)} onPayment={options => { setScanner(false); setFlow(options); }} />}
    {receipt && <ReceiptDialog transaction={receipt} onClose={() => setReceipt(undefined)} />}
    {resetOpen && <Dialog title="Reset the demo?" onClose={() => setResetOpen(false)}><div className="prose"><p>This removes the demo accounts and transactions saved in this browser. A fresh sample account will be created.</p><button className="primary" onClick={() => { clearData(); bank.signOut(); location.reload(); }}>Reset demo data</button><button className="secondary" onClick={() => setResetOpen(false)}>Keep my demo</button></div></Dialog>}
  </>;
}
function Dashboard({ navigate, pay, scan, onReceipt }: { navigate: (view: View) => void; pay: (options: FlowOptions) => void; scan: () => void; onReceipt: (t: Transaction) => void }) {
  const { user, wallet } = useBank();
  const [visible, setVisible] = useState(() => localStorage.getItem('zagpay-show-balance') === 'yes');
  const unread = wallet!.notifications && wallet!.transactions.some(t => !wallet!.readNotifications.includes(t.id));
  return <div className="dashboard"><header className="balance-hero"><StatusBar light /><div className="welcome-row"><button className="greeting" onClick={() => navigate('profile')} aria-label="View your profile"><Avatar /><span><small>Welcome Back</small><strong>{user!.fullName.split(' ')[0]}</strong></span></button><button className="bell-button" aria-label={unread ? 'Notifications, unread items' : 'Notifications'} onClick={() => navigate('notifications')}><Bell size={22} fill="currentColor" />{unread && <i />}</button></div><div className="balance-block"><div><span>Available Balance</span><button className="balance-toggle" aria-label={visible ? 'Hide balance' : 'Show balance'} onClick={() => { setVisible(!visible); localStorage.setItem('zagpay-show-balance', !visible ? 'yes' : 'no'); }}>{visible ? <Eye size={17} /> : <EyeOff size={17} />}</button></div><h1 aria-live="polite">{visible ? money(wallet!.balance) : 'GH₵ ***'}</h1></div><div className="hero-ring ring-left" /><div className="hero-ring ring-right" /></header><div className="dashboard-body"><div className="quick-actions">{[
    { title: 'Send', icon: ArrowUpRight, action: () => pay({ kind: 'transfer' }) },
    { title: 'Top Up', icon: ArrowUp, action: () => pay({ kind: 'topup' }) },
    { title: 'Manage Cards', icon: CreditCard, action: () => navigate('cards') },
    { title: 'Scan To Pay', icon: ScanLine, action: scan },
  ].map(action => <button key={action.title} onClick={action.action}><span><action.icon size={22} strokeWidth={1.5} /></span><strong>{action.title}</strong></button>)}</div><div className="section-heading"><h2>Recent Transactions</h2><button className="view-all" onClick={() => navigate('transactions')}>View All</button></div><div className="transaction-list">{wallet!.transactions.length ? wallet!.transactions.slice(0, 3).map(t => <TransactionRow key={t.id} transaction={t} onClick={() => onReceipt(t)} />) : <Empty icon={<ArrowRightLeft size={30} />} title="Your first move starts here" text="Send money or top up to see your transactions." />}</div><div className="dashboard-demo"><DemoPill /></div></div></div>;
}
function Avatar({ large = false }: { large?: boolean }) {
  const { user } = useBank();
  return <span className={'avatar ' + (large ? 'avatar-large' : '')}>{user!.id === 'demo-maame' ? <img src="./avatar.svg" alt="" /> : initials(user!.fullName)}</span>;
}
function Transfers({ back, pay, notify }: { back: () => void; pay: (o: FlowOptions) => void; notify: (s: string) => void }) {
  const bank = useBank();
  const beneficiaries = bank.wallet!.beneficiaries;
  return <><PageHeading title="Transfers" subtitle="Send a little. Make someone’s day." onBack={back} /><div className="page-body"><button className="send-feature" onClick={() => pay({ kind: 'transfer' })}><span className="send-feature-icon"><Send size={26} /></span><div><strong>Send money</strong><small>To a bank, wallet or another Zagpay account</small></div><ChevronRight size={22} /></button><div className="section-heading"><h2>Quick send</h2><span className="count-label">{beneficiaries.length} saved</span></div>{beneficiaries.length ? <div className="beneficiaries">{beneficiaries.map(b => <BeneficiaryButton key={b.network + b.account} beneficiary={b} onClick={() => pay({ kind: 'transfer', recipient: b.name, account: b.account, network: b.network })} />)}<button className="beneficiary-button" onClick={() => pay({ kind: 'transfer' })}><span className="add-recipient"><Plus size={23} /></span><strong>New</strong><small>Recipient</small></button></div> : <p className="small-note">Save a recipient when you send money, and find them here next time.</p>}<div className="section-heading"><h2>Ways to send</h2></div><div className="menu-card">{([{ name: 'Mobile money', hint: 'MTN, Telecel and AT', icon: Smartphone }, { name: 'Zagpay', hint: 'Accounts registered on this device', icon: Wallet }, { name: 'Bank', hint: 'Send to a demo bank account', icon: CreditCard }] as const).map(method => <MenuItem key={method.name} icon={<method.icon size={21} />} title={method.name} subtitle={method.hint} onClick={() => pay({ kind: 'transfer', network: method.name, provider: method.name === 'Bank' ? 'GCB Bank' : 'MTN' })} />)}</div>{beneficiaries.length > 0 && <><div className="section-heading"><h2>Saved recipients</h2></div><div className="menu-card">{beneficiaries.map(b => <div key={b.network + b.account} className="saved-recipient"><span className="recipient-initials">{initials(b.name)}</span><div><strong>{b.name}</strong><small>{b.account} · {b.network}</small></div><button className="icon-button" aria-label={'Remove ' + b.name} onClick={() => { bank.update(data => ({ ...data, wallets: { ...data.wallets, [bank.user!.id]: { ...data.wallets[bank.user!.id], beneficiaries: data.wallets[bank.user!.id].beneficiaries.filter(item => item.account !== b.account || item.network !== b.network) } } })); notify('Recipient removed.'); }}><Trash2 size={17} /></button></div>)}</div></>}<div className="center-note"><DemoPill /></div></div></>;
}
function Payments({ back, pay, scan }: { back: () => void; pay: (o: FlowOptions) => void; scan: () => void }) {
  const services = [
    { name: 'Airtime', subtitle: 'Stay connected', icon: Smartphone, color: 'violet', action: () => pay({ kind: 'airtime', note: 'Airtime' }) },
    { name: 'Data', subtitle: 'More browsing', icon: Wifi, color: 'blue', action: () => pay({ kind: 'airtime', note: 'Data bundle' }) },
    { name: 'Electricity', subtitle: 'ECG payments', icon: Zap, color: 'yellow', action: () => pay({ kind: 'bill', provider: 'ECG Electricity' }) },
    { name: 'Water', subtitle: 'Ghana Water', icon: Droplets, color: 'aqua', action: () => pay({ kind: 'bill', provider: 'Ghana Water' }) },
    { name: 'TV', subtitle: 'DStv subscription', icon: Tv, color: 'pink', action: () => pay({ kind: 'bill', provider: 'DStv' }) },
    { name: 'School fees', subtitle: 'GCTU payments', icon: GraduationCap, color: 'green', action: () => pay({ kind: 'bill', provider: 'GCTU Fees' }) },
  ];
  return <><PageHeading title="Payments" subtitle="Everyday essentials, all in one place." onBack={back} /><div className="page-body"><button className="scan-feature" onClick={scan}><div><span>QUICK & SIMPLE</span><h2>Scan. Pay. Done.</h2><p>Pay a merchant with a QR code.</p></div><ScanLine size={57} strokeWidth={1.2} /></button><div className="section-heading"><h2>What would you like to pay?</h2></div><div className="service-grid">{services.map(service => <button className="service-card" key={service.name} onClick={service.action}><span className={'service-icon ' + service.color}><service.icon size={25} strokeWidth={1.6} /></span><strong>{service.name}</strong><small>{service.subtitle}</small></button>)}</div><div className="center-note"><DemoPill /></div></div></>;
}
function Cards({ back, notify }: { back: () => void; notify: (s: string) => void }) {
  const bank = useBank();
  const [revealed, setRevealed] = useState(false);
  const wallet = bank.wallet!;
  const patch = (changes: { cardFrozen?: boolean; onlinePayments?: boolean }) => bank.update(data => ({ ...data, wallets: { ...data.wallets, [bank.user!.id]: { ...data.wallets[bank.user!.id], ...changes } } }));
  return <><PageHeading title="Your cards" subtitle="A little more control, wherever you go." onBack={back} /><div className="page-body"><div className={'virtual-card ' + (wallet.cardFrozen ? 'frozen-card' : '')}><div className="virtual-card-top"><Logo compact /><span>{wallet.cardFrozen ? <><Snowflake size={13} /> FROZEN</> : 'DEMO CARD'}</span></div><svg className="card-chip" viewBox="0 0 40 32" aria-hidden="true"><rect x="1" y="1" width="38" height="30" rx="6" fill="#e6d9b0" stroke="#b3a67f"/><path d="M14 1v30m12-30v30M1 11h13m12 0h13M1 21h13m12 0h13M14 8h12v16H14" fill="none" stroke="#b3a67f"/></svg><div className="card-number">{revealed ? '4242 4242 4242 4456' : '••••  ••••  ••••  4456'}</div><div className="virtual-card-bottom"><div><small>CARDHOLDER</small><strong>{bank.user!.fullName}</strong></div><div><small>VALID THRU</small><strong>12/29</strong></div><span className="card-circles"><i /><i /></span></div></div><div className="card-actions"><button className="secondary" onClick={() => setRevealed(!revealed)}>{revealed ? <EyeOff size={17} /> : <Eye size={17} />}{revealed ? 'Hide details' : 'Show details'}</button><button className={'secondary ' + (wallet.cardFrozen ? 'selected-action' : '')} onClick={() => { patch({ cardFrozen: !wallet.cardFrozen }); notify(wallet.cardFrozen ? 'Demo card unfrozen.' : 'Demo card frozen. Card payments are paused.'); }}><Snowflake size={17} />{wallet.cardFrozen ? 'Unfreeze' : 'Freeze card'}</button></div>{revealed && <div className="card-demo-details"><span>Demo security code: <strong>123</strong></span><small>These card details are fictional.</small></div>}<div className="section-heading"><h2>Card settings</h2></div><div className="settings-card"><Toggle label="Online payments" description="Allow demo QR payments with this card" checked={wallet.onlinePayments} onChange={() => { patch({ onlinePayments: !wallet.onlinePayments }); notify(wallet.onlinePayments ? 'Demo online payments turned off.' : 'Demo online payments turned on.'); }} /><div className="settings-description"><ShieldCheck size={20} /><p>Freezing this card pauses card payments. You can still make wallet transfers.</p></div></div><div className="center-note"><DemoPill /></div></div></>;
}
function Transactions({ back, onReceipt }: { back: () => void; onReceipt: (t: Transaction) => void }) {
  const { wallet } = useBank();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const transactions = wallet!.transactions.filter(t => (filter === 'all' || t.direction === filter) && `${t.recipient} ${t.reference} ${t.note}`.toLowerCase().includes(query.toLowerCase()));
  return <><PageHeading title="Transactions" subtitle="Every little move, in one place." onBack={back} right={<button className="icon-button" aria-label="Download filtered statement CSV" disabled={!transactions.length} onClick={() => downloadFile('zagpay-statement.csv', statementCSV(transactions), 'text/csv;charset=utf-8')}><Download size={21} /></button>} /><div className="page-body"><div className="search-box"><Search size={18} /><label className="sr-only" htmlFor="transaction-search">Search transactions</label><input id="transaction-search" placeholder="Search name, note or reference" value={query} onChange={e => setQuery(e.target.value)} /></div><div className="segmented transaction-filters">{[{ value: 'all', text: 'All' }, { value: 'in', text: 'Money in' }, { value: 'out', text: 'Money out' }].map(f => <button key={f.value} className={filter === f.value ? 'selected' : ''} aria-pressed={filter === f.value} onClick={() => setFilter(f.value)}>{f.text}</button>)}</div><div className="transaction-summary"><span>{transactions.length} {transactions.length === 1 ? 'transaction' : 'transactions'}</span><span>GHS</span></div><div className="transaction-list all-transactions">{transactions.length ? transactions.map(t => <TransactionRow key={t.id} transaction={t} onClick={() => onReceipt(t)} />) : <Empty icon={<Search size={30} />} title="No transactions found" text="Try another name or choose a different filter." action={<button className="text-button" onClick={() => { setQuery(''); setFilter('all'); }}>Clear filters</button>} />}</div></div></>;
}
function Notifications({ back, onReceipt }: { back: () => void; onReceipt: (t: Transaction) => void }) {
  const bank = useBank();
  const wallet = bank.wallet!;
  const unread = wallet.transactions.filter(t => !wallet.readNotifications.includes(t.id));
  function mark(ids: string[]) { bank.update(data => { const w = data.wallets[bank.user!.id]; return { ...data, wallets: { ...data.wallets, [bank.user!.id]: { ...w, readNotifications: [...new Set([...w.readNotifications, ...ids])] } } }; }); }
  return <><PageHeading title="Notifications" subtitle="You’re always in the loop." onBack={back} /><div className="page-body"><div className="section-heading"><h2>{unread.length ? `${unread.length} unread` : 'All caught up'}</h2><button className="text-button" disabled={!unread.length} onClick={() => mark(unread.map(t => t.id))}>Mark all read</button></div>{wallet.transactions.length ? <div className="notification-list">{wallet.transactions.map(t => <button key={t.id} className={'notification-item ' + (!wallet.readNotifications.includes(t.id) ? 'unread' : '')} onClick={() => { mark([t.id]); onReceipt(t); }}><span className={'transaction-icon ' + (t.direction === 'in' ? 'incoming' : '')}>{t.direction === 'in' ? <ArrowDownLeft size={20} /> : <ArrowUpRight size={20} />}</span><div><strong>{t.direction === 'in' ? 'Money received' : 'Payment completed'}</strong><p>{t.direction === 'in' ? `${money(t.amount)} from ${t.recipient}` : `${money(t.amount)} to ${t.recipient}`}</p><small>{new Date(t.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} · Demo transaction</small></div>{!wallet.readNotifications.includes(t.id) && <i className="unread-dot" />}</button>)}</div> : <Empty icon={<Bell size={32} />} title="Nothing here yet" text="Your demo transaction updates will appear here." />}</div></>;
}
function More({ back, navigate, reset, notify }: { back: () => void; navigate: (v: View) => void; reset: () => void; notify: (s: string) => void }) {
  const bank = useBank();
  return <><PageHeading title="More" subtitle="Make your pocket feel like you." onBack={back} /><div className="page-body"><button className="profile-preview" onClick={() => navigate('profile')}><Avatar large /><div><strong>{bank.user!.fullName}</strong><small>{bank.user!.phone}</small></div><ChevronRight size={21} /></button><div className="menu-card"><MenuItem icon={<UserRound size={21} />} title="My profile" subtitle="Your personal details" onClick={() => navigate('profile')} /><MenuItem icon={<ShieldCheck size={21} />} title="Security" subtitle="PIN and fingerprint demo" onClick={() => navigate('security')} /><MenuItem icon={<Bell size={21} />} title="Notifications" subtitle="Your account activity" onClick={() => navigate('notifications')} /><MenuItem icon={<FileText size={21} />} title="Download statement" subtitle="Export your demo transactions as CSV" onClick={() => { downloadFile('zagpay-statement.csv', statementCSV(bank.wallet!.transactions), 'text/csv;charset=utf-8'); notify('Your statement is ready to download.'); }} /><MenuItem icon={<HelpCircle size={21} />} title="Help & about" subtitle="Demo details and getting started" onClick={() => navigate('help')} /></div><div className="settings-card"><Toggle label="Activity alerts" description="Show an unread badge on your home screen" checked={bank.wallet!.notifications} onChange={() => { bank.update(data => ({ ...data, wallets: { ...data.wallets, [bank.user!.id]: { ...data.wallets[bank.user!.id], notifications: !data.wallets[bank.user!.id].notifications } } })); notify(bank.wallet!.notifications ? 'Activity badge turned off.' : 'Activity badge turned on.'); }} /></div><div className="menu-card"><MenuItem icon={<RotateCcw size={20} />} title="Reset demo data" onClick={reset} /><MenuItem icon={<LogOut size={20} />} title="Log out" onClick={bank.signOut} danger /></div><div className="about-footer"><Logo compact /><p>Version 1.0 · GCTU HCI coursework</p><a href="https://github.com/blesszaglago-cmd/zagpay-mobile-banking" target="_blank" rel="noopener noreferrer">View source code</a></div></div></>;
}
function Profile({ back, notify }: { back: () => void; notify: (s: string) => void }) {
  const bank = useBank();
  const [name, setName] = useState(bank.user!.fullName);
  const [error, setError] = useState('');
  function submit(e: FormEvent) { e.preventDefault(); setError(''); if (name.trim().length < 2) { setError('Enter at least two characters for your name.'); return; } try { bank.update(data => ({ ...data, users: data.users.map(u => u.id === bank.user!.id ? { ...u, fullName: name.trim() } : u) })); notify('Your profile has been updated.'); } catch (e) { setError(e instanceof Error ? e.message : 'Could not save changes.'); } }
  return <><PageHeading title="My profile" subtitle="Your details, just as you like them." onBack={back} /><div className="page-body"><div className="profile-avatar"><Avatar large /></div><form onSubmit={submit}><Field label="Full name" autoComplete="name" value={name} maxLength={60} onChange={e => setName(e.target.value)} required /><Field label="Phone number" value={bank.user!.phone} readOnly hint="This number identifies your local demo account." /><FormError message={error} /><button className="primary" type="submit">Save changes</button></form><div className="center-note"><DemoPill /></div></div></>;
}
function Security({ back, notify }: { back: () => void; notify: (s: string) => void }) {
  const bank = useBank();
  const [pinOpen, setPinOpen] = useState(false);
  const [oldPin, setOldPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function changePin(e: FormEvent) {
    e.preventDefault(); if (busy) return; setBusy(true); setError('');
    try {
      if (!await verifyCredential(oldPin, bank.user!.pin)) throw new Error('Your current PIN is incorrect.');
      if (!/^\d{4}$/.test(newPin)) throw new Error('Your new PIN must have four digits.');
      if (newPin !== confirm) throw new Error('Your new PINs do not match.');
      const credential = await makeCredential(newPin);
      bank.update(data => ({ ...data, users: data.users.map(u => u.id === bank.user!.id ? { ...u, pin: credential, pinChanged: true } : u) }));
      sessionStorage.removeItem('zagpay-pin-' + bank.user!.id); setPinOpen(false); setOldPin(''); setNewPin(''); setConfirm(''); notify('Your transaction PIN has been changed.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not update your PIN.'); }
    finally { setBusy(false); }
  }
  return <><PageHeading title="Security" subtitle="Your account, in your control." onBack={back} /><div className="page-body"><div className="security-hero"><ShieldCheck size={48} strokeWidth={1.3} /><h2>A safer little pocket</h2><p>Review the login and payment settings for your demo account.</p></div><div className="menu-card"><MenuItem title="Change transaction PIN" subtitle="A four-digit code for your demo payments" icon={<LockKeyhole size={21} />} onClick={() => { setError(''); setPinOpen(true); }} /></div><div className="settings-card"><Toggle label="Fingerprint demo" description="Preview a fingerprint login. No biometric data is used." checked={bank.user!.biometricDemo} onChange={() => { bank.update(data => ({ ...data, users: data.users.map(u => u.id === bank.user!.id ? { ...u, biometricDemo: !u.biometricDemo } : u) })); notify(bank.user!.biometricDemo ? 'Fingerprint demo turned off.' : 'Fingerprint demo enabled.'); }} /><div className="settings-description"><Fingerprint size={23} /><p>This is a preview of the interaction. It does not use your device’s biometric authentication.</p></div></div></div>{pinOpen && <Dialog title="Change transaction PIN" onClose={() => { if (!busy) setPinOpen(false); }}><form className="change-pin-form" onSubmit={changePin}><label className="code-label">Current PIN</label><CodeInput value={oldPin} onChange={setOldPin} length={4} secret label="Current transaction PIN" /><label className="code-label">New PIN</label><CodeInput value={newPin} onChange={setNewPin} length={4} secret label="New transaction PIN" /><label className="code-label">Confirm new PIN</label><CodeInput value={confirm} onChange={setConfirm} length={4} secret label="Confirm new transaction PIN" /><FormError message={error} /><button type="submit" className="primary" disabled={busy}>{busy ? 'Updating…' : 'Update PIN'}</button></form></Dialog>}</>;
}
function Help({ back }: { back: () => void }) {
  return <><PageHeading title="Help & about" subtitle="A few things to help you get started." onBack={back} /><div className="page-body help-page"><div className="help-brand"><Logo /><DemoPill /></div>{[
    ['Is this a real bank?', 'This is a mobile banking prototype for GCTU Human Computer Interaction coursework. All money, cards, providers and payments are simulated.'],
    ['How do I try the demo?', 'Use phone 0241234567, password Demo1234! and transaction PIN 1234. You can also create an account with fictional details. The verification code is 123456.'],
    ['Where are my accounts saved?', 'Accounts and transactions stay in this browser on this device. They do not sync to other devices. Each group member starts with their own copy of the sample data.'],
    ['How do Zagpay transfers work?', 'Register another local demo account, or send to Kwame on 0207654321. Both local wallets update together. Bank and mobile money transfers are demonstrations of external payments.'],
    ['Can I use my fingerprint?', 'The fingerprint screen demonstrates the interaction only. It does not read your fingerprint or verify your identity. Use password login for your demo account.'],
    ['How do I scan a QR code?', 'Choose Scan To Pay and grant camera access when asked. HTTPS or localhost is required for camera access. You can also use Try a demo payment, enter ZAG-CAMPUS, or paste a Zagpay payment URI.'],
    ['Can I install it on my phone?', 'When opened over HTTPS, use Add to Home Screen in your browser. On iPhone, open it in Safari and choose Share, then Add to Home Screen. The production app can work offline after it has been loaded and cached.'],
    ['How do I start again?', 'Open More and select Reset demo data. This removes local demo accounts and transactions, then creates fresh sample data.'],
  ].map(([question, answer]) => <details key={question}><summary>{question}<Plus size={17} /></summary><p>{answer}</p></details>)}<p className="help-project">Designed around the supplied Zagpay UI reference and the HCI concepts in Lectures 2, 4 and 5.</p><a className="secondary source-link" href="https://github.com/blesszaglago-cmd/zagpay-mobile-banking" target="_blank" rel="noopener noreferrer">Open the project on GitHub</a></div></>;
}
function MenuItem({ icon, title, subtitle, onClick, danger = false }: { icon: ReactNode; title: string; subtitle?: string; onClick: () => void; danger?: boolean }) {
  return <button className={'menu-item ' + (danger ? 'menu-danger' : '')} onClick={onClick}><span className="menu-icon">{icon}</span><span className="menu-text"><strong>{title}</strong>{subtitle && <small>{subtitle}</small>}</span><ChevronRight size={18} /></button>;
}
function Empty({ icon, title, text, action }: { icon: ReactNode; title: string; text: string; action?: ReactNode }) { return <div className="empty-state"><span>{icon}</span><h3>{title}</h3><p>{text}</p>{action}</div>; }
