"use client";

import { useEffect, useState } from "react";
import { Header } from "@/components/Header";
import { AdminNav } from "@/components/AdminNav";
import { useI18n } from "@/components/I18nProvider";
import { formatDate, supabase } from "@/lib/supabase";

interface UserRow {
  id: string;
  email: string | null;
  phone: string | null;
  status: string;
  created_at: string;
}

export default function AdminUsersPage() {
  const { t } = useI18n();
  const [users, setUsers] = useState<UserRow[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const load = async () => {
    const { data } = await supabase
      .from("users")
      .select("id,email,phone,status,created_at")
      .order("created_at", { ascending: false })
      .limit(300);
    setUsers(data || []);
  };

  useEffect(() => {
    load();
  }, []);

  const toggleStatus = async (u: UserRow) => {
    const next = u.status === "suspended" ? "active" : "suspended";
    await supabase.from("users").update({ status: next }).eq("id", u.id);
    await load();
  };

  const filtered = users.filter((u) => {
    if (statusFilter !== "all" && u.status !== statusFilter) return false;
    const q = search.trim().toLowerCase();
    return !q || `${u.email || ""} ${u.phone || ""}`.toLowerCase().includes(q);
  });

  return (
    <>
      <Header portalBadge={t("Admin Console", "لوحة الإدارة")} />
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 flex flex-col gap-5">
        <AdminNav />
        <div className="bg-white border border-light-outline-variant rounded-xl p-5 flex flex-col gap-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t("Search email or phone…", "بحث بالبريد أو الهاتف…")} className="flex-1 rounded-lg border border-light-outline-variant px-4 py-2 text-sm" />
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="rounded-lg border border-light-outline-variant px-4 py-2 text-sm">
              <option value="all">{t("All Statuses", "كل الحالات")}</option>
              <option value="active">{t("Active", "نشط")}</option>
              <option value="pending">{t("Pending", "قيد التفعيل")}</option>
              <option value="suspended">{t("Suspended", "موقوف")}</option>
            </select>
          </div>
          <div className="flex flex-col gap-2">
            {filtered.map((u) => (
              <div key={u.id} className="bg-light-surface-container-low rounded-lg p-3.5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-semibold text-sm">{u.email || u.phone || u.id}</p>
                  <p className="text-xs text-light-on-surface-variant">{u.status} • {formatDate(u.created_at)}</p>
                </div>
                <button type="button" onClick={() => toggleStatus(u)} className="px-3 py-1 rounded border border-light-outline-variant bg-white text-xs font-semibold text-light-error">
                  {u.status === "suspended" ? t("Reactivate", "إعادة تفعيل") : t("Suspend", "إيقاف")}
                </button>
              </div>
            ))}
          </div>
        </div>
      </main>
    </>
  );
}
