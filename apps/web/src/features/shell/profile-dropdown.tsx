"use client";

import { useEffect, useRef, useState } from "react";
import { SignOutButton } from "../auth/sign-out-button";
import { useT } from "../../i18n/client";

export function ProfileDropdown({ name, phone, role, switchOrganizationHref, switchOrganizationLabel }: {
  name?: string | null;
  phone?: string | null;
  role: string;
  switchOrganizationHref?: string;
  switchOrganizationLabel?: string;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    function closeOutside(event: PointerEvent) {
      if (event.target instanceof Node && !menuRef.current?.contains(event.target)) setOpen(false);
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    }
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  return (
    <div className="profile-menu" ref={menuRef}>
      <button
        ref={triggerRef}
        className="profile-menu-trigger"
        type="button"
        aria-label={t("Profile options")}
        aria-expanded={open}
        aria-controls="profile-menu-panel"
        title={t("Profile options")}
        onClick={() => setOpen((v) => !v)}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <circle cx="12" cy="8" r="3.5" />
          <path d="M5 20c.8-3.4 3.2-5.2 7-5.2s6.2 1.8 7 5.2" />
        </svg>
      </button>
      {open && (
        <div id="profile-menu-panel" className="profile-menu-panel" role="group" aria-label={t("Profile actions")}>
          <div className="profile-menu-identity">
            {name && <span className="profile-menu-name">{name}</span>}
            <span className="profile-menu-phone">{phone ?? t("Not set")}</span>
            {role && <span className="profile-menu-role">{t(role)}</span>}
          </div>
          {switchOrganizationHref && <a href={switchOrganizationHref} onClick={() => setOpen(false)}>{t(switchOrganizationLabel ?? "Switch organization")}</a>}
          <div className="profile-menu-signout"><SignOutButton /></div>
        </div>
      )}
    </div>
  );
}
