"use client";

import { useEffect, useState } from "react";
import { Header } from "@/components/Header";
import { useI18n } from "@/components/I18nProvider";
import { supabase } from "@/lib/supabase";

export default function EmployerPage() {
  const { t } = useI18n();
  const [jobs, setJobs] = useState<{ id: string; title: string; status: string }[]>([]);

  useEffect(() => {
    supabase.from("jobs").select("id,title,status").order("created_at", { ascending: false }).limit(20).then(({ data }) => {
      setJobs(data || []);
    });
  }, []);

  return (
    <>
      <Header portalBadge={t("Employer Portal", "بوابة أصحاب العمل")} />
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 flex flex-col gap-5">
        <h1 className="font-headline font-bold text-2xl">{t("Employer Dashboard", "لوحة صاحب العمل")}</h1>
        <div className="bg-white border border-light-outline-variant rounded-xl p-6 flex flex-col gap-3">
          {jobs.length === 0 ? (
            <p className="text-sm text-light-on-surface-variant">{t("No vacancies published yet.", "لا توجد وظائف منشورة بعد.")}</p>
          ) : (
            jobs.map((j) => (
              <div key={j.id} className="border border-light-outline-variant rounded-lg p-3 flex items-center justify-between">
                <span className="font-semibold text-sm">{j.title}</span>
                <span className="text-xs px-2.5 py-1 rounded-full bg-light-surface-variant text-light-primary">{j.status}</span>
              </div>
            ))
          )}
        </div>
      </main>
    </>
  );
}
