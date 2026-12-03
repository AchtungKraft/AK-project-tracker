import { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { Loader2 } from "lucide-react";
import { safeRedirectToLogin, clearLoginRedirects } from "@/lib/loginRedirect";
import LoginLoopNotice from "@/components/auth/LoginLoopNotice";

/** Storage Mobile requires login. Logged-out visitors go to login and come back to this exact page. */
export default function StorageGate({ children }) {
  const [ok, setOk] = useState(false);
  const [looped, setLooped] = useState(false);
  useEffect(() => {
    let alive = true;
    base44.auth.isAuthenticated().then((authed) => {
      if (!alive) return;
      if (authed) { clearLoginRedirects(); setOk(true); }
      else if (!safeRedirectToLogin()) setLooped(true);
    });
    return () => { alive = false; };
  }, []);
  if (looped) return <LoginLoopNotice />;
  if (!ok) {
    return (
      <div className="flex items-center justify-center py-20 text-gray-400 gap-2">
        <Loader2 className="w-5 h-5 animate-spin" /> Opening Storage…
      </div>
    );
  }
  return children;
}