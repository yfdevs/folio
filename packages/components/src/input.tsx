import { forwardRef, type InputHTMLAttributes } from "react";
import { inputControl } from "./styles";
import { cn } from "./utils";

export type InputProps = InputHTMLAttributes<HTMLInputElement>;
export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { className, ...props },
  ref,
) {
  return <input {...props} ref={ref} className={cn(inputControl, className)} />;
});
