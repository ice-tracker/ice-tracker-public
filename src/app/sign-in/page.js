"use client";

import { useState } from "react";
import Taskbar from "@/components/taskbar/Taskbar";
import { useRouter } from "next/navigation";
import { useSignIn } from "@clerk/nextjs";
import Link from "next/link";
import { loginStyles } from "../signup/loginStyles";
import PasswordField from "../signup/PasswordField";

export default function SignIn() {
  const router = useRouter();
  const { isLoaded, signIn, setActive } = useSignIn();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  const handleSignIn = async (e) => {
    e.preventDefault();

    if (!isLoaded) return;

    try {
      const result = await signIn.create({
        identifier: email,
        password,
      });

      if (result.status === "complete") {
        await setActive({ session: result.createdSessionId });
        router.push("/"); // redirect to homepage or dashboard
      } else {
        console.log("Unexpected sign-in state:", result);
      }
    } catch (err) {
      //console.error("Sign-in error:", err);
      setError(err.errors?.[0]?.message || "Sign-in failed");
    }
  };

  return (
    <>
      <Taskbar />
      <div className={loginStyles.formContainer}>
        <form onSubmit={handleSignIn} className={loginStyles.wrapper}>
          <div className={loginStyles.content}>
            <h2 className={loginStyles.title}>Sign In</h2>
            <p className={loginStyles.subtitle}>
              For LUCE verifiers and partner organizations
            </p>
            <label className={loginStyles.label}>
              Email
              <input
                type="email"
                placeholder="you@example.org"
                autoComplete="email"
                className={loginStyles.input}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </label>
            <PasswordField
              placeholder="Enter your password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />

            {/* CAPTCHA must be rendered early and visibly */}
            <div id="clerk-captcha" />

            {error && <p className={loginStyles.error}>{error}</p>}

            <button type="submit" className={loginStyles.button}>
              Sign In
            </button>

            <div className={loginStyles.linkText}>
              Still need to activate your account?{" "}
              <Link href="/signup" className="font-bold text-link underline">
                Sign up here
              </Link>
            </div>
          </div>
        </form>
      </div>
    </>
  );
}
