import { createFileRoute, Outlet } from "@tanstack/react-router";
import { Protected } from "~/lib/auth";

export const Route = createFileRoute("/dashboard/student")({ component: StudentLayout });

// Layout route for /dashboard/student. Children (/dashboard/student and
// /dashboard/student/course/$enrollmentId) each render their own
// <DashboardShell>, so this layout must NOT add another shell — it only
// guards auth and renders the child through <Outlet/>. Without the Outlet
// the course child never mounts (same class of bug as the /dashboard
// white-page fix, one level deeper: "Accedi al corso" appeared to do
// nothing because the target rendered the same page as the dashboard).
function StudentLayout() {
  return (
    <Protected>
      <Outlet />
    </Protected>
  );
}
