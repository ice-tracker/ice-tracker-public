// app/custom-signup/page.tsx
"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useSignUp } from "@clerk/nextjs";
import Link from "next/link";
import Taskbar from "@/components/taskbar/Taskbar";
import { loginStyles } from "./loginStyles";
import PasswordField from "./PasswordField";

export default function CustomSignUp() {
  const router = useRouter();
  const { isLoaded, signUp, setActive } = useSignUp();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [accessCode, setAccessCode] = useState("");
  const [error, setError] = useState("");

  const handleSignUp = async (e) => {
    e.preventDefault();

    if (!isLoaded) {
      setError("Please wait until the form is ready.");
      return;
    }

    const res = await fetch("/api/valid-access-code", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ accessCode }),
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || "Unknown error");
    }

    const org = data.org;

    try {
      // Small delay to ensure CAPTCHA is initialized
      await new Promise((res) => setTimeout(res, 100));

      await signUp.create({
        emailAddress: email,
        password,
        publicMetadata: {
          org,
        },
      });

      await signUp.prepareEmailAddressVerification({ strategy: "email_code" });

      router.push("/verify-email");
    } catch (err) {
      //console.error(err);
      setError(err.errors?.[0]?.message || "Signup failed");
    }
  };

  if (!isLoaded) return <p className="text-center p-4">Loading...</p>;

  return (
    <>
      <Taskbar />
      <div className={loginStyles.formContainer}>
        <form onSubmit={handleSignUp} className={loginStyles.wrapper}>
          <div className={loginStyles.content}>
            <h2 className={loginStyles.title}>Sign Up</h2>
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
              placeholder="Create a password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <label className={loginStyles.label}>
              Access code
              <input
                type="text"
                placeholder="Enter your access code"
                className={loginStyles.input}
                value={accessCode}
                onChange={(e) => setAccessCode(e.target.value)}
                required
              />
              <span className={loginStyles.hint}>
                Don&rsquo;t have one? Contact your local organization to join and
                get an access code.
              </span>
            </label>

            {/* CAPTCHA must be rendered visibly and early */}
            <div id="clerk-captcha"></div>

            {error && <p className={loginStyles.error}>{error}</p>}

            <button type="submit" className={loginStyles.button}>
              Activate account
            </button>
            <div className={loginStyles.linkText}>
              Already activated your account?{" "}
              <Link href="/sign-in" className="font-bold text-link underline">
                Sign in here
              </Link>
            </div>
          </div>
        </form>
      </div>
    </>
  );
}
