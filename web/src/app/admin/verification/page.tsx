"use client";

import { useEffect, useState } from "react";
import { Header } from "@/components/Header";
import { AdminNav } from "@/components/AdminNav";
import { useI18n } from "@/components/I18nProvider";
import { formatDate, supabase } from "@/lib/supabase";

interface ReqRow {
  id: string;
  submitted_at: string;
  organization: { name: string } | { name: string }[] | null;
}

export default function AdminVerificationPage() {
  const { t } = useI18n();
  const [requests, setRequests] = useState<ReqRow[]>([]);

  const load = async () => {
    const { data } = await supabase
      .from("verification_requests")
      .select("id,submitted_at,organization:organizations(name)")
      .eq("status", "pending")
      .order("submitted_at", { ascending: true });
    setRequests((data as ReqRow[]) || []);
  };

  useEffect(() => {
    load();
  }, []);

  const decide = async (id: string, decision: "approved" | "rejected") => {
    await supabase.rpc("review_verification_request", { target_request_id: id, decision, notes: decision });
    await load();
  };

  return (
    <>
      <Header portalBadge={t("Admin Console", "لوحة الإدارة")} />
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 flex flex-col gap-5">
        <AdminNav />
        <div className="bg-white border border-light-outline-variant rounded-xl p-5 flex flex-col gap-3">
          {requests.length === 0 ? (
            <p className="text-sm text-light-on-surface-variant">{t("No pending verification requests.", "لا توجد طلبات توثيق معلقة.")}</p>
          ) : (
            requests.map((r) => {
              const orgName = Array.isArray(r.organization) ? r.organization[0]?.name : r.organization?.name;
              return (
                <div key={r.id} className="bg-light-surface-container-low rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold text-sm">{orgName || "Organization"}</p>
                    <p className="text-xs text-light-on-surface-variant">{formatDate(r.submitted_at)}</p>
                  </div>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => decide(r.id, "rejected")} className="px-3 py-1.5 rounded border border-light-outline-variant bg-white text-xs font-semibold text-light-error">
                      {t("Reject", "رفض")}
                    </button>
                    <button type="button" onClick={() => decide(r.id, "approved")} className="px-3 py-1.5 rounded bg-light-primary text-white text-xs font-semibold">
                      {t("Approve", "موافقة")}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </main>
    </>
  );
}
