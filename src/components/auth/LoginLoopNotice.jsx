import { LogIn } from "lucide-react";
import { Button } from "@/components/ui/button";
import { resetAndLogin } from "@/lib/loginRedirect";

/** Shown instead of redirecting again when login keeps bouncing back. */
export default function LoginLoopNotice() {
  return (
    <div className="fixed inset-0 flex items-center justify-center bg-gray-950 p-6">
      <div className="max-w-sm w-full rounded-xl border border-gray-800 bg-gray-900 p-6 text-center space-y-4">
        <h1 className="text-lg font-semibold text-white">Your sign-in needs a refresh</h1>
        <p className="text-sm text-gray-400">
          Your saved sign-in couldn't be confirmed. Sign in again to continue.
        </p>
        <Button className="w-full gap-2" onClick={resetAndLogin}>
          <LogIn className="w-4 h-4" /> Sign in again
        </Button>
      </div>
    </div>
  );
}