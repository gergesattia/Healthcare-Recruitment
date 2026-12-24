"use client";

import { useEffect, useRef, useState } from "react";
import { Header } from "@/components/Header";
import { AdminNav } from "@/components/AdminNav";
import { useI18n } from "@/components/I18nProvider";
import { supabase } from "@/lib/supabase";

export default function AdminDashboardPage() {
  const { t, isArabic } = useI18n();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [stats, setStats] = useState({ users: 0, seekers: 0, employers: 0, jobs: 0, apps: 0, orgs: 0 });
  const [specRows, setSpecRows] = useState<{ label: string; jobs: number; seekers: number }[]>([]);

  useEffect(() => {
    Promise.all([
      supabase.from("users").select("id,status"),
      supabase.from("user_roles").select("user_id,role:roles(name)"),
      supabase.from("jobs").select("id,specialty_id,status"),
      supabase.from("applications").select("id,job_id"),
      supabase.from("organizations").select("id"),
      supabase.from("specialties").select("id,name_en,name_ar"),
      supabase.from("professional_specialties").select("specialty_id"),
    ]).then(([usersRes, rolesRes, jobsRes, appsRes, orgsRes, specsRes, psRes]) => {
      const users = usersRes.data || [];
      const roleMap = new Map<string, string[]>();
      for (const r of (rolesRes.data || []) as { user_id: string; role: { name?: string } | { name?: string }[] | null }[]) {
        const name = Array.isArray(r.role) ? r.role[0]?.name : r.role?.name;
        if (!roleMap.has(r.user_id)) roleMap.set(r.user_id, []);
        if (name) roleMap.get(r.user_id)!.push(name);
      }
      let seekers = 0;
      let employers = 0;
      for (const u of users) {
        const rl = roleMap.get(u.id) || [];
        if (rl.includes("employer")) employers += 1;
        else if (!rl.includes("admin")) seekers += 1;
      }
      const pubJobs = (jobsRes.data || []).filter((j) => j.status === "published");
      setStats({
        users: users.length,
        seekers,
        employers,
        jobs: pubJobs.length,
        apps: (appsRes.data || []).length,
        orgs: (orgsRes.data || []).length,
      });

      const jobsBySpec = new Map<number, number>();
      pubJobs.forEach((j) => {
        if (j.specialty_id != null) jobsBySpec.set(j.specialty_id, (jobsBySpec.get(j.specialty_id) || 0) + 1);
      });
      const seekersBySpec = new Map<number, number>();
      (psRes.data || []).forEach((ps) => {
        if (ps.specialty_id != null) seekersBySpec.set(ps.specialty_id, (seekersBySpec.get(ps.specialty_id) || 0) + 1);
      });
      const rows = (specsRes.data || [])
        .map((s) => ({
          label: isArabic ? s.name_ar : s.name_en,
          jobs: jobsBySpec.get(s.id) || 0,
          seekers: seekersBySpec.get(s.id) || 0,
        }))
        .filter((r) => r.jobs > 0 || r.seekers > 0)
        .slice(0, 10);
      setSpecRows(rows);
    });
  }, [isArabic]);

  useEffect(() => {
    if (!canvasRef.current || !specRows.length) return;
    let instance: { destroy: () => void } | null = null;
    import("chart.js/auto").then(({ default: Chart }) => {
      if (!canvasRef.current) return;
      instance = new Chart(canvasRef.current, {
        type: "bar",
        data: {
          labels: specRows.map((r) => r.label),
          datasets: [
            { label: t("Available Jobs", "الوظائف المتاحة"), data: specRows.map((r) => r.jobs), backgroundColor: "#005454", borderRadius: 6 },
            { label: t("Job Seekers", "الباحثون عن عمل"), data: specRows.map((r) => r.seekers), backgroundColor: "#D97706", borderRadius: 6 },
          ],
        },
        options: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true } } },
      });
    });
    return () => instance?.destroy();
  }, [specRows, t]);

  const cards = [
    { en: "Total Users", ar: "إجمالي المستخدمين", val: stats.users },
    { en: "Job Seekers", ar: "باحثون عن عمل", val: stats.seekers },
    { en: "Employers", ar: "أصحاب عمل", val: stats.employers },
    { en: "Published Jobs", ar: "وظائف منشورة", val: stats.jobs },
    { en: "Applications", ar: "طلبات التوظيف", val: stats.apps },
    { en: "Organizations", ar: "المؤسسات", val: stats.orgs },
  ];

  return (
    <>
      <Header portalBadge={t("Admin Console", "لوحة الإدارة")} />
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 flex flex-col gap-6">
        <AdminNav />
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {cards.map((c) => (
            <div key={c.en} className="bg-white border border-light-outline-variant rounded-xl p-4 flex flex-col gap-1">
              <span className="font-headline font-bold text-2xl tabular-nums">{c.val}</span>
              <span className="text-xs text-light-on-surface-variant">{t(c.en, c.ar)}</span>
            </div>
          ))}
        </div>
        <div className="bg-white border border-light-outline-variant rounded-xl p-5 flex flex-col gap-3">
          <h2 className="font-semibold text-lg">{t("Available Jobs vs Job Seekers by Specialty", "الوظائف المتاحة مقابل الباحثين عن عمل")}</h2>
          <div className="h-72 relative">
            <canvas ref={canvasRef} />
          </div>
        </div>
      </main>
    </>
  );
}
