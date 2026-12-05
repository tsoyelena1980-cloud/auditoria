import { AdminNav } from "@/components/admin/AdminNav";
import { LogoutButton } from "@/components/admin/LogoutButton";
import { requireUser } from "@/lib/guard";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  return (
    <div className="admin admin-shell">
      <div>
        <AdminNav role={user.role} />
        <LogoutButton />
      </div>
      <div className="admin-main">{children}</div>
    </div>
  );
}
