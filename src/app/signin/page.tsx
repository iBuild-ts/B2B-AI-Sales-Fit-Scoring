"use client";

import * as React from "react";
import { signIn, useSession } from "next-auth/react";

export default function SignInPage() {
  const { status } = useSession();
  const [email, setEmail] = React.useState("");
  const [isLoading, setIsLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setIsLoading(true);
    try {
      const res = await signIn("credentials", {
        email,
        callbackUrl: "/",
        redirect: true,
      });
      if (res?.error) setError(res.error);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign-in failed");
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-zinc-50 px-6 py-12 text-zinc-900 dark:bg-black dark:text-zinc-50">
      <div className="mx-auto w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-zinc-950">
        <h1 className="text-xl font-semibold">Sign in</h1>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-300">
          {status === "authenticated"
            ? "You’re already signed in."
            : "Use dev email sign-in for MVP. Google appears automatically once OAuth env vars are set."}
        </p>

        <form onSubmit={onSubmit} className="mt-6 flex flex-col gap-3">
          <label className="text-sm font-medium">
            Email
            <input
              className="mt-1 w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-zinc-900/10 dark:border-white/10 dark:bg-black"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              type="email"
              placeholder="you@company.com"
              autoComplete="email"
            />
          </label>

          {error ? (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200">
              {error}
            </div>
          ) : null}

          <button
            className="mt-2 inline-flex h-11 items-center justify-center rounded-full bg-zinc-900 px-5 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-white dark:text-black dark:hover:bg-zinc-200"
            type="submit"
            disabled={isLoading || !email.trim()}
          >
            {isLoading ? "Signing in…" : "Sign in"}
          </button>

          <button
            className="inline-flex h-11 items-center justify-center rounded-full border border-zinc-200 bg-white px-5 text-sm font-medium text-zinc-900 transition hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-white/10 dark:bg-black dark:text-white dark:hover:bg-white/5"
            type="button"
            onClick={() => signIn("google", { callbackUrl: "/" })}
          >
            Continue with Google
          </button>

          <div className="text-xs text-zinc-500 dark:text-zinc-400">
            Note: Google sign-in requires `GOOGLE_CLIENT_ID` + `GOOGLE_CLIENT_SECRET` in your env.
          </div>
        </form>
      </div>
    </div>
  );
}
