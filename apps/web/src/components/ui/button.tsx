import { forwardRef, type ButtonHTMLAttributes } from "react";
import { cn } from "./utils";
import { T } from "../../i18n/t";

export type ButtonVariant = "default" | "destructive" | "outline" | "secondary" | "ghost" | "link" | "primary" | "danger";

const variantClass: Record<ButtonVariant, string> = {
  default: "primary",
  primary: "primary",
  destructive: "danger",
  danger: "danger",
  outline: "secondary",
  secondary: "secondary",
  ghost: "ghost",
  link: "ghost",
};

export const Button = forwardRef<
  HTMLButtonElement,
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant }
>(function Button({ variant = "default", className, children, ...props }, ref) {
  return <button ref={ref} data-slot="button" className={cn("ui-button", `ui-button--${variantClass[variant]}`, className)} {...props}>{typeof children === "string" ? <T text={children} /> : children}</button>;
});
