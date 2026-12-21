"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { useLocale, useT } from "../../i18n/client";
import { useShortHref, useWorkspaceLinks } from "./workspace-links";
import type { Translate } from "../../i18n/translate";
import { isNotificationSoundMuted, playTirumba, setNotificationSoundMuted, soundForNewNotifications, unlockNotificationSoundOnInteraction } from "./notification-sound";
import { formatEthiopian } from "../../i18n/ethiopian.ts";

type Notification = {
  notificationId: string;
  eventType: string;
  workspaceId: string | null;
  payload: Record<string, unknown>;
  createdAt: string;
  readAt: string | null;
};

const POLL_MS = 60_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The organization in view, taken from /workspace/{tenantId}/… routes. */
function tenantFromPath(pathname: string | null) {
  const id = pathname?.match(/^\/workspace\/([^/]+)/)?.[1];
  return id && UUID.test(id) ? id : null;
}

const text = (value: unknown) => typeof value === "string" ? value : "";

const PLACEHOLDER_BODY = /^There is an update about .+\. Sign in to view details\.$|^ስለ .+ አዲስ መረጃ አለ። ዝርዝሩን ለማየት ይግቡ።$/;

function money(value: unknown) {
  const amount = Number(value);
  return `ETB ${Number.isFinite(amount) ? amount.toLocaleString("en", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "0.00"}`;
}

function dateLabel(value: string, locale: string, withTime = false) {
  return formatEthiopian(value, locale === "am" ? "am" : "en", withTime ? "dateTime" : "date", value);
}

function timeAgo(value: string, locale: string) {
  const seconds = Math.round((new Date(value).getTime() - Date.now()) / 1000);
  const format = new Intl.RelativeTimeFormat(locale === "am" ? "am" : "en", { numeric: "auto" });
  const steps: [Intl.RelativeTimeFormatUnit, number][] = [["day", 86_400], ["hour", 3_600], ["minute", 60]];
  for (const [unit, size] of steps) if (Math.abs(seconds) >= size) return format.format(Math.round(seconds / size), unit);
  return format.format(0, "minute");
}

/**
 * Death notice naming both the person and their household. When the person who died is
 * the household head, it says so instead of repeating the same name.
 */
function deathText(p: Record<string, unknown>, t: Translate, kind: "tirumba" | "reported") {
  const name = text(p.affectedPersonName);
  const household = text(p.householdName);
  const date = dateLabel(text(p.dateOfDeath), t.locale);
  if (kind === "tirumba") {
    if (!household) return t("{name} passed away on {date}.", { name, date });
    return household === name
      ? t("{name}, head of the household, passed away on {date}.", { name, date })
      : t("{name} of the {household} household passed away on {date}.", { name, household, date });
  }
  if (!household) return t("{name} passed away on {date}. Review the support case.", { name, date });
  return household === name
    ? t("The household reported that {name}, head of the household, passed away on {date}. Review the support case.", { name, date })
    : t("The {household} household reported that {name} passed away on {date}. Review the support case.", { name, household, date });
}

