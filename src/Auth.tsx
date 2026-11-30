import { useState } from 'react';
import type { FormEvent } from 'react';
import { ChevronLeft, Fingerprint, ShieldCheck } from 'lucide-react';
import { useBank } from './bank.tsx';
import { CodeInput, Dialog, Field, FormError, Logo, StatusBar } from './components.tsx';
import { Illustration } from './Illustration.tsx';
import { DEMO_OTP, DEMO_PASSWORD, DEMO_PHONE, emptyWallet, newId, normalizePhone, validPhone } from './domain.ts';
import { findUser, makeCredential, verifyCredential } from './storage.ts';

type AuthPage = 'onboarding' | 'signup' | 'login' | 'otp' | 'pin' | 'biometric' | 'reset';
export function Auth() {
  const bank = useBank();
  const [page, setPage] = useState<AuthPage>(() => localStorage.getItem('zagpay-onboarded') ? 'login' : 'onboarding');
  const [slide, setSlide] = useState(0);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [terms, setTerms] = useState(false);
  const [code, setCode] = useState('');
  const [pin, setPin] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [termsOpen, setTermsOpen] = useState(false);
  const [otpExpires, setOtpExpires] = useState(Date.now() + 300000);
  const [otpHint, setOtpHint] = useState('');
  function go(next: AuthPage) { setError(''); setPage(next); }
  function startSignup() { localStorage.setItem('zagpay-onboarded', 'yes'); go('signup'); }
  async function submit(event: FormEvent) {
    event.preventDefault(); if (busy) return; setError(''); setBusy(true);
    try {
      if (page === 'signup') {
        if (name.trim().length < 2) throw new Error('Enter your full name.');
        if (!validPhone(phone)) throw new Error('Enter a Ghana phone number, for example 0241234567.');
        if (findUser(bank.data, phone)) throw new Error('This phone number already has a demo account. Please log in.');
        if (!/^(?=.*[A-Za-z])(?=.*\d).{8,}$/.test(password)) throw new Error('Use at least 8 characters, including a letter and a number.');
        if (password !== confirm) throw new Error('Your passwords do not match.');
        if (!terms) throw new Error('Please agree to the demo terms and privacy information.');
        setCode(''); setOtpExpires(Date.now() + 300000); go('otp');
      } else if (page === 'login') {
        const key = 'zagpay-login-' + normalizePhone(phone);
        let attempts: { count: number; until: number } = JSON.parse(sessionStorage.getItem(key) || '{"count":0,"until":0}');
        if (attempts.until > Date.now()) throw new Error('Too many attempts. Wait one minute and try again.');
        if (attempts.until) attempts = { count: 0, until: 0 };
        const user = findUser(bank.data, phone);
        if (!user || !await verifyCredential(password, user.password)) {
          const count = attempts.count + 1;
          sessionStorage.setItem(key, JSON.stringify({ count, until: count >= 5 ? Date.now() + 60000 : 0 }));
          throw new Error('The phone number or password is incorrect. Please try again.');
        }
        sessionStorage.removeItem(key); bank.signIn(user.id);
      } else if (page === 'otp') {
        if (Date.now() > otpExpires) throw new Error('This demo code has expired. Request a new code below.');
        if (code !== DEMO_OTP) throw new Error('Enter the six-digit demo code: 123456.');
        go('pin');
      } else if (page === 'pin') {
        if (!/^\d{4}$/.test(pin)) throw new Error('Choose a four-digit transaction PIN.');
        if (pin !== pinConfirm) throw new Error('Your PINs do not match.');
        go('biometric');
      } else if (page === 'reset') {
        if (code !== DEMO_OTP) throw new Error('Enter the six-digit demo reset code: 123456.');
        const user = findUser(bank.data, phone);
        if (!user) throw new Error('No demo account was found for that phone number.');
        if (!/^(?=.*[A-Za-z])(?=.*\d).{8,}$/.test(password)) throw new Error('Use at least 8 characters, including a letter and a number.');
        if (password !== confirm) throw new Error('Your passwords do not match.');
        const credential = await makeCredential(password);
        bank.update(data => ({ ...data, users: data.users.map(u => u.id === user.id ? { ...u, password: credential } : u) }));
        sessionStorage.removeItem('zagpay-login-' + normalizePhone(phone));
        setPassword(''); setConfirm(''); go('login'); setOtpHint('Your demo password has been changed. You can now log in.');
      }
    } catch (e) { setError(e instanceof Error ? e.message : 'Please try again.'); }
    finally { setBusy(false); }
  }
  async function finishSignup(biometricDemo: boolean) {
    if (busy) return; setBusy(true); setError('');
    try {
      const [passwordCredential, pinCredential] = await Promise.all([makeCredential(password), makeCredential(pin)]);
      const id = newId();
      bank.update(data => {
        if (findUser(data, phone)) throw new Error('This phone number already has a demo account. Please log in.');
        return { ...data, users: [...data.users, { id, fullName: name.trim(), phone: normalizePhone(phone), password: passwordCredential, pin: pinCredential, biometricDemo }], wallets: { ...data.wallets, [id]: emptyWallet() } };
      });
      bank.signIn(id);
    } catch (e) { setError(e instanceof Error ? e.message : 'Please try again.'); }
    finally { setBusy(false); }
  }
  const onboarding = [
    ['Your money in your pocket.', 'Check your balance, send money and pay bills in a few taps.'],
    ['Your money stays safe.', 'Keep your account in your control with a password and a transaction PIN.'],
    ['Less waiting. More living.', 'From a quick top-up to a payment on campus. Make your everyday simpler.'],
  ];
  if (page === 'onboarding') return <div className="auth-screen onboarding"><StatusBar /><div className="onboarding-top"><Logo compact /><button className="text-button muted" onClick={startSignup}>Skip</button></div><div className="onboarding-visual"><Illustration secure={slide === 1} /></div><div className="onboarding-content"><div className="slide-dots" aria-label={`Introduction ${slide + 1} of 3`}>{onboarding.map((_, i) => <button key={i} className={slide === i ? 'selected' : ''} aria-label={`Show introduction ${i + 1}`} onClick={() => setSlide(i)} />)}</div><h1>{onboarding[slide][0]}</h1><p>{onboarding[slide][1]}</p></div><div className="auth-bottom"><button className="primary" onClick={() => slide < 2 ? setSlide(slide + 1) : startSignup()}>{slide < 2 ? 'Next' : 'Get started'}</button><p>Already have an account? <button className="text-button" onClick={() => { localStorage.setItem('zagpay-onboarded', 'yes'); go('login'); }}>Log in</button></p><button className="demo-link" onClick={() => { localStorage.setItem('zagpay-onboarded', 'yes'); bank.signIn('demo-maame'); }}>Explore the demo</button></div></div>;

  return <div className="auth-screen"><StatusBar /><div className="auth-scroll"><button className="icon-button auth-back" aria-label="Go back" onClick={() => go(page === 'signup' || page === 'login' ? 'onboarding' : page === 'otp' ? 'signup' : page === 'pin' ? 'otp' : page === 'biometric' ? 'pin' : 'login')}><ChevronLeft /></button>
    {(page === 'signup' || page === 'login' || page === 'reset') && <Logo />}
    <form className={'auth-form auth-' + page} onSubmit={submit}>
      <h1>{({ signup: 'Let’s get you started!', login: 'Welcome Back', otp: 'Enter the 6-digit code', pin: 'Create your new PIN', biometric: 'Set your fingerprint', reset: 'Reset your password', onboarding: '' })[page]}</h1>
      <p className="auth-subtitle">{({ signup: 'A few details, and your pocket is ready.', login: 'Log in to move money, track spending and stay in control.', otp: `Confirm your demo number ${normalizePhone(phone)}. Your code lasts 5 minutes.`, pin: 'Choose a four-digit PIN to confirm your demo payments.', biometric: 'Preview a quicker way to open your demo account.', reset: 'Reset a local demo account. No SMS or email is sent.', onboarding: '' })[page]}</p>
      {page === 'signup' && <><Field label="Full Name" placeholder="Enter your full name" autoComplete="name" maxLength={60} value={name} onChange={e => setName(e.target.value)} required /><Field label="Phone Number" placeholder="Enter your phone number" type="tel" autoComplete="tel" value={phone} onChange={e => setPhone(e.target.value)} required /><Field label="Password" placeholder="Create your password" type="password" autoComplete="new-password" hint="8+ characters, with a letter and a number." value={password} onChange={e => setPassword(e.target.value)} required /><Field label="Confirm Password" placeholder="Confirm your password" type="password" autoComplete="new-password" value={confirm} onChange={e => setConfirm(e.target.value)} required /><div className="terms-check"><input id="agree" type="checkbox" checked={terms} onChange={e => setTerms(e.target.checked)} /><label htmlFor="agree">I agree to the </label><button type="button" className="text-button" onClick={() => setTermsOpen(true)}>Terms and Privacy Policy</button></div></>}
      {(page === 'login' || page === 'reset') && <><Field label="Phone Number" placeholder="0241234567" type="tel" autoComplete="username" value={phone} onChange={e => setPhone(e.target.value)} required /><Field label={page === 'reset' ? 'New Password' : 'Password'} placeholder={page === 'reset' ? 'Create a new password' : 'Enter your password'} type="password" autoComplete={page === 'reset' ? 'new-password' : 'current-password'} value={password} onChange={e => setPassword(e.target.value)} required />{page === 'login' && <button type="button" className="forgot text-button" onClick={() => { setPassword(''); setConfirm(''); setCode(''); setOtpHint(''); go('reset'); }}>Forgotten password?</button>}{page === 'reset' && <><Field label="Confirm Password" placeholder="Confirm your new password" type="password" autoComplete="new-password" value={confirm} onChange={e => setConfirm(e.target.value)} required /><label className="code-label">Demo reset code</label><CodeInput value={code} onChange={setCode} /><p className="demo-code">Demo reset code: <strong>123456</strong></p></>}</>}
      {page === 'otp' && <><CodeInput value={code} onChange={setCode} /><p className="demo-code">Demo code: <strong>123456</strong>. No SMS is sent.</p><button className="text-button resend" type="button" onClick={() => { setOtpExpires(Date.now() + 300000); setCode(''); setError(''); setOtpHint('A new demo code is ready: 123456.'); }}>Resend code</button></>}
      {page === 'pin' && <><label className="code-label">New PIN</label><CodeInput value={pin} onChange={setPin} length={4} secret label="New four-digit PIN" /><label className="code-label">Confirm PIN</label><CodeInput value={pinConfirm} onChange={setPinConfirm} length={4} secret label="Confirm four-digit PIN" /><p className="small-note"><ShieldCheck size={15} /> Use this PIN when you confirm a payment.</p></>}
      {page === 'biometric' && <><Fingerprint className="fingerprint-large" size={150} strokeWidth={1.4} /><p className="small-note">This is a fingerprint demonstration. It does not read or store your fingerprint.</p></>}
      <FormError message={error} />{otpHint && <p className="success-hint" role="status">{otpHint}</p>}
      {page !== 'biometric' ? <button type="submit" className="primary" disabled={busy}>{busy ? 'Please wait…' : page === 'login' ? 'Login' : page === 'otp' ? 'Verify' : page === 'pin' ? 'Save PIN' : page === 'reset' ? 'Reset password' : 'Continue'}</button> : <><button type="button" className="primary" disabled={busy} onClick={() => finishSignup(true)}>{busy ? 'Creating account…' : 'Enable fingerprint demo'}</button><button type="button" className="text-button skip-biometric" disabled={busy} onClick={() => finishSignup(false)}>Skip for now</button></>}
    </form>
    {page === 'login' && <div className="login-extra"><button className="fingerprint-login" aria-label="Try fingerprint demo" onClick={() => { const user = findUser(bank.data, phone); if (!user?.biometricDemo) { setError('Log in first and enable the fingerprint demo in Security.'); } else { bank.signIn(user.id); } }}><Fingerprint size={50} strokeWidth={1.5} /><span>Fingerprint demo</span></button><p>Don’t have an account? <button className="text-button" onClick={() => { setPassword(''); setConfirm(''); go('signup'); }}>Sign Up</button></p><div className="demo-credentials"><span>Try it with demo details</span><button className="text-button" onClick={() => { setPhone(DEMO_PHONE); setPassword(DEMO_PASSWORD); setError(''); }}>Use demo login</button><small>{DEMO_PHONE} · {DEMO_PASSWORD}</small></div></div>}
    {page === 'signup' && <p className="auth-switch">Have an account? <button className="text-button" onClick={() => { setPassword(''); go('login'); }}>Login</button></p>}
  </div><div className="home-indicator" aria-hidden="true" />{termsOpen && <Dialog title="Demo terms & privacy" onClose={() => setTermsOpen(false)}><div className="prose"><p>Zagpay is a GCTU coursework prototype. Balances, verification codes, cards and payments are simulated.</p><p>Your demo account and transactions are stored in this browser. They are not synced to another device. Use fictional details for your demonstration.</p><p>The fingerprint option previews a flow and does not authenticate your identity. You can remove your saved demo data in More.</p><button className="primary" onClick={() => { setTerms(true); setTermsOpen(false); }}>Agree and continue</button></div></Dialog>}</div>;
}
