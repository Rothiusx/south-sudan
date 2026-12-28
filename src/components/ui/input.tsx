import { cn } from "cn";
import type { ComponentProps } from "react";

export const Input = ({ className, ...props }: ComponentProps<"input">) => (
  <input
    className={cn(
      "border-input focus-visible:border-ring focus-visible:ring-ring/50 placeholder:text-muted-foreground h-9 min-w-0 rounded-md border bg-[#070c22]/80 px-3 text-sm outline-none focus-visible:ring-[3px] disabled:opacity-50",
      className
    )}
    {...props}
  />
);
