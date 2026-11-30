"use client";
export default function ErrorPage({
  reset,
}: {
  error: Error;
  reset: () => void;
}) {
  return (
    <main className="service-state">
      <h1>Let’s try that again.</h1>
      <p>Your account data is saved. Reload the page to continue.</p>
      <button className="primary" onClick={reset}>
        Try again
      </button>
    </main>
  );
}
