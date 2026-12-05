import type { LucideIcon } from "lucide-react-native";
import { Building2, UsersRound, WalletCards } from "lucide-react-native";

export type OnboardingSlide = {
  id: string;
  title: string;
  description: string;
  Icon: LucideIcon;
};

export const onboardingSlides: OnboardingSlide[] = [
  {
    id: "1",
    title: "onboarding.slides.organizations.title",
    description: "onboarding.slides.organizations.description",
    Icon: Building2,
  },
  {
    id: "2",
    title: "onboarding.slides.edir.title",
    description: "onboarding.slides.edir.description",
    Icon: UsersRound,
  },
  {
    id: "3",
    title: "onboarding.slides.equb.title",
    description: "onboarding.slides.equb.description",
    Icon: WalletCards,
  },
];
