import { logout } from "@/app/actions/auth";
import { AppShell } from "@/components/app-shell";

export default function PrivateLayout({ children }: LayoutProps<"/">) {
  return <AppShell logoutAction={logout}>{children}</AppShell>;
}
