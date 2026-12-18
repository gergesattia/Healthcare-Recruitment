(() => {
  const screenLink = document.createElement("a");
  screenLink.className = "medlink-screen-link";
  screenLink.href = "screens.html";
  screenLink.textContent = "▦ All screens";
  screenLink.setAttribute("aria-label", "Browse all MedLink screens");
  document.body.appendChild(screenLink);

  document.addEventListener("click", (event) => {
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
})();
