"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useI18n } from "./I18nProvider";

const ITEMS = [
  { href: "/#jobs", icon: "work_outline", en: "Browse Jobs", ar: "تصفح الوظائف" },
  { href: "/profile", icon: "person", en: "My Profile & CV", ar: "ملفي والسيرة الذاتية" },
  { href: "/ats-review", icon: "document_scanner", en: "ATS CV Review", ar: "مراجعة الـ CV", badge: "1/mo" },
  { href: "/applications", icon: "assignment_turned_in", en: "My Applications", ar: "طلباتي" },
  { href: "/messages", icon: "chat_bubble_outline", en: "Messages", ar: "الرسائل" },
];

export function SeekerSidebar() {
  const pathname = usePathname();
  const { t } = useI18n();

  return (
    <aside className="lg:col-span-3 bg-white border border-light-outline-variant rounded-xl p-2 sm:p-3">
      <nav className="flex flex-wrap lg:flex-col gap-1">
        {ITEMS.map((item) => {
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-sm font-semibold transition-colors ${
                active
                  ? "bg-light-primary text-white"
                  : "text-light-on-surface-variant hover:bg-light-surface-container-low"
              }`}
            >
              <span className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  {item.icon}
                </span>
                <span>{t(item.en, item.ar)}</span>
              </span>
              {item.badge && (
                <span
                  className={`text-[11px] px-1.5 py-0.5 rounded-full ${
                    active
                      ? "bg-light-primary-container text-white"
                      : "bg-light-surface-variant text-light-primary"
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
