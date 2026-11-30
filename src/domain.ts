export type Direction = 'in' | 'out';
export type PaymentKind = 'transfer' | 'topup' | 'bill' | 'airtime' | 'qr';
export type PaymentNetwork = 'Zagpay' | 'Mobile money' | 'Bank' | 'Card';

export interface Credential { salt: string; hash: string }
export interface User {
  id: string;
  fullName: string;
  phone: string;
  password: Credential;
  pin: Credential;
  biometricDemo: boolean;
  pinChanged?: boolean;
}
export interface Transaction {
  id: string;
  recipient: string;
  account: string;
  amount: number;
  fee: number;
  direction: Direction;
  kind: PaymentKind;
  network: PaymentNetwork;
  note: string;
  date: string;
  reference: string;
  provider?: string;
}
export interface Beneficiary { name: string; account: string; network: PaymentNetwork }
export interface Wallet {
  balance: number;
  transactions: Transaction[];
  beneficiaries: Beneficiary[];
  cardFrozen: boolean;
  onlinePayments: boolean;
  notifications: boolean;
  readNotifications: string[];
}
export interface BankData { version: 1; users: User[]; wallets: Record<string, Wallet> }
export interface PaymentDraft {
  id: string;
  recipient: string;
  account: string;
  amount: number;
  fee: number;
  kind: PaymentKind;
  network: PaymentNetwork;
  note: string;
  saveRecipient?: boolean;
  provider?: string;
}

export const DEMO_PHONE = '0241234567';
export const DEMO_PASSWORD = 'Demo1234!';
export const DEMO_PIN = '1234';
export const DEMO_OTP = '123456';
export const TRANSFER_LIMIT = 1_000_000;

