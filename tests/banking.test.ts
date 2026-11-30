import test from 'node:test';
import assert from 'node:assert/strict';
import { commitPayment, emptyWallet, newId, normalizePhone, parseMoney, parsePaymentQR, statementCSV, validPhone } from '../src/domain.ts';
import type { BankData, PaymentDraft, Transaction } from '../src/domain.ts';
import { makeCredential, verifyCredential } from '../src/storage.ts';

function bank(): BankData {
  const credential = { salt: 'sample', hash: 'sample' };
  return { version: 1, users: [
    { id: 'alice', fullName: 'Alice Mensah', phone: '0241234567', password: credential, pin: credential, biometricDemo: false },
    { id: 'bob', fullName: 'Bob Asante', phone: '0207654321', password: credential, pin: credential, biometricDemo: false },
  ], wallets: { alice: { ...emptyWallet(), balance: 100000 }, bob: { ...emptyWallet(), balance: 20000 } } };
}
function payment(overrides: Partial<PaymentDraft> = {}): PaymentDraft {
  return { id: '12345678-90ab-cdef-1234-567890abcdef', recipient: 'Bob Asante', account: '0207654321', amount: 1234, fee: 0, kind: 'transfer', network: 'Zagpay', note: 'Lunch', ...overrides };
}
test('decimal input converts exactly to integer pesewas', () => {
  assert.equal(parseMoney('0.01'), 1);
  assert.equal(parseMoney('10.10'), 1010);
  assert.equal(parseMoney(' 1234.5 '), 123450);
  assert.equal(parseMoney('100'), 10000);
});
test('invalid, negative, zero and excessive precision amounts are rejected', () => {
  for (const value of ['', '0', '0.00', '-10', 'NaN', 'Infinity', '1e3', '1.999', '.50', '12abc', '100000000']) assert.throws(() => parseMoney(value));
});
test('Ghana phone numbers normalize to a single account identifier', () => {
  assert.equal(normalizePhone('+233 24 123 4567'), '0241234567');
  assert.equal(validPhone('+233 24 123 4567'), true);
  assert.equal(validPhone('0207654321'), true);
  for (const phone of ['024123', '0441234567', '02412345678', 'text', '']) assert.equal(validPhone(phone), false);
});
test('internal transfer atomically debits one wallet and credits the other', () => {
  const before = bank();
  const after = commitPayment(before, 'alice', payment(), '2026-11-30T12:00:00.000Z');
  assert.equal(after.wallets.alice.balance, 98766);
  assert.equal(after.wallets.bob.balance, 21234);
  assert.equal(after.wallets.alice.balance + after.wallets.bob.balance, 120000);
  assert.equal(after.wallets.alice.transactions[0].direction, 'out');
  assert.equal(after.wallets.bob.transactions[0].direction, 'in');
  assert.equal(after.wallets.bob.transactions[0].recipient, 'Alice Mensah');
  assert.equal(after.wallets.bob.transactions[0].reference, after.wallets.alice.transactions[0].reference);
  assert.equal(before.wallets.alice.balance, 100000);
  assert.equal(before.wallets.alice.transactions.length, 0);
});
test('fees debit the sender but do not inflate recipient credit', () => {
  const after = commitPayment(bank(), 'alice', payment({ fee: 25 }));
  assert.equal(after.wallets.alice.balance, 98741);
  assert.equal(after.wallets.bob.balance, 21234);
  assert.equal(after.wallets.bob.transactions[0].fee, 0);
});
test('insufficient funds fail before either wallet changes', () => {
  const before = bank();
  assert.throws(() => commitPayment(before, 'alice', payment({ amount: 100001 })), /balance is too low/);
  assert.equal(before.wallets.alice.balance, 100000);
  assert.equal(before.wallets.bob.balance, 20000);
  assert.equal(before.wallets.bob.transactions.length, 0);
});
test('a repeated transaction identifier cannot debit the sender again', () => {
  const first = commitPayment(bank(), 'alice', payment());
  assert.throws(() => commitPayment(first, 'alice', payment()), /already been completed/);
  assert.equal(first.wallets.alice.balance, 98766);
});
test('a recipient cannot replay the same operation identifier', () => {
  const first = commitPayment(bank(), 'alice', payment());
  assert.throws(() => commitPayment(first, 'bob', payment({ account: '0241234567', recipient: 'Alice' })), /already been completed/);
});
test('a top-up credits only the selected wallet', () => {
  const next = commitPayment(bank(), 'alice', payment({ kind: 'topup', network: 'Mobile money', amount: 25000 }));
  assert.equal(next.wallets.alice.balance, 125000);
  assert.equal(next.wallets.bob.balance, 20000);
  assert.equal(next.wallets.alice.transactions[0].direction, 'in');
});
test('top-up replay cannot create additional demo money', () => {
  const draft = payment({ kind: 'topup', network: 'Mobile money' });
  const next = commitPayment(bank(), 'alice', draft);
  assert.throws(() => commitPayment(next, 'alice', draft), /already been completed/);
});
test('self-transfers and nonexistent local Zagpay accounts are rejected', () => {
  assert.throws(() => commitPayment(bank(), 'alice', payment({ account: '+233241234567' })), /different Zagpay account/);
  assert.throws(() => commitPayment(bank(), 'alice', payment({ account: '0551234567' })), /not on this device/);
});
test('external simulated payments debit only the sender', () => {
  const next = commitPayment(bank(), 'alice', payment({ network: 'Bank', account: '1234567890', provider: 'GCB Bank' }));
  assert.equal(next.wallets.alice.balance, 98766);
  assert.equal(next.wallets.bob.balance, 20000);
  assert.equal(next.wallets.alice.transactions[0].provider, 'GCB Bank');
});
test('fractional pesewas, NaN, invalid fees and oversize payments are rejected', () => {
  for (const amount of [-1, 0, NaN, Infinity, 1.5, 1000001]) assert.throws(() => commitPayment(bank(), 'alice', payment({ amount })));
  for (const fee of [-1, NaN, Infinity, 0.1]) assert.throws(() => commitPayment(bank(), 'alice', payment({ fee })));
});
test('fees are included in the balance check', () => {
  assert.throws(() => commitPayment(bank(), 'alice', payment({ amount: 100000, fee: 1 })), /balance is too low/);
});
test('frozen cards reject card payments while wallet transfers still work', () => {
  const before = bank(); before.wallets.alice.cardFrozen = true;
  assert.throws(() => commitPayment(before, 'alice', payment({ kind: 'qr', network: 'Card' })), /card is unavailable/);
  assert.equal(commitPayment(before, 'alice', payment()).wallets.alice.balance, 98766);
});
test('disabled online payments reject demo card charges', () => {
  const before = bank(); before.wallets.alice.onlinePayments = false;
  assert.throws(() => commitPayment(before, 'alice', payment({ kind: 'qr', network: 'Card' })), /card is unavailable/);
});
test('recipients are saved once without removing the existing saved list', () => {
  const first = commitPayment(bank(), 'alice', payment({ saveRecipient: true }));
  const next = commitPayment(first, 'alice', payment({ id: 'second-operation', saveRecipient: true }));
  assert.equal(next.wallets.alice.beneficiaries.length, 1);
  assert.equal(next.wallets.alice.beneficiaries[0].name, 'Bob Asante');
});
test('missing user and recipient details cannot create transactions', () => {
  assert.throws(() => commitPayment(bank(), 'unknown', payment()), /log in/);
  assert.throws(() => commitPayment(bank(), 'alice', payment({ recipient: ' ' })), /recipient/);
  assert.throws(() => commitPayment(bank(), 'alice', payment({ account: ' ' })), /recipient/);
});
test('QR parsing accepts only valid Zagpay payment payloads', () => {
  assert.deepEqual(parsePaymentQR('ZAG-CAMPUS'), { recipient: 'Campus Café', account: '0551234567', amount: '25.00' });
  assert.deepEqual(parsePaymentQR('zagpay://pay?merchant=Test%20Shop&account=%2B233551234567&amount=10.25'), { recipient: 'Test Shop', account: '0551234567', amount: '10.25' });
  for (const code of ['https://example.com/pay', 'javascript:alert(1)', 'zagpay://other?merchant=Shop&account=0551234567', 'zagpay://pay?merchant=Shop&account=abc', 'zagpay://pay?merchant=Shop&account=0551234567&amount=-1']) assert.throws(() => parsePaymentQR(code));
});
test('CSV export escapes quotes, newlines and spreadsheet formulas', () => {
  const tx = commitPayment(bank(), 'alice', payment()).wallets.alice.transactions[0];
  const csv = statementCSV([{ ...tx, recipient: '=HYPERLINK("bad")', note: 'A, B\nC' } as Transaction]);
  assert.ok(csv.includes('"\'=HYPERLINK(""bad"")"'));
  assert.ok(csv.includes('"A, B\nC"'));
  assert.ok(csv.includes('"12.34"'));
});
test('password and PIN credentials are salted and verify without plaintext storage', async () => {
  const a = await makeCredential('Example123!');
  const b = await makeCredential('Example123!');
  assert.notEqual(a.salt, b.salt);
  assert.notEqual(a.hash, b.hash);
  assert.equal(a.hash.includes('Example123!'), false);
  assert.equal(await verifyCredential('Example123!', a), true);
  assert.equal(await verifyCredential('wrong-password', a), false);
  const pin = await makeCredential('1234');
  assert.equal(await verifyCredential('1234', pin), true);
  assert.equal(await verifyCredential('0000', pin), false);
});

test('local HTTP phone previews preserve credential compatibility and unique payment IDs', async () => {
  const nativeCrypto = globalThis.crypto;
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'crypto')!;
  const expected = await makeCredential('Example123!', 'fixed-compatibility-salt');
  Object.defineProperty(globalThis, 'crypto', { configurable: true, value: { getRandomValues: nativeCrypto.getRandomValues.bind(nativeCrypto) } });
  let portable;
  try {
    portable = await makeCredential('Example123!', 'fixed-compatibility-salt');
    assert.deepEqual(portable, expected);
    assert.equal(await verifyCredential('Example123!', expected), true);
    const id = newId();
    assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    assert.notEqual(id, newId());
  } finally { Object.defineProperty(globalThis, 'crypto', descriptor); }
  assert.equal(await verifyCredential('Example123!', portable!), true);
});
