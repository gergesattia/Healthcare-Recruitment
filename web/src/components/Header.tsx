"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { useI18n } from "./I18nProvider";

export function Header({ portalBadge }: { portalBadge?: string }) {
  const { isArabic, toggleLang, t } = useI18n();
  const router = useRouter();
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [dashHref, setDashHref] = useState("/profile");
  const [dashLabel, setDashLabel] = useState<{ en: string; ar: string }>({
    en: "Profile",
    ar: "ملفي",
  });

  useEffect(() => {
    let active = true;
    const load = async () => {
      const { data } = await supabase.auth.getUser();
      const user = data?.user;
      if (!active || !user) return;
      setUserEmail(user.email || null);

      const { data: rows } = await supabase
        .from("user_roles")
        .select("role:roles(name)")
        .eq("user_id", user.id);
      const roles = (rows || []).map((r: { role?: { name?: string } | { name?: string }[] | null }) =>
        Array.isArray(r.role) ? r.role[0]?.name : r.role?.name,
      );
      if (!active) return;
      if (roles.includes("admin")) {
        setDashHref("/admin");
        setDashLabel({ en: "Admin", ar: "الإدارة" });
      } else if (roles.includes("employer")) {
        setDashHref("/employer");
        setDashLabel({ en: "Dashboard", ar: "لوحة العمل" });
      }
    };
    load();
    return () => {
      active = false;
    };
  }, []);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    setUserEmail(null);
    router.push("/sign-in");
  };

  return (
    <header className="sticky top-0 z-30 border-b border-light-outline-variant bg-white/95 backdrop-blur-md shadow-sm">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 py-2.5 sm:py-3.5 flex items-center justify-between gap-2 sm:gap-4">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <Link href="/" className="flex items-center gap-2 shrink-0">
            <span className="inline-flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded bg-light-primary text-white">
              <span className="material-symbols-outlined text-[18px] sm:text-[20px]" aria-hidden="true">
                medical_services
              </span>
            </span>
            <span className="font-headline font-bold text-[15px] sm:text-[18px] text-light-on-surface whitespace-nowrap">
              {t("MedLink Egypt", "ميدلينك مصر")}
            </span>
          </Link>
          {portalBadge && (
            <span className="hidden sm:inline-flex items-center px-2.5 py-0.5 rounded-full bg-light-surface-variant text-light-primary text-[11px] font-semibold">
              {portalBadge}
            </span>
          )}
        </div>

        <nav className="hidden md:flex items-center gap-6 text-sm font-semibold">
          <Link href="/#jobs" className="text-light-primary hover:text-light-primary-container">
            {t("Browse Jobs", "تصفح الوظائف")}
          </Link>
          <Link href="/ats-review" className="text-light-on-surface-variant hover:text-light-on-surface">
            {t("ATS CV Review", "مراجعة الـ CV")}
          </Link>
        </nav>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={toggleLang}
            className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-full border border-light-outline-variant bg-light-surface-container-low text-xs font-semibold text-light-on-surface hover:bg-light-surface-variant whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              translate
            </span>
            <span>{isArabic ? "EN" : "العربية"}</span>
          </button>

          {userEmail ? (
            <>
              <Link
                href={dashHref}
                className="inline-flex items-center px-2.5 sm:px-3.5 py-1.5 rounded border border-light-outline text-xs sm:text-sm font-semibold text-light-primary hover:bg-light-surface-variant whitespace-nowrap"
              >
                {t(dashLabel.en, dashLabel.ar)}
              </Link>
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center px-2.5 sm:px-3.5 py-1.5 rounded border border-light-outline-variant text-xs sm:text-sm font-semibold text-light-on-surface hover:bg-light-surface-variant whitespace-nowrap"
              >
                {t("Sign Out", "خروج")}
              </button>
            </>
          ) : (
            <>
              <Link
                href="/sign-in"
                className="inline-flex items-center px-2.5 sm:px-3.5 py-1.5 rounded border border-light-outline text-xs sm:text-sm font-semibold text-light-primary hover:bg-light-surface-variant whitespace-nowrap"
              >
                {t("Sign In", "دخول")}
              </Link>
              <Link
                href="/sign-in?tab=register"
                className="inline-flex items-center px-2.5 sm:px-4 py-1.5 rounded bg-light-primary text-white text-xs sm:text-sm font-semibold hover:bg-light-primary-container whitespace-nowrap"
              >
                {t("Register", "حساب جديد")}
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
