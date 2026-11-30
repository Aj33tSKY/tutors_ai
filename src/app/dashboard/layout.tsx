import { redirect } from "next/navigation";
import { getCurrentProfile } from "@/lib/supabase/profile";
import { DashboardSidebar } from "@/components/dashboard/sidebar";
import { signOutAction } from "@/app/(auth)/actions";
import { DashboardTopbar } from "@/components/dashboard/topbar";
import "@/components/marketing/paper-dashboard.css";
import { DashboardPaperFlag } from "@/components/dashboard/dashboard-paper-flag";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { profile, email } = await getCurrentProfile();

  if (!profile) redirect("/sign-in");

  return (
    <div className="dashboard-paper flex min-h-screen">
      <DashboardPaperFlag />
      <DashboardSidebar role={profile.role} fullName={profile.full_name} email={email} signOut={signOutAction} />
      <div className="flex min-w-0 flex-1 flex-col">
        <DashboardTopbar role={profile.role} />
        <main className="flex-1 bg-background p-5 md:p-8">{children}</main>
      </div>
    </div>
  );
}
