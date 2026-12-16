"use client";

import type { Ref } from "react";
import { Button, IconButton } from "../controls/button";
import type { Density } from "../controls/field";
import { icon_loader_circle } from "../control-icons.generated";
import { icon_x } from "../icons.generated";
import styles from "./overlay-chrome.module.css";

type CloseAction = {
  label: string;
  onClose: () => void;
  disabled?: boolean;
};

export type OverlayHeaderProps = {
  title: string;
  titleId?: string;
  description?: string;
  descriptionId?: string;
  density?: Density;
  close?: CloseAction;
};

export function OverlayHeader({
  title,
  titleId,
  description,
  descriptionId,
  density = "desktop",
  close,
}: OverlayHeaderProps) {
  return (
    <header className={styles.header} data-density={density}>
      <div className={styles.heading}>
        <h2 id={titleId} className="bc-type-auth-heading-section">
          {title}
        </h2>
        {description && (
          <p id={descriptionId} className="bc-type-auth-caption">
            {description}
          </p>
        )}
      </div>
      {close && (
        <IconButton
          label={close.label}
          icon={icon_x}
          size={density === "mobile" ? "l" : "m"}
          disabled={close.disabled}
          onClick={close.onClose}
        />
      )}
    </header>
  );
}

export type OverlayAction = {
  label: string;
  buttonRef?: Ref<HTMLButtonElement>;
  onClick?: () => void;
  disabled?: boolean;
  type?: "button" | "submit";
  form?: string;
};

export type OverlayFooterProps = {
  density?: Density;
  primary: OverlayAction;
  secondary?: OverlayAction;
  loading?: boolean;
  destructive?: boolean;
};

export function OverlayFooter({
  density = "desktop",
  primary,
  secondary,
  loading = false,
  destructive = false,
}: OverlayFooterProps) {
  const size = density === "mobile" ? "l" : "m";
  return (
    <footer className={styles.footer} data-density={density}>
      {secondary && (
        <Button
          size={size}
          variant="secondary"
          ref={secondary.buttonRef}
          disabled={secondary.disabled}
          type={secondary.type ?? "button"}
          form={secondary.form}
          onClick={secondary.onClick}
        >
          {secondary.label}
        </Button>
      )}
      <Button
        size={size}
        variant={destructive ? "destructive" : "primary"}
        ref={primary.buttonRef}
        loading={loading}
        disabled={primary.disabled}
        type={primary.type ?? "button"}
        form={primary.form}
        onClick={primary.onClick}
        {...(loading ? { icon: icon_loader_circle } : {})}
      >
        {primary.label}
      </Button>
    </footer>
  );
}
