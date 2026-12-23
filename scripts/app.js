(() => {
  const LANG_KEY = "medlink_lang";

  // Persist language choice whenever the user clicks the toggle button
  document.addEventListener("click", (event) => {
    const langBtn = event.target.closest("#langToggleBtn");
    if (langBtn) {
      setTimeout(() => {
        const lang = document.documentElement.getAttribute("lang");
        if (lang === "ar" || lang === "en") {
          try { localStorage.setItem(LANG_KEY, lang); } catch {}
        }
      }, 0);
      return;
    }

    const button = event.target.closest("button");
    if (!button) return;

    const isAuthPage = /(^|\/)sign-in\.html$/i.test(window.location.pathname);
    const label = (button.innerText || "").trim().toLowerCase();
    const key = button.getAttribute("data-i18n") || button.querySelector("[data-i18n]")?.getAttribute("data-i18n");
    if (!isAuthPage && (key === "signIn" || label === "sign in" || label === "تسجيل الدخول")) {
      window.location.href = "sign-in.html";
    } else if (!isAuthPage && (key === "register" || label === "create account" || label === "إنشاء حساب"
      || label === "register organization" || label === "create seeker profile")) {
      window.location.href = "sign-in.html?tab=register";
    } else if (key === "btnSearchTalent" || label === "find talent") {
      window.location.href = "talent-search.html";
    } else if (key === "applyNow" || label === "apply now" || label === "تقديم الآن") {
      const jobId = button.closest("[data-job-card]")?.dataset.jobId;
      if (jobId) {
        window.location.href = `job-details.html?job=${encodeURIComponent(jobId)}`;
      }
    }
  });

  // Restore saved language seamlessly across all pages
  const restoreLanguage = () => {
    let saved = null;
    try { saved = localStorage.getItem(LANG_KEY); } catch {}
    if (saved !== "ar" && saved !== "en") return;
    const current = document.documentElement.getAttribute("lang") === "ar" ? "ar" : "en";
    if (saved === current) return;
    const langBtn = document.getElementById("langToggleBtn");
    if (langBtn) {
      langBtn.click();
    } else {
      document.documentElement.setAttribute("lang", saved);
      document.documentElement.setAttribute("dir", saved === "ar" ? "rtl" : "ltr");
    }
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", restoreLanguage, { once: true });
  } else {
    restoreLanguage();
  }
})();
