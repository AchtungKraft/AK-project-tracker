import { LogIn } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";

const explain = (d) => {
  if (!d) return "The sign-in check did not complete.";
  if (!d.tokenPresent) return "Login finished, but no sign-in came back to this site.";
  if (d.status === 401 || d.status === 403) return `Login finished, but the server rejected the new sign-in (code ${d.status}).`;
  return `The sign-in check failed (${d.status || "no response"}).`;
};

/** Shown when the user came back from login still signed out. One click retries the native login. */
export default function SignInFailed({ onSignIn }) {
  const { authDiagnostic: d } = useAuth();
  return (
    <div className="fixed inset-0 flex items-center justify-center bg-gray-950 p-6">
      <div className="max-w-md w-full rounded-xl border border-red-900/40 bg-gray-900 p-6 space-y-4">
        <h1 className="text-lg font-semibold text-white">Sign-in didn't complete</h1>
        <p className="text-sm text-gray-300">{explain(d)}</p>
        <div className="rounded-md bg-black/50 border border-gray-800 p-3 text-xs font-mono text-gray-400 space-y-0.5">
          <div>site: {window.location.host}</div>
          <div>sign-in returned by login: {d?.callbackToken ? "yes" : "no"}</div>
          <div>saved sign-in present: {d?.tokenPresent ? "yes" : "no"}</div>
          <div>account check: {d?.status ?? "not run"}{d?.message ? ` (${d.message})` : ""}</div>
        </div>
        <button
          type="button"
          onClick={onSignIn}
          className="w-full flex items-center justify-center gap-2 rounded-md bg-red-600 hover:bg-red-700 px-4 py-2.5 text-sm font-semibold text-white"
        >
          <LogIn className="w-4 h-4" /> Sign in
        </button>
      </div>
    </div>
  );
}