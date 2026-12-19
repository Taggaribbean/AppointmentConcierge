import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
export const Route = createFileRoute("/dashboard")({
  // Bare /dashboard redirects to the student dashboard at the ROUTER level
  // (beforeLoad), so there is no effect-timing race with the login
  // navigation. Child routes (/dashboard/student, /dashboard/referral, …)
  // render through the <Outlet/> below — this layout MUST render an Outlet
  // or its children never appear (previously a bare div here made both
  // dashboard pages render as an empty page).
  beforeLoad: ({ location }) => {
    if (location.pathname === "/dashboard") {
      throw redirect({ to: "/dashboard/student", replace: true });
    }
  },
  component: DashboardLayout,
});
function DashboardLayout() {
  return <Outlet />;
}
