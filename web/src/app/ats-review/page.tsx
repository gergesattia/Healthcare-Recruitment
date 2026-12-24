"use client";

import { useEffect, useState } from "react";
import { Header } from "@/components/Header";
import { SeekerSidebar } from "@/components/SeekerSidebar";
import { useI18n } from "@/components/I18nProvider";
import { supabase } from "@/lib/supabase";

interface AtsResult {
  is_cv: boolean;
  total_score: number;
  scores: Record<string, number>;
  summary: string;
  strengths: string[];
  top_3_actions: string[];
  missing_keywords: string[];
  problems: { severity: string; section: string; quote: string; problem: string; fix: string; example: string }[];
}

export default function AtsReviewPage() {
  const { t } = useI18n();
  const [token, setToken] = useState<string | null>(null);
  const [canReview, setCanReview] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [fileName, setFileName] = useState("");
  const [cvText, setCvText] = useState("");
  const [jdText, setJdText] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<AtsResult | null>(null);

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      const accessToken = data.session?.access_token;
      if (!accessToken) {
        setStatusMsg(t("Please sign in first to use ATS CV Review.", "سجّل دخولك أولاً لاستخدام مراجعة الـ CV."));
        return;
      }
      setToken(accessToken);
      const res = await fetch("/api/ats-review", { headers: { Authorization: `Bearer ${accessToken}` } });
      const info = await res.json();
      if (res.ok) {
        setCanReview(Boolean(info.can_review));
        if (info.current_review?.result) setResult(info.current_review.result);
      } else {
        setStatusMsg(info.message || "Unavailable");
      }
    });
  }, [t]);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    if (file.name.toLowerCase().endsWith(".txt")) {
      setCvText(await file.text());
    } else if (file.name.toLowerCase().endsWith(".docx")) {
      const mammoth = await import("mammoth");
      const raw = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
      setCvText(raw.value || "");
    } else {
      setCvText(await file.text());
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || cvText.trim().length < 30) return;
    setBusy(true);
    setStatusMsg(t("Analyzing CV in background…", "جاري تحليل السيرة الذاتية في الخلفية…"));
    try {
      const res = await fetch("/api/ats-review", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ cvText, jobDescription: jdText, filename: fileName || "cv.txt", sourceType: fileName ? "file" : "text" }),
      });
      const data = await res.json();
      if (!res.ok) setStatusMsg(data.message || "Error");
      else {
        setResult(data.evaluation);
        setCanReview(false);
        setStatusMsg(t("Evaluation complete!", "تم التحليل بنجاح!"));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Header portalBadge="ATS CV Review" />
      <div className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <SeekerSidebar />
        <main className="lg:col-span-9 flex flex-col gap-5">
          <section className="bg-white border border-light-outline-variant rounded-xl p-6 flex flex-col gap-3">
            <h1 className="font-headline font-bold text-2xl">{t("ATS Resume & CV Review", "مراجعة السيرة الذاتية بنظام ATS")}</h1>
            <p className="text-sm text-light-on-surface-variant">{t("Free once per month per account.", "متاح مجانًا مرة واحدة شهريًا لكل حساب.")}</p>
            {statusMsg && <p className="text-sm font-semibold text-light-primary">{statusMsg}</p>}
          </section>

          {canReview && (
            <form onSubmit={handleSubmit} className="bg-white border border-light-outline-variant rounded-xl p-6 flex flex-col gap-4">
              <input type="file" accept=".pdf,.docx,.txt" onChange={handleFile} className="text-sm" />
              {fileName && (
                <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant px-4 py-2 text-sm font-semibold text-success">
                  {fileName} — {t("Analyzed in background ✓", "تم فحصه في الخلفية ✓")}
                </div>
              )}
              <textarea value={jdText} onChange={(e) => setJdText(e.target.value)} rows={3} placeholder={t("Optional job description…", "الوصف الوظيفي (اختياري)…")} className="rounded-lg border border-light-outline-variant p-3 text-sm" />
              <button type="submit" disabled={busy} className="self-start px-6 py-2.5 rounded-lg bg-light-primary text-white text-sm font-semibold disabled:opacity-60">
                {busy ? t("Analyzing…", "جاري التحليل…") : t("Analyze CV", "تحليل السيرة الذاتية")}
              </button>
            </form>
          )}

          {result && (
            <section className="bg-white border border-light-outline-variant rounded-xl p-6 flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <h2 className="font-headline font-bold text-xl">{t("ATS Evaluation Score", "نتيجة التقييم")}</h2>
                <span className="font-mono text-2xl font-bold text-light-primary">{result.total_score}/100</span>
              </div>
              <p className="text-sm text-light-on-surface-variant">{result.summary}</p>
              {result.top_3_actions?.length > 0 && (
                <ol className="list-decimal list-inside text-sm flex flex-col gap-1">
                  {result.top_3_actions.map((a, i) => <li key={i}>{a}</li>)}
                </ol>
              )}
            </section>
          )}
        </main>
      </div>
    </>
  );
}
