// Stub for the app's AppsScreen.tsx: AppIcon only (AppsScreen.tsx:17), same markup.
import { Sparkles } from "lucide-react";
import type { AppInfo } from "@/state/apps";

export function AppIcon({ app, size = 42 }: { app: Pick<AppInfo, "category" | "icon">; size?: number }) {
  if (app.icon) {
    return <img src={app.icon} alt="" aria-hidden width={size} height={size} className="shrink-0 rounded-[22%] object-contain" />;
  }
  return (
    <div style={{ width: size, height: size }} className="flex shrink-0 items-center justify-center rounded-xl border border-accent/25 bg-accent/12 text-accent" aria-hidden>
      <Sparkles size={Math.round(size * 0.5)} />
    </div>
  );
}
