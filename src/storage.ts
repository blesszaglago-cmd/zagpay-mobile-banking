import { DEMO_PASSWORD, DEMO_PHONE, DEMO_PIN, emptyWallet, normalizePhone } from './domain.ts';
import type { BankData, Credential, Transaction, User } from './domain.ts';

const KEY = 'zagpay-coursework-v1';
const ITERATIONS = 100_000;
const hex = (buffer: ArrayBuffer | Uint8Array) => Array.from(buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer), b => b.toString(16).padStart(2, '0')).join('');
export async function makeCredential(value: string, salt = hex(crypto.getRandomValues(new Uint8Array(16)))): Promise<Credential> {
  if (!crypto.subtle) {
    // Browser crypto.subtle is unavailable on a phone opening an HTTP Wi-Fi
    // preview. Preserve the same PBKDF2 format with a portable implementation.
    const [{ pbkdf2Async }, { sha256 }] = await Promise.all([import('@noble/hashes/pbkdf2.js'), import('@noble/hashes/sha2.js')]);
    const hash = await pbkdf2Async(sha256, new TextEncoder().encode(value), new TextEncoder().encode(salt), { c: ITERATIONS, dkLen: 32 });
    return { salt, hash: hex(hash) };
  }
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(value), 'PBKDF2', false, ['deriveBits']);
  const hash = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: ITERATIONS }, key, 256);
  return { salt, hash: hex(hash) };
}
export async function verifyCredential(value: string, credential: Credential): Promise<boolean> {
  const candidate = await makeCredential(value, credential.salt);
  let difference = candidate.hash.length ^ credential.hash.length;
  for (let i = 0; i < candidate.hash.length; i++) difference |= candidate.hash.charCodeAt(i) ^ credential.hash.charCodeAt(i);
  return difference === 0;
}
export function saveData(data: BankData): void {
  // Storage errors propagate so the UI never reports a payment as saved when
  // the browser has rejected it. This is a single-device coursework simulation.
  localStorage.setItem(KEY, JSON.stringify(data));
}
export async function loadData(): Promise<BankData> {
  const raw = localStorage.getItem(KEY);
  if (raw) {
    let data: BankData;
    try { data = JSON.parse(raw); } catch { throw new Error('The saved demo data could not be read. Reset this browser’s demo data to start again.'); }
    if (data.version !== 1 || !Array.isArray(data.users) || !data.wallets || data.users.some(u => !u.id || !u.password?.hash || !u.pin?.hash || !data.wallets[u.id] || !Number.isSafeInteger(data.wallets[u.id].balance) || !Array.isArray(data.wallets[u.id].transactions))) throw new Error('The saved demo data is incomplete. Reset this browser’s demo data to start again.');
    return data;
  }
  const [password, pin] = await Promise.all([makeCredential(DEMO_PASSWORD), makeCredential(DEMO_PIN)]);
  const user: User = { id: 'demo-maame', fullName: 'Maame Mensah', phone: DEMO_PHONE, password, pin, biometricDemo: false };
  const kwame: User = { ...user, id: 'demo-kwame', fullName: 'Kwame Asante', phone: '0207654321' };
  const now = new Date();
  const date = (days: number, hours: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - days, hours, 30).toISOString();
  const transactions: Transaction[] = [
    { id: 'seed-1', recipient: 'Netflix Subscription', account: 'Netflix', amount: 12000, fee: 0, direction: 'out', kind: 'bill', network: 'Card', note: 'Monthly subscription', date: date(1, 11), reference: 'ZAG-DEMO001' },
    { id: 'seed-2', recipient: 'Kwame Asante', account: kwame.phone, amount: 35000, fee: 0, direction: 'in', kind: 'transfer', network: 'Zagpay', note: 'For the weekend', date: date(1, 9), reference: 'ZAG-DEMO002' },
    { id: 'seed-3', recipient: 'MTN Data Bundle', account: DEMO_PHONE, amount: 2500, fee: 0, direction: 'out', kind: 'airtime', network: 'Mobile money', note: 'Data bundle', date: date(2, 15), reference: 'ZAG-DEMO003' },
    { id: 'seed-4', recipient: 'Wallet top-up', account: DEMO_PHONE, amount: 100000, fee: 0, direction: 'in', kind: 'topup', network: 'Mobile money', note: 'Demo deposit', date: date(3, 8), reference: 'ZAG-DEMO004' },
    { id: 'seed-5', recipient: 'Campus Café', account: '0551234567', amount: 4500, fee: 0, direction: 'out', kind: 'qr', network: 'Mobile money', note: 'Lunch', date: date(4, 13), reference: 'ZAG-DEMO005' },
  ];
  const data: BankData = { version: 1, users: [user, kwame], wallets: {
    [user.id]: { ...emptyWallet(), balance: 1_248_000, transactions, beneficiaries: [
      { name: kwame.fullName, account: kwame.phone, network: 'Zagpay' },
      { name: 'Akosua Owusu', account: '0558765432', network: 'Mobile money' },
    ] },
    [kwame.id]: emptyWallet(),
  } };
  saveData(data);
  return data;
}
export function clearData(): void {
  localStorage.removeItem(KEY); localStorage.removeItem('zagpay-onboarded'); localStorage.removeItem('zagpay-show-balance');
  for (const key of Object.keys(sessionStorage)) if (key.startsWith('zagpay-')) sessionStorage.removeItem(key);
}
export function findUser(data: BankData, phone: string): User | undefined { return data.users.find(u => u.phone === normalizePhone(phone)); }
