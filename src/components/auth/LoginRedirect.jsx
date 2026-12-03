import { useEffect, useState } from "react";
import { safeRedirectToLogin } from "@/lib/loginRedirect";
import LoginLoopNotice from "./LoginLoopNotice";

/** Sends the visitor to login once; if that keeps bouncing back, shows a reset screen instead. */
export default function LoginRedirect() {
  const [looped, setLooped] = useState(false);
  useEffect(() => {
    if (!safeRedirectToLogin()) setLooped(true);
  }, []);
  return looped ? <LoginLoopNotice /> : null;
}