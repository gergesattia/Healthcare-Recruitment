import { supabase } from "./supabase-client.js";

const signInButton = document.querySelector('[data-i18n="btnSignIn"]');
const registerForm = document.getElementById("registerForm");
if (!signInButton || !registerForm) {
  throw new Error("Supabase authentication controls are missing from the sign-in screen.");
}

const section = signInButton.closest("main") || document.querySelector("main");
const feedback = document.createElement("div");
feedback.className = "medlink-auth-feedback";
feedback.setAttribute("role", "status");
feedback.setAttribute("aria-live", "polite");
feedback.style.cssText = "display:none;margin:16px auto;max-width:512px;padding:12px 14px;border-radius:8px;font:14px/1.5 system-ui,sans-serif";
section.parentElement.insertBefore(feedback, section);

function showMessage(message, isError = false) {
  feedback.textContent = message;
  feedback.style.display = "block";
  feedback.style.color = isError ? "#8f1d16" : "#14532d";
  feedback.style.background = isError ? "#fff0ee" : "#dcfce7";
  feedback.style.border = `1px solid ${isError ? "#f2c4bf" : "#b7e4c4"}`;
}

function normalizeEgyptianPhone(value) {
  const compact = value.trim().replace(/[^\d+]/g, "");
  if (!compact) return "";
  if (compact.startsWith("+")) return compact;
  if (compact.startsWith("0")) return `+20${compact.slice(1)}`;
  if (compact.startsWith("20")) return `+${compact}`;
  return `+20${compact}`;
}

function setBusy(element, busy) {
  element.setAttribute("aria-disabled", String(busy));
  element.style.pointerEvents = busy ? "none" : "";
  element.style.opacity = busy ? "0.65" : "";
}

async function requestAuth(operation) {
  try {
    return await operation();
  } catch (error) {
    return { error };
  }
}

async function redirectForAccount(fallbackRole = "job_seeker", knownUser = null) {
  let user = knownUser;
  if (!user) {
    const { data: sessionData, error: sessionError } = await supabase.auth.getUser();
    if (sessionError) {
      showMessage(sessionError.message, true);
      return;
    }
    user = sessionData.user;
  }
  if (!user) {
    showMessage("تم التحقق، لكن لم يتم إنشاء جلسة مستخدم.", true);
    return;
  }

  let { data: assignments, error: assignmentError } = await supabase
    .from("user_roles")
    .select("role_id")
    .eq("user_id", user.id);
  if (assignmentError) {
    showMessage(assignmentError.message, true);
    return;
  }

  let accountRoles = [];
  if (assignments.length) {
    const { data: roles, error: rolesError } = await supabase
      .from("roles")
      .select("name")
      .in("id", assignments.map((assignment) => assignment.role_id));
    if (rolesError) {
      showMessage(rolesError.message, true);
      return;
    }
    accountRoles = roles.map((role) => role.name);
  }

  // Ensure account row exists AND assign employer role if selected during OAuth/signup
  if (!accountRoles.length || (fallbackRole === "employer" && !accountRoles.includes("employer"))) {
    const { error: ensureErr } = await supabase.rpc("ensure_user_account", {
      requested_role: fallbackRole,
      lang: document.documentElement.lang === "en" ? "en" : "ar",
    });
    if (ensureErr) {
      showMessage(ensureErr.message, true);
      return;
    }
    const retry = await supabase
      .from("user_roles")
      .select("role_id,role:roles(name)")
      .eq("user_id", user.id);
    if (retry.error) {
      showMessage(retry.error.message, true);
      return;
    }
    accountRoles = (retry.data || []).map((row) => row.role?.name).filter(Boolean);
  }

  if (!accountRoles.length) {
    showMessage("لم يتم تعيين دور لهذا الحساب. تواصل مع مسؤول المنصة.", true);
    return;
  }

  if (fallbackRole !== "employer" && !accountRoles.includes("employer") && accountRoles.includes("job_seeker")) {
    const metaName = user.user_metadata?.full_name || user.user_metadata?.name || "";
    const parts = metaName.trim().split(/\s+/).filter(Boolean);
    if (parts.length) {
      const { data: existingProf } = await supabase
        .from("job_seeker_profiles")
        .select("id")
        .eq("user_id", user.id)
        .maybeSingle();
      if (!existingProf) {
        await supabase.from("job_seeker_profiles").upsert({
          user_id: user.id,
          first_name: user.user_metadata?.given_name || parts[0],
          last_name: user.user_metadata?.family_name || parts.slice(1).join(" ") || parts[0],
        }, { onConflict: "user_id" });
      }
    }
  }

  const destination = accountRoles.includes("admin")
    ? "admin-management.html"
    : accountRoles.includes("employer")
      ? "employer-dashboard.html"
      : "profile.html";
  window.location.href = destination;
}

