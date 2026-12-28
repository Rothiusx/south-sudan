import type { ReactNode } from "react";

import { GuildTabard } from "#/components/guild-tabard";
import { defaultScene } from "#/lib/raid-scene";

/** The full-screen page for people who aren't in yet, like a login screen. */
export const Gate = ({
  children,
  title,
}: {
  children: ReactNode;
  title: string;
}) => (
  <main className="relative isolate flex min-h-svh flex-col items-center justify-between gap-8 px-4 pb-[12svh]">
    <div
      aria-hidden
      className="absolute inset-0 -z-10 bg-cover bg-[68%_100%]"
      style={{
        backgroundImage: `linear-gradient(to top, rgb(10 16 41 / 0.95), rgb(10 16 41 / 0) 55%), url(${defaultScene})`,
      }}
    />
    <GuildTabard className="w-32 drop-shadow-[0_12px_24px_rgb(0_0_0/0.6)] sm:w-40" />
    <div className="flex w-full max-w-sm flex-col items-center gap-4 text-center">
      <h1 className="text-5xl text-white [text-shadow:0_2px_16px_rgb(5_9_28/0.8)]">
        {title}
      </h1>
      {children}
    </div>
  </main>
);
