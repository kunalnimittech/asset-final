import { lazy, Suspense, useState } from "react";
import { createFileRoute, Link, redirect, useNavigate } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { authClient } from "../../lib/auth-client";
import { safeRedirect } from "../../lib/safe-redirect";
import { authErrorMessage, getSessionSafe, sessionQuery } from "../../queries/session";
import { AuthShell } from "../../features/auth/AuthShell";
import { SocialButtons } from "../../features/auth/SocialButtons";
import { ssoErrorMessage } from "../../features/auth/sso-errors";
import { pageHead } from "../../lib/seo";

// Development only: one-click sign-in as each test role (backend `npm run dev:seed`).
// In a production build import.meta.env.DEV is false, so this import and the
// account list are removed from the bundle entirely.
const DevLogins = import.meta.env.DEV ? lazy(() => import("../../features/auth/DevLogins")) : null;

export const Route = createFileRoute("/_site/login")({
  // A sign-in form has nothing to rank for; keep it out of results.
  head: () => pageHead({ title: "Sign in", path: "/login", index: false }),
  validateSearch: (search) => ({
    redirect: safeRedirect(search.redirect),
    // "Add another account": show the form even though someone is signed in.
    ...(search.add === "1" ? { add: "1" } : {}),
    // Set by better-auth when a Google / Microsoft / Zoho sign-in fails.
    ...(typeof search.error === "string" ? { error: search.error } : {}),
  }),
  beforeLoad: async ({ context, search }) => {
    const session = await getSessionSafe(context.queryClient);
    if (session && !search.add) throw redirect({ to: search.redirect });
  },
  component: LoginPage,
});

function LoginPage() {
  const { redirect: redirectTo, error: ssoError, add } = Route.useSearch();
  const [ssoStartError, setSsoStartError] = useState(null);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const signIn = useMutation({
    // Credentials come from the form, or from a dev quick-login button.
    mutationFn: async (creds) => {
      const { data, error } = await authClient.signIn.email(creds);
      if (error) throw new Error(authErrorMessage(error, "Sign in failed"));
      return data;
    },
    onSuccess: async () => {
      // Adding a second account to this device: load the page afresh, so none
      // of the account we were just in is left in the cache.
      if (add) {
        window.location.assign(redirectTo);
        return;
      }
      // Force a fresh read: the cached value is the "signed out" null from beforeLoad,
      // and a cached null would bounce the user straight back to /login.
      await queryClient.fetchQuery({ ...sessionQuery(), staleTime: 0 });
      navigate({ to: redirectTo, replace: true });
    },
  });

  const onSubmit = (e) => {
    e.preventDefault();
    signIn.mutate({ email, password });
  };

  return (
    <AuthShell
      title={add ? "Add another account" : "Welcome back"}
      subtitle={add ? "Sign in to the other account. The one you're already in stays signed in, and the account menu switches between them." : "Sign in to NimitTech Assets."}
      footer={
        <>
          New to NimitTech Assets?{" "}
          <Link to="/signup" search={{ redirect: redirectTo }}>
            Create an account
          </Link>
        </>
      }
    >
      <SocialButtons redirectTo={redirectTo} onError={setSsoStartError} />
      {(ssoStartError || ssoError) && (
        <p className="form-error form-error--sso" role="alert">
          {ssoStartError || ssoErrorMessage(ssoError)}
        </p>
      )}
      <div className="or" role="separator">
        <span>or sign in with email</span>
      </div>

      <form onSubmit={onSubmit} className="form">
        <label className="form-field">
          <span>Work email</span>
          <input
            type="email"
            autoComplete="email"
            placeholder="you@company.com"
            required
            autoFocus
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label className="form-field">
          <span>Password</span>
          <input
            type="password"
            autoComplete="current-password"
            placeholder="••••••••"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>

        {signIn.isError && (
          <p className="form-error" role="alert">
            {signIn.error.message}
          </p>
        )}

        <button type="submit" className="btn btn--primary btn--block" disabled={signIn.isPending}>
          {signIn.isPending ? "Signing in…" : "Sign in"}
        </button>
      </form>

      {DevLogins && (
        <Suspense fallback={null}>
          <DevLogins
            busy={signIn.isPending}
            onPick={(account) => {
              setEmail(account.email);
              setPassword(account.password);
              signIn.mutate({ email: account.email, password: account.password });
            }}
          />
        </Suspense>
      )}
    </AuthShell>
  );
}