if (!supabase) {
  showMessage("أضف رابط مشروع Supabase والمفتاح العام في scripts/supabase-config.js لتفعيل تسجيل الدخول.", true);
} else {
  const identifier = document.querySelector('#signInForm input[type="text"]');
  const password = document.getElementById("loginPassword");
  const firstNameInput = document.getElementById("regFirstName");
  const lastNameInput = document.getElementById("regLastName");
  const emailInput = document.getElementById("regEmail") || registerForm.querySelector('input[type="email"]');
  const regPasswordInput = document.getElementById("regPassword");
  const phoneInput = document.getElementById("regPhone") || registerForm.querySelector('input[type="tel"]');
  const otpInput = document.querySelector("#otpPanel input");
  const verifyLink = document.querySelector('#otpPanel a[href="profile.html"]');
  const sendOtpButton = document.getElementById("sendOtpBtn");
  const resendOtpButton = document.getElementById("resendOtpBtn");

  if (!identifier || !password || !emailInput || !otpInput || !verifyLink || !sendOtpButton || !resendOtpButton) {
    throw new Error("The sign-in screen is missing a required authentication field.");
  }

  // Bind all interactive handlers immediately without waiting on background session checks
  const baseSignInLabel = signInButton.textContent;
  const doSignIn = async (event) => {
    event?.preventDefault();
    const value = identifier.value.trim();
    if (!value || !password.value) {
      showMessage("أدخل البريد الإلكتروني أو رقم الهاتف وكلمة المرور.", true);
      return;
    }

    setBusy(signInButton, true);
    signInButton.textContent = document.documentElement.lang === "ar" ? "جاري تسجيل الدخول..." : "Signing in...";
    const { data, error } = await requestAuth(() =>
      supabase.auth.signInWithPassword(
        value.includes("@")
          ? { email: value, password: password.value }
          : { phone: normalizeEgyptianPhone(value), password: password.value },
      ),
    );
    if (error) {
      setBusy(signInButton, false);
      signInButton.textContent = baseSignInLabel;
      showMessage(error.message, true);
      return;
    }
    await redirectForAccount("job_seeker", data?.user || null);
  };
  signInButton.addEventListener("click", doSignIn);
  document.getElementById("signInForm")?.addEventListener("submit", doSignIn);

  // Continue with Google button
  const googleAuthButton = document.getElementById("googleAuthBtn");
  googleAuthButton?.addEventListener("click", async () => {
    const selectedRole = document.querySelector(".role-pick-btn.border-light-primary")?.dataset.rolePick;
    const roleForOAuth = !registerForm.hidden && selectedRole === "employer" ? "employer" : "job_seeker";
    sessionStorage.setItem("medlink_oauth_role", roleForOAuth);
    setBusy(googleAuthButton, true);

    try {
      const cfg = window.MEDLINK_SUPABASE_CONFIG;
      if (cfg?.url && cfg?.publishableKey) {
        const res = await fetch(`${cfg.url.replace(/\/$/, "")}/auth/v1/settings`, {
          headers: { apikey: cfg.publishableKey },
        });
        if (res.ok) {
          const settings = await res.json();
          if (settings?.external && !settings.external.google) {
            setBusy(googleAuthButton, false);
            showMessage("تسجيل الدخول عبر Google غير مفعّل بعد في لوحة تحكم Supabase (Authentication → Providers → Google). استخدم البريد الإلكتروني وكلمة المرور مؤقتًا أو فعّل Google Provider.", true);
            return;
          }
        }
      }
    } catch {
      // Proceed to signInWithOAuth if settings preflight check fails
    }

    const { error } = await requestAuth(() =>
      supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/sign-in.html?oauth=google&role=${encodeURIComponent(roleForOAuth)}`,
          queryParams: { prompt: "select_account" },
        },
      }),
    );
    if (error) {
      setBusy(googleAuthButton, false);
      showMessage(`تعذّر تسجيل الدخول عبر Google: ${error.message || error}`, true);
    }
  });

    let otpRequestInFlight = false;
    let otpCooldownTimer;
    let lastSignupMode = "signup";
    const otpButtons = [sendOtpButton, resendOtpButton];
    const baseOtpLabels = new Map(otpButtons.map((button) => [button, button.textContent]));

    function startOtpCooldown(seconds) {
      window.clearInterval(otpCooldownTimer);
      const expiresAt = Date.now() + seconds * 1000;
      otpButtons.forEach((button) => { button.disabled = true; });
      const updateCountdown = () => {
        const remaining = Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000));
        otpButtons.forEach((button) => {
          button.textContent = remaining
            ? `${baseOtpLabels.get(button)} (${remaining}s)`
            : baseOtpLabels.get(button);
          button.disabled = remaining > 0;
        });
        if (!remaining) window.clearInterval(otpCooldownTimer);
      };
      updateCountdown();
      otpCooldownTimer = window.setInterval(updateCountdown, 1000);
    }

    function isRateLimitError(error) {
      const details = `${error?.message || ""} ${error?.code || ""}`.toLowerCase();
      return error?.status === 429 || details.includes("rate limit") || details.includes("too many requests");
    }

    function showOtpRateLimitMessage() {
      const isArabic = document.documentElement.lang === "ar";
      const message = isArabic
        ? "وصل المشروع إلى حد إرسال البريد في Supabase (رسالتان في الساعة بالخدمة الافتراضية). انتظر تجدد الحد أو أعد إعداد SMTP مخصصًا في Authentication → SMTP Settings، أو فعّل Confirm Email = OFF للتجربة المباشرة."
        : "Supabase's built-in email limit (2 emails/hour) was reached. Wait for quota reset, configure custom SMTP in Authentication → SMTP Settings, or toggle Confirm Email off in Supabase Auth settings for instant sign-up.";
      showMessage(message, true);
    }

    async function handleRegister(event) {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (otpRequestInFlight) return;

      const email = emailInput.value.trim();
      const pw = regPasswordInput ? regPasswordInput.value : "";
      const phone = phoneInput ? normalizeEgyptianPhone(phoneInput.value) : "";
      const firstName = firstNameInput ? firstNameInput.value.trim() : "";
      const lastName = lastNameInput ? lastNameInput.value.trim() : "";

      if (!email) {
        showMessage("أدخل بريدًا إلكترونيًا صالحًا للتسجيل.", true);
        return;
      }
      if (regPasswordInput && pw.length < 8) {
        showMessage("كلمة المرور يجب أن تكون 8 أحرف على الأقل.", true);
        return;
      }

      const selectedRole = document.querySelector(".role-pick-btn.border-light-primary")?.dataset.rolePick;
      const role = selectedRole === "employer" ? "employer" : "job_seeker";
      const userData = {
        role,
        preferred_language: document.documentElement.lang === "en" ? "en" : "ar",
        first_name: firstName,
        last_name: lastName,
        phone: phone || undefined,
      };

      otpRequestInFlight = true;
      otpButtons.forEach((button) => setBusy(button, true));
      sendOtpButton.disabled = true;
      sendOtpButton.textContent = document.documentElement.lang === "ar" ? "جاري إنشاء الحساب..." : "Creating account...";

      const result = await requestAuth(() =>
        supabase.auth.signUp({
          email,
          password: pw,
          options: {
            data: userData,
            emailRedirectTo: `${window.location.origin}/sign-in.html`,
          },
        }));

      otpRequestInFlight = false;
      otpButtons.forEach((button) => setBusy(button, false));
      sendOtpButton.disabled = false;
      sendOtpButton.textContent = baseOtpLabels.get(sendOtpButton);

      if (result.error) {
        if (isRateLimitError(result.error)) {
          startOtpCooldown(60);
          showOtpRateLimitMessage();
        } else {
          showMessage(result.error.message, true);
        }
        return;
      }

      if (result.data?.user && Array.isArray(result.data.user.identities) && result.data.user.identities.length === 0) {
        showMessage("هذا البريد الإلكتروني مسجل بالفعل. سجّل الدخول أو استخدم نسيت كلمة المرور.", true);
        return;
      }

      // If autoconfirm is enabled, session is created immediately!
      if (result.data?.session) {
        if (role === "job_seeker" && firstName && lastName && result.data.user) {
          await supabase.from("job_seeker_profiles").upsert({
            user_id: result.data.user.id,
            first_name: firstName,
            last_name: lastName,
          }, { onConflict: "user_id" });
        }
        await redirectForAccount(role, result.data.user);
        return;
      }

      lastSignupMode = "signup";
      registerForm.hidden = true;
      document.getElementById("otpPanel").hidden = false;
      const googleWrap = document.getElementById("googleOAuthWrap");
      if (googleWrap) googleWrap.hidden = true;
      showMessage("تم إنشاء الحساب! تحقق من بريدك الإلكتروني واضغط رابط التفعيل أو أدخل رمز التحقق المكوّن من 6 أرقام.");
      startOtpCooldown(60);
    }

    async function resendCode(event) {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (otpRequestInFlight) return;
      const email = emailInput.value.trim();
      if (!email) {
        showMessage("أدخل بريدك الإلكتروني أولاً.", true);
        return;
      }
      otpRequestInFlight = true;
      otpButtons.forEach((button) => setBusy(button, true));
      const result = await requestAuth(() =>
        supabase.auth.resend({ type: "signup", email }));
      otpRequestInFlight = false;
      otpButtons.forEach((button) => setBusy(button, false));
      if (result.error) {
        if (isRateLimitError(result.error)) {
          startOtpCooldown(60);
          showOtpRateLimitMessage();
        } else {
          showMessage(result.error.message, true);
        }
        return;
      }
      showMessage("أُعيد إرسال رمز التحقق إلى بريدك الإلكتروني.");
      startOtpCooldown(60);
    }

    sendOtpButton.addEventListener("click", handleRegister, { capture: true });
    registerForm.addEventListener("submit", handleRegister);
    resendOtpButton.addEventListener("click", resendCode, { capture: true });

    verifyLink.addEventListener("click", async (event) => {
      event.preventDefault();
      const token = otpInput.value.trim();
      if (!/^\d{6}$/.test(token)) {
        showMessage("أدخل رمز التحقق المكوّن من 6 أرقام.", true);
        return;
      }

      const email = emailInput.value.trim();
      const selectedRole = document.querySelector(".role-pick-btn.border-light-primary")?.dataset.rolePick;
      const role = selectedRole === "employer" ? "employer" : "job_seeker";

      let result = await requestAuth(() =>
        supabase.auth.verifyOtp({ email, token, type: lastSignupMode === "signup" ? "signup" : "email" }));
      if (result.error && lastSignupMode === "signup") {
        result = await requestAuth(() => supabase.auth.verifyOtp({ email, token, type: "email" }));
      }
      if (result.error) {
        showMessage(result.error.message, true);
        return;
      }

      const firstName = firstNameInput ? firstNameInput.value.trim() : "";
      const lastName = lastNameInput ? lastNameInput.value.trim() : "";
      if (role === "job_seeker" && firstName && lastName && result.data?.user) {
        await supabase.from("job_seeker_profiles").upsert({
          user_id: result.data.user.id,
          first_name: firstName,
          last_name: lastName,
        }, { onConflict: "user_id" });
      }
      await redirectForAccount(role);
    });

    const forgotPassword = document.querySelector('[data-i18n="forgotPw"]');
    forgotPassword?.addEventListener("click", async (event) => {
      event.preventDefault();
      const value = identifier.value.trim();
      if (!value.includes("@")) {
        showMessage("أدخل بريدك الإلكتروني لاستعادة كلمة المرور.", true);
        return;
      }
      const { error } = await requestAuth(() => supabase.auth.resetPasswordForEmail(value, {
        redirectTo: `${window.location.origin}/sign-in.html`,
      }));
      showMessage(error ? error.message : "تم إرسال رابط إعادة تعيين كلمة المرور.");
    });

    // Check existing session / OAuth callback in background without blocking form controls
    const authParams = new URLSearchParams(window.location.search);
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const oauthErr = authParams.get("error_description") || hashParams.get("error_description");
    if (oauthErr) {
      showMessage(oauthErr, true);
    }

    const isOAuthReturn = authParams.get("oauth") === "google" || authParams.has("code") || hashParams.has("access_token");
    const urlRole = authParams.get("role");
    const pendingOAuthRole = (urlRole === "employer" || urlRole === "job_seeker")
      ? urlRole
      : (sessionStorage.getItem("medlink_oauth_role") || "job_seeker");

    const { data: existingSession } = await supabase.auth.getSession();
    if (existingSession?.session?.user) {
      if (isOAuthReturn) {
        sessionStorage.removeItem("medlink_oauth_role");
        await redirectForAccount(pendingOAuthRole, existingSession.session.user);
      } else {
        const goBtn = document.createElement("button");
        goBtn.type = "button";
        goBtn.className = "underline font-semibold text-light-primary";
        goBtn.textContent = "Go to Dashboard →";
        goBtn.addEventListener("click", () => redirectForAccount("job_seeker", existingSession.session.user));
        const empBtn = document.createElement("button");
        empBtn.type = "button";
        empBtn.className = "underline font-semibold text-light-secondary ml-2";
        empBtn.textContent = "Employer Portal →";
        empBtn.addEventListener("click", () => redirectForAccount("employer", existingSession.session.user));
        const outBtn = document.createElement("button");
        outBtn.type = "button";
        outBtn.className = "underline text-light-error ml-2";
        outBtn.textContent = "Sign out";
        outBtn.addEventListener("click", async () => {
          await supabase.auth.signOut();
          window.location.reload();
        });
        showMessage(`أنت مسجل الدخول حاليًا باسم ${existingSession.session.user.email || existingSession.session.user.phone}`);
        feedback.append(" ", goBtn, " ", empBtn, " ", outBtn);
      }
    } else if (isOAuthReturn) {
      const { data: sub } = supabase.auth.onAuthStateChange(async (event, session) => {
        if (event === "SIGNED_IN" && session?.user) {
          sub.subscription.unsubscribe();
          sessionStorage.removeItem("medlink_oauth_role");
          await redirectForAccount(pendingOAuthRole, session.user);
        }
      });
    }
}
