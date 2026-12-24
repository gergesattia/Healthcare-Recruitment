"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Header } from "@/components/Header";
import { useI18n } from "@/components/I18nProvider";
import { supabase } from "@/lib/supabase";

export default function SignInPage() {
  const { t } = useI18n();
  const router = useRouter();
  const [mode, setMode] = useState<"signin" | "register">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [accountType, setAccountType] = useState<"job_seeker" | "employer">("job_seeker");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) setMsg(error.message);
        else router.push("/profile");
      } else {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: { data: { requested_role: accountType } },
        });
        if (error) setMsg(error.message);
        else setMsg(t("Account created! Check your email to confirm.", "تم إنشاء الحساب! افحص بريدك الإلكتروني للتأكيد."));
      }
    } finally {
      setBusy(false);
    }
  };

  const handleGoogle = async () => {
    await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/profile` },
    });
  };

  return (
    <>
      <Header />
      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-md bg-white border border-light-outline-variant rounded-xl p-6 flex flex-col gap-5">
          <div className="grid grid-cols-2 gap-1 p-1 bg-light-surface-container-low rounded-lg">
            <button
              type="button"
              onClick={() => setMode("signin")}
              className={`py-2 rounded text-sm font-semibold ${mode === "signin" ? "bg-white shadow-sm text-light-primary" : "text-light-on-surface-variant"}`}
            >
              {t("Sign In", "تسجيل الدخول")}
            </button>
            <button
              type="button"
              onClick={() => setMode("register")}
              className={`py-2 rounded text-sm font-semibold ${mode === "register" ? "bg-white shadow-sm text-light-primary" : "text-light-on-surface-variant"}`}
            >
              {t("Create Account", "إنشاء حساب")}
            </button>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col gap-3">
            {mode === "register" && (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setAccountType("job_seeker")}
                  className={`py-2 rounded-lg border text-xs font-semibold ${accountType === "job_seeker" ? "border-light-primary bg-light-surface-variant text-light-primary" : "border-light-outline-variant"}`}
                >
                  {t("Job Seeker", "باحث عن عمل")}
                </button>
                <button
                  type="button"
                  onClick={() => setAccountType("employer")}
                  className={`py-2 rounded-lg border text-xs font-semibold ${accountType === "employer" ? "border-light-primary bg-light-surface-variant text-light-primary" : "border-light-outline-variant"}`}
                >
                  {t("Employer", "صاحب عمل")}
                </button>
              </div>
            )}
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className="rounded-lg border border-light-outline-variant px-4 py-2.5 text-sm"
            />
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="rounded-lg border border-light-outline-variant px-4 py-2.5 text-sm"
            />
            {msg && <p className="text-xs font-semibold text-light-primary">{msg}</p>}
            <button
              type="submit"
              disabled={busy}
              className="py-2.5 rounded-lg bg-light-primary text-white text-sm font-semibold hover:bg-light-primary-container disabled:opacity-60"
            >
              {busy ? "…" : mode === "signin" ? t("Sign In", "تسجيل الدخول") : t("Create Account", "إنشاء حساب")}
            </button>
          </form>

          <button
            type="button"
            onClick={handleGoogle}
            className="py-2.5 rounded-lg border border-light-outline-variant text-sm font-semibold hover:bg-light-surface-container-low"
          >
            {t("Continue with Google", "المتابعة بحساب Google")}
          </button>
        </div>
      </main>
    </>
  );
}
