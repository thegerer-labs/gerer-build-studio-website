// Stub for the app's src/components/ProviderIcons.tsx. The site names no AI
// vendor, so every provider renders the app's neutral ComputerMark (its
// default case). Same export names as the app file.
import { Monitor } from "lucide-react";
import { cn } from "@/lib/cn";

export interface IconProps {
  size?: number;
  className?: string;
}

export function ComputerMark({ size = 16, className }: IconProps) {
  return <Monitor size={size} className={cn("text-ink-secondary", className)} />;
}

export const GrokMark = ComputerMark;
export const ClaudeMark = ComputerMark;
export const CodexMark = ComputerMark;

export function ProviderMark({ size, className }: IconProps & { driverKind: string }) {
  return <ComputerMark size={size} className={className} />;
}
