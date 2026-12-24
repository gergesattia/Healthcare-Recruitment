"use client";

import { useEffect, useState } from "react";
import { Header } from "@/components/Header";
import { AdminNav } from "@/components/AdminNav";
import { useI18n } from "@/components/I18nProvider";
import { supabase } from "@/lib/supabase";

interface SpecRow {
  id: number;
  name_en: string;
  name_ar: string;
  is_active: boolean;
}

export default function AdminSpecialtiesPage() {
  const { t } = useI18n();
  const [specs, setSpecs] = useState<SpecRow[]>([]);
  const [nameEn, setNameEn] = useState("");
  const [nameAr, setNameAr] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  const load = async () => {
    const { data } = await supabase.from("specialties").select("id,name_en,name_ar,is_active").order("name_en");
    setSpecs(data || []);
  };

  useEffect(() => {
    load();
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const { error } = await supabase.from("specialties").insert({ name_en: nameEn.trim(), name_ar: nameAr.trim(), is_active: true });
    if (error) setMsg(error.message);
    else {
      setNameEn("");
      setNameAr("");
      setMsg(t("Specialty added!", "تمت إضافة التخصص!"));
      await load();
    }
  };

  const handleToggle = async (s: SpecRow) => {
    await supabase.from("specialties").update({ is_active: !s.is_active }).eq("id", s.id);
    await load();
  };

  const handleDelete = async (s: SpecRow) => {
    const { error } = await supabase.from("specialties").delete().eq("id", s.id);
    if (error) setMsg(error.message);
    else await load();
  };

  return (
    <>
      <Header portalBadge={t("Admin Console", "لوحة الإدارة")} />
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 flex flex-col gap-5">
        <AdminNav />
        <form onSubmit={handleAdd} className="bg-white border border-light-outline-variant rounded-xl p-5 grid grid-cols-1 md:grid-cols-12 gap-3">
          <input value={nameEn} onChange={(e) => setNameEn(e.target.value)} required placeholder={t("Name (English)", "الاسم بالإنجليزية")} className="md:col-span-5 rounded-lg border border-light-outline-variant px-4 py-2 text-sm" />
          <input value={nameAr} onChange={(e) => setNameAr(e.target.value)} required placeholder={t("Name (Arabic)", "الاسم بالعربية")} className="md:col-span-5 rounded-lg border border-light-outline-variant px-4 py-2 text-sm" />
          <button type="submit" className="md:col-span-2 rounded-lg bg-light-primary text-white text-sm font-semibold py-2">{t("Add", "إضافة")}</button>
        </form>
        {msg && <p className="text-sm font-semibold text-light-primary">{msg}</p>}
        <div className="bg-white border border-light-outline-variant rounded-xl p-5 flex flex-col gap-2">
          {specs.map((s) => (
            <div key={s.id} className="bg-light-surface-container-low rounded-lg p-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-semibold text-sm">{s.name_en}</p>
                <p className="text-xs text-light-on-surface-variant">{s.name_ar}</p>
              </div>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => handleToggle(s)} className="px-3 py-1 rounded border border-light-outline-variant bg-white text-xs font-semibold">
                  {s.is_active ? t("Deactivate", "إيقاف") : t("Activate", "تفعيل")}
                </button>
                <button type="button" onClick={() => handleDelete(s)} className="px-3 py-1 rounded border border-light-outline-variant bg-white text-xs font-semibold text-light-error">
                  {t("Delete", "حذف")}
                </button>
              </div>
            </div>
          ))}
        </div>
      </main>
    </>
  );
}
