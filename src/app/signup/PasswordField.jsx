"use client";

import { useState } from "react";
import { loginStyles } from "./loginStyles";

// Password input with a Show/Hide toggle inside the field, shared by the
// sign-in and sign-up pages.
export default function PasswordField({ value, onChange, placeholder, autoComplete }) {
  const [visible, setVisible] = useState(false);
  return (
    <label className={loginStyles.label}>
      Password
      <span className="relative block">
        <input
          type={visible ? "text" : "password"}
          placeholder={placeholder}
          autoComplete={autoComplete}
          className={`${loginStyles.input} pr-16`}
          value={value}
          onChange={onChange}
          required
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? "Hide password" : "Show password"}
          className="absolute top-1/2 right-2 -translate-y-1/2 cursor-pointer rounded border-none bg-transparent px-2 py-1 text-sm font-bold text-brand-primary hover:bg-brand-primary-light"
        >
          {visible ? "Hide" : "Show"}
        </button>
      </span>
    </label>
  );
}