/** Builds the notification text in the reader's language from its structured payload. */
function describe(item: Notification, t: Translate, tenantId: string) {
  const p = item.payload ?? {};
  const edir = item.workspaceId ? `edir=${encodeURIComponent(item.workspaceId)}` : "";
  const base = `/workspace/${encodeURIComponent(tenantId)}/edir`;
  const withQuery = (path: string, extra = "") => {
    const query = [edir, extra].filter(Boolean).join("&");
    return query ? `${path}?${query}` : path;
  };
  if (item.eventType === "EDIR_TIRUMBA_REPORTED") {
    return {
      tone: "red",
      title: t("Tirumba notice"),
      body: deathText(p, t, "tirumba"),
      href: withQuery(`${base}/benefits`, p.eventId ? `focusEvent=${encodeURIComponent(text(p.eventId))}` : ""),
    };
  }
  if (item.eventType === "EDIR_CONTRIBUTION_DUE_REMINDER") {
    return {
      tone: "amber",
      title: t("Contribution due today"),
      body: t("Your contribution of {amount} is due today ({date}).", { amount: money(p.amount), date: dateLabel(text(p.dueDate), t.locale) }),
      href: withQuery(`${base}/contributions`),
    };
  }
  if (item.eventType === "EDIR_MEETING_SCHEDULED") {
    const location = text(p.location);
    return {
      tone: "blue",
      title: t("Meeting scheduled"),
      body: location
        ? t("{title} · {date} · {location}", { title: text(p.title), date: dateLabel(text(p.scheduledAt), t.locale, true), location })
        : t("{title} · {date}", { title: text(p.title), date: dateLabel(text(p.scheduledAt), t.locale, true) }),
      href: withQuery(`${base}/governance`, p.meetingId ? `focusMeeting=${encodeURIComponent(text(p.meetingId))}` : ""),
    };
  }
  const register = (obligationType: unknown) => text(obligationType) === "REGULAR_CONTRIBUTION" ? "contributions" : "obligations";
  const feeName = (obligationType: unknown) => {
    const type = text(obligationType);
    return type === "REGULAR_CONTRIBUTION" ? t("contribution")
      : type === "PENALTY" ? t("penalty fee")
      : t(type.replaceAll("_", " ").toLowerCase() || "payment");
  };
  const activityName = (activityType: unknown, note: unknown) => {
    const labels: Record<string, string> = { COOKING: "Cooking", SERVING: "Serving", CLEANUP: "Cleanup", TRANSPORT: "Transportation", SETUP: "Setup" };
    const label = labels[text(activityType)];
    return label ? t(label) : text(note) || t("Other");
  };
  // EQUB pages are per cycle: /workspace/{tenant}/equb/{view}?equb={workspace}&cycle={cycle}
  const equb = (view: "savings" | "draw" | "payouts") => {
    const query = new URLSearchParams();
    if (item.workspaceId) query.set("equb", item.workspaceId);
    if (text(p.cycleId)) query.set("cycle", text(p.cycleId));
    return `/workspace/${encodeURIComponent(tenantId)}/equb/${view}${query.size ? `?${query}` : ""}`;
  };
  const equbMembers = () => {
    const query = new URLSearchParams();
    if (item.workspaceId) query.set("equb", item.workspaceId);
    if (text(p.cycleId)) query.set("cycle", text(p.cycleId));
    return `/workspace/${encodeURIComponent(tenantId)}/equb/participants${query.size ? `?${query}` : ""}`;
  };
  const supportPage = () => {
    const key = text(p.product) === "EQUB" ? "equb" : "edir";
    return `/workspace/${encodeURIComponent(tenantId)}/${key}/support-access${item.workspaceId ? `?${key}=${encodeURIComponent(item.workspaceId)}` : ""}`;
  };
  const roundList = (value: unknown) => Array.isArray(value) ? value.filter((round) => typeof round === "number" || typeof round === "string").join(", ") : "";
  switch (item.eventType) {
    case "SUPPORT_ACCESS_REQUESTED":
      return {
        tone: "amber",
        title: t("Platform support asks for access"),
        body: t("A BIQUEDIR administrator asks for {level} access for {days} days: {reason}", { level: text(p.accessLevel) === "VIEW_ONLY" ? t("view only") : t("view and edit"), days: String(p.durationDays ?? ""), reason: text(p.reason) }),
        href: supportPage(),
      };
    case "SUPPORT_ACCESS_ENDED":
      return { tone: "blue", title: t("Platform support access ended"), body: t("The BIQUEDIR administrator finished and ended their access."), href: supportPage() };
    case "EDIR_PLAN_UPDATED":
      return {
        tone: "green",
        title: p.renewed ? t("Plan renewed") : t("Plan updated"),
        body: text(p.expiresAt)
          ? t("Your EDIR plan ({plan}) is active until {date}.", { plan: text(p.planName), date: dateLabel(text(p.expiresAt), t.locale) })
          : t("Your EDIR plan is now {plan}.", { plan: text(p.planName) }),
        href: withQuery(`${base}/subscription`),
      };
    case "EDIR_SUBSCRIPTION_PLAN_REJECTED":
      return { tone: "red", title: t("Subscription plan request not approved"), body: text(p.reviewNote) ? t("Your request for {plan} was not approved: {note}", { plan: text(p.planName), note: text(p.reviewNote) }) : t("Your request for {plan} was not approved.", { plan: text(p.planName) }), href: withQuery(`${base}/subscription`) };
    case "EDIR_CAPACITY_ADDON_APPROVED":
      return { tone: "green", title: t("Capacity add-on approved"), body: t("Added {members} members and {sms} SMS to your current EDIR plan.", { members: Number(p.memberCapacityAdded ?? 0), sms: Number(p.smsCapacityAdded ?? 0) }), href: withQuery(`${base}/subscription`) };
    case "EDIR_CAPACITY_ADDON_REJECTED":
      return { tone: "red", title: t("Capacity add-on not approved"), body: text(p.reviewNote) ? t("Your capacity request was not approved: {note}", { note: text(p.reviewNote) }) : t("Your capacity request was not approved."), href: withQuery(`${base}/subscription`) };
    case "EQUB_SUBSCRIPTION_PLAN_UPDATED": {
      const query = new URLSearchParams();
      if (item.workspaceId) query.set("equb", item.workspaceId);
      if (text(p.cycleId)) query.set("cycle", text(p.cycleId));
      return { tone: "green", title: t("Subscription plan approved"), body: t("{cycle} is now on the {plan} plan.", { cycle: text(p.cycleName), plan: text(p.planName) }), href: `/workspace/${encodeURIComponent(tenantId)}/equb/subscription${query.size ? `?${query}` : ""}` };
    }
    case "EQUB_SUBSCRIPTION_PLAN_REJECTED":
      return { tone: "red", title: t("Subscription plan request not approved"), body: text(p.reviewNote) ? t("Your request for {plan} was not approved: {note}", { plan: text(p.planName), note: text(p.reviewNote) }) : t("Your request for {plan} was not approved.", { plan: text(p.planName) }), href: equb("savings").replace("/savings", "/subscription") };
    case "EQUB_CAPACITY_ADDON_APPROVED":
      return { tone: "green", title: t("Capacity add-on approved"), body: t("Added {participants} participants and {sms} SMS to this EQUB cycle.", { participants: Number(p.participantCapacityAdded ?? 0), sms: Number(p.smsCapacityAdded ?? 0) }), href: equb("savings").replace("/savings", "/subscription") };
    case "EQUB_CAPACITY_ADDON_REJECTED":
      return { tone: "red", title: t("Capacity add-on not approved"), body: text(p.reviewNote) ? t("Your capacity request was not approved: {note}", { note: text(p.reviewNote) }) : t("Your capacity request was not approved."), href: equb("savings").replace("/savings", "/subscription") };
    case "EQUB_CYCLE_REQUEST_APPROVED":
      return { tone: "green", title: t("New cycle approved"), body: t("Your request was approved. {cycle} is ready to set up.", { cycle: text(p.cycleName) }), href: equb("savings").replace("/savings", "/configuration") };
    case "EQUB_NEXT_CYCLE_MEMBER_ADDED":
      return { tone: "green", title: t("Added to next EQUB registration"), body: t("You have been added to the registration list for the next EQUB after {cycle}.", { cycle: text(p.cycleName) }), href: equbMembers() };
    case "EQUB_NEXT_CYCLE_MEMBER_REMOVED":
      return { tone: "blue", title: t("Next EQUB registration updated"), body: t("You have been removed from the registration list for the next EQUB after {cycle}.", { cycle: text(p.cycleName) }), href: equbMembers() };
    case "EQUB_CYCLE_REQUEST_REJECTED":
      return {
        tone: "red",
        title: t("New cycle not approved"),
        body: text(p.reviewNote) ? t("Your request for a new cycle was not approved: {note}", { note: text(p.reviewNote) }) : t("Your request for a new cycle was not approved."),
        href: `/workspace/${encodeURIComponent(tenantId)}/equb${item.workspaceId ? `?equb=${encodeURIComponent(item.workspaceId)}` : ""}`,
      };
    case "EQUB_SUBSCRIPTION_INSTALLMENT_APPROVED":
      return {
        tone: "green",
        title: t("Round payment approved"),
        body: t("Round {round} subscription payment for {cycle} was approved: {amount}.", {
          round: String(p.installmentNo ?? ""),
          cycle: text(p.cycleName),
          amount: money(p.amountEtb),
        }),
        href: equb("savings"),
      };
    case "EQUB_SUBSCRIPTION_INSTALLMENT_REJECTED":
      return {
        tone: "red",
        title: t("Round payment not approved"),
        body: text(p.reviewNote)
          ? t("Round {round} subscription payment for {cycle} was not approved: {note}.", {
              round: String(p.installmentNo ?? ""),
              cycle: text(p.cycleName),
              note: text(p.reviewNote),
            })
          : t("Round {round} subscription payment for {cycle} was not approved: {amount}.", {
              round: String(p.installmentNo ?? ""),
              cycle: text(p.cycleName),
              amount: money(p.amountEtb),
            }),
        href: equb("savings"),
      };
    case "EQUB_PAYMENT_REQUEST_SUBMITTED":
      return {
        tone: "blue",
        title: t("Payment to review"),
        body: roundList(p.rounds)
          ? t("{name} (position #{position}) reported {amount} for round {rounds}.", { name: text(p.memberName), position: String(p.position ?? "?"), amount: money(p.amount), rounds: roundList(p.rounds) })
          : t("{name} (position #{position}) reported a payment of {amount}.", { name: text(p.memberName), position: String(p.position ?? "?"), amount: money(p.amount) }),
        href: equb("savings"),
      };
    case "EQUB_PAYMENT_REQUEST_APPROVED":
      return { tone: "green", title: t("Payment approved"), body: t("Your EQUB payment of {amount} was approved.", { amount: money(p.amount) }), href: equb("savings") };
    case "EQUB_PAYMENT_REQUEST_REJECTED":
      return {
        tone: "red",
        title: t("Payment not approved"),
        body: text(p.reviewNote)
          ? t("Your EQUB payment of {amount} was not approved: {note}", { amount: money(p.amount), note: text(p.reviewNote) })
          : t("Your EQUB payment of {amount} was not approved.", { amount: money(p.amount) }),
        href: equb("savings"),
      };
    case "EQUB_PAYMENT_RECORDED":
      return { tone: "green", title: t("Payment recorded"), body: t("A saving payment of {amount} was recorded for your position.", { amount: money(p.amount) }), href: equb("savings") };
    case "EQUB_ROUND_OPENED":
      return {
        tone: "amber",
        title: t("Round {round} is open", { round: String(p.round ?? "") }),
        body: t("Save {amount} by {date}.", { amount: money(p.amount), date: dateLabel(text(p.dueDate), t.locale) }),
        href: equb("savings"),
      };
    case "EQUB_PENALTY_ADDED":
      return { tone: "amber", title: t("New penalty"), body: t("A penalty of {amount} was added: {reason}", { amount: money(p.amount), reason: text(p.reason) }), href: equb("savings") };
    case "EQUB_PENALTY_WAIVED":
      return { tone: "green", title: t("Penalty waived"), body: t("Your penalty of {amount} was waived: {reason}", { amount: money(p.amount), reason: text(p.reason) }), href: equb("savings") };
    case "EQUB_ROUND_MISSED":
      return {
        tone: "red",
        title: t("Round marked missed"),
        body: text(p.reason)
          ? t("Round {rounds} was marked missed for your position: {reason}", { rounds: roundList(p.rounds), reason: text(p.reason) })
          : t("Round {rounds} was marked missed for your position.", { rounds: roundList(p.rounds) }),
        href: equb("savings"),
      };
    case "EQUB_YOU_WON":
      return { tone: "green", title: t("🎉 You won round {round}", { round: String(p.round ?? "") }), body: t("Position #{position} won the pot of {amount}.", { position: String(p.position ?? "?"), amount: money(p.amount) }), href: equb("draw") };
    case "EQUB_WINNER_ANNOUNCED":
      return {
        tone: "blue",
        title: t("Round {round} winner", { round: String(p.round ?? "") }),
        body: text(p.winnerName)
          ? t("Position #{position} ({name}) won this round.", { position: String(p.position ?? "?"), name: text(p.winnerName) })
          : t("Position #{position} won this round.", { position: String(p.position ?? "?") }),
        href: equb("draw"),
      };
    case "EQUB_SIGNATURE_NEEDED":
      return { tone: "amber", title: t("Your signature is needed"), body: t("Sign to release the payout for round {round}.", { round: String(p.round ?? "") }), href: equb("payouts") };
    case "EQUB_PAYOUT_PAID":
      return {
        tone: "green",
        title: t("Payout paid"),
        body: p.finished
          ? t("{amount} was paid to you for round {round}. The payout is complete.", { amount: money(p.amount), round: String(p.round ?? "") })
          : t("{amount} was paid to you for round {round}.", { amount: money(p.amount), round: String(p.round ?? "") }),
        href: equb("payouts"),
      };
    case "EQUB_TURN_SOLD":
      return {
        tone: "blue",
        title: t("Your turn was sold"),
        body: t("Your round {round} turn was sold to position #{buyer}.", { round: String(p.round ?? ""), buyer: String(p.buyerPosition ?? "?") }),
        href: equb("draw"),
      };
    case "EQUB_TURN_BOUGHT":
      return {
        tone: "green",
        title: t("You bought a turn"),
        body: t("You now hold round {round}'s turn and its pot.", { round: String(p.round ?? "") }),
        href: equb("payouts"),
      };
    case "EDIR_PAYMENT_REQUEST_SUBMITTED":
      return {
        tone: "blue",
        title: t("Payment to review"),
        body: t("{name} (#{number}) reported a {fee} payment of {amount}.", { name: text(p.memberName), number: text(p.memberNumber), fee: feeName(p.obligationType), amount: money(p.amount) }),
        href: withQuery(`${base}/${register(p.obligationType)}`, p.requestId ? `focusPaymentRequest=${encodeURIComponent(text(p.requestId))}` : ""),
      };
    case "EDIR_PAYMENT_REQUEST_APPROVED":
      return {
        tone: "green",
        title: t("Payment approved"),
        body: p.settled
          ? t("Your {fee} payment of {amount} was approved. It is now fully paid.", { fee: feeName(p.obligationType), amount: money(p.amount) })
          : t("Your {fee} payment of {amount} was approved. {remaining} is still unpaid.", { fee: feeName(p.obligationType), amount: money(p.amount), remaining: money(p.remaining) }),
        href: withQuery(`${base}/${register(p.obligationType)}`),
      };
    case "EDIR_PAYMENT_REQUEST_REJECTED":
      return {
        tone: "red",
        title: t("Payment not approved"),
        body: text(p.reviewNote)
          ? t("Your {fee} payment of {amount} was not approved: {note}", { fee: feeName(p.obligationType), amount: money(p.amount), note: text(p.reviewNote) })
          : t("Your {fee} payment of {amount} was not approved.", { fee: feeName(p.obligationType), amount: money(p.amount) }),
        href: withQuery(`${base}/${register(p.obligationType)}`),
      };
    case "EDIR_PAYMENT_RECORDED":
      return {
        tone: "green",
        title: t("Payment recorded"),
        body: p.settled
          ? t("A {fee} payment of {amount} was recorded for you. It is now fully paid.", { fee: feeName(p.obligationType), amount: money(p.amount) })
          : t("A {fee} payment of {amount} was recorded for you. {remaining} is still unpaid.", { fee: feeName(p.obligationType), amount: money(p.amount), remaining: money(p.remaining) }),
        href: withQuery(`${base}/${register(p.obligationType)}`),
      };
    case "EDIR_PENALTY_FEE_ASSIGNED":
      return {
        tone: "amber",
        title: t("New penalty fee"),
        body: t("A {fee} of {amount} was added: {reason}. Due {date}.", { fee: feeName(p.obligationType), amount: money(p.amount), reason: text(p.reason), date: dateLabel(text(p.dueDate), t.locale) }),
        href: withQuery(`${base}/obligations`),
      };
    case "EDIR_PENALTY_FEE_REMOVED":
      return {
        tone: "green",
        title: text(p.obligationType) === "PENALTY" ? t("Penalty fee removed") : t("Fee removed"),
        body: t("{edir} removed you from the {fee} \"{reason}\" ({amount}, due {date}). You no longer need to pay it, and it no longer counts toward your balance.", {
          edir: text(p.workspaceName) || t("Your EDIR"),
          fee: text(p.obligationType) === "PENALTY" ? t("penalty fee") : t("{type} fee", { type: feeName(p.obligationType) }),
          reason: text(p.reason) || "-",
          amount: money(p.amount),
          date: dateLabel(text(p.dueDate), t.locale),
        }),
        href: withQuery(`${base}/obligations`),
      };
    case "EDIR_FAMILY_REQUEST_SUBMITTED":
      return {
        tone: "blue",
        title: t("Family request to review"),
        body: t("{name} (#{number}) asked to add {people}.", { name: text(p.memberName), number: text(p.memberNumber), people: Array.isArray(p.names) ? p.names.filter((value) => typeof value === "string").join(", ") : "" }),
        href: withQuery(`${base}/members`, p.membershipId ? `focusMembership=${encodeURIComponent(text(p.membershipId))}` : ""),
      };
    case "EDIR_FAMILY_REQUEST_APPROVED":
      return {
        tone: "green",
        title: t("Family request approved"),
        body: t("{name} was added to your family register.", { name: text(p.relatedPersonName) }),
        href: withQuery(`${base}/family`),
      };
    case "EDIR_FAMILY_REQUEST_REJECTED":
      return {
        tone: "red",
        title: t("Family request not approved"),
        body: text(p.reviewNote)
          ? t("Your request to add {name} was not approved: {note}", { name: text(p.relatedPersonName), note: text(p.reviewNote) })
          : t("Your request to add {name} was not approved.", { name: text(p.relatedPersonName) }),
        href: withQuery(`${base}/family`),
      };
    case "EDIR_PROFILE_PHOTO_REQUESTED":
      return {
        tone: "blue",
        title: t("New profile photo to approve"),
        body: t("{name} sent a new profile photo for approval.", { name: text(p.memberName) }),
        href: withQuery(`${base}/members`),
      };
    case "EDIR_PROFILE_PHOTO_APPROVED":
      return { tone: "green", title: t("Profile photo approved"), body: t("Your new profile photo is now shown."), href: withQuery(base) };
    case "EDIR_PROFILE_PHOTO_REJECTED":
      return {
        tone: "red",
        title: t("Profile photo not approved"),
        body: text(p.note) ? t("Your new profile photo was not approved: {note}", { note: text(p.note) }) : t("Your new profile photo was not approved. You can send another one from your profile menu."),
        href: withQuery(base),
      };
    case "EQUB_PROFILE_PHOTO_REQUESTED":
      return {
        tone: "blue",
        title: t("New profile photo to approve"),
        body: t("{name} sent a new profile photo for approval.", { name: text(p.memberName) }),
        href: equbMembers(),
      };
    case "EQUB_PROFILE_PHOTO_APPROVED":
      return { tone: "green", title: t("Profile photo approved"), body: t("Your new profile photo is now shown."), href: equb("savings") };
    case "EQUB_PROFILE_PHOTO_REJECTED":
      return {
        tone: "red",
        title: t("Profile photo not approved"),
        body: text(p.note) ? t("Your new profile photo was not approved: {note}", { note: text(p.note) }) : t("Your new profile photo was not approved. You can send another one from your profile menu."),
        href: equb("savings"),
      };
    case "EDIR_DEATH_REPORTED_BY_MEMBER":
      return {
        tone: "red",
        title: t("Death reported by a member"),
        body: deathText(p, t, "reported"),
        href: withQuery(`${base}/benefits`, p.eventId ? `focusEvent=${encodeURIComponent(text(p.eventId))}` : ""),
      };
    case "EDIR_DEATH_REPORT_CONFIRMED":
      return {
        tone: "green",
        title: t("Death report confirmed"),
        body: t("Your report for {name} was confirmed. The Tirumba notice has been sent.", { name: text(p.affectedPersonName) }),
        href: withQuery(`${base}/benefits`, p.eventId ? `focusEvent=${encodeURIComponent(text(p.eventId))}` : ""),
      };
    case "EDIR_DEATH_REPORT_REJECTED":
      return {
        tone: "red",
        title: t("Death report not accepted"),
        body: text(p.note)
          ? t("Your report for {name} was not accepted: {note}", { name: text(p.affectedPersonName), note: text(p.note) })
          : t("Your report for {name} was not accepted.", { name: text(p.affectedPersonName) }),
        href: withQuery(`${base}/benefits`, p.eventId ? `focusEvent=${encodeURIComponent(text(p.eventId))}` : ""),
      };
    case "EDIR_SUPPORT_APPROVED":
      return {
        tone: "green",
        title: t("Support approved"),
        body: p.amount
          ? t("Support of {amount} for {name} was approved.", { amount: money(p.amount), name: text(p.affectedPersonName) })
          : t("Support for {name} was approved.", { name: text(p.affectedPersonName) }),
        href: withQuery(`${base}/benefits`, p.eventId ? `focusEvent=${encodeURIComponent(text(p.eventId))}` : ""),
      };
    case "EDIR_SUPPORT_REJECTED":
      return {
        tone: "red",
        title: t("Support not approved"),
        body: text(p.note)
          ? t("Support for {name} was not approved: {note}", { name: text(p.affectedPersonName), note: text(p.note) })
          : t("Support for {name} was not approved.", { name: text(p.affectedPersonName) }),
        href: withQuery(`${base}/benefits`, p.eventId ? `focusEvent=${encodeURIComponent(text(p.eventId))}` : ""),
      };
    case "EDIR_SUPPORT_DELIVERED":
      return {
        tone: "green",
        title: t("Support delivered"),
        body: p.amount && Number(p.remainingAmount) > 0
          ? t("Support of {amount} for {name} was paid. Remaining: {remaining}.", { amount: money(p.amount), name: text(p.affectedPersonName), remaining: money(p.remainingAmount) })
          : p.amount
          ? t("Support of {amount} for {name} was delivered.", { amount: money(p.amount), name: text(p.affectedPersonName) })
          : t("Support for {name} was delivered.", { name: text(p.affectedPersonName) }),
        href: withQuery(`${base}/benefits`, p.eventId ? `focusEvent=${encodeURIComponent(text(p.eventId))}` : ""),
      };
    case "EDIR_ACTIVITY_ASSIGNED":
      return {
        tone: "amber",
        title: text(p.role) === "COORDINATOR" ? t("You are an activity coordinator") : t("New duty assigned"),
        body: t("{activity} for {name}'s funeral on {date}.", { activity: activityName(p.activityType, p.note), name: text(p.affectedPersonName), date: dateLabel(text(p.scheduledDate), t.locale, true) }),
        href: withQuery(`${base}/activities-assigned-to-me`),
      };
  }
  return { tone: "blue", title: t("Notification"), body: "", href: withQuery(base) };
}

