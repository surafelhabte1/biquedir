import type { LucideIcon } from "lucide-react-native";
import { Building2, UsersRound, WalletCards } from "lucide-react-native";
import { translateKey } from "@/i18n/translationUtil";
import en from "@/i18n/locales/en.json";

export type OnboardingSlide = {
  id: string;
  title: string;
  description: string;
  Icon: LucideIcon;
};

export const onboardingSlides: OnboardingSlide[] = [
  {
    id: "1",
    title: translateKey(en.onboarding.slides.organizations.title, "onboarding.slides.organizations.title"),
    description: translateKey(en.onboarding.slides.organizations.description, "onboarding.slides.organizations.description"),
    Icon: Building2,
  },
  {
    id: "2",
    title: translateKey(en.onboarding.slides.edir.title, "onboarding.slides.edir.title"),
    description: translateKey(en.onboarding.slides.edir.description, "onboarding.slides.edir.description"),
    Icon: UsersRound,
  },
  {
    id: "3",
    title: translateKey(en.onboarding.slides.equb.title, "onboarding.slides.equb.title"),
    description: translateKey(en.onboarding.slides.equb.description, "onboarding.slides.equb.description"),
    Icon: WalletCards,
  },
];
