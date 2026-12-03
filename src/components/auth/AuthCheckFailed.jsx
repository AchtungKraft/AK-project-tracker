import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Shown when the sign-in check fails for a temporary reason (network/server), so the user isn't sent back to login. */
export default function AuthCheckFailed() {
  return (
    <div className="fixed inset-0 flex items-center justify-center bg-gray-950 p-6">
      <div className="max-w-sm w-full rounded-xl border border-gray-800 bg-gray-900 p-6 text-center space-y-4">
        <h1 className="text-lg font-semibold text-white">Couldn't confirm your sign-in</h1>
        <p className="text-sm text-gray-400">
          The connection dropped while checking your account. You're still signed in. Try again.
        </p>
        <Button className="w-full gap-2 bg-red-600 hover:bg-red-700 text-white font-semibold" onClick={() => window.location.reload()}>
          <RefreshCw className="w-4 h-4" /> Try again
        </Button>
      </div>
    </div>
  );
}