/**
 * Bell with the signed-in user's notifications: organization notifications inside
 * /workspace/{tenant} pages, or platform-administrator notifications on Platform pages.
 */
type PlatformNotification = Notification & { product?: string | null; tenantId?: string | null };

/** Builds platform-administrator notification text in the selected language. */
function describePlatform(item: PlatformNotification, t: Translate) {
  const p = item.payload ?? {};
  const name = text(p.organizationName) || t("An organization");
  const productCode = item.product === "EQUB" ? "EQUB" : item.product === "EDIR" ? "EDIR" : "";
  const product = productCode ? t(productCode) : "";
  const page = productCode ? `/platform/${productCode.toLowerCase()}` : "/platform";
  const date = (value: unknown) => dateLabel(text(value), t.locale);
  switch (item.eventType) {
    case "PLATFORM_REGISTRATION_SUBMITTED":
      return { tone: "blue", title: t("New {product} registration", { product }), body: text(p.phone)
        ? t("{name} requested to join with contact number {phone}. Review and approve the request.", { name, phone: text(p.phone) })
        : t("{name} requested to join. Review and approve the request.", { name }), href: page };
    case "PLATFORM_REGISTRATION_REVIEWED": {
      const approved = p.decision === "APPROVED";
      return { tone: approved ? "green" : "red", title: t(approved ? "Registration approved" : "Registration rejected"), body: t(approved
        ? "{name}'s registration was approved by another administrator."
        : "{name}'s registration was rejected by another administrator.", { name }), href: page };
    }
    case "PLATFORM_REGISTRATION_DELETED":
      return { tone: "red", title: t("Registration deleted"), body: t("{name}'s pending registration was deleted by another administrator.", { name }), href: page };
    case "PLATFORM_CYCLE_REQUESTED":
      return { tone: "blue", title: t("New EQUB cycle requested"), body: t("{name} requested a new cycle. Approve the request and choose a plan.", { name }), href: "/platform/equb" };
    case "PLATFORM_CYCLE_REQUEST_REVIEWED": {
      const approved = p.decision === "APPROVED";
      return { tone: approved ? "green" : "red", title: t(approved ? "Cycle request approved" : "Cycle request rejected"), body: t(approved
        ? "{name}'s new cycle request was approved by another administrator."
        : "{name}'s new cycle request was rejected by another administrator.", { name }), href: "/platform/equb" };
    }
    case "PLATFORM_SUBSCRIPTION_EXPIRING":
      return { tone: "amber", title: t("EDIR plan ending soon"), body: text(p.organizationCode) || text(item.tenantId)
        ? t("{name} · ref …{code}: plan ends in {days} days ({date}).", { name, code: text(p.organizationCode) || text(item.tenantId).slice(-8), days: Number(p.daysRemaining ?? 0), date: date(p.expiresAt) })
        : t("{name}'s plan ends in {days} days ({date}).", { name, days: Number(p.daysRemaining ?? 0), date: date(p.expiresAt) }), href: page };
    case "PLATFORM_SUBSCRIPTION_EXPIRED":
      return { tone: "red", title: t("EDIR plan expired"), body: t("{name}'s plan expired on {date}. It is read-only and will be suspended on {graceDate} unless renewed.", { name, date: date(p.expiresAt), graceDate: date(p.graceEndsAt) }), href: page };
    case "PLATFORM_WORKSPACE_SUSPENDED":
      return { tone: "red", title: t("EDIR suspended"), body: t("{name} was suspended because its plan was not renewed.", { name }), href: page };
    case "PLATFORM_SMS_ALLOWANCE_USED_UP":
      return { tone: "amber", title: t("SMS allowance used up"), body: p.period === "subscription year"
        ? t("{name} used {allowance} SMS this subscription year. {skipped} messages were not sent.", { name, allowance: Number(p.allowance ?? 0), skipped: Number(p.skipped ?? 0) })
        : t("{name} used {allowance} SMS this month. {skipped} messages were not sent.", { name, allowance: Number(p.allowance ?? 0), skipped: Number(p.skipped ?? 0) }), href: page };
    case "PLATFORM_MEMBER_LIMIT_NEAR":
      return { tone: "amber", title: t("Close to member limit"), body: t("{name} has {active} of {maximum} members allowed by its plan.", { name, active: Number(p.activeMembers ?? 0), maximum: Number(p.maximum ?? 0) }), href: page };
    case "PLATFORM_PLAN_ASSIGNED": {
      const renewed = Boolean(p.renewed);
      return { tone: "green", title: t(renewed ? "Plan renewed" : "Plan assigned"), body: text(p.expiresAt)
        ? t("{name}: {plan}, until {date} (by another administrator).", { name, plan: text(p.planName), date: date(p.expiresAt) })
        : t("{name}: {plan} (by another administrator).", { name, plan: text(p.planName) }), href: page };
    }
    case "PLATFORM_SUBSCRIPTION_PLAN_REQUESTED": {
      const isCapacity = p.requestType === "CAPACITY_ADDON";
      const isRenewal = p.requestType === "RENEWAL";
      return {
        tone: "amber",
        title: t(isCapacity ? "Capacity add-on request" : isRenewal ? "Plan renewal request" : "Subscription plan request"),
        body: isRenewal
          ? t("{name} asked to renew {plan} and submitted a payment of {amount} for review.", { name: text(p.workspaceName), plan: text(p.planName), amount: `ETB ${text(p.amountEtb)}` })
          : isCapacity
          ? t("{name} requested additional capacity and submitted {amount} for review.", { name: text(p.workspaceName), amount: `ETB ${text(p.amountEtb)}` })
          : t("{name} requested {plan} and submitted a payment of {amount} for review.", { name: text(p.workspaceName), plan: text(p.planName), amount: `ETB ${text(p.amountEtb)}` }),
        href: productCode && text(p.requestId) ? `${page}?focusRequestId=${encodeURIComponent(text(p.requestId))}` : "/platform/overview",
      };
    }
    case "PLATFORM_CAPACITY_ADDON_REQUESTED":
      return { tone: "amber", title: t("Capacity add-on request"), body: t("{name} requested additional capacity and submitted {amount} for review.", { name: text(p.workspaceName), amount: `ETB ${text(p.amountEtb)}` }), href: productCode && text(p.requestId) ? `${page}?focusRequestId=${encodeURIComponent(text(p.requestId))}` : "/platform/overview" };
    case "PLATFORM_SUBSCRIPTION_RENEWED":
      return { tone: "green", title: t("EDIR subscription renewed"), body: t("{name}'s {plan} plan was renewed through {date} by another administrator.", { name, plan: text(p.planName), date: date(p.expiresAt) }), href: page };
    case "PLATFORM_EQUB_INSTALLMENT_SUBMITTED": {
      const custom = p._templateText && typeof p._templateText === "object" ? p._templateText as Record<string, unknown> : {};
      const amount = `ETB ${text(p.amount)}`;
      // Open the exact payment when the notification carries it; older ones open the EQUB page.
      const query = text(p.installmentId) ? new URLSearchParams({
        focusTenantId: text(item.tenantId),
        focusWorkspaceId: text(item.workspaceId),
        focusCycleId: text(p.cycleId),
        focusInstallmentId: text(p.installmentId),
      }).toString() : "";
      return {
        tone: "amber",
        title: text(custom.title) || t("EQUB round payment awaiting approval"),
        body: text(custom.body) || t("{name} submitted {amount} for Round {round} of {cycle}. Review the payment in Platform EQUB.", {
          name, amount, round: Number(p.installmentNo ?? 0), cycle: text(p.cycleName),
        }),
        href: query ? `/platform/equb?${query}` : "/platform/equb",
      };
    }
    case "PLATFORM_WORKSPACE_STATUS_CHANGED": {
      const active = p.status === "ACTIVE";
      return { tone: active ? "green" : "red", title: t(active ? "Organization reactivated" : "Organization suspended"), body: t(active
        ? "{name} was reactivated by another administrator."
        : "{name} was suspended by another administrator.", { name }), href: page };
    }
    case "PLATFORM_WORKSPACE_DELETED":
      return { tone: "red", title: t("Organization deleted"), body: t("{name} was deleted by another administrator.", { name }), href: page };
    case "PLATFORM_SUPPORT_ACCESS_APPROVED":
      return { tone: "green", title: t("Support access approved"), body: t("{name} approved support access until {date}.", { name, date: dateLabel(text(p.expiresAt), t.locale, true) }), href: "/platform/support-access" };
    case "PLATFORM_SUPPORT_ACCESS_REJECTED":
      return { tone: "red", title: t("Support access rejected"), body: text(p.note) ? t("{name} rejected the support request: {note}", { name, note: text(p.note) }) : t("{name} rejected the support request.", { name }), href: "/platform/support-access" };
    case "PLATFORM_SUPPORT_ACCESS_ENDED":
      return { tone: "blue", title: t("Support access ended"), body: t("{name} ended your support access.", { name }), href: "/platform/support-access" };
  }
  return { tone: "blue", title: t("Notification"), body: "", href: page };
}

