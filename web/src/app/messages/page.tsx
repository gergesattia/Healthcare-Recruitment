"use client";

import { Header } from "@/components/Header";
import { SeekerSidebar } from "@/components/SeekerSidebar";
import { useI18n } from "@/components/I18nProvider";

export default function MessagesPage() {
  const { t } = useI18n();
  return (
    <>
      <Header portalBadge={t("Messages", "الرسائل")} />
      <div className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <SeekerSidebar />
        <main className="lg:col-span-9 bg-white border border-light-outline-variant rounded-xl p-6">
          <h1 className="font-headline font-bold text-2xl mb-2">{t("Recruitment Inbox", "صندوق الرسائل")}</h1>
          <p className="text-sm text-light-on-surface-variant">
            {t("Conversations connected to your job applications and invitations appear here.", "تظهر هنا المحادثات المرتبطة بطلبات التوظيف والدعوات.")}
          </p>
        </main>
      </div>
    </>
  );
}
