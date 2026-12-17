"use client";

import { useEffect, useRef, useState } from "react";
import { SignOutButton } from "../auth/sign-out-button";
import { useT } from "../../i18n/client";
import { Avatar } from "../../components/ui/profile-photo";
import { loadMyPhoto, ProfilePhotoDialog, type MyPhoto } from "./profile-photo-dialog";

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
  const [photo, setPhoto] = useState<MyPhoto | null>(null);
  const [photoOpen, setPhotoOpen] = useState(false);
  useEffect(() => {
    let live = true;
    void loadMyPhoto().then((value) => { if (live) setPhoto(value); });
    return () => { live = false; };
  }, []);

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
        {photo?.photoUpdatedAt
          ? <Avatar userId={photo.userId} updatedAt={photo.photoUpdatedAt} name={name} size={40} className="profile-menu-avatar" />
          : <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <circle cx="12" cy="8" r="3.5" />
            <path d="M5 20c.8-3.4 3.2-5.2 7-5.2s6.2 1.8 7 5.2" />
          </svg>}
        {photo?.request?.status === "PENDING" && <span className="profile-menu-pending" title={t("Photo waiting for approval")} />}
      </button>
      {open && (
        <div id="profile-menu-panel" className="profile-menu-panel" role="group" aria-label={t("Profile actions")}>
          <div className="profile-menu-identity">
            {name && <span className="profile-menu-name">{name}</span>}
            <span className="profile-menu-phone">{phone ?? t("Not set")}</span>
            {role && <span className="profile-menu-role">{t(role)}</span>}
          </div>
          {photo && <button type="button" className="profile-menu-item" onClick={() => { setOpen(false); setPhotoOpen(true); }}>
            {t("Profile photo")}{photo.request?.status === "PENDING" && <small>{t("Waiting for approval")}</small>}
          </button>}
          {switchOrganizationHref && <a href={switchOrganizationHref} onClick={() => setOpen(false)}>{t(switchOrganizationLabel ?? "Switch organization")}</a>}
          <div className="profile-menu-signout"><SignOutButton /></div>
        </div>
      )}
      {photoOpen && photo && <ProfilePhotoDialog name={name} photo={photo} onClose={() => setPhotoOpen(false)} onChanged={(next) => { if (next) setPhoto(next); }} />}
    </div>
  );
}
