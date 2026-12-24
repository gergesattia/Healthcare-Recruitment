"use client";

import { useEffect, useState } from "react";
import { Header } from "@/components/Header";
import { SeekerSidebar } from "@/components/SeekerSidebar";
import { useI18n } from "@/components/I18nProvider";
import { supabase } from "@/lib/supabase";

export default function ProfilePage() {
  const { t } = useI18n();
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [headline, setHeadline] = useState("");
  const [bio, setBio] = useState("");
  const [profileId, setProfileId] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase.auth.getUser().then(async ({ data }) => {
      if (!data.user) {
        setLoading(false);
        return;
      }
      const { data: p } = await supabase
        .from("job_seeker_profiles")
        .select("id,first_name,last_name,headline,bio")
        .eq("user_id", data.user.id)
        .maybeSingle();
      if (p) {
        setProfileId(p.id);
        setFirstName(p.first_name || "");
        setLastName(p.last_name || "");
        setHeadline(p.headline || "");
        setBio(p.bio || "");
      }
      setLoading(false);
    });
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const { data: userRes } = await supabase.auth.getUser();
    if (!userRes.user) return;
    const payload = { user_id: userRes.user.id, first_name: firstName, last_name: lastName, headline, bio };
    const { error } = profileId
      ? await supabase.from("job_seeker_profiles").update(payload).eq("id", profileId)
      : await supabase.from("job_seeker_profiles").insert(payload);
    setMsg(error ? error.message : t("Profile saved!", "تم حفظ الملف الشخصي بنجاح!"));
  };

  return (
    <>
      <Header portalBadge={t("Job Seeker Portal", "بوابة الباحث عن عمل")} />
      <div className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <SeekerSidebar />
        <main className="lg:col-span-9 bg-white border border-light-outline-variant rounded-xl p-6 flex flex-col gap-5">
          <h1 className="font-headline font-bold text-2xl">{t("Professional Profile", "الملف المهني")}</h1>
          {loading ? (
            <p className="text-sm text-light-on-surface-variant">{t("Loading…", "جاري التحميل…")}</p>
          ) : (
            <form onSubmit={handleSave} className="flex flex-col gap-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input value={firstName} onChange={(e) => setFirstName(e.target.value)} placeholder={t("First name", "الاسم الأول")} required className="rounded-lg border border-light-outline-variant px-4 py-2.5 text-sm" />
                <input value={lastName} onChange={(e) => setLastName(e.target.value)} placeholder={t("Last name", "اسم العائلة")} required className="rounded-lg border border-light-outline-variant px-4 py-2.5 text-sm" />
              </div>
              <input value={headline} onChange={(e) => setHeadline(e.target.value)} placeholder={t("Headline (e.g. Clinical Pharmacist)", "المسمى الوظيفي")} className="rounded-lg border border-light-outline-variant px-4 py-2.5 text-sm" />
              <textarea value={bio} onChange={(e) => setBio(e.target.value)} rows={4} placeholder={t("Professional summary", "نبذة مهنية")} className="rounded-lg border border-light-outline-variant px-4 py-2.5 text-sm" />
              {msg && <p className="text-sm font-semibold text-light-primary">{msg}</p>}
              <button type="submit" className="self-start px-6 py-2.5 rounded-lg bg-light-primary text-white text-sm font-semibold hover:bg-light-primary-container">
                {t("Save Changes", "حفظ التغييرات")}
              </button>
            </form>
          )}
        </main>
      </div>
    </>
  );
}
