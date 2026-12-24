"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useI18n } from "./I18nProvider";

const ADMIN_TABS = [
  { href: "/admin", icon: "analytics", en: "Dashboard & Charts", ar: "الإحصائيات والرسومات" },
  { href: "/admin/users", icon: "manage_accounts", en: "Users & Roles", ar: "المستخدمون والصلاحيات" },
  { href: "/admin/specialties", icon: "category", en: "Specialties", ar: "التخصصات الطبية" },
  { href: "/admin/verification", icon: "verified", en: "Verification", ar: "طلبات التوثيق" },
];

export function AdminNav() {
  const pathname = usePathname();
  const { t } = useI18n();

  return (
    <nav className="flex flex-wrap gap-2 pb-2 border-b border-light-outline-variant">
      {ADMIN_TABS.map((tab) => {
        const active = pathname === tab.href;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-semibold transition-colors ${
              active
                ? "bg-light-primary text-white"
                : "bg-white border border-light-outline-variant text-light-on-surface-variant hover:bg-light-surface-container-low"
            }`}
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              {tab.icon}
            </span>
            <span>{t(tab.en, tab.ar)}</span>
          </Link>
        );
      })}
    </nav>
  );
}
