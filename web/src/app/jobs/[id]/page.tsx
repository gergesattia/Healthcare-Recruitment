"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { Header } from "@/components/Header";
import { useI18n } from "@/components/I18nProvider";
import { formatDate, formatMoney, supabase } from "@/lib/supabase";

interface JobDetail {
  id: string;
  title: string;
  description: string | null;
  requirements: string | null;
  benefits: string | null;
  employment_type: string;
  salary_min: number | null;
  salary_max: number | null;
  salary_negotiable: boolean;
  salary_currency: string;
  vacancies: number;
  application_deadline: string | null;
  organization: { name: string; description?: string | null } | null;
  city: { name_en: string } | null;
}

export default function JobDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const { t } = useI18n();
  const [job, setJob] = useState<JobDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    supabase
      .from("jobs")
      .select(
        "id,title,description,requirements,benefits,employment_type,salary_min,salary_max,salary_negotiable,salary_currency,vacancies,application_deadline,organization:organizations(name,description),city:cities(name_en)",
      )
      .eq("id", id)
      .maybeSingle()
      .then(({ data }) => {
        if (data) {
          setJob({
            ...(data as unknown as JobDetail),
            organization: Array.isArray(data.organization) ? data.organization[0] ?? null : data.organization,
            city: Array.isArray(data.city) ? data.city[0] ?? null : data.city,
          });
        }
        setLoading(false);
      });
  }, [id]);

  const handleQuickApply = async () => {
    const { data: userRes } = await supabase.auth.getUser();
    if (!userRes.user) {
      setMsg(t("Please sign in first to apply.", "يرجى تسجيل الدخول أولاً للتقديم."));
      return;
    }
    const { data: profile } = await supabase
      .from("job_seeker_profiles")
      .select("id")
      .eq("user_id", userRes.user.id)
      .maybeSingle();
    if (!profile) {
      setMsg(t("Complete your profile first before applying.", "يرجى إكمال ملفك الشخصي أولاً."));
      return;
    }
    const { error } = await supabase.from("applications").insert({
      job_id: id,
      candidate_profile_id: profile.id,
      status: "applied",
    });
    if (error) setMsg(error.code === "23505" ? t("You already applied for this job.", "لقد تقدمت لهذه الوظيفة بالفعل.") : error.message);
    else setMsg(t("Application submitted successfully!", "تم إرسال طلبك بنجاح!"));
  };

  return (
    <>
      <Header />
      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-8 flex flex-col gap-6">
        <Link href="/#jobs" className="text-sm font-semibold text-light-primary hover:underline">
          ← {t("Back to Browse Jobs", "العودة للوظائف")}
        </Link>
        {loading ? (
          <p className="text-sm text-light-on-surface-variant">{t("Loading job details…", "جاري تحميل تفاصيل الوظيفة…")}</p>
        ) : !job ? (
          <p className="text-sm text-light-error">{t("Job not found.", "الوظيفة غير موجودة.")}</p>
        ) : (
          <div className="bg-white border border-light-outline-variant rounded-xl p-6 flex flex-col gap-5">
            <div className="flex flex-col gap-1">
              <h1 className="font-headline font-bold text-2xl sm:text-3xl text-light-on-surface">{job.title}</h1>
              <p className="text-light-on-surface-variant">
                {[job.organization?.name, job.city?.name_en].filter(Boolean).join(" • ")}
              </p>
            </div>
            <div className="flex flex-wrap gap-3 text-sm">
              <span className="px-3 py-1 rounded bg-light-surface-container-low font-mono text-light-primary">
                {job.salary_negotiable ? t("Negotiable", "قابل للتفاوض") : formatMoney(job.salary_min, job.salary_max, job.salary_currency)}
              </span>
              <span className="px-3 py-1 rounded bg-light-surface-container-low">{job.vacancies} {t("openings", "وظائف")}</span>
              {job.application_deadline && (
                <span className="px-3 py-1 rounded bg-light-surface-container-low">{formatDate(job.application_deadline)}</span>
              )}
            </div>
            {job.description && (
              <div>
                <h2 className="font-semibold text-lg mb-1">{t("Overview", "الوصف الوظيفي")}</h2>
                <p className="text-sm text-light-on-surface-variant whitespace-pre-line">{job.description}</p>
              </div>
            )}
            {job.requirements && (
              <div>
                <h2 className="font-semibold text-lg mb-1">{t("Requirements", "المتطلبات")}</h2>
                <p className="text-sm text-light-on-surface-variant whitespace-pre-line">{job.requirements}</p>
              </div>
            )}
            {msg && <p className="text-sm font-semibold text-light-primary">{msg}</p>}
            <button
              type="button"
              onClick={handleQuickApply}
              className="self-start px-6 py-2.5 rounded-lg bg-light-primary text-white text-sm font-semibold hover:bg-light-primary-container"
            >
              {t("Apply Now", "تقديم الآن")}
            </button>
          </div>
        )}
      </main>
    </>
  );
}
