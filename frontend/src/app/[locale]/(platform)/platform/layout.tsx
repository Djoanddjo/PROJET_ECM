import type { ReactNode } from "react";
import { PlatformGuard } from "@/features/platform";
export default function PlatformLayout({ children }: { children: ReactNode }) { return <PlatformGuard>{children}</PlatformGuard>; }