export function NotificationBell({ scope = "tenant" }: { scope?: "tenant" | "platform" }) {
  const t = useT();
  const locale = useLocale();
  const pathname = usePathname();
  // Short URLs (/edir/ED_0037/...) carry no organization ID, so the page frame provides it.
  const workspaceLinks = useWorkspaceLinks();
  const shortHref = useShortHref();
  const tenantId = workspaceLinks.current?.tenantId ?? tenantFromPath(pathname);
  const showSoundToggle = scope === "tenant" && (workspaceLinks.current ? workspaceLinks.current.product === "EDIR" : /^\/workspace\/[^/]+\/edir(?:\/|$)/.test(pathname ?? ""));
  const endpoint = scope === "platform" ? "/api/platform/notifications" : tenantId ? `/api/notifications/${encodeURIComponent(tenantId)}` : null;
  const [items, setItems] = useState<Notification[]>([]);
  const [unread, setUnread] = useState(0);
  const [hasOlder, setHasOlder] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const initialized = useRef(false);
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const [muted, setMuted] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // Sound for important EDIR alerts: unlock audio on the first interaction, read the saved preference.
  useEffect(() => { setMuted(isNotificationSoundMuted()); return unlockNotificationSoundOnInteraction(); }, []);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const load = useCallback(async (replace = false) => {
    if (!endpoint) return;
    try {
      const response = await fetch(endpoint!, { credentials: "same-origin", cache: "no-store" });
      if (!response.ok) throw new Error(String(response.status));
      const data = await response.json() as { unreadCount: number; hasMore: boolean; notifications: Notification[] };
      setItems((current) => {
        if (replace || !initialized.current) return data.notifications;
        const latestIds = new Set(data.notifications.map((item) => item.notificationId));
        const merged = [...data.notifications, ...current.filter((item) => !latestIds.has(item.notificationId))];
        return merged.sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.notificationId.localeCompare(a.notificationId));
      });
      setUnread(data.unreadCount);
      if (replace || !initialized.current) setHasOlder(data.hasMore);
      initialized.current = true;
      if (scope === "tenant") void soundForNewNotifications(data.notifications);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [endpoint, scope]);

  // Refresh on load, every minute, and when the tab regains focus.
  useEffect(() => {
    if (!endpoint) return;
    initialized.current = false;
    setItems([]);
    setUnread(0);
    setHasOlder(false);
    void load(true);
    const timer = window.setInterval(() => { if (document.visibilityState === "visible") void load(); }, POLL_MS);
    const onFocus = () => void load();
    window.addEventListener("focus", onFocus);
    return () => { window.clearInterval(timer); window.removeEventListener("focus", onFocus); };
  }, [endpoint, load]);

  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent) => { if (event.target instanceof Node && !menuRef.current?.contains(event.target)) setOpen(false); };
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === "Escape") { setOpen(false); triggerRef.current?.focus(); } };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => { document.removeEventListener("pointerdown", closeOutside); document.removeEventListener("keydown", closeOnEscape); };
  }, [open]);

  if (!endpoint) return null;

  async function markRead(item: Notification) {
    if (item.readAt) return;
    setItems((current) => current.map((row) => row.notificationId === item.notificationId ? { ...row, readAt: new Date().toISOString() } : row));
    setUnread((count) => Math.max(0, count - 1));
    await fetch(`${endpoint}/${encodeURIComponent(item.notificationId)}/read`, { method: "POST", credentials: "same-origin" }).catch(() => undefined);
  }

  async function markAllRead() {
    setItems((current) => current.map((row) => row.readAt ? row : { ...row, readAt: new Date().toISOString() }));
    setUnread(0);
    await fetch(`${endpoint}/read-all`, { method: "POST", credentials: "same-origin" }).catch(() => undefined);
  }

  async function loadOlder() {
    if (!endpoint || loadingOlder || !hasOlder || !items.length) return;
    const oldest = items.at(-1)!;
    const url = new URL(endpoint, window.location.origin);
    url.searchParams.set("beforeCreatedAt", oldest.createdAt);
    url.searchParams.set("beforeNotificationId", oldest.notificationId);
    setLoadingOlder(true);
    try {
      const response = await fetch(url, { credentials: "same-origin", cache: "no-store" });
      if (!response.ok) throw new Error(String(response.status));
      const data = await response.json() as { hasMore: boolean; notifications: Notification[] };
      setItems((current) => {
        const loadedIds = new Set(current.map((item) => item.notificationId));
        return [...current, ...data.notifications.filter((item) => !loadedIds.has(item.notificationId))];
      });
      setHasOlder(data.hasMore);
    } catch {
      setFailed(true);
    } finally {
      setLoadingOlder(false);
    }
  }

  const badge = unread > 99 ? "99+" : String(unread);
  return (
    <div className="notification-menu" ref={menuRef}>
      <button
        ref={triggerRef}
        type="button"
        className="notification-trigger"
        aria-label={unread ? t("Notifications ({count} unread)", { count: unread }) : t("Notifications")}
        title={t("Notifications")}
        aria-expanded={open}
        aria-controls="notification-panel"
        onClick={() => { setOpen((value) => !value); if (!open) void load(); }}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" /></svg>
        {unread > 0 && <span className="notification-count" aria-hidden="true">{badge}</span>}
      </button>
      {open && (
        <div id="notification-panel" className="notification-panel" role="dialog" aria-label={t("Notifications")}>
          <div className="notification-panel-header">
            <strong>{t("Notifications")}</strong>
            <span className="notification-panel-actions">
              {showSoundToggle && <button type="button" className="notification-sound-toggle" aria-pressed={!muted} title={muted ? t("Turn alert sound on") : t("Turn alert sound off")} onClick={() => { const next = !muted; setMuted(next); setNotificationSoundMuted(next); if (!next) void playTirumba(); }}>{muted ? t("Sound off") : t("Sound on")}</button>}
              {unread > 0 && <button type="button" className="notification-mark-all" onClick={() => void markAllRead()}>{t("Mark all as read")}</button>}
            </span>
          </div>
          {failed && !items.length ? <p className="notification-empty">{t("Notifications couldn't be loaded. Try again shortly.")}</p>
            : !items.length ? <p className="notification-empty">{t("You have no notifications yet.")}</p>
            : <ul className="notification-list">
              {items.map((item) => {
                const described = scope === "platform" ? describePlatform(item, t) : describe(item, t, tenantId!);
                const translatedPayload = item.payload?._templateText;
                const templateText = translatedPayload && typeof translatedPayload === "object"
                  ? translatedPayload as Record<string, unknown>
                  : null;
                const customText = templateText && typeof templateText.title === "string" && typeof templateText.body === "string"
                  ? templateText
                  : templateText?.[locale];
                const custom = customText && typeof customText === "object" ? customText as Record<string, unknown> : null;
                // Placeholder template copy saved on older notifications is ignored: the specific message is shown.
                const view = custom && typeof custom.title === "string" && typeof custom.body === "string" && !PLACEHOLDER_BODY.test(custom.body)
                  ? { ...described, title: custom.title, body: custom.body }
                  : described;
                return <li key={item.notificationId} className={item.readAt ? "is-read" : "is-unread"}>
                  <a href={shortHref(view.href)} onClick={() => { void markRead(item); setOpen(false); }}>
                    <span className={`notification-dot notification-dot--${view.tone}`} aria-hidden="true" />
                    <span className="notification-copy">
                      <strong>{view.title}</strong>
                      {view.body && <span>{view.body}</span>}
                      <time dateTime={item.createdAt}>{timeAgo(item.createdAt, locale)}</time>
                    </span>
                    {!item.readAt && <span className="visually-hidden">{t("Unread")}</span>}
                  </a>
                </li>;
              })}
            </ul>}
          {items.length > 0 && hasOlder && <button type="button" className="notification-load-older" onClick={() => void loadOlder()} disabled={loadingOlder}>{loadingOlder ? t("Loading…") : t("Show older notifications")}</button>}
        </div>
      )}
    </div>
  );
}
