"use client";

import { useEffect, useState } from "react";
import { Header } from "@/components/Header";
import { SeekerSidebar } from "@/components/SeekerSidebar";
import { useI18n } from "@/components/I18nProvider";
import { formatDate, supabase } from "@/lib/supabase";

interface AppRow {
  id: string;
  status: string;
  applied_at: string;
  job: { title: string; organization: { name: string } | { name: string }[] | null } | null;
}

export default function ApplicationsPage() {
  const { t } = useI18n();
  const [rows, setRows] = useState<AppRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase.auth.getUser().then(async ({ data }) => {
      if (!data.user) {
        setLoading(false);
        return;
      }
      const { data: profile } = await supabase
        .from("job_seeker_profiles")
        .select("id")
        .eq("user_id", data.user.id)
        .maybeSingle();
      if (profile) {
        const { data: apps } = await supabase
          .from("applications")
          .select("id,status,applied_at,job:jobs(title,organization:organizations(name))")
          .eq("candidate_profile_id", profile.id)
          .order("applied_at", { ascending: false });
        setRows(
          ((apps || []) as unknown as AppRow[]).map((a) => ({
            ...a,
            job: Array.isArray(a.job) ? a.job[0] ?? null : a.job,
          })),
        );
      }
      setLoading(false);
    });
  }, []);

  return (
    <>
      <Header portalBadge={t("Job Seeker Portal", "بوابة الباحث عن عمل")} />
      <div className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <SeekerSidebar />
        <main className="lg:col-span-9 bg-white border border-light-outline-variant rounded-xl p-6 flex flex-col gap-4">
          <h1 className="font-headline font-bold text-2xl">{t("My Applications", "طلباتي")}</h1>
          {loading ? (
            <p className="text-sm text-light-on-surface-variant">{t("Loading…", "جاري التحميل…")}</p>
          ) : rows.length === 0 ? (
            <p className="text-sm text-light-on-surface-variant">{t("No applications submitted yet.", "لم تقدم على أي وظيفة بعد.")}</p>
          ) : (
            rows.map((a) => {
              const org = a.job?.organization;
              const orgName = Array.isArray(org) ? org[0]?.name : org?.name;
              return (
                <div key={a.id} className="border border-light-outline-variant rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold text-light-on-surface">{a.job?.title || "Job"}</p>
                    <p className="text-xs text-light-on-surface-variant">
                      {[orgName, formatDate(a.applied_at)].filter(Boolean).join(" • ")}
                    </p>
                  </div>
                  <span className="px-3 py-1 rounded-full bg-light-surface-variant text-light-primary text-xs font-semibold">
                    {a.status.replaceAll("_", " ")}
                  </span>
                </div>
              );
            })
          )}
        </main>
      </div>
    </>
  );
}
