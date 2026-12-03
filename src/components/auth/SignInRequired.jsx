import { useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { returnedFromLogin, markLoginStarted } from "@/lib/authAttempt";
import SignInFailed from "./SignInFailed";

const goToLogin = () => {
  markLoginStarted();
  base44.auth.redirectToLogin(window.location.href);
};

/** Signed-out visitor on an internal page: native Base44 login, or an explanation if login just failed. */
export default function SignInRequired() {
  useEffect(() => {
    if (!returnedFromLogin) goToLogin();
  }, []);
  return returnedFromLogin ? <SignInFailed onSignIn={goToLogin} /> : null;
}