import { cn } from "cn";
import type { ReactNode } from "react";

import { defaultScene } from "#/lib/raid-scene";

/**
 * A page's title over a raid's picture. The picture reaches the top of the
 * window, behind the navigation, so it's placed in the layout and not in here.
 */
export const PageHeader = ({
  children,
  scene = defaultScene,
  title,
  variant = "short",
}: {
  children?: ReactNode;
  scene?: string;
  title: ReactNode;
  variant?: "short" | "tall";
}) => (
  <>
    <div
      aria-hidden
      className={cn(
        "scene-fade absolute inset-x-0 top-0 -z-10 bg-cover bg-[85%_75%] sm:bg-[70%_75%]",
        variant === "tall" ? "h-104" : "h-60"
      )}
      style={{
        backgroundImage: `linear-gradient(to bottom, rgb(10 16 41 / 0.75), rgb(10 16 41 / 0) 7rem), url(${scene})`,
      }}
    />
    <div
      className={cn(
        "flex flex-col justify-end gap-1 pb-5 sm:pl-24",
        variant === "tall" ? "min-h-56" : "min-h-28"
      )}
    >
      <h1 className="text-3xl text-white [text-shadow:0_2px_12px_rgb(5_9_28/0.8)] sm:text-4xl">
        {title}
      </h1>
      {children}
    </div>
  </>
);