export function normalizePhone(value: string): string {
  const digits = value.replace(/[\s()+-]/g, '');
  return digits.startsWith('233') ? '0' + digits.slice(3) : digits;
}
export function validPhone(value: string): boolean {
  return /^0[235]\d{8}$/.test(normalizePhone(value));
}
export function parseMoney(value: string): number {
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(value.trim())) throw new Error('Enter an amount with up to two decimal places.');
  const [whole, fraction = ''] = value.trim().split('.');
  const amount = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  if (!Number.isSafeInteger(amount) || amount <= 0) throw new Error('Enter an amount greater than GH₵ 0.00.');
  return amount;
}
export function money(value: number): string {
  return 'GH₵ ' + (value / 100).toLocaleString('en-GH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
export function newId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  // getRandomValues is available on local HTTP network previews too.
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const value = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
  return [value.slice(0, 8), value.slice(8, 12), value.slice(12, 16), value.slice(16, 20), value.slice(20)].join('-');
}
export function initials(name: string): string { return name.split(/\s+/).filter(Boolean).slice(0, 2).map(s => s[0]).join('').toUpperCase(); }

export function emptyWallet(): Wallet {
  return { balance: 250000, transactions: [], beneficiaries: [], cardFrozen: false, onlinePayments: true, notifications: true, readNotifications: [] };
}

// Money is stored as integer pesewas. This pure operation commits both sides of
// a local Zagpay transfer together, so the demo cannot debit only one wallet.
export function commitPayment(data: BankData, userId: string, draft: PaymentDraft, date = new Date().toISOString()): BankData {
  const user = data.users.find(u => u.id === userId);
  const wallet = data.wallets[userId];
  if (!user || !wallet) throw new Error('Please log in again.');
  if (!Number.isSafeInteger(draft.amount) || draft.amount <= 0 || !Number.isSafeInteger(draft.fee) || draft.fee < 0) throw new Error('The payment amount is invalid.');
  if (draft.amount + draft.fee > TRANSFER_LIMIT) throw new Error('The demo limit is GH₵ 10,000.00 per transaction.');
  if (!draft.recipient.trim() || !draft.account.trim()) throw new Error('Add a recipient and account number.');
  if (Object.values(data.wallets).some(w => w.transactions.some(t => t.id === draft.id))) throw new Error('This transaction has already been completed.');
  const incoming = draft.kind === 'topup';
  if (!incoming && draft.amount + draft.fee > wallet.balance) throw new Error('Your balance is too low. Try a smaller amount or top up.');
  if (draft.network === 'Card' && (wallet.cardFrozen || !wallet.onlinePayments)) throw new Error('Your card is unavailable. Check your card settings.');
  let recipientUser: User | undefined;
  if (!incoming && draft.network === 'Zagpay') {
    if (!validPhone(draft.account)) throw new Error('Enter a valid Ghana phone number.');
    if (normalizePhone(draft.account) === user.phone) throw new Error('Choose a different Zagpay account.');
    recipientUser = data.users.find(u => u.phone === normalizePhone(draft.account));
    if (!recipientUser || !data.wallets[recipientUser.id]) throw new Error('This Zagpay account is not on this device. Use a saved demo recipient, or choose Mobile money or Bank.');
  }
  const transaction: Transaction = {
    id: draft.id, recipient: draft.recipient.trim(), account: draft.account.trim(), amount: draft.amount,
    fee: draft.fee, direction: incoming ? 'in' : 'out', kind: draft.kind, network: draft.network,
    note: draft.note.trim(), provider: draft.provider, date, reference: 'ZAG-' + draft.id.replace(/-/g, '').slice(0, 10).toUpperCase(),
  };
  const beneficiaries = draft.saveRecipient && !wallet.beneficiaries.some(b => b.account === draft.account && b.network === draft.network)
    ? [...wallet.beneficiaries, { name: draft.recipient.trim(), account: draft.account.trim(), network: draft.network }]
    : wallet.beneficiaries;
  const wallets = { ...data.wallets, [userId]: {
    ...wallet, balance: wallet.balance + (incoming ? draft.amount : -draft.amount - draft.fee),
    transactions: [transaction, ...wallet.transactions], beneficiaries,
  } };
  if (recipientUser) {
    const other = data.wallets[recipientUser.id];
    wallets[recipientUser.id] = {
      ...other, balance: other.balance + draft.amount,
      transactions: [{ ...transaction, direction: 'in', recipient: user.fullName, account: user.phone, fee: 0 }, ...other.transactions],
    };
  }
  return { ...data, wallets };
}

export function parsePaymentQR(payload: string): { recipient: string; account: string; amount: string } {
  if (payload.trim().toUpperCase() === 'ZAG-CAMPUS') return { recipient: 'Campus Café', account: '0551234567', amount: '25.00' };
  let uri: URL;
  try { uri = new URL(payload); } catch { throw new Error('Use a Zagpay payment QR code or enter ZAG-CAMPUS.'); }
  if (uri.protocol !== 'zagpay:' || uri.hostname !== 'pay') throw new Error('This is not a Zagpay payment QR code.');
  const recipient = uri.searchParams.get('merchant')?.trim() || '';
  const account = normalizePhone(uri.searchParams.get('account') || '');
  const amount = uri.searchParams.get('amount') || '';
  if (!recipient || recipient.length > 60 || !validPhone(account)) throw new Error('The QR code has invalid merchant details.');
  if (amount) parseMoney(amount);
  return { recipient, account, amount };
}

export function statementCSV(transactions: Transaction[]): string {
  const cell = (value: string) => '"' + (/^[=+\-@\t\r]/.test(value) ? "'" + value : value).replace(/"/g, '""') + '"';
  return '\uFEFF' + [
    ['Date', 'Reference', 'Recipient', 'Account', 'Type', 'Direction', 'Amount (GHS)', 'Fee (GHS)', 'Note'],
    ...transactions.map(t => [t.date, t.reference, t.recipient, t.account, t.kind, t.direction, (t.amount / 100).toFixed(2), (t.fee / 100).toFixed(2), t.note]),
  ].map(row => row.map(cell).join(',')).join('\r\n');
}
