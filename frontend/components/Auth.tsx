"use client";
import { useRef, useState } from "react";
import type { FormEvent } from "react";
import { Check, LockKeyhole } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { normalizePhone, validPhone } from "@/lib/domain";
import { useBank } from "@/lib/bank";
import { CodeInput, Field, FormError, Logo } from "./ui";
import { Illustration } from "./Illustration";

export function Auth() {
  const [signup, setSignup] = useState(false),
    [name, setName] = useState(""),
    [email, setEmail] = useState(""),
    [phone, setPhone] = useState(""),
    [password, setPassword] = useState(""),
    [pin, setPin] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const pending = useRef(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      if (signup) {
        if (name.trim().length < 2) throw new Error("Enter your full name.");
        if (!validPhone(phone))
          throw new Error("Enter a valid Ghana phone number.");
        if (password.length < 8)
          throw new Error("Use a password with at least eight characters.");
        if (!/^\d{4}$/.test(pin))
          throw new Error("Choose a four-digit payment PIN.");
        const response = await fetch("/api/bank/auth/signup", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            fullName: name.trim(),
            email: email.trim(),
            phone: normalizePhone(phone),
            password,
            pin,
          }),
        });
        const result = await response.json();
        if (!response.ok)
          throw new Error(
            result.error ||
              "Your account could not be created. Please try again.",
          );
        const { error } = await supabase.auth.setSession(result.session);
        if (error) throw error;
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error)
          throw new Error(
            error.code === "invalid_credentials"
              ? "The email or password is incorrect. Please try again."
              : error.message,
          );
      }
      setPassword("");
      setPin("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please try again.");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  return (
    <div className="auth-layout">
      <header className="auth-header">
        <Logo />
        <span>Made for your everyday.</span>
        <span className="demo-label">Banking demo</span>
      </header>
      <aside className="auth-story">
        <Illustration />
        <span className="eyebrow">A LITTLE MORE FREEDOM</span>
        <h1>Your money in your pocket.</h1>
        <p>A clear balance. Simple transfers. Everything together.</p>
        <div className="story-points">
          <span>
            <Check size={18} /> One account, all your devices
          </span>
          <span>
            <Check size={18} /> Your activity, always up to date
          </span>
        </div>
      </aside>
      <main className="auth-panel">
        <span className="eyebrow">WELCOME TO ZAGPAY</span>
        <h2>{signup ? "Create your account" : "Welcome back"}</h2>
        <p className="auth-description">
          {signup
            ? "Enter your details and start using the demo."
            : "Sign in to open your dashboard."}
        </p>
        <form onSubmit={submit}>
          {signup && (
            <Field
              label="Full name"
              autoComplete="name"
              minLength={2}
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          )}
          <Field
            label="Email address"
            type="email"
            autoComplete="username"
            maxLength={254}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            required
          />
          {signup && (
            <Field
              label="Phone number"
              type="tel"
              autoComplete="tel"
              placeholder="0241234567"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              required
            />
          )}
          <Field
            label="Password"
            type="password"
            autoComplete={signup ? "new-password" : "current-password"}
            minLength={signup ? 8 : undefined}
            maxLength={128}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            hint={signup ? "At least 8 characters." : undefined}
            required
          />
          {signup && (
            <CodeInput
              value={pin}
              onChange={setPin}
              label="Choose a payment PIN"
            />
          )}
          <FormError message={error} />
          <button className="primary" disabled={busy}>
            {busy
              ? signup
                ? "Creating your account…"
                : "Signing in…"
              : signup
                ? "Create account"
                : "Sign in"}
          </button>
        </form>
        <p className="auth-switch">
          {signup ? "Already have an account?" : "New to Zagpay?"}{" "}
          <button
            className="text-button"
            disabled={busy}
            onClick={() => {
              setSignup(!signup);
              setError("");
              setPassword("");
              setPin("");
            }}
          >
            {signup ? "Sign in" : "Create account"}
          </button>
        </p>
        <p className="auth-footer">
          <LockKeyhole size={14} /> Demo funds only. No real money moves.
        </p>
      </main>
    </div>
  );
}

export function CompleteAccount() {
  const bank = useBank(),
    meta = bank.session?.user.user_metadata;
  const [name, setName] = useState(String(meta?.full_name || "")),
    [phone, setPhone] = useState(String(meta?.phone || "")),
    [pin, setPin] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await bank.update("onboard", { fullName: name, phone, pin }, "POST");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="setup-layout">
      <header>
        <Logo />
        <button className="text-button" onClick={() => void bank.signOut()}>
          Sign out
        </button>
      </header>
      <main className="setup-card">
        <h1>Finish your account</h1>
        <p>Save your name, phone number and payment PIN.</p>
        <form onSubmit={submit}>
          <Field
            label="Full name"
            minLength={2}
            maxLength={80}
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
          <CodeInput
            label="Choose a payment PIN"
            value={pin}
            onChange={setPin}
          />
          <FormError message={error} />
          <button className="primary" disabled={busy}>
            {busy ? "Saving…" : "Open dashboard"}
          </button>
        </form>
      </main>
    </div>
  );
}
