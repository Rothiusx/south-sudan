import { cn } from "cn";
import type { ComponentProps } from "react";

/** The browser's own dropdown, which works well on phones. */
export const NativeSelect = ({
  className,
  ...props
}: ComponentProps<"select">) => (
  <select
    className={cn(
      "border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 h-9 min-w-0 rounded-md border px-2 text-sm outline-none focus-visible:ring-[3px] disabled:opacity-50",
      className
    )}
    {...props}
  />
);
