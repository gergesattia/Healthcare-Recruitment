"use client";

import React, { createContext, useContext, useEffect, useState } from "react";

export type Lang = "en" | "ar";

interface I18nContextValue {
  lang: Lang;
  isArabic: boolean;
  toggleLang: () => void;
  t: (en: string, ar: string) => string;
}

const I18nContext = createContext<I18nContextValue>({
  lang: "en",
  isArabic: false,
  toggleLang: () => {},
  t: (en) => en,
});

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLang] = useState<Lang>("en");

  useEffect(() => {
    try {
      const saved = localStorage.getItem("medlink_lang");
      if (saved === "ar" || saved === "en") setLang(saved);
    } catch {}
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
  }, [lang]);

  const toggleLang = () => {
    const next: Lang = lang === "en" ? "ar" : "en";
    setLang(next);
    try {
      localStorage.setItem("medlink_lang", next);
    } catch {}
  };

  const t = (en: string, ar: string) => (lang === "ar" ? ar : en);

  return (
    <I18nContext.Provider value={{ lang, isArabic: lang === "ar", toggleLang, t }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  return useContext(I18nContext);
}
