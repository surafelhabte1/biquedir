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
    title: "Your organizations, in one place",
    description:
      "Choose an organization and access the BIQUEDIR products available to you.",
    Icon: Building2,
  },
  {
    id: "2",
    title: "Manage EDIR memberships",
    description:
      "Keep member details, membership status, and organization records organized.",
    Icon: UsersRound,
  },
  {
    id: "3",
    title: "Coordinate EQUB activity",
    description:
      "Work with your team to manage contributions, schedules, and records.",
    Icon: WalletCards,
  },
];
