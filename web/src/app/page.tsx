"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Header } from "@/components/Header";
import { useI18n } from "@/components/I18nProvider";
import { formatMoney, supabase } from "@/lib/supabase";

interface JobRow {
  id: string;
  title: string;
  employment_type: string;
  salary_min: number | null;
  salary_max: number | null;
  salary_negotiable: boolean;
  salary_currency: string;
  vacancies: number;
  organization: { name: string } | { name: string }[] | null;
  specialty: { name_en: string; name_ar?: string } | { name_en: string; name_ar?: string }[] | null;
  city: { name_en: string } | { name_en: string }[] | null;
}

const SECTORS = [
  { key: "Medicine", icon: "stethoscope", en: "Medicine & Doctors", ar: "الطب والأطباء" },
  { key: "Pharmacy", icon: "medication", en: "Pharmacy", ar: "الصيدلة" },
  { key: "Nursing", icon: "vaccines", en: "Nursing", ar: "التمريض" },
  { key: "Labs", icon: "biotech", en: "Medical Laboratories", ar: "معامل التحاليل الطبية" },
];

function unwrap<T>(val: T | T[] | null | undefined): T | null {
  if (!val) return null;
  return Array.isArray(val) ? val[0] ?? null : val;
}

export default function HomePage() {
  const { t, isArabic } = useI18n();
  const [jobs, setJobs] = useState<JobRow[]>([]);
  const [cities, setCities] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [city, setCity] = useState("all");
  const [sector, setSector] = useState("all");
  const [empType, setEmpType] = useState("all");

  useEffect(() => {
    Promise.all([
      supabase
        .from("jobs")
        .select(
          "id,title,employment_type,salary_min,salary_max,salary_negotiable,salary_currency,vacancies,organization:organizations!inner(name),specialty:specialties(name_en,name_ar),city:cities(name_en)",
        )
        .eq("status", "published")
        .order("published_at", { ascending: false })
        .limit(40),
      supabase.from("cities").select("name_en").order("name_en"),
    ]).then(([jobsRes, citiesRes]) => {
      setJobs((jobsRes.data as JobRow[]) || []);
      setCities((citiesRes.data || []).map((c: { name_en: string }) => c.name_en));
      setLoading(false);
    });
  }, []);

  const getSector = (job: JobRow) => {
    const sp = unwrap(job.specialty)?.name_en || "";
    return /lab/i.test(sp) ? "Labs" : sp.split(" ")[0] || "";
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return jobs.filter((job) => {
      const c = unwrap(job.city)?.name_en || "";
      const org = unwrap(job.organization)?.name || "";
      const sp = unwrap(job.specialty)?.name_en || "";
      if (sector !== "all" && getSector(job) !== sector) return false;
      if (city !== "all" && c !== city) return false;
      if (empType === "Full-time" && job.employment_type !== "full_time") return false;
      if (empType === "Shift-based" && job.employment_type === "full_time") return false;
      if (q && !`${job.title} ${org} ${sp} ${c}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [jobs, query, city, sector, empType]);

  return (
    <>
      <Header />
      <main className="flex-1">
        <section className="max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-16 flex flex-col gap-6">
          <span className="inline-flex self-start items-center gap-1.5 px-3 py-1 rounded-full bg-success-container text-on-success-container text-xs font-semibold">
            <span className="material-symbols-outlined text-[16px]">verified</span>
            {t("100% Free • Verified Healthcare Network", "مجاني بالكامل • شبكة طبية موثقة")}
          </span>
          <h1 className="font-headline font-bold text-3xl sm:text-5xl text-light-on-surface max-w-3xl">
            {t("Verified medical careers across Egypt", "فرص عمل طبية موثقة في جميع أنحاء مصر")}
          </h1>
          <div className="bg-white border border-light-outline-variant rounded-xl p-4 sm:p-5 grid grid-cols-1 md:grid-cols-12 gap-3 shadow-sm">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("Role, hospital, or specialty...", "المسمى الوظيفي أو المستشفى أو التخصص...")}
              className="md:col-span-6 rounded-lg border border-light-outline-variant px-4 py-2.5 text-sm"
            />
            <select
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="md:col-span-4 rounded-lg border border-light-outline-variant px-4 py-2.5 text-sm"
            >
              <option value="all">{t("All Governorates", "كل المحافظات")}</option>
              {cities.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <a
              href="#jobs"
              className="md:col-span-2 inline-flex items-center justify-center rounded-lg bg-light-primary text-white text-sm font-semibold py-2.5 hover:bg-light-primary-container"
            >
              {t("Search Jobs", "بحث")}
            </a>
          </div>
        </section>

        <section id="sectors" className="bg-light-surface-container-low border-y border-light-outline-variant py-10">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col gap-6">
            <div className="flex items-end justify-between gap-4">
              <div>
                <h2 className="font-headline font-bold text-2xl text-light-on-surface">
                  {t("Browse by healthcare sector", "تصفح حسب القطاع الصحي")}
                </h2>
                <p className="text-sm text-light-on-surface-variant">
                  {t("Select a clinical specialty to filter open vacancies.", "اختر تخصصًا طبيًا لتصفية الوظائف المتاحة.")}
                </p>
              </div>
              <button type="button" onClick={() => setSector("all")} className="text-sm font-semibold text-light-primary hover:underline">
                {t("View all sectors", "عرض الكل")}
              </button>
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              {SECTORS.map((s) => {
                const count = jobs.filter((j) => getSector(j) === s.key).length;
                const active = sector === s.key;
                return (
                  <button
                    key={s.key}
                    type="button"
                    onClick={() => setSector(active ? "all" : s.key)}
                    className={`text-start rounded-xl border p-4 sm:p-5 flex flex-col gap-2 transition-colors ${
                      active
                        ? "border-light-primary bg-light-surface-container-low"
                        : "border-light-outline-variant bg-white hover:border-light-primary"
                    }`}
                  >
                    <span className="material-symbols-outlined text-2xl text-light-primary">{s.icon}</span>
                    <span className="font-semibold text-light-on-surface">{t(s.en, s.ar)}</span>
                    <span className="text-xs text-light-on-surface-variant tabular-nums">
                      {isArabic ? `${count} وظيفة متاحة` : `${count} open role${count === 1 ? "" : "s"}`}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        <section id="jobs" className="max-w-7xl mx-auto px-4 sm:px-6 py-12 flex flex-col gap-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-headline font-bold text-2xl text-light-on-surface">
                {t("Latest verified vacancies", "أحدث الوظائف الموثقة")}
              </h2>
              <p className="text-sm text-light-on-surface-variant tabular-nums">
                {loading
                  ? t("Loading vacancies…", "جاري التحميل…")
                  : isArabic
                    ? `عرض ${filtered.length} وظيفة متاحة`
                    : `Showing ${filtered.length} open position${filtered.length === 1 ? "" : "s"}`}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {(["all", "Full-time", "Shift-based"] as const).map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setEmpType(type)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold ${
                    empType === type
                      ? "bg-light-primary text-white"
                      : "bg-white border border-light-outline-variant text-light-on-surface-variant"
                  }`}
                >
                  {type === "all" ? t("All Types", "كل الأنواع") : type === "Full-time" ? t("Full-time", "دوام كامل") : t("Shift-based", "شيفتات")}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {!loading && filtered.length === 0 && (
              <p className="text-sm text-light-on-surface-variant">
                {t("No matching open vacancies found.", "لا توجد وظائف مطابقة حاليًا.")}
              </p>
            )}
            {filtered.map((job) => (
              <article key={job.id} className="bg-white border border-light-outline-variant rounded-xl p-5 flex flex-col justify-between gap-4">
                <div className="flex flex-col gap-1">
                  <h3 className="font-headline font-semibold text-lg text-light-on-surface">{job.title}</h3>
                  <p className="text-sm text-light-on-surface-variant">
                    {[unwrap(job.organization)?.name, unwrap(job.city)?.name_en].filter(Boolean).join(" • ")}
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-light-outline-variant">
                  <span className="font-mono text-xs text-light-primary bg-light-surface-container-low px-2.5 py-1 rounded">
                    {job.salary_negotiable ? t("Salary negotiable", "الراتب قابل للتفاوض") : formatMoney(job.salary_min, job.salary_max, job.salary_currency)}
                  </span>
                  <Link
                    href={`/jobs/${job.id}`}
                    className="inline-flex items-center px-4 py-1.5 rounded-lg bg-light-primary text-white text-sm font-semibold hover:bg-light-primary-container"
                  >
                    {t("View & Apply", "التفاصيل والتقديم")}
                  </Link>
                </div>
              </article>
            ))}
          </div>
        </section>
      </main>
    </>
  );
}
