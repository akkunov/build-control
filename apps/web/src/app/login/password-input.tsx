"use client";

import { Input, type InputProps } from "@build-control/ui";
import { useState } from "react";
import styles from "./login.module.css";

export function PasswordInput({
  showLabel,
  hideLabel,
  ...props
}: Omit<InputProps, "type"> & { showLabel: string; hideLabel: string }) {
  const [visible, setVisible] = useState(false);
  const revealed = visible && !props.disabled;
  return (
    <div className={styles.password}>
      <Input {...props} type={revealed ? "text" : "password"} />
      <button
        type="button"
        className={styles.visibility}
        aria-label={revealed ? hideLabel : showLabel}
        aria-pressed={revealed}
        disabled={props.disabled}
        onClick={() => setVisible(!visible)}
      >
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
          <circle cx="12" cy="12" r="3" />
          {!revealed && <path d="m3 3 18 18" />}
        </svg>
      </button>
    </div>
  );
}
