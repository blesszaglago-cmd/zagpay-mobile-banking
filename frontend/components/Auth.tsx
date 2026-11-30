"use client";
import { useState } from "react";
import type { FormEvent } from "react";
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  Fingerprint,
  LockKeyhole,
  Mail,
  ShieldCheck,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import { registerDevice, signInWithDevice } from "@/lib/devices";
import { normalizePhone, validPhone } from "@/lib/domain";
import { useBank } from "@/lib/bank";
import { CodeInput, Dialog, Field, FormError, Logo } from "./ui";
import { Illustration } from "./Illustration";

type Page =
  | "intro"
  | "login"
  | "signup"
  | "verify"
  | "forgot"
  | "recovery-code"
  | "reset";
export function Auth({ resetOnly = false }: { resetOnly?: boolean }) {
  const bank = useBank();
  const [page, setPage] = useState<Page>(resetOnly ? "reset" : "intro");
  const [codeLength, setCodeLength] = useState(6),
    [verificationType, setVerificationType] = useState<"signup" | "magiclink">(
      "signup",
    );
  const [slide, setSlide] = useState(0),
    [name, setName] = useState(""),
    [email, setEmail] = useState(""),
    [phone, setPhone] = useState(""),
    [password, setPassword] = useState(""),
    [confirmation, setConfirmation] = useState(""),
    [code, setCode] = useState(""),
    [terms, setTerms] = useState(false),
    [termsOpen, setTermsOpen] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [message, setMessage] = useState("");
  async function publicAuth(path: string, body: unknown) {
    const response = await fetch("/api/bank/auth/" + path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Please try again.");
    return result as { codeLength: number; verificationType: string };
  }
  function go(p: Page) {
    setPage(p);
    setError("");
    setMessage("");
  }
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      if (page === "signup") {
        if (name.trim().length < 2) throw new Error("Enter your full name.");
        if (!validPhone(phone)) throw new Error("Enter a Ghana phone number.");
        if (
          password.length < 8 ||
          !/[A-Za-z]/.test(password) ||
          !/[0-9]/.test(password)
        )
          throw new Error(
            "Use at least eight characters, including a letter and a number.",
          );
        if (password !== confirmation)
          throw new Error("Your passwords do not match.");
        if (!terms) throw new Error("Please accept the account terms.");
        const sent = await publicAuth("signup", {
          email: email.trim(),
          password,
          fullName: name.trim(),
          phone: normalizePhone(phone),
          acceptedTerms: terms,
        });
        setCodeLength(sent.codeLength);
        setVerificationType(sent.verificationType as "signup");
        setPassword("");
        setConfirmation("");
        go("verify");
      } else if (page === "login") {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) {
          if (error.code === "email_not_confirmed") go("verify");
          throw error;
        }
        setPassword("");
      } else if (page === "verify") {
        if (!/^\d{6,8}$/.test(code))
          throw new Error("Enter the verification code from your email.");
        const { error } = await supabase.auth.verifyOtp({
          email: email.trim(),
          token: code,
          type: verificationType,
        });
        if (error) throw error;
      } else if (page === "forgot") {
        const sent = await publicAuth("recovery", { email: email.trim() });
        setCodeLength(sent.codeLength);
        go("recovery-code");
      } else if (page === "recovery-code") {
        if (!/^\d{6,8}$/.test(code))
          throw new Error("Enter the reset code from your email.");
        const { error } = await supabase.auth.verifyOtp({
          email: email.trim(),
          token: code,
          type: "recovery",
        });
        if (error) throw error;
        go("reset");
      } else if (page === "reset") {
        if (password.length < 8 || password !== confirmation)
          throw new Error(
            "Choose a password of at least eight characters and confirm it.",
          );
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw error;
        setPassword("");
        setConfirmation("");
        bank.finishRecovery();
        await bank.refresh();
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  }
  async function passkey() {
    setError("");
    setBusy(true);
    try {
      await signInWithDevice();
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Passkey sign-in is unavailable on this device.",
      );
    } finally {
      setBusy(false);
    }
  }
  const slides = [
    [
      "Your money in your pocket.",
      "Check your balance, send money and pay bills in a few taps.",
    ],
    [
      "Your money stays safe.",
      "A password, your personal PIN and clear confirmation before every payment.",
    ],
    [
      "Made for your everyday.",
      "From campus payments to sending money. Keep everything in one place.",
    ],
  ];
  return (
    <div className="auth-layout">
      <header className="auth-header">
        <Logo compact />
        <span>Made for your everyday.</span>
        <a
          href="https://github.com/blesszaglago-cmd/zagpay-mobile-banking"
          target="_blank"
          rel="noreferrer"
        >
          About Zagpay
        </a>
      </header>
      <aside className="auth-story">
        <div className="story-art">
          <Illustration secure={slide === 1} />
        </div>
        <span className="eyebrow">A LITTLE MORE FREEDOM</span>
        <h1>{slides[slide][0]}</h1>
        <p>{slides[slide][1]}</p>
        <div className="slide-dots">
          {slides.map((_, i) => (
            <button
              key={i}
              aria-label={"Introduction " + (i + 1)}
              className={i === slide ? "selected" : ""}
              onClick={() => setSlide(i)}
            />
          ))}
        </div>
        <div className="story-assurance">
          <ShieldCheck size={17} />
          <span>Your account. In your control.</span>
        </div>
      </aside>
      <main className={"auth-panel " + (page === "intro" ? "intro-panel" : "")}>
        {page === "intro" ? (
          <>
            <button
              className="skip-intro text-button"
              onClick={() => go("signup")}
            >
              Skip
            </button>
            <div className="mobile-art">
              <Illustration secure={slide === 1} />
            </div>
            <div className="mobile-intro-copy">
              <h1>{slides[slide][0]}</h1>
              <p>{slides[slide][1]}</p>
            </div>
            <div className="intro-desktop">
              <span className="eyebrow">WELCOME TO ZAGPAY</span>
              <h2>A pocket for every possibility.</h2>
              <p>Open your account and take care of your everyday payments.</p>
              <div className="intro-benefits">
                <span>
                  <Check size={16} /> One account, all your devices
                </span>
                <span>
                  <Check size={16} /> Clear payment confirmations
                </span>
                <span>
                  <Check size={16} /> Your activity, always up to date
                </span>
              </div>
            </div>
            <button
              className="primary"
              onClick={() => (slide < 2 ? setSlide(slide + 1) : go("signup"))}
            >
              {slide < 2 ? "Next" : "Get started"}
            </button>
            <button
              className="desktop-get-started primary"
              onClick={() => go("signup")}
            >
              Create your account
            </button>
            <p className="auth-switch">
              Already have an account?{" "}
              <button className="text-button" onClick={() => go("login")}>
                Log in
              </button>
            </p>
          </>
        ) : (
          <>
            <button
              className="back-button"
              onClick={() => go(page === "verify" ? "signup" : "intro")}
              aria-label="Go back"
            >
              <ChevronLeft size={22} />
            </button>
            <Logo />
            <h1>
              {
                {
                  login: "Welcome Back",
                  signup: "Let’s get you started!",
                  verify: "Enter the " + codeLength + "-digit code",
                  forgot: "Forgot your password?",
                  "recovery-code": "Enter your reset code",
                  reset: "Choose a new password",
                }[page]
              }
            </h1>
            <p className="auth-description">
              {
                {
                  login:
                    "Log in to move money, track spending and stay in control.",
                  signup: "Your account starts with a few details.",
                  verify:
                    "We sent a verification code to your email. Enter it below to continue.",
                  forgot: "We’ll email a code to help you get back in.",
                  "recovery-code":
                    "Enter the reset code we sent to your email.",
                  reset: "Choose a password you haven’t used before.",
                }[page]
              }
            </p>
            <form onSubmit={submit}>
              {page === "signup" && (
                <Field
                  label="Full Name"
                  autoComplete="name"
                  placeholder="Enter your full name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={80}
                  required
                />
              )}
              {page !== "reset" && (
                <Field
                  label="Email address"
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              )}
              {page === "signup" && (
                <Field
                  label="Phone Number"
                  type="tel"
                  autoComplete="tel"
                  placeholder="0241234567"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  required
                />
              )}
              {["login", "signup", "reset"].includes(page) && (
                <Field
                  label={page === "reset" ? "New password" : "Password"}
                  type="password"
                  autoComplete={
                    page === "login" ? "current-password" : "new-password"
                  }
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              )}
              {["signup", "reset"].includes(page) && (
                <Field
                  label="Confirm Password"
                  type="password"
                  autoComplete="new-password"
                  placeholder="Confirm your password"
                  value={confirmation}
                  onChange={(e) => setConfirmation(e.target.value)}
                  required
                />
              )}
              {page === "login" && (
                <button
                  type="button"
                  className="text-button forgot"
                  onClick={() => go("forgot")}
                >
                  Forgotten password?
                </button>
              )}
              {page === "signup" && (
                <label className="checkbox-row">
                  <input
                    type="checkbox"
                    checked={terms}
                    onChange={(e) => setTerms(e.target.checked)}
                  />
                  <span>
                    I agree to the{" "}
                    <button
                      type="button"
                      className="text-button"
                      onClick={() => setTermsOpen(true)}
                    >
                      Terms and Privacy Policy
                    </button>
                  </span>
                </label>
              )}
              {(page === "verify" || page === "recovery-code") && (
                <CodeInput
                  value={code}
                  onChange={setCode}
                  length={codeLength}
                  label="Email verification code"
                />
              )}
              <FormError message={error} />
              {message && (
                <p className="success-message" role="status">
                  {message}
                </p>
              )}
              <button className="primary" type="submit" disabled={busy}>
                {busy
                  ? "Please wait…"
                  : {
                      login: "Login",
                      signup: "Continue",
                      verify: "Verify code",
                      forgot: "Send reset code",
                      "recovery-code": "Verify reset code",
                      reset: "Save password",
                    }[page]}
              </button>
            </form>
            {page === "verify" && (
              <>
                <button
                  className="text-button resend"
                  disabled={busy}
                  onClick={async () => {
                    setError("");
                    setBusy(true);
                    try {
                      const sent = await publicAuth("resend", {
                        email: email.trim(),
                      });
                      setCodeLength(sent.codeLength);
                      setVerificationType(sent.verificationType as "magiclink");
                      setMessage("A new verification email has been sent.");
                    } catch (e) {
                      setError(e instanceof Error ? e.message : "Try again.");
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  Resend email
                </button>
                <button className="text-button" onClick={() => go("login")}>
                  Already verified? Log in
                </button>
              </>
            )}
            {page === "login" && (
              <>
                <div className="or-divider">
                  <span>or use your device</span>
                </div>
                <button
                  className="passkey-button"
                  onClick={passkey}
                  disabled={busy}
                >
                  <Fingerprint size={39} strokeWidth={1.4} />
                  <span>Sign in with a passkey</span>
                </button>
                <p className="auth-switch">
                  Don’t have an account?{" "}
                  <button className="text-button" onClick={() => go("signup")}>
                    Sign Up
                  </button>
                </p>
              </>
            )}
            {page === "signup" && (
              <p className="auth-switch">
                Have an account?{" "}
                <button className="text-button" onClick={() => go("login")}>
                  Login
                </button>
              </p>
            )}
            {page === "forgot" && (
              <button
                className="text-button return-login"
                onClick={() => go("login")}
              >
                <ArrowLeft size={15} /> Back to login
              </button>
            )}
          </>
        )}
        <div className="auth-footer">
          <LockKeyhole size={13} />
          <span>Zagpay sandbox. No real money moves.</span>
        </div>
      </main>
      {termsOpen && (
        <Dialog title="Terms & privacy" onClose={() => setTermsOpen(false)}>
          <div className="prose">
            <p>
              Zagpay is a shared banking sandbox. Account details, balances,
              transactions and settings are stored securely in its database and
              linked to your login.
            </p>
            <p>
              All balances represent sandbox funds. External banks, mobile money
              networks and card providers do not receive real payments.
            </p>
            <p>
              Use an email address you control. Your password is handled by the
              authentication service. Your transaction PIN is checked on the
              server and is never shown in account responses.
            </p>
            <button
              className="primary"
              onClick={() => {
                setTerms(true);
                setTermsOpen(false);
              }}
            >
              Agree and continue
            </button>
          </div>
        </Dialog>
      )}
    </div>
  );
}
export function Onboarding() {
  const bank = useBank();
  const [stage, setStage] = useState<"pin" | "device">("pin");
  const [name, setName] = useState(
      String(bank.session?.user.user_metadata.full_name || ""),
    ),
    [phone, setPhone] = useState(
      String(bank.session?.user.user_metadata.phone || ""),
    ),
    [pin, setPin] = useState(""),
    [confirm, setConfirm] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [ready, setReady] = useState(false);
  async function finish(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      if (!/^\d{4}$/.test(pin) || pin !== confirm)
        throw new Error("Choose and confirm the same four-digit PIN.");
      await bank.api("onboard", {
        method: "POST",
        body: JSON.stringify({
          fullName: name,
          phone: normalizePhone(phone),
          pin,
        }),
      });
      setPin("");
      setConfirm("");
      setStage("device");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  }
  async function device() {
    setBusy(true);
    setError("");
    try {
      await registerDevice();
      setReady(true);
      await bank.refresh();
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "A passkey could not be added on this device. You can continue with your password.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="setup-layout">
      <header>
        <Logo compact />
        <button className="text-button" onClick={() => void bank.signOut()}>
          Log out
        </button>
      </header>
      <main className="setup-card">
        <div className="setup-icon">
          {stage === "pin" ? (
            <ShieldCheck size={34} />
          ) : (
            <Fingerprint size={61} strokeWidth={1.3} />
          )}
        </div>
        <span className="eyebrow">
          {stage === "pin" ? "ONE LAST STEP" : "YOUR ACCOUNT IS READY"}
        </span>
        <h1>
          {stage === "pin" ? "Create your new PIN" : "Set your fingerprint"}
        </h1>
        <p>
          {stage === "pin"
            ? "Use a four-digit PIN to confirm your payments."
            : "Add a passkey using your device’s fingerprint, face recognition or screen lock."}
        </p>
        {stage === "pin" ? (
          <form onSubmit={finish}>
            <Field
              label="Full name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
            <Field
              label="Phone number"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              required
            />
            <label className="code-label">New PIN</label>
            <CodeInput
              value={pin}
              onChange={setPin}
              length={4}
              secret
              label="New transaction PIN"
            />
            <label className="code-label">Confirm PIN</label>
            <CodeInput
              value={confirm}
              onChange={setConfirm}
              length={4}
              secret
              label="Confirm transaction PIN"
            />
            <FormError message={error} />
            <button className="primary" disabled={busy}>
              {busy ? "Opening your account…" : "Continue"}
            </button>
          </form>
        ) : (
          <>
            <FormError message={error} />
            <button className="primary" disabled={busy} onClick={device}>
              {busy
                ? "Follow your device prompt…"
                : ready
                  ? "Passkey added"
                  : "Set up device sign-in"}
            </button>
            <button
              className="text-button skip-biometric"
              disabled={busy}
              onClick={() => void bank.refresh()}
            >
              Skip for now
            </button>
          </>
        )}
        <small className="setup-note">
          <Mail size={13} /> {bank.session?.user.email}
        </small>
      </main>
    </div>
  );
}
