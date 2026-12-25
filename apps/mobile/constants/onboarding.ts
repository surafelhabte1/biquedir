import type { LucideIcon } from "lucide-react-native";
import {
  Banknote,
  Building2,
  CalendarClock,
  Dices,
  HandHeart,
  PiggyBank,
  Users,
  UsersRound,
} from "lucide-react-native";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

export type OnboardingChip = { label: string; Icon: LucideIcon };

export type OnboardingSlide = {
  id: string;
  title: string;
  description: string;
  Icon: LucideIcon;
  /** Floating cards around the illustration: top-left (green), bottom-right (blue). */
  chips: [OnboardingChip, OnboardingChip];
};

export const onboardingSlides: OnboardingSlide[] = [
  {
    id: "1",
    title: translateKey(
      en.onboarding.slides.organizations.title,
      "onboarding.slides.organizations.title",
    ),
    description: translateKey(
      en.onboarding.slides.organizations.description,
      "onboarding.slides.organizations.description",
    ),
    Icon: Building2,
    chips: [
      {
        label: translateKey(en.onboarding.slides.organizations.chipEdir),
        Icon: HandHeart,
      },
      {
        label: translateKey(en.onboarding.slides.organizations.chipEqub),
        Icon: PiggyBank,
      },
    ],
  },
  {
    id: "2",
    title: translateKey(
      en.onboarding.slides.edir.title,
      "onboarding.slides.edir.title",
    ),
    description: translateKey(
      en.onboarding.slides.edir.description,
      "onboarding.slides.edir.description",
    ),
    Icon: UsersRound,
    chips: [
      {
        label: translateKey(en.onboarding.slides.edir.chipMembers),
        Icon: Users,
      },
      {
        label: translateKey(en.onboarding.slides.edir.chipPaid),
        Icon: Banknote,
      },
    ],
  },
  {
    id: "3",
    title: translateKey(
      en.onboarding.slides.equb.title,
      "onboarding.slides.equb.title",
    ),
    description: translateKey(
      en.onboarding.slides.equb.description,
      "onboarding.slides.equb.description",
    ),
    Icon: PiggyBank,
    chips: [
      {
        label: translateKey(en.onboarding.slides.equb.chipRound),
        Icon: CalendarClock,
      },
      { label: translateKey(en.onboarding.slides.equb.chipDraw), Icon: Dices },
    ],
  },
];
