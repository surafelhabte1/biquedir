"use client";
// Instant spinner while we work out which workspace to open after sign-in.
import { SpinnerBlock } from "../../components/ui/spinner";

export default function WelcomeLoading() {
  return <SpinnerBlock fill size={56} />;
}
