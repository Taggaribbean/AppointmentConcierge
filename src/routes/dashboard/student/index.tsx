import { createFileRoute, Link } from "@tanstack/react-router";
import { Protected, useAuth } from "~/lib/auth";
import { useLang, pickField, pickImage } from "~/lib/i18n";
import { DashboardShell } from "~/components/DashboardShell";
import PwaInstallCard from "~/components/PwaInstallCard";
import { useEffect, useState } from "react";
export const Route = createFileRoute("/dashboard/student/")({ component: Page });

type Enrollment = {
  id: string;
  course_id: string;
  status: string;
  created_at: string;
  course: { title: string; subtitle: string; description: string; image_url: string; image_url_en?: string; video_url: string; title_it?: string; subtitle_it?: string; description_it?: string; title_en?: string; subtitle_en?: string; description_en?: string };
};

function Page() {
  const { user } = useAuth();
  const { t } = useLang();
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const email = user?.email || sessionStorage.getItem("elevate_enrollment_email") || "";
    if (!email) { setLoading(false); return; }
    fetch(`/api/enrollments?email=${encodeURIComponent(email)}`)
      .then(r => r.json())
      .then(d => { setEnrollments(d.enrollments || []); setLoading(false); })
      .catch(() => setLoading(false));
  }, [user]);

  return (
    <Protected>
      <DashboardShell title={t("dash.student.title")}>
        <PwaInstallCard />
        <section className="mt-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold text-slate-900">{t("dash.student.journey")}</h2>
            <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-700">{user?.email}</span>
          </div>

          {loading && (
            <div className="mt-6 flex justify-center py-12">
              <div className="h-10 w-10 animate-spin rounded-full border-4 border-amber-500 border-t-transparent" />
            </div>
          )}

          {!loading && enrollments.length > 0 && (
            <div className="mt-6 grid gap-5 lg:grid-cols-2">
              {enrollments.map((enr) => (
                <EnrolledCourse key={enr.id} enrollment={enr} />
              ))}
            </div>
          )}

          {!loading && enrollments.length === 0 && (
            <div className="mt-8 rounded-2xl border-2 border-dashed border-slate-200 p-8 text-center">
              <p className="font-bold text-slate-900">{t("dash.student.empty.title")}</p>
              <p className="mt-1 text-slate-500">{t("dash.student.empty.desc")}</p>
              <a href="/#training" className="mt-4 inline-block font-bold text-amber-600">{t("dash.student.explore")}</a>
            </div>
          )}

          {!loading && (
            <div className="mt-8 rounded-2xl border-2 border-dashed border-slate-200 p-8 text-center">
              <p className="font-bold text-slate-900">{t("dash.student.more")}</p>
              <p className="mt-1 text-slate-500">{t("dash.student.empty.desc")}</p>
              <a href="/#training" className="mt-4 inline-block font-bold text-amber-600">{t("dash.student.explore")}</a>
            </div>
          )}
        </section>
      </DashboardShell>
    </Protected>
  );
}

function EnrolledCourse({ enrollment }: { enrollment: Enrollment }) {
  const { t, lang } = useLang();
  const course = enrollment.course;
  return (
    <article className="rounded-2xl bg-slate-50 p-5">
      <div className="flex h-28 items-center justify-center rounded-xl bg-slate-900 text-4xl">
        {pickImage(lang, course.image_url, course.image_url_en) ? (
          <img src={pickImage(lang, course.image_url, course.image_url_en)} alt="" className="h-full w-full rounded-xl object-cover" onError={e => { (e.target as HTMLElement).style.display = 'none'; }} />
        ) : "🎓"}
      </div>
      <h3 className="mt-4 font-bold text-slate-900">{pickField(lang, course.title, course.title_it, course.title_en)}</h3>
      <div className="mt-3 flex items-center justify-between">
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${enrollment.status === 'active' ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-700'}`}>
          {enrollment.status === 'active' ? t("dash.student.status.active") : t("dash.student.status.pending")}
        </span>
        <span className="text-xs text-slate-500">{new Date(enrollment.created_at).toLocaleDateString()}</span>
      </div>
      <div className="mt-4">
        {enrollment.status === 'active' ? (
          <Link to="/dashboard/student/course/$enrollmentId" params={{ enrollmentId: enrollment.id }} className="inline-block rounded-xl bg-slate-900 px-4 py-2 text-sm font-bold text-white hover:bg-amber-500 hover:text-slate-900">
            {t("dash.student.access")}
          </Link>
        ) : (
          <span className="inline-block rounded-xl bg-amber-100 px-4 py-2 text-sm font-bold text-amber-700">
            {t("dash.student.pay")}
          </span>
        )}
      </div>
    </article>
  );
}
