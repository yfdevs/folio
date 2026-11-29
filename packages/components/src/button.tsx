import { forwardRef, type ButtonHTMLAttributes } from "react";
import { cn } from "./utils";
import { formButton, primaryButton, secondaryButton, subtleButton } from "./styles";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "ghost" | "danger";
}
const variants = {
  primary: primaryButton,
  secondary: secondaryButton,
  ghost: subtleButton,
  danger: "border border-ui-danger bg-ui-danger text-white enabled:hover:brightness-95",
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "secondary", type = "button", className, ...props },
  ref,
) {
  return (
    <button
      {...props}
      ref={ref}
      type={type}
      className={cn(formButton, variants[variant], className)}
    />
  );
});
