import type { ReactNode } from "react";
import { AuthGuard } from "@/features/authentication/components/auth-guard";
import { UserMenu } from "@/features/authentication/components/user-menu";

export default function PortalLayout({ children }: { children: ReactNode }) {
  return (
    <AuthGuard>
      <UserMenu />
      {children}
    </AuthGuard>
  );
}
