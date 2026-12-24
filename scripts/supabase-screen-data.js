import { supabase } from "./supabase-client.js";

const page = window.location.pathname.split("/").pop() || "index.html";
const bannerClass = "medlink-data-feedback";

function feedback(message, isError = false) {
  let banner = document.querySelector(`.${bannerClass}`);
  if (!banner) {
    banner = document.createElement("div");
    banner.className = bannerClass;
    banner.setAttribute("role", isError ? "alert" : "status");
    banner.setAttribute("aria-live", "polite");
    banner.style.cssText = "margin:16px auto;max-width:1200px;padding:12px 16px;border-radius:8px;font:14px/1.5 system-ui,sans-serif";
    const header = document.querySelector("header");
    if (header?.parentElement) header.insertAdjacentElement("afterend", banner);
    else document.body.prepend(banner);
  }
  banner.textContent = message;
  banner.setAttribute("role", isError ? "alert" : "status");
  banner.style.color = isError ? "#8f1d16" : "#14532d";
  banner.style.background = isError ? "#fff0ee" : "#dcfce7";
  banner.style.border = `1px solid ${isError ? "#f2c4bf" : "#b7e4c4"}`;
  banner.hidden = false;
}

function setFeedback(element, message, isError = false) {
  if (!element) return;
  element.textContent = message;
  element.hidden = false;
  element.style.color = isError ? "#8f1d16" : "#14532d";
}

function showEmpty(container, message) {
  if (!container) return;
  container.replaceChildren();
  const empty = document.createElement("p");
  empty.className = "font-body text-body-md text-light-on-surface-variant";
  empty.textContent = message;
  container.append(empty);
}

function formatMoney(minimum, maximum, currency = "EGP") {
  if (minimum == null && maximum == null) return "Salary negotiable";
  const format = (amount) => Number(amount).toLocaleString(undefined, { maximumFractionDigits: 0 });
  if (minimum != null && maximum != null) return `${format(minimum)} – ${format(maximum)} ${currency}`;
  return `${format(minimum ?? maximum)} ${currency}`;
}

function formatDate(value) {
  if (!value) return "—";
  return new Date(value).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

function createText(tag, className, value) {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = value == null ? "" : String(value);
  return element;
}

function createAppliedBadge(status = "applied") {
  const label = status === "applied" ? "Applied" : `Applied • ${status.replaceAll("_", " ")}`;
  const badge = document.createElement("span");
  badge.dataset.appliedBadge = "1";
  badge.className = "inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-success-container text-on-success-container font-label text-label-sm";
  badge.append(
    createText("span", "material-symbols-outlined text-body-md", "check_circle"),
    createText("span", "", label),
  );
  return badge;
}

function addEmptyMessage(container, message) {
  if (!container) return;
  container.append(createText("p", "font-body text-body-md text-light-on-surface-variant", message));
}

async function getCurrentUser() {
  const { data, error } = await supabase.auth.getUser();
  if (error?.name === "AuthSessionMissingError") return null;
  if (error) throw error;
  return data.user;
}

async function getRoles(userId) {
  const { data: assignments, error: assignmentError } = await supabase
    .from("user_roles")
    .select("role_id")
    .eq("user_id", userId);
  if (assignmentError) throw assignmentError;
  if (!assignments.length) return [];
  const { data: roles, error: rolesError } = await supabase
    .from("roles")
    .select("name")
    .in("id", assignments.map((assignment) => assignment.role_id));
  if (rolesError) throw rolesError;
  return roles.map((role) => role.name);
}

function syncHeaderAuth(user, roles = []) {
  if (!user) return;
  const headerActions = document.querySelector("header .flex.items-center.gap-gutter-sm");
  if (!headerActions) return;

  const signInBtn = headerActions.querySelector('[data-i18n="signIn"]')?.closest("button");
  const regBtn = headerActions.querySelector('[data-i18n="register"]')?.closest("button");
  const dashHref = roles.includes("admin")
    ? "admin-management.html"
    : roles.includes("employer")
      ? "employer-dashboard.html"
      : "profile.html";

  const isArabic = document.documentElement.getAttribute("lang") === "ar";
  if (signInBtn) {
    const link = document.createElement("a");
    link.href = dashHref;
    link.className = signInBtn.className.replace("hidden sm:inline-flex", "inline-flex");
    link.textContent = roles.includes("admin")
      ? (isArabic ? "الإدارة" : "Admin")
      : roles.includes("employer")
        ? (isArabic ? "لوحة العمل" : "Dashboard")
        : (isArabic ? "ملفي" : "Profile");
    signInBtn.replaceWith(link);
  }
  if (regBtn) {
    const out = document.createElement("button");
    out.type = "button";
    out.className = "inline-flex items-center justify-center px-gutter-sm sm:px-gutter-md py-gutter-sm rounded border border-light-outline-variant font-label text-label-md text-light-on-surface hover:bg-light-surface-variant shrink-0";
    out.textContent = isArabic ? "خروج" : "Sign Out";
    out.addEventListener("click", async () => {
      await supabase.auth.signOut();
      window.location.href = "sign-in.html";
    });
    regBtn.replaceWith(out);
  } else if (!headerActions.querySelector("[data-medlink-signout]")) {
    const out = document.createElement("button");
    out.type = "button";
    out.dataset.medlinkSignout = "1";
    out.className = "inline-flex items-center justify-center px-gutter-sm py-gutter-xs rounded border border-light-outline-variant font-label text-label-md text-light-on-surface hover:bg-light-surface-variant shrink-0";
    out.textContent = isArabic ? "خروج" : "Sign Out";
    out.addEventListener("click", async () => {
      await supabase.auth.signOut();
      window.location.href = "sign-in.html";
    });
    headerActions.append(out);
  }
}

function updateHeaderIdentity(fullName, subtitle) {
  const nameEl = document.getElementById("headerUserName");
  const subEl = document.getElementById("headerUserSub");
  const avatarEl = document.getElementById("headerUserAvatar");
  if (nameEl && fullName) nameEl.textContent = fullName;
  if (subEl && subtitle !== undefined) subEl.textContent = subtitle || "Healthcare Professional";
  if (avatarEl && fullName) avatarEl.alt = fullName;
}

function setShellBadges({ unreadCount = 0, appsCount = null } = {}) {
  const notifDot = document.getElementById("headerNotifDot");
  const msgDot = document.getElementById("navMsgDot");
  const appsBadge = document.getElementById("navAppsCount");
  if (notifDot) notifDot.hidden = unreadCount === 0;
  if (msgDot) msgDot.hidden = unreadCount === 0;
  if (appsBadge && appsCount !== null) appsBadge.textContent = String(appsCount);
}

async function syncDashboardShell(user, roles = []) {
  const notifBtn = document.getElementById("headerNotifBtn");
  if (notifBtn && !notifBtn.dataset.boundNotif) {
    notifBtn.dataset.boundNotif = "1";
    notifBtn.addEventListener("click", () => {
      window.location.href = "messages.html#notifList";
    });
  }

  const backLink = document.getElementById("backToPortalLink");
  if (backLink) {
    backLink.href = roles.includes("admin")
      ? "admin-management.html"
      : roles.includes("employer")
        ? "employer-dashboard.html"
        : "applications.html";
  }

  try {
    const { count: unreadCount } = await supabase
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .eq("is_read", false);
    setShellBadges({ unreadCount: unreadCount || 0 });

    if (document.getElementById("headerUserName") || document.getElementById("navAppsCount")) {
      const { data: profile } = await supabase
        .from("job_seeker_profiles")
        .select("id,first_name,last_name,headline,professional_specialties(is_primary,specialty:specialties(name_en))")
        .eq("user_id", user.id)
        .maybeSingle();
      const fullName = profile
        ? `${profile.first_name} ${profile.last_name}`.trim()
        : [user.user_metadata?.first_name, user.user_metadata?.last_name].filter(Boolean).join(" ") || user.email;
      const primarySpec = profile?.professional_specialties?.find((s) => s.is_primary)?.specialty?.name_en
        || profile?.professional_specialties?.[0]?.specialty?.name_en;
      updateHeaderIdentity(fullName, primarySpec || profile?.headline || (roles.includes("admin") ? "Administrator" : "Healthcare Professional"));

      if (profile?.id) {
        const { count: appsCount } = await supabase
          .from("applications")
          .select("id", { count: "exact", head: true })
          .eq("candidate_profile_id", profile.id);
        setShellBadges({ unreadCount: unreadCount || 0, appsCount: appsCount || 0 });
      }
    }

    if (document.getElementById("sidebarOrgName") && page !== "employer-dashboard.html") {
      const { data: memberships } = await supabase
        .from("organization_members")
        .select("organization_id,organization:organizations(id,name,verification_status)")
        .eq("user_id", user.id)
        .eq("status", "active");
      const org = memberships?.[0]?.organization;
      if (org) {
        const isVerified = org.verification_status === "approved";
        document.getElementById("sidebarOrgName").textContent = org.name;
        document.getElementById("sidebarOrgSub").textContent = `Status: ${org.verification_status}`;
        const badgeText = document.getElementById("sidebarOrgBadgeText");
        if (badgeText) badgeText.textContent = isVerified ? "Verified" : org.verification_status;
        const badge = document.getElementById("sidebarOrgBadge");
        if (badge) {
          badge.className = isVerified
            ? "inline-flex items-center gap-gutter-xs bg-success-container text-on-success-container px-gutter-sm py-gutter-xs rounded-full font-label text-label-sm shrink-0"
            : "inline-flex items-center gap-gutter-xs bg-warning-container text-on-warning-container px-gutter-sm py-gutter-xs rounded-full font-label text-label-sm shrink-0";
        }
        const orgIds = memberships.map((m) => m.organization_id);
        const { data: orgJobs } = await supabase.from("jobs").select("id").in("organization_id", orgIds);
        const jobIds = (orgJobs || []).map((j) => j.id);
        const jobsLabel = document.getElementById("navManageJobsLabel");
        if (jobsLabel) jobsLabel.textContent = `Manage Jobs (${jobIds.length})`;
        if (jobIds.length) {
          const { count: atsCount } = await supabase
            .from("applications")
            .select("id", { count: "exact", head: true })
            .in("job_id", jobIds);
          const atsEl = document.getElementById("navAtsCount");
          if (atsEl) atsEl.textContent = String(atsCount || 0);
        }
      }
    }
  } catch {
    // Non-fatal shell enrichment error; page loader handles critical data.
  }
}

async function requireRoles(allowedRoles) {
  const user = await getCurrentUser();
  if (!user) {
    window.location.replace("sign-in.html");
    return null;
  }
  const roles = await getRoles(user.id);
  syncHeaderAuth(user, roles);
  await syncDashboardShell(user, roles);
  if (!roles.some((role) => allowedRoles.includes(role))) {
    document.querySelector("main")?.setAttribute("hidden", "");
    feedback("This page is not available for your account role.", true);
    return null;
  }
  return user;
}

/* --------------------------------------------------------------------------
 * 1. INDEX: Public Job Search & Discovery
 * -------------------------------------------------------------------------- */
async function loadJobs() {
  const grid = document.getElementById("jobsGrid");
  if (!grid) return;

  const [{ data: jobs, error }, { data: cities }, user] = await Promise.all([
    supabase
      .from("jobs")
      .select("id,title,description,requirements,employment_type,experience_min,experience_max,salary_min,salary_max,salary_negotiable,salary_currency,vacancies,published_at,organization:organizations!inner(name),specialty:specialties(name_en),city:cities(name_en)")
      .eq("status", "published")
      .order("published_at", { ascending: false })
      .limit(24),
    supabase.from("cities").select("name_en").order("name_en"),
    getCurrentUser(),
  ]);
  if (user) {
    const roles = await getRoles(user.id);
    syncHeaderAuth(user, roles);
  }
  if (error) throw error;

  const isArabic = document.documentElement.getAttribute("lang") === "ar";
  const updateSectorCounts = (list) => {
    document.querySelectorAll("[data-sector-count]").forEach((el) => {
      const sec = el.getAttribute("data-sector-count");
      const count = (list || []).filter((j) => {
        const sp = j.specialty?.name_en || "";
        const s = /lab/i.test(sp) ? "Labs" : (sp.split(" ")[0] || "");
        return s === sec;
      }).length;
      el.textContent = isArabic
        ? `${count} وظيفة متاحة`
        : `${count} open role${count === 1 ? "" : "s"}`;
    });
  };
  updateSectorCounts(jobs);

  const citySelect = document.getElementById("citySelect");
  if (citySelect && cities?.length) {
    citySelect.replaceChildren(new Option(isArabic ? "كل المحافظات" : "All Governorates", "all"));
    for (const c of cities) citySelect.add(new Option(c.name_en, c.name_en));
  }

  if (!jobs.length) {
    showEmpty(grid, isArabic
      ? "لا توجد وظائف موثقة متاحة حاليًا."
      : "There are no verified vacancies available right now. Employers can register & verify an organization to publish vacancies.");
    const countLabel = document.getElementById("jobsCountLabel");
    if (countLabel) countLabel.textContent = isArabic ? "عرض 0 وظيفة متاحة" : "Showing 0 open positions";
    return;
  }

  grid.replaceChildren();
  const countLabel = document.getElementById("jobsCountLabel");
  if (countLabel) {
    countLabel.textContent = isArabic
      ? `عرض ${jobs.length} وظيفة متاحة`
      : `Showing ${jobs.length} open position${jobs.length === 1 ? "" : "s"}`;
  }

  for (const job of jobs) {
    const card = document.createElement("article");
    const typeLabel = {
      full_time: "Full-time",
      part_time: "Part-time",
      contract: "Contract",
      temporary: "Temporary",
      internship: "Internship",
      locum: "Locum",
    }[job.employment_type] || "";
    const city = job.city?.name_en || "";
    const specialty = job.specialty?.name_en || "";
    const sector = /lab/i.test(specialty) ? "Labs" : (specialty.split(" ")[0] || "");
    card.dataset.jobCard = "";
    card.dataset.jobId = job.id;
    card.dataset.sector = sector;
    card.dataset.city = city;
    card.dataset.type = job.employment_type === "full_time" ? "Full-time" : "Shift-based";
    card.className = "h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-md hover:border-light-outline transition-colors duration-state-change";

    const header = document.createElement("header");
    header.className = "flex items-start justify-between gap-gutter-md";
    const headingBlock = document.createElement("div");
    headingBlock.className = "flex flex-col gap-gutter-xs";
    headingBlock.append(
      createText("h3", "font-title text-title-lg text-light-on-surface", job.title),
      createText("p", "font-body text-body-md text-light-on-surface-variant", [job.organization?.name, city].filter(Boolean).join(" • ")),
    );
    const saveButton = document.createElement("button");
    saveButton.type = "button";
    saveButton.dataset.jobSave = job.id;
    saveButton.setAttribute("aria-label", `Save ${job.title}`);
    saveButton.className = "inline-flex items-center justify-center w-10 h-10 rounded bg-light-surface-container-lowest text-light-on-surface-variant border border-light-outline-variant hover:bg-light-surface-variant hover:text-light-primary shrink-0";
    saveButton.append(createText("span", "material-symbols-outlined text-title-lg", "bookmark_border"));
    header.append(headingBlock, saveButton);

    const details = document.createElement("div");
    details.className = "flex flex-col gap-gutter-sm";
    const description = createText("p", "font-body text-body-md text-light-on-surface-variant", [typeLabel, job.experience_min != null ? `${job.experience_min}+ years experience` : ""].filter(Boolean).join(" • "));
    const meta = document.createElement("div");
    meta.className = "flex flex-wrap items-center gap-gutter-sm";
    meta.append(
      createText("span", "px-gutter-sm py-gutter-xs rounded bg-light-surface-container-low font-mono text-mono-md text-light-primary tabular-nums", job.salary_negotiable ? "Salary negotiable" : formatMoney(job.salary_min, job.salary_max, job.salary_currency)),
      createText("span", "px-gutter-sm py-gutter-xs rounded bg-light-surface-container-low font-label text-label-md text-light-on-surface-variant", `${job.vacancies} opening${job.vacancies === 1 ? "" : "s"}`),
    );
    details.append(description, meta);

    const footer = document.createElement("footer");
    footer.className = "flex items-center justify-between gap-gutter-md pt-gutter-sm border-t border-light-outline-variant";
    footer.append(createText("span", "font-label text-label-md text-light-on-surface-variant", `Posted ${formatDate(job.published_at)}`));
    const apply = document.createElement("button");
    apply.type = "button";
    apply.dataset.i18n = "applyNow";
    apply.className = "inline-flex items-center justify-center bg-light-primary text-light-on-primary px-gutter-md py-gutter-sm rounded font-label text-label-lg hover:bg-light-primary-container";
    apply.textContent = "Apply Now";
    footer.append(apply);
    card.append(header, details, footer);
    grid.append(card);
  }

  if (user) {
    const [{ data: saved, error: savedError }, { data: profileRow }] = await Promise.all([
      supabase
        .from("saved_jobs")
        .select("job_id")
        .eq("user_id", user.id)
        .in("job_id", jobs.map((job) => job.id)),
      supabase
        .from("job_seeker_profiles")
        .select("id")
        .eq("user_id", user.id)
        .maybeSingle(),
    ]);
    if (savedError) throw savedError;
    const savedIds = new Set(saved.map((row) => row.job_id));
    grid.querySelectorAll("[data-job-save]").forEach((button) => {
      if (savedIds.has(button.dataset.jobSave)) {
        button.dataset.saved = "true";
        button.firstElementChild.textContent = "bookmark";
      }
    });

    if (profileRow?.id) {
      const { data: myApps, error: appsError } = await supabase
        .from("applications")
        .select("job_id,status")
        .eq("candidate_profile_id", profileRow.id)
        .in("job_id", jobs.map((job) => job.id));
      if (appsError) throw appsError;
      const appByJobId = new Map(
        (myApps || [])
          .filter((row) => row.status !== "withdrawn")
          .map((row) => [row.job_id, row.status]),
      );
      grid.querySelectorAll("[data-job-card]").forEach((card) => {
        const appliedStatus = appByJobId.get(card.dataset.jobId);
        if (!appliedStatus) return;
        const metaRow = card.querySelector("div.flex.flex-wrap.items-center.gap-gutter-sm");
        if (metaRow && !metaRow.querySelector("[data-applied-badge]")) {
          metaRow.append(createAppliedBadge(appliedStatus));
        }
        const footerBtn = card.querySelector("footer button");
        if (footerBtn) {
          footerBtn.removeAttribute("data-i18n");
          footerBtn.className = "inline-flex items-center justify-center gap-gutter-xs bg-success-container text-on-success-container border border-light-outline-variant px-gutter-md py-gutter-sm rounded font-label text-label-lg hover:bg-light-surface-variant";
          footerBtn.textContent = "✓ Applied";
          footerBtn.onclick = (e) => {
            e.stopPropagation();
            window.location.href = `job-details.html?job=${encodeURIComponent(card.dataset.jobId)}`;
          };
        }
      });
    }
  }

  grid.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-job-save]");
    if (!button) return;
    event.preventDefault();
    event.stopPropagation();
    const activeUser = await getCurrentUser();
    if (!activeUser) {
      window.location.href = "sign-in.html";
      return;
    }
    const jobId = button.dataset.jobSave;
    const isSaved = button.dataset.saved === "true";
    const result = isSaved
      ? await supabase.from("saved_jobs").delete().eq("user_id", activeUser.id).eq("job_id", jobId)
      : await supabase.from("saved_jobs").insert({ user_id: activeUser.id, job_id: jobId });
    if (result.error) {
      feedback(result.error.message, true);
      return;
    }
    button.dataset.saved = String(!isSaved);
    button.firstElementChild.textContent = isSaved ? "bookmark_border" : "bookmark";
    feedback(isSaved ? "Job removed from saved jobs." : "Job saved to your account.");
  });
}

/* --------------------------------------------------------------------------
 * 2. JOB DETAILS & APPLY
 * -------------------------------------------------------------------------- */
async function loadJobDetails() {
  const jobId = new URLSearchParams(window.location.search).get("job");
  const submitButton = document.getElementById("submitApplicationBtn");
  if (!submitButton) return;
  const cvSelect = document.getElementById("applicationCv");
  const currentUser = await getCurrentUser();
  if (currentUser) {
    const roles = await getRoles(currentUser.id);
    syncHeaderAuth(currentUser, roles);
    const { data: profile, error: profileError } = await supabase
      .from("job_seeker_profiles")
      .select("id")
      .eq("user_id", currentUser.id)
      .maybeSingle();
    if (profileError) throw profileError;
    if (profile) {
      const { data: documents, error: documentsError } = await supabase
        .from("professional_documents")
        .select("id,original_filename")
        .eq("profile_id", profile.id)
        .eq("document_type", "cv")
        .is("deleted_at", null)
        .order("uploaded_at", { ascending: false });
      if (documentsError) throw documentsError;
      cvSelect.replaceChildren(new Option("Select an uploaded CV", ""));
      for (const document of documents) cvSelect.add(new Option(document.original_filename, document.id));
    }
  }

  if (!jobId) {
    feedback("Open a vacancy from the jobs list to view details and apply.");
    document.querySelector("main")?.setAttribute("hidden", "");
    return;
  }

  const { data: job, error } = await supabase
    .from("jobs")
    .select("id,title,description,requirements,benefits,employment_type,experience_min,experience_max,salary_min,salary_max,salary_negotiable,salary_currency,vacancies,application_deadline,organization:organizations(id,name,description),specialty:specialties(name_en),city:cities(name_en)")
    .eq("id", jobId)
    .maybeSingle();
  if (error) throw error;
  if (!job) {
    feedback("This vacancy is no longer available.", true);
    submitButton.disabled = true;
    document.querySelector("main")?.setAttribute("hidden", "");
    return;
  }

  document.querySelector("main h1").textContent = job.title;
  const locationLine = document.querySelector("main h1")?.parentElement?.querySelector("p");
  if (locationLine) locationLine.textContent = [job.organization?.name, job.city?.name_en].filter(Boolean).join(" • ");
  const attributes = document.querySelectorAll("main .grid.grid-cols-2 > div > span:last-child");
  if (attributes[0]) attributes[0].textContent = job.salary_negotiable ? "Salary negotiable" : formatMoney(job.salary_min, job.salary_max, job.salary_currency);
  if (attributes[1]) attributes[1].textContent = (job.employment_type || "").replaceAll("_", " ");
  if (attributes[2]) attributes[2].textContent = `${job.vacancies} opening${job.vacancies === 1 ? "" : "s"}`;
  if (attributes[3]) attributes[3].textContent = formatDate(job.application_deadline);
  const overview = document.querySelector('[data-i18n="secOverview"]')?.parentElement?.querySelector("p");
  if (overview) overview.textContent = job.description || "";
  const qualificationList = document.querySelector('[data-i18n="secQuals"]')?.parentElement?.querySelector("ul");
  if (qualificationList) {
    qualificationList.replaceChildren();
    for (const requirement of (job.requirements || "").split(/\r?\n/).filter(Boolean)) {
      const item = document.createElement("li");
      item.textContent = requirement;
      qualificationList.append(item);
    }
  }
  const benefits = document.querySelector('[data-i18n="secBenefits"]')?.parentElement;
  if (benefits) {
    const text = benefits.querySelector(".grid");
    if (text) text.textContent = job.benefits || "No benefits information provided.";
  }

  const markJobAsAppliedUi = (status, appliedAt) => {
    const badgeRow = document.querySelector("main section:first-of-type .flex.flex-wrap.items-center.gap-gutter-sm");
    if (badgeRow && !badgeRow.querySelector("[data-applied-badge]")) {
      badgeRow.append(createAppliedBadge(status));
    }
    const headerApplyAnchor = document.querySelector('a[href="#apply-panel"]');
    if (headerApplyAnchor) {
      const span = headerApplyAnchor.querySelector("span") || headerApplyAnchor;
      span.removeAttribute("data-i18n");
      span.textContent = "✓ Applied";
      headerApplyAnchor.className = "inline-flex items-center justify-center gap-gutter-sm bg-success-container text-on-success-container px-gutter-lg py-gutter-sm rounded font-label text-label-lg";
    }
    const form = document.getElementById("applyForm");
    const banner = document.getElementById("applySuccessBanner");
    if (form) form.hidden = true;
    if (banner) {
      banner.hidden = false;
      const bodyEl = banner.querySelector(".font-body");
      if (bodyEl) {
        bodyEl.textContent = appliedAt
          ? `You already applied on ${formatDate(appliedAt)} • Status: ${status.replaceAll("_", " ")}.`
          : `Status: ${status.replaceAll("_", " ")}.`;
      }
      if (!banner.querySelector('a[href="applications.html"]')) {
        const trackLink = createText("a", "font-label text-label-md underline", "Track in My Applications →");
        trackLink.href = "applications.html";
        banner.querySelector(".flex-col")?.append(trackLink);
      }
    }
  };

  if (currentUser) {
    const { data: seekerProfile } = await supabase
      .from("job_seeker_profiles")
      .select("id")
      .eq("user_id", currentUser.id)
      .maybeSingle();
    if (seekerProfile?.id) {
      const { data: existingApp } = await supabase
        .from("applications")
        .select("id,status,applied_at")
        .eq("candidate_profile_id", seekerProfile.id)
        .eq("job_id", jobId)
        .maybeSingle();
      if (existingApp && existingApp.status !== "withdrawn") {
        markJobAsAppliedUi(existingApp.status, existingApp.applied_at);
      }
    }
  }

  // Save Role button
  const saveRoleBtn = document.getElementById("saveRoleBtn");
  if (saveRoleBtn && currentUser) {
    const { data: existingSave } = await supabase
      .from("saved_jobs")
      .select("job_id")
      .eq("user_id", currentUser.id)
      .eq("job_id", jobId)
      .maybeSingle();
    let isSaved = Boolean(existingSave);
    const updateSaveUi = () => {
      const icon = document.getElementById("saveRoleIcon");
      const text = document.getElementById("saveRoleText");
      if (icon) icon.textContent = isSaved ? "bookmark" : "bookmark_border";
      if (text) text.textContent = isSaved ? "Saved" : "Save Role";
    };
    updateSaveUi();
    saveRoleBtn.addEventListener("click", async (event) => {
      event.preventDefault();
      event.stopImmediatePropagation();
      const res = isSaved
        ? await supabase.from("saved_jobs").delete().eq("user_id", currentUser.id).eq("job_id", jobId)
        : await supabase.from("saved_jobs").insert({ user_id: currentUser.id, job_id: jobId });
      if (res.error) feedback(res.error.message, true);
      else {
        isSaved = !isSaved;
        updateSaveUi();
        feedback(isSaved ? "Job saved." : "Removed from saved jobs.");
      }
    }, { capture: true });
  }

  // Report listing button
  const reportBtn = [...document.querySelectorAll("aside button")].find((b) => /report listing/i.test(b.textContent || ""));
  reportBtn?.addEventListener("click", async () => {
    const activeUser = await getCurrentUser();
    if (!activeUser) {
      window.location.href = "sign-in.html";
      return;
    }
    const reason = window.prompt("Reason for reporting this job listing (e.g., Misleading salary, Fake listing):");
    if (!reason || !reason.trim()) return;
    const { error: repErr } = await supabase.from("reports").insert({
      reported_by: activeUser.id,
      target_type: "job",
      target_id: jobId,
      reason: reason.trim().slice(0, 100),
    });
    if (repErr) feedback(repErr.message, true);
    else feedback("Report submitted to platform moderators.");
  });

  submitButton.addEventListener("click", async (event) => {
    event.preventDefault();
    event.stopImmediatePropagation();
    const activeUser = await getCurrentUser();
    if (!activeUser) {
      window.location.href = "sign-in.html";
      return;
    }
    const { data: profile, error: profileError } = await supabase
      .from("job_seeker_profiles")
      .select("id")
      .eq("user_id", activeUser.id)
      .maybeSingle();
    if (profileError) {
      feedback(profileError.message, true);
      return;
    }
    if (!profile) {
      feedback("Complete and save your professional profile in My Profile & CV before applying.", true);
      return;
    }
    if (!cvSelect.value) {
      feedback("Upload a CV in My Profile & CV and select it before applying.", true);
      return;
    }
    const result = await supabase.from("applications").insert({
      job_id: jobId,
      candidate_profile_id: profile.id,
      cv_document_id: cvSelect.value,
      cover_letter: document.getElementById("applicationCoverLetter").value.trim() || null,
      status: "applied",
    });
    if (result.error) {
      feedback(result.error.message, true);
      return;
    }
    markJobAsAppliedUi("applied", new Date().toISOString());
    feedback("Application submitted. Track its progress from My Applications.");
  }, { capture: true });
}

/* --------------------------------------------------------------------------
 * 3. JOB SEEKER PROFILE, EXPERIENCE, EDUCATION, SKILLS & DOCUMENTS
 * -------------------------------------------------------------------------- */
function updateProfileCompletion(profile, hasSpec, expCount, eduCount, skillCount, docCount) {
  let pct = 0;
  if (profile?.first_name && profile?.last_name) pct += 20;
  if (profile?.headline) pct += 15;
  if (profile?.city_id) pct += 10;
  if (hasSpec) pct += 15;
  if (expCount > 0) pct += 15;
  if (eduCount > 0) pct += 10;
  if (skillCount > 0) pct += 5;
  if (docCount > 0) pct += 10;
  const pctEl = document.getElementById("profileCompletionPct");
  const barEl = document.getElementById("profileCompletionBar");
  if (pctEl) pctEl.textContent = `${pct}%`;
  if (barEl) barEl.style.width = `${pct}%`;
}

async function loadProfile(user) {
  const firstName = document.getElementById("profileFirstName");
  if (!firstName) return;

  const { data: loadedProfile, error } = await supabase
    .from("job_seeker_profiles")
    .select("*")
    .eq("user_id", user.id)
    .maybeSingle();
  if (error) throw error;
  let profile = loadedProfile;

  const [citiesResult, specialtiesResult] = await Promise.all([
    supabase.from("cities").select("id,name_en,name_ar").order("name_en"),
    supabase.from("specialties").select("id,name_en").order("name_en"),
  ]);
  if (citiesResult.error) throw citiesResult.error;
  if (specialtiesResult.error) throw specialtiesResult.error;

  const citySelect = document.getElementById("profileCity");
  const specialtySelect = document.getElementById("profileSpecialty");
  for (const city of citiesResult.data) citySelect.add(new Option(city.name_en, city.id));
  for (const specialty of specialtiesResult.data) specialtySelect.add(new Option(specialty.name_en, specialty.id));

  let hasSpec = false;
  if (profile) {
    firstName.value = profile.first_name;
    document.getElementById("profileLastName").value = profile.last_name;
    document.getElementById("profileHeadline").value = profile.headline || "";
    document.getElementById("profileSalary").value = [profile.expected_salary_min, profile.expected_salary_max]
      .filter((amount) => amount != null)
      .map((amount) => Number(amount).toLocaleString())
      .join(" - ");
    citySelect.value = profile.city_id || "";
    document.getElementById("profileAvailability").value = profile.availability_status;
    const heading = document.querySelector("#profile h2.font-title");
    if (heading) heading.textContent = `${profile.first_name} ${profile.last_name}`;
    const subheading = heading?.parentElement?.parentElement?.querySelector("p");
    if (subheading) subheading.textContent = [profile.headline, citiesResult.data.find((city) => city.id === profile.city_id)?.name_en].filter(Boolean).join(" • ");
    const visibilityButton = document.getElementById("visibilityToggleBtn");
    const isVisible = profile.profile_visibility !== "private";
    visibilityButton.setAttribute("aria-checked", String(isVisible));
    document.getElementById("visibilityStateLabel").textContent = isVisible ? "Public" : "Private";

    const { data: primarySpecialty, error: specialtyError } = await supabase
      .from("professional_specialties")
      .select("specialty_id")
      .eq("profile_id", profile.id)
      .eq("is_primary", true)
      .maybeSingle();
    if (specialtyError) throw specialtyError;
    specialtySelect.value = primarySpecialty?.specialty_id || "";
    hasSpec = Boolean(primarySpecialty?.specialty_id);
  } else {
    firstName.value = user.user_metadata?.first_name || "";
    document.getElementById("profileLastName").value = user.user_metadata?.last_name || "";
    const heading = document.querySelector("#profile h2.font-title");
    if (heading) heading.textContent = [firstName.value, document.getElementById("profileLastName").value].filter(Boolean).join(" ") || "Your professional profile";
    const sampleSubtitle = heading?.parentElement?.parentElement?.querySelector("p");
    if (sampleSubtitle) sampleSubtitle.textContent = "";
    const visibilityButton = document.getElementById("visibilityToggleBtn");
    if (visibilityButton) {
      visibilityButton.setAttribute("aria-checked", "false");
      document.getElementById("visibilityStateLabel").textContent = "Private";
    }
  }

  const counts = await loadProfileSections(profile?.id);
  const docCount = await loadDocuments(profile?.id, user.id);
  updateProfileCompletion(profile, hasSpec, counts.expCount, counts.eduCount, counts.skillCount, docCount);

  // Toggle Experience & Education inline forms
  document.getElementById("toggleAddExpBtn")?.addEventListener("click", () => {
    const f = document.getElementById("addExperienceForm");
    if (f) f.hidden = !f.hidden;
  });
  document.getElementById("toggleAddEduBtn")?.addEventListener("click", () => {
    const f = document.getElementById("addEducationForm");
    if (f) f.hidden = !f.hidden;
  });

  // Save Work Experience
  document.getElementById("saveExpBtn")?.addEventListener("click", async () => {
    if (!profile) {
      setFeedback(document.getElementById("profileFeedback"), "Save your basic profile first.", true);
      return;
    }
    const jobTitle = document.getElementById("expTitleInput").value.trim();
    const employerName = document.getElementById("expEmployerInput").value.trim();
    const startDate = document.getElementById("expStartInput").value;
    const isCurrent = document.getElementById("expCurrentInput").checked;
    const endDate = isCurrent ? null : (document.getElementById("expEndInput").value || null);
    const description = document.getElementById("expDescInput").value.trim() || null;
    if (!jobTitle || !employerName || !startDate) {
      setFeedback(document.getElementById("profileFeedback"), "Enter job title, organization, and start date.", true);
      return;
    }
    const { error: expErr } = await supabase.from("work_experiences").insert({
      profile_id: profile.id, job_title: jobTitle, employer_name: employerName,
      start_date: startDate, end_date: endDate, is_current: isCurrent, description,
    });
    if (expErr) {
      setFeedback(document.getElementById("profileFeedback"), expErr.message, true);
      return;
    }
    document.getElementById("addExperienceForm").reset();
    document.getElementById("addExperienceForm").hidden = true;
    const c = await loadProfileSections(profile.id);
    updateProfileCompletion(profile, Boolean(specialtySelect.value), c.expCount, c.eduCount, c.skillCount, docCount);
    setFeedback(document.getElementById("profileFeedback"), "Work experience added.");
  });

  // Save Education
  document.getElementById("saveEduBtn")?.addEventListener("click", async () => {
    if (!profile) {
      setFeedback(document.getElementById("profileFeedback"), "Save your basic profile first.", true);
      return;
    }
    const degree = document.getElementById("eduDegreeInput").value.trim();
    const institution = document.getElementById("eduInstitutionInput").value.trim();
    const field = document.getElementById("eduFieldInput").value.trim() || null;
    const yearRaw = document.getElementById("eduYearInput").value;
    const gradYear = yearRaw ? Number(yearRaw) : null;
    if (!degree || !institution) {
      setFeedback(document.getElementById("profileFeedback"), "Enter degree and institution.", true);
      return;
    }
    const { error: eduErr } = await supabase.from("education").insert({
      profile_id: profile.id, degree, institution, field_of_study: field, graduation_year: gradYear,
    });
    if (eduErr) {
      setFeedback(document.getElementById("profileFeedback"), eduErr.message, true);
      return;
    }
    document.getElementById("addEducationForm").reset();
    document.getElementById("addEducationForm").hidden = true;
    const c = await loadProfileSections(profile.id);
    updateProfileCompletion(profile, Boolean(specialtySelect.value), c.expCount, c.eduCount, c.skillCount, docCount);
    setFeedback(document.getElementById("profileFeedback"), "Education added.");
  });

  // Add Clinical Skill
  document.getElementById("addSkillBtn")?.addEventListener("click", async () => {
    if (!profile) {
      setFeedback(document.getElementById("profileFeedback"), "Save your basic profile first.", true);
      return;
    }
    const skillName = document.getElementById("newSkillInput").value.trim();
    if (!skillName) return;
    let { data: skillRow } = await supabase.from("skills").select("id,name").ilike("name", skillName).maybeSingle();
    if (!skillRow) {
      const inserted = await supabase.from("skills").insert({ name: skillName }).select("id,name").single();
      if (inserted.error) {
        setFeedback(document.getElementById("profileFeedback"), inserted.error.message, true);
        return;
      }
      skillRow = inserted.data;
    }
    const link = await supabase.from("profile_skills").insert({ profile_id: profile.id, skill_id: skillRow.id });
    if (link.error && !link.error.message.includes("duplicate")) {
      setFeedback(document.getElementById("profileFeedback"), link.error.message, true);
      return;
    }
    document.getElementById("newSkillInput").value = "";
    const c = await loadProfileSections(profile.id);
    updateProfileCompletion(profile, Boolean(specialtySelect.value), c.expCount, c.eduCount, c.skillCount, docCount);
  });

  const saveButton = document.getElementById("saveProfileBtn");
  saveButton.addEventListener("click", async (event) => {
    event.preventDefault();
    event.stopImmediatePropagation();
    const first = firstName.value.trim();
    const last = document.getElementById("profileLastName").value.trim();
    if (!first || !last) {
      setFeedback(document.getElementById("profileFeedback"), "Enter your first and last name before saving.", true);
      return;
    }

    const amounts = document.getElementById("profileSalary").value.match(/\d[\d,]*/g) || [];
    const salaryMin = amounts[0] ? Number(amounts[0].replaceAll(",", "")) : null;
    const salaryMax = amounts[1] ? Number(amounts[1].replaceAll(",", "")) : salaryMin;
    const existingVisibility = document.getElementById("visibilityToggleBtn").getAttribute("aria-checked") === "true";
    const payload = {
      user_id: user.id,
      first_name: first,
      last_name: last,
      headline: document.getElementById("profileHeadline").value.trim() || null,
      city_id: citySelect.value ? Number(citySelect.value) : null,
      expected_salary_min: salaryMin,
      expected_salary_max: salaryMax,
      availability_status: document.getElementById("profileAvailability").value,
      profile_visibility: existingVisibility ? "employers_only" : "private",
    };
    const savedProfile = await supabase
      .from("job_seeker_profiles")
      .upsert(payload, { onConflict: "user_id" })
      .select("*")
      .single();
    if (savedProfile.error) {
      setFeedback(document.getElementById("profileFeedback"), savedProfile.error.message, true);
      return;
    }
    profile = savedProfile.data;
    const { error: clearError } = await supabase
      .from("professional_specialties")
      .delete()
      .eq("profile_id", savedProfile.data.id)
      .eq("is_primary", true);
    if (clearError) {
      setFeedback(document.getElementById("profileFeedback"), clearError.message, true);
      return;
    }
    if (specialtySelect.value) {
      const { error: specialtySaveError } = await supabase.from("professional_specialties").insert({
        profile_id: savedProfile.data.id,
        specialty_id: Number(specialtySelect.value),
        is_primary: true,
      });
      if (specialtySaveError) {
        setFeedback(document.getElementById("profileFeedback"), specialtySaveError.message, true);
        return;
      }
    }
    setFeedback(document.getElementById("profileFeedback"), "Profile saved.");
    const heading = document.querySelector("#profile h2.font-title");
    if (heading) heading.textContent = `${first} ${last}`;
    const subheading = heading?.parentElement?.parentElement?.querySelector("p");
    if (subheading) subheading.textContent = [payload.headline, citiesResult.data.find((c) => c.id === payload.city_id)?.name_en].filter(Boolean).join(" • ");
    const selectedSpecLabel = specialtySelect.value
      ? specialtySelect.options[specialtySelect.selectedIndex]?.text
      : "";
    updateHeaderIdentity(`${first} ${last}`, selectedSpecLabel || payload.headline || "Healthcare Professional");
    const c = await loadProfileSections(profile.id);
    updateProfileCompletion(profile, Boolean(specialtySelect.value), c.expCount, c.eduCount, c.skillCount, docCount);
  }, { capture: true });

  const visibilityButton = document.getElementById("visibilityToggleBtn");
  visibilityButton.addEventListener("click", async (event) => {
    event.preventDefault();
    event.stopImmediatePropagation();
    if (!profile) {
      setFeedback(document.getElementById("profileFeedback"), "Save your profile before changing its visibility.", true);
      return;
    }
    const nextVisible = visibilityButton.getAttribute("aria-checked") !== "true";
    const { error: updateError } = await supabase
      .from("job_seeker_profiles")
      .update({ profile_visibility: nextVisible ? "employers_only" : "private" })
      .eq("user_id", user.id);
    if (updateError) {
      feedback(updateError.message, true);
      return;
    }
    visibilityButton.setAttribute("aria-checked", String(nextVisible));
    document.getElementById("visibilityStateLabel").textContent = nextVisible ? "Public" : "Private";
    document.getElementById("visibilityDesc").textContent = nextVisible
      ? "Discoverable to verified employers"
      : "Visible only on submitted applications";
    feedback("Profile visibility updated.");
  }, { capture: true });
}

async function loadProfileSections(profileId) {
  const experienceList = document.getElementById("profileExperienceList");
  const educationList = document.getElementById("profileEducationList");
  const skillsList = document.getElementById("profileSkillsList");
  if (!experienceList || !educationList || !skillsList) return { expCount: 0, eduCount: 0, skillCount: 0 };
  if (!profileId) {
    showEmpty(experienceList, "No work experience added yet.");
    showEmpty(educationList, "No education added yet.");
    showEmpty(skillsList, "No skills added yet.");
    return { expCount: 0, eduCount: 0, skillCount: 0 };
  }
  const [experienceResult, educationResult, skillsResult] = await Promise.all([
    supabase.from("work_experiences").select("id,employer_name,job_title,description,start_date,end_date,is_current").eq("profile_id", profileId).order("start_date", { ascending: false }),
    supabase.from("education").select("id,institution,degree,field_of_study,graduation_year").eq("profile_id", profileId).order("graduation_year", { ascending: false }),
    supabase.from("profile_skills").select("skill_id,skill:skills(name)").eq("profile_id", profileId),
  ]);
  if (experienceResult.error) throw experienceResult.error;
  if (educationResult.error) throw educationResult.error;
  if (skillsResult.error) throw skillsResult.error;

  experienceList.replaceChildren();
  if (!experienceResult.data.length) {
    showEmpty(experienceList, "No work experience added yet.");
  } else {
    for (const experience of experienceResult.data) {
      const card = document.createElement("div");
      card.className = "bg-light-surface-container-low rounded p-gutter-md flex flex-col gap-gutter-xs";
      const topRow = document.createElement("div");
      topRow.className = "flex items-start justify-between gap-gutter-sm";
      topRow.append(createText("span", "font-body text-title-md text-light-on-surface", experience.job_title));
      const del = createText("button", "font-label text-label-sm text-light-error hover:underline", "Remove");
      del.type = "button";
      del.addEventListener("click", async () => {
        await supabase.from("work_experiences").delete().eq("id", experience.id);
        await loadProfileSections(profileId);
      });
      topRow.append(del);
      const end = experience.is_current ? "Present" : formatDate(experience.end_date);
      card.append(
        topRow,
        createText("span", "font-label text-label-md text-light-primary", `${experience.employer_name} • ${formatDate(experience.start_date)} – ${end}`),
      );
      if (experience.description) card.append(createText("p", "font-body text-body-md text-light-on-surface-variant", experience.description));
      experienceList.append(card);
    }
  }

  educationList.replaceChildren();
  if (!educationResult.data.length) {
    showEmpty(educationList, "No education added yet.");
  } else {
    for (const educationRecord of educationResult.data) {
      const row = document.createElement("div");
      row.className = "flex items-center justify-between gap-gutter-sm py-gutter-xs border-b border-light-outline-variant";
      const details = document.createElement("div");
      details.className = "flex flex-col";
      details.append(
        createText("span", "font-body text-title-md text-light-on-surface", educationRecord.degree),
        createText("span", "font-body text-body-md text-light-on-surface-variant", [educationRecord.field_of_study, educationRecord.institution].filter(Boolean).join(" • ")),
      );
      const right = document.createElement("div");
      right.className = "flex items-center gap-gutter-sm";
      right.append(createText("span", "font-mono text-mono-md text-light-on-surface-variant tabular-nums", educationRecord.graduation_year));
      const del = createText("button", "font-label text-label-sm text-light-error hover:underline", "✕");
      del.type = "button";
      del.addEventListener("click", async () => {
        await supabase.from("education").delete().eq("id", educationRecord.id);
        await loadProfileSections(profileId);
      });
      right.append(del);
      row.append(details, right);
      educationList.append(row);
    }
  }

  skillsList.replaceChildren();
  if (!skillsResult.data.length) {
    showEmpty(skillsList, "No skills added yet.");
  } else {
    for (const item of skillsResult.data) {
      const chip = document.createElement("span");
      chip.className = "inline-flex items-center gap-1 px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-low border border-light-outline-variant font-label text-label-md text-light-on-surface";
      chip.append(createText("span", "", item.skill?.name));
      const rm = createText("button", "text-light-on-surface-variant hover:text-light-error ml-1", "×");
      rm.type = "button";
      rm.addEventListener("click", async () => {
        await supabase.from("profile_skills").delete().eq("profile_id", profileId).eq("skill_id", item.skill_id);
        await loadProfileSections(profileId);
      });
      chip.append(rm);
      skillsList.append(chip);
    }
  }

  return {
    expCount: experienceResult.data.length,
    eduCount: educationResult.data.length,
    skillCount: skillsResult.data.length,
  };
}

async function loadDocuments(profileId, userId) {
  const uploadButton = document.getElementById("uploadCvBtn");
  const fileInput = document.getElementById("cvUploadInput");
  if (!uploadButton || !fileInput) return 0;
  if (!profileId) showEmpty(document.getElementById("cvList"), "Save your profile before uploading a CV.");
  uploadButton.addEventListener("click", () => fileInput.click());
  const licenseButton = document.getElementById("uploadLicenseBtn");
  const licenseInput = document.getElementById("licenseUploadInput");
  licenseButton?.addEventListener("click", () => licenseInput?.click());

  const uploadSelectedFile = async (input, documentType) => {
    const file = input.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setFeedback(document.getElementById("profileFeedback"), "Documents must be 5 MB or smaller.", true);
      input.value = "";
      return;
    }
    const validExtension = documentType === "cv"
      ? /\.(pdf|doc|docx)$/i.test(file.name)
      : /\.(pdf|jpg|jpeg|png)$/i.test(file.name);
    if (!validExtension) {
      setFeedback(document.getElementById("profileFeedback"), documentType === "cv" ? "Upload a PDF, DOC, or DOCX file." : "Upload a PDF, JPG, or PNG file.", true);
      input.value = "";
      return;
    }
    const { data: currentProfile, error: profileError } = await supabase
      .from("job_seeker_profiles")
      .select("id")
      .eq("user_id", userId)
      .maybeSingle();
    if (profileError) {
      setFeedback(document.getElementById("profileFeedback"), profileError.message, true);
      return;
    }
    if (!currentProfile) {
      setFeedback(document.getElementById("profileFeedback"), "Save your profile before uploading documents.", true);
      return;
    }
    const safeName = file.name.replace(/[^\w.-]/g, "_");
    const key = `${userId}/${Date.now()}-${safeName}`;
    const { error: uploadError } = await supabase.storage
      .from("medlink-private-documents")
      .upload(key, file, { upsert: false, contentType: file.type || undefined });
    if (uploadError) {
      setFeedback(document.getElementById("profileFeedback"), uploadError.message, true);
      return;
    }
    const { error: recordError } = await supabase.from("professional_documents").insert({
      profile_id: currentProfile.id,
      document_type: documentType,
      storage_key: key,
      original_filename: file.name,
    });
    if (recordError) {
      await supabase.storage.from("medlink-private-documents").remove([key]);
      setFeedback(document.getElementById("profileFeedback"), recordError.message, true);
      return;
    }
    setFeedback(document.getElementById("profileFeedback"), "Document uploaded securely.");
    input.value = "";
    await renderDocuments(currentProfile.id);
  };

  fileInput.addEventListener("change", () => uploadSelectedFile(fileInput, "cv"));
  licenseInput?.addEventListener("change", () => uploadSelectedFile(licenseInput, "professional_license"));
  if (profileId) return renderDocuments(profileId);
  showEmpty(document.getElementById("licenseList"), "Save your profile before adding licenses.");
  return 0;
}

async function renderDocuments(profileId) {
  const list = document.getElementById("cvList");
  const licenseList = document.getElementById("licenseList");
  const { data: documents, error } = await supabase
    .from("professional_documents")
    .select("id,original_filename,storage_key,uploaded_at,document_type,verification_status")
    .eq("profile_id", profileId)
    .is("deleted_at", null)
    .order("uploaded_at", { ascending: false });
  if (error) throw error;
  list.replaceChildren();
  const cvs = documents.filter((item) => item.document_type === "cv");
  const credentials = documents.filter((item) => item.document_type !== "cv");
  if (!cvs.length) addEmptyMessage(list, "No CV uploaded yet.");

  const addDocumentRow = (container, documentRecord, statusLabel) => {
    const row = document.createElement("div");
    row.className = "bg-light-surface-container-low border border-light-outline-variant rounded p-gutter-md flex items-center justify-between gap-gutter-sm";
    const details = document.createElement("div");
    details.className = "flex flex-col gap-gutter-xs min-w-0";
    details.append(createText("span", "font-label text-label-lg text-light-on-surface break-all", documentRecord.original_filename));
    if (statusLabel) details.append(createText("span", "font-label text-label-sm text-light-on-surface-variant", statusLabel));
    row.append(details);

    const actions = document.createElement("div");
    actions.className = "flex items-center gap-gutter-sm shrink-0";
    const download = document.createElement("button");
    download.type = "button";
    download.className = "font-label text-label-md text-light-primary hover:underline";
    download.textContent = "Download";
    download.addEventListener("click", async () => {
      const { data, error: urlError } = await supabase.storage
        .from("medlink-private-documents")
        .createSignedUrl(documentRecord.storage_key, 60);
      if (urlError) feedback(urlError.message, true);
      else window.open(data.signedUrl, "_blank", "noopener");
    });
    const del = document.createElement("button");
    del.type = "button";
    del.className = "font-label text-label-sm text-light-error hover:underline";
    del.textContent = "Delete";
    del.addEventListener("click", async () => {
      const { error: delErr } = await supabase.from("professional_documents").update({ deleted_at: new Date().toISOString() }).eq("id", documentRecord.id);
      if (delErr) feedback(delErr.message, true);
      else {
        await supabase.storage.from("medlink-private-documents").remove([documentRecord.storage_key]);
        await renderDocuments(profileId);
      }
    });
    actions.append(download, del);
    row.append(actions);
    container.append(row);
  };

  for (const documentRecord of cvs) addDocumentRow(list, documentRecord);
  licenseList?.replaceChildren();
  if (licenseList && !credentials.length) addEmptyMessage(licenseList, "No licenses or certificates uploaded yet.");
  for (const documentRecord of credentials) {
    addDocumentRow(licenseList, documentRecord, documentRecord.verification_status.replaceAll("_", " "));
  }
  const licenseVerified = credentials.some((item) => item.document_type === "professional_license" && item.verification_status === "approved");
  const licenseBadge = document.getElementById("profileVerificationBadge");
  if (licenseBadge) {
    const label = licenseBadge.querySelector("span:last-child");
    if (label) label.textContent = "Syndicate Verified";
    licenseBadge.hidden = !licenseVerified;
  }
  return documents.length;
}

/* --------------------------------------------------------------------------
 * 4. JOB SEEKER APPLICATIONS, INTERVIEWS, OFFERS & INVITATIONS
 * -------------------------------------------------------------------------- */
async function loadApplications(user) {
  const container = document.getElementById("applicationsList")
    || document.querySelector("#applications > div.flex.flex-col.gap-gutter-md");
  if (!container) return;

  const { data: profile, error: profileError } = await supabase
    .from("job_seeker_profiles")
    .select("id")
    .eq("user_id", user.id)
    .maybeSingle();
  if (profileError) throw profileError;

  const [{ data: savedRows, error: savedError }, appsRes, invRes] = await Promise.all([
    supabase
      .from("saved_jobs")
      .select("job_id,created_at,job:jobs(id,title,employment_type,salary_min,salary_max,salary_negotiable,salary_currency,organization:organizations(name),city:cities(name_en))")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false }),
    profile
      ? supabase
          .from("applications")
          .select("id,job_id,status,applied_at,job:jobs(title,employment_type,salary_min,salary_max,salary_currency,organization:organizations(name),city:cities(name_en)),interviews(id,interview_type,scheduled_at,location,meeting_url,candidate_response,status),job_offers(id,salary,currency,employment_type,start_date,status),application_status_history(previous_status,new_status,created_at)")
          .eq("candidate_profile_id", profile.id)
          .order("applied_at", { ascending: false })
      : Promise.resolve({ data: [], error: null }),
    profile
      ? supabase
          .from("candidate_invitations")
          .select("id,job_id,status,message,created_at,job:jobs(title,organization:organizations(name))")
          .eq("candidate_profile_id", profile.id)
          .order("created_at", { ascending: false })
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (savedError) throw savedError;
  if (appsRes.error) throw appsRes.error;
  if (invRes.error) throw invRes.error;

  const applications = appsRes.data || [];
  const invitations = invRes.data || [];
  const savedJobs = savedRows || [];
  const interviewItems = applications.flatMap((app) =>
    (app.interviews || []).map((iv) => ({
      ...iv,
      applicationId: app.id,
      jobTitle: app.job?.title || "Vacancy",
      orgName: app.job?.organization?.name || "",
    })),
  );

  const filters = [...document.querySelectorAll(".app-filter-btn")];
  const offersCount = applications.filter((app) => app.status === "offer_sent" || app.status === "offer_accepted").length;
  const activeCount = applications.filter((app) => !["offer_sent", "offer_accepted", "rejected", "withdrawn"].includes(app.status)).length;
  const tabLabels = {
    all: `All (${applications.length})`,
    active: `In Progress (${activeCount})`,
    offer: `Offers (${offersCount})`,
    interviews: `Interviews (${interviewItems.length})`,
    saved: `Saved Jobs (${savedJobs.length})`,
  };
  for (const btn of filters) {
    if (tabLabels[btn.dataset.appFilter]) btn.textContent = tabLabels[btn.dataset.appFilter];
  }
  setShellBadges({ appsCount: applications.length });

  container.replaceChildren();

  // Direct employer invitations (shown under All)
  for (const inv of invitations) {
    const invCard = document.createElement("article");
    invCard.dataset.tabCategory = "all";
    invCard.className = "bg-light-surface-container-lowest border border-light-primary rounded-md p-gutter-lg flex flex-col gap-gutter-sm";
    invCard.append(
      createText("span", "font-label text-label-sm text-light-primary", `Direct Invitation • ${inv.status}`),
      createText("h2", "font-title text-title-lg text-light-on-surface", `${inv.job?.title || "Vacancy"} — ${inv.job?.organization?.name || ""}`),
    );
    if (inv.message) invCard.append(createText("p", "font-body text-body-md text-light-on-surface-variant", inv.message));
    if (inv.status === "pending") {
      const actions = document.createElement("div");
      actions.className = "flex gap-gutter-sm";
      const acceptBtn = createText("button", "px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-md", "Accept & Apply");
      acceptBtn.type = "button";
      acceptBtn.addEventListener("click", async () => {
        await supabase.from("candidate_invitations").update({ status: "accepted" }).eq("id", inv.id);
        window.location.href = `job-details.html?job=${encodeURIComponent(inv.job_id)}`;
      });
      const decBtn = createText("button", "px-gutter-md py-gutter-xs rounded border border-light-outline-variant font-label text-label-md", "Decline");
      decBtn.type = "button";
      decBtn.addEventListener("click", async () => {
        await supabase.from("candidate_invitations").update({ status: "declined" }).eq("id", inv.id);
        await loadApplications(user);
      });
      actions.append(acceptBtn, decBtn);
      invCard.append(actions);
    }
    container.append(invCard);
  }

  // Application cards
  for (const application of applications) {
    const card = document.createElement("article");
    card.dataset.appCard = "";
    card.dataset.category = ["offer_sent", "offer_accepted"].includes(application.status)
      ? "offer"
      : ["rejected", "withdrawn"].includes(application.status)
        ? "closed"
        : "active";
    card.className = "bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md";
    const header = document.createElement("header");
    header.className = "flex flex-col sm:flex-row sm:items-start justify-between gap-gutter-md";
    const details = document.createElement("div");
    details.className = "flex flex-col gap-gutter-xs";
    details.append(
      createText("h2", "font-title text-title-lg text-light-on-surface", application.job?.title || "Vacancy"),
      createText("p", "font-body text-body-md text-light-on-surface-variant", `${application.job?.organization?.name || ""} • ${application.job?.city?.name_en || ""} • Applied ${formatDate(application.applied_at)}`),
    );
    header.append(details, createText("span", "font-mono text-mono-md text-light-primary tabular-nums", formatMoney(application.job?.salary_min, application.job?.salary_max, application.job?.salary_currency)));
    card.append(header);
    card.append(createText("p", "font-label text-label-md text-light-primary", `Status: ${application.status.replaceAll("_", " ")}`));

    const pendingIv = (application.interviews || []).find((i) => i.status === "scheduled" && i.candidate_response === "pending");
    if (pendingIv) {
      const ivBox = document.createElement("div");
      ivBox.className = "bg-light-surface-container-low rounded p-gutter-md flex flex-wrap items-center justify-between gap-gutter-sm";
      ivBox.append(createText("span", "font-body text-body-md", `Interview (${pendingIv.interview_type}) on ${formatDate(pendingIv.scheduled_at)} ${pendingIv.location || pendingIv.meeting_url || ""}`));
      const btn = createText("button", "px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-md", "Confirm Attendance");
      btn.type = "button";
      btn.addEventListener("click", async () => {
        const { error: ivErr } = await supabase.from("interviews").update({ candidate_response: "accepted" }).eq("id", pendingIv.id);
        if (ivErr) feedback(ivErr.message, true);
        else {
          feedback("Interview attendance confirmed.");
          await loadApplications(user);
        }
      });
      ivBox.append(btn);
      card.append(ivBox);
    }

    const pendingOffer = (application.job_offers || []).find((o) => o.status === "pending");
    if (pendingOffer) {
      const offBox = document.createElement("div");
      offBox.className = "bg-light-surface-container-low rounded p-gutter-md flex flex-wrap items-center justify-between gap-gutter-sm";
      offBox.append(createText("span", "font-label text-label-md", `Job Offer: ${formatMoney(pendingOffer.salary, null, pendingOffer.currency)} • Start ${formatDate(pendingOffer.start_date)}`));
      const grp = document.createElement("div");
      grp.className = "flex gap-gutter-sm";
      const acc = createText("button", "px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-md", "Accept Offer");
      acc.type = "button";
      acc.addEventListener("click", async () => {
        await supabase.from("job_offers").update({ status: "accepted" }).eq("id", pendingOffer.id);
        await supabase.from("applications").update({ status: "offer_accepted" }).eq("id", application.id);
        feedback("Offer accepted!");
        await loadApplications(user);
      });
      const dec = createText("button", "px-gutter-md py-gutter-xs rounded border border-light-outline-variant font-label text-label-md", "Decline");
      dec.type = "button";
      dec.addEventListener("click", async () => {
        await supabase.from("job_offers").update({ status: "declined" }).eq("id", pendingOffer.id);
        await supabase.from("applications").update({ status: "offer_declined" }).eq("id", application.id);
        feedback("Offer declined.");
        await loadApplications(user);
      });
      grp.append(acc, dec);
      offBox.append(grp);
      card.append(offBox);
    }

    const footer = document.createElement("footer");
    footer.className = "flex flex-wrap items-center justify-between gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant";
    const leftBtns = document.createElement("div");
    leftBtns.className = "flex flex-wrap gap-gutter-sm";

    const histPanel = document.createElement("div");
    histPanel.hidden = true;
    histPanel.className = "bg-light-surface-container-low rounded p-gutter-sm flex flex-col gap-1 text-sm";
    for (const h of (application.application_status_history || [])) {
      histPanel.append(createText("div", "text-light-on-surface-variant", `${formatDate(h.created_at)} — ${h.new_status.replaceAll("_", " ")}`));
    }
    const histBtn = createText("button", "font-label text-label-md text-light-primary hover:underline", "View History");
    histBtn.type = "button";
    histBtn.addEventListener("click", () => { histPanel.hidden = !histPanel.hidden; });
    leftBtns.append(histBtn);

    const msgBtn = createText("button", "font-label text-label-md text-light-primary hover:underline", "Message Employer");
    msgBtn.type = "button";
    msgBtn.addEventListener("click", async () => {
      const { data: convId, error: cErr } = await supabase.rpc("open_recruitment_conversation", { target_application_id: application.id });
      if (cErr) feedback(cErr.message, true);
      else window.location.href = `messages.html?conversation=${encodeURIComponent(convId)}`;
    });
    leftBtns.append(msgBtn);
    footer.append(leftBtns);

    if (!["hired", "rejected", "withdrawn"].includes(application.status)) {
      const wdBtn = createText("button", "font-label text-label-md text-light-error hover:underline", "Withdraw Application");
      wdBtn.type = "button";
      wdBtn.addEventListener("click", async () => {
        const { error: wErr } = await supabase.from("applications").update({ status: "withdrawn" }).eq("id", application.id);
        if (wErr) feedback(wErr.message, true);
        else {
          feedback("Application withdrawn.");
          await loadApplications(user);
        }
      });
      footer.append(wdBtn);
    }

    card.append(footer, histPanel);
    container.append(card);
  }

  // Interviews tab cards
  for (const iv of interviewItems) {
    const ivCard = document.createElement("article");
    ivCard.dataset.interviewCard = "";
    ivCard.className = "bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-sm";
    ivCard.append(
      createText("span", "font-label text-label-sm text-light-primary", `${iv.interview_type.replaceAll("_", " ")} Interview • ${iv.status}`),
      createText("h2", "font-title text-title-lg text-light-on-surface", `${iv.jobTitle}${iv.orgName ? ` — ${iv.orgName}` : ""}`),
      createText("p", "font-body text-body-md text-light-on-surface-variant", `${formatDate(iv.scheduled_at)} • ${iv.location || iv.meeting_url || "Details provided by employer"} • Response: ${iv.candidate_response}`),
    );
    if (iv.status === "scheduled" && iv.candidate_response === "pending") {
      const row = document.createElement("div");
      row.className = "flex gap-gutter-sm pt-gutter-xs";
      const confirmBtn = createText("button", "px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-md", "Confirm Attendance");
      confirmBtn.type = "button";
      confirmBtn.addEventListener("click", async () => {
        const { error: ivErr } = await supabase.from("interviews").update({ candidate_response: "accepted" }).eq("id", iv.id);
        if (ivErr) feedback(ivErr.message, true);
        else {
          feedback("Interview attendance confirmed.");
          await loadApplications(user);
        }
      });
      const declineBtn = createText("button", "px-gutter-md py-gutter-xs rounded border border-light-outline-variant font-label text-label-md", "Decline");
      declineBtn.type = "button";
      declineBtn.addEventListener("click", async () => {
        const { error: ivErr } = await supabase.from("interviews").update({ candidate_response: "declined" }).eq("id", iv.id);
        if (ivErr) feedback(ivErr.message, true);
        else {
          feedback("Interview declined.");
          await loadApplications(user);
        }
      });
      row.append(confirmBtn, declineBtn);
      ivCard.append(row);
    }
    container.append(ivCard);
  }

  // Saved jobs tab cards
  const appliedMap = new Map(
    applications
      .filter((app) => app.status !== "withdrawn")
      .map((app) => [app.job_id, app.status]),
  );
  for (const saved of savedJobs) {
    const job = saved.job;
    if (!job) continue;
    const appliedStatus = appliedMap.get(job.id);
    const savedCard = document.createElement("article");
    savedCard.dataset.savedCard = "";
    savedCard.className = "bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md";
    const info = document.createElement("div");
    info.className = "flex flex-col gap-gutter-xs";
    const titleRow = document.createElement("div");
    titleRow.className = "flex flex-wrap items-center gap-gutter-sm";
    titleRow.append(createText("h2", "font-title text-title-lg text-light-on-surface", job.title));
    if (appliedStatus) titleRow.append(createAppliedBadge(appliedStatus));
    info.append(
      titleRow,
      createText("p", "font-body text-body-md text-light-on-surface-variant", `${job.organization?.name || ""} • ${job.city?.name_en || ""} • ${job.salary_negotiable ? "Negotiable" : formatMoney(job.salary_min, job.salary_max, job.salary_currency)}`),
    );
    const acts = document.createElement("div");
    acts.className = "flex gap-gutter-sm shrink-0";
    const viewLink = createText(
      "a",
      appliedStatus
        ? "px-gutter-md py-gutter-xs rounded bg-success-container text-on-success-container font-label text-label-md"
        : "px-gutter-md py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-md",
      appliedStatus ? "Applied • View" : "View & Apply",
    );
    viewLink.href = `job-details.html?job=${encodeURIComponent(job.id)}`;
    const unsaveBtn = createText("button", "px-gutter-md py-gutter-xs rounded border border-light-outline-variant text-light-error font-label text-label-md", "Remove");
    unsaveBtn.type = "button";
    unsaveBtn.addEventListener("click", async () => {
      const { error: rmErr } = await supabase.from("saved_jobs").delete().eq("user_id", user.id).eq("job_id", job.id);
      if (rmErr) feedback(rmErr.message, true);
      else {
        feedback("Removed from saved jobs.");
        await loadApplications(user);
      }
    });
    acts.append(viewLink, unsaveBtn);
    savedCard.append(info, acts);
    container.append(savedCard);
  }

  const emptyNotice = document.createElement("div");
  emptyNotice.id = "appsEmptyNotice";
  emptyNotice.hidden = true;
  container.append(emptyNotice);

  const applyTab = (tab) => {
    const activeTab = ["all", "active", "offer", "interviews", "saved"].includes(tab) ? tab : "all";
    for (const b of filters) {
      const isSelected = b.dataset.appFilter === activeTab;
      b.className = isSelected
        ? "app-filter-btn px-gutter-md py-gutter-xs rounded-full bg-light-primary text-light-on-primary font-label text-label-md transition-colors duration-state-change"
        : "app-filter-btn px-gutter-md py-gutter-xs rounded-full bg-light-surface-container-low border border-light-outline-variant text-light-on-surface-variant hover:bg-light-surface-variant font-label text-label-md transition-colors duration-state-change";
    }

    const headerMeta = {
      interviews: {
        title: "Interviews",
        sub: "Review scheduled interviews, locations or meeting links, and confirm your attendance.",
      },
      saved: {
        title: "Saved Jobs",
        sub: "Review your bookmarked healthcare roles and apply when you are ready.",
      },
      default: {
        title: "My Applications",
        sub: "Track every application from submission through interview scheduling and employment offers.",
      },
    };
    const meta = headerMeta[activeTab] || headerMeta.default;
    const h1El = document.querySelector("#applications h1");
    const subEl = h1El?.nextElementSibling;
    if (h1El) h1El.textContent = meta.title;
    if (subEl) subEl.textContent = meta.sub;

    const activeNavCls = "flex items-center justify-between gap-gutter-sm px-gutter-md py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg shrink-0";
    const idleNavCls = "flex items-center gap-gutter-sm px-gutter-md py-gutter-sm rounded text-light-on-surface-variant hover:bg-light-surface-container-low font-label text-label-lg shrink-0 transition-colors duration-state-change";
    const appsLink = document.getElementById("navAppsLink");
    const savedLink = document.getElementById("navSavedLink");
    const ivLink = document.getElementById("navInterviewsLink");
    const appsBadge = document.getElementById("navAppsCount");
    const isAppsView = activeTab === "all" || activeTab === "active" || activeTab === "offer";
    if (appsLink && savedLink && ivLink) {
      appsLink.className = isAppsView
        ? activeNavCls
        : "flex items-center justify-between gap-gutter-sm px-gutter-md py-gutter-sm rounded text-light-on-surface-variant hover:bg-light-surface-container-low font-label text-label-lg shrink-0 transition-colors duration-state-change";
      savedLink.className = activeTab === "saved" ? activeNavCls : idleNavCls;
      ivLink.className = activeTab === "interviews" ? activeNavCls : idleNavCls;
      if (isAppsView) appsLink.setAttribute("aria-current", "page");
      else appsLink.removeAttribute("aria-current");
      if (activeTab === "saved") savedLink.setAttribute("aria-current", "page");
      else savedLink.removeAttribute("aria-current");
      if (activeTab === "interviews") ivLink.setAttribute("aria-current", "page");
      else ivLink.removeAttribute("aria-current");
      if (appsBadge) {
        appsBadge.className = isAppsView
          ? "inline-flex items-center justify-center min-w-6 h-6 px-gutter-sm rounded-full bg-light-primary-container text-light-on-primary font-label text-label-sm tabular-nums"
          : "inline-flex items-center justify-center min-w-6 h-6 px-gutter-sm rounded-full bg-light-surface-variant text-light-primary font-label text-label-sm tabular-nums";
      }
    }

    let visibleCount = 0;
    container.querySelectorAll("[data-tab-category='all']").forEach((el) => {
      el.hidden = activeTab !== "all";
      if (!el.hidden) visibleCount += 1;
    });
    container.querySelectorAll("[data-app-card]").forEach((card) => {
      card.hidden = !(activeTab === "all" || (activeTab === "active" && card.dataset.category === "active") || (activeTab === "offer" && card.dataset.category === "offer"));
      if (!card.hidden) visibleCount += 1;
    });
    container.querySelectorAll("[data-interview-card]").forEach((el) => {
      el.hidden = activeTab !== "interviews";
      if (!el.hidden) visibleCount += 1;
    });
    container.querySelectorAll("[data-saved-card]").forEach((el) => {
      el.hidden = activeTab !== "saved";
      if (!el.hidden) visibleCount += 1;
    });

    emptyNotice.replaceChildren();
    emptyNotice.hidden = visibleCount > 0;
    if (visibleCount === 0) {
      const emptyMessages = {
        all: profile ? "You have not applied to any jobs yet." : "Complete your professional profile before submitting applications.",
        active: "No active applications in progress.",
        offer: "No job offers received yet.",
        interviews: "No interviews scheduled yet.",
        saved: "No saved jobs yet. Browse open roles and click Save.",
      };
      addEmptyMessage(emptyNotice, emptyMessages[activeTab]);
    }
  };

  const selectTab = (nextTab) => {
    const url = new URL(window.location.href);
    if (nextTab === "all") url.searchParams.delete("tab");
    else url.searchParams.set("tab", nextTab);
    window.history.replaceState({}, "", url);
    applyTab(nextTab);
  };

  for (const button of filters) {
    button.onclick = () => selectTab(button.dataset.appFilter);
  }
  const navTabMap = [
    ["navAppsLink", "all"],
    ["navSavedLink", "saved"],
    ["navInterviewsLink", "interviews"],
  ];
  for (const [id, tabName] of navTabMap) {
    const el = document.getElementById(id);
    if (el) {
      el.onclick = (e) => {
        e.preventDefault();
        selectTab(tabName);
      };
    }
  }

  const initialTab = new URLSearchParams(window.location.search).get("tab") || "all";
  applyTab(initialTab);
}

/* --------------------------------------------------------------------------
 * 5. EMPLOYER DASHBOARD, ORG SETUP, PUBLISH VACANCY & ATS PIPELINE
 * -------------------------------------------------------------------------- */
async function loadEmployerDashboard(user) {
  const container = document.getElementById("employerApplications");
  if (!container) return;

  const [{ data: memberships, error: memberError }, { data: specs }, { data: cities }, { data: orgTypes }] = await Promise.all([
    supabase
      .from("organization_members")
      .select("organization_id,organization:organizations(id,name,verification_status,status)")
      .eq("user_id", user.id)
      .eq("status", "active"),
    supabase.from("specialties").select("id,name_en").eq("is_active", true).order("name_en"),
    supabase.from("cities").select("id,name_en").order("name_en"),
    supabase.from("organization_types").select("id,name").order("name"),
  ]);
  if (memberError) throw memberError;

  // Populate dropdowns
  const fillSelect = (id, rows, labelKey) => {
    const sel = document.getElementById(id);
    if (!sel || !rows) return;
    sel.replaceChildren();
    for (const r of rows) sel.add(new Option(r[labelKey], r.id));
  };
  fillSelect("newOrgType", orgTypes, "name");
  fillSelect("newOrgCity", cities, "name_en");
  fillSelect("jobSpecialtySelect", specs, "name_en");
  fillSelect("jobCitySelect", cities, "name_en");

  const orgSetup = document.getElementById("orgSetupSection");
  const orgCreateBox = document.getElementById("orgCreateBox");
  const orgVerifyBox = document.getElementById("orgVerifyBox");

  if (!memberships.length) {
    document.getElementById("sidebarOrgName").textContent = "No Organization";
    document.getElementById("sidebarOrgSub").textContent = "Register below";
    document.getElementById("sidebarOrgBadgeText").textContent = "Setup Needed";
    orgSetup.hidden = false;
    orgCreateBox.hidden = false;
    orgVerifyBox.hidden = true;
    showEmpty(container, "Register your healthcare organization above to create and publish vacancies.");
    const jobsList = document.getElementById("employerJobsList");
    if (jobsList) showEmpty(jobsList, "Register your organization above first.");
    document.querySelectorAll("main section.grid > div > span:last-child").forEach((value) => { value.textContent = "0"; });

    const openPublishBtn = document.getElementById("openPublishBtn");
    openPublishBtn?.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopImmediatePropagation();
      document.getElementById("publishPanel").hidden = true;
      feedback("Register your healthcare organization below before publishing a vacancy.", true);
      document.getElementById("newOrgName")?.focus();
    }, { capture: true });

    const createOrgBtn = document.getElementById("createOrgBtn");
    createOrgBtn?.addEventListener("click", async () => {
      const name = document.getElementById("newOrgName").value.trim();
      if (!name) {
        feedback("Organization name is required.", true);
        return;
      }
      createOrgBtn.disabled = true;
      const prevLabel = createOrgBtn.textContent;
      createOrgBtn.textContent = "Registering…";
      const { error: orgErr } = await supabase.rpc("create_organization_with_owner", {
        org_name: name,
        org_type_id: Number(document.getElementById("newOrgType").value),
        org_description: document.getElementById("newOrgDesc").value.trim() || null,
        org_email: document.getElementById("newOrgEmail").value.trim() || null,
        org_phone: document.getElementById("newOrgPhone").value.trim() || null,
        org_website: null,
        branch_name: "Main Branch",
        branch_city_id: Number(document.getElementById("newOrgCity").value),
        branch_address: document.getElementById("newOrgAddress").value.trim() || null,
      });
      createOrgBtn.disabled = false;
      createOrgBtn.textContent = prevLabel;
      if (orgErr) feedback(orgErr.message, true);
      else {
        feedback("Organization registered! Submit verification next to publish live jobs.");
        window.location.reload();
      }
    });
    return;
  }

  const primaryOrg = memberships[0].organization;
  const isVerifiedOrg = primaryOrg?.verification_status === "approved";
  document.getElementById("sidebarOrgName").textContent = primaryOrg?.name || "Organization";
  document.getElementById("sidebarOrgSub").textContent = `Status: ${primaryOrg?.verification_status || "unverified"}`;
  document.getElementById("sidebarOrgBadgeText").textContent = isVerifiedOrg ? "Verified" : (primaryOrg?.verification_status || "Unverified");
  const badgeEl = document.getElementById("sidebarOrgBadge");
  if (badgeEl) {
    badgeEl.className = isVerifiedOrg
      ? "inline-flex items-center gap-gutter-xs bg-success-container text-on-success-container px-gutter-sm py-gutter-xs rounded-full font-label text-label-sm shrink-0"
      : "inline-flex items-center gap-gutter-xs bg-warning-container text-on-warning-container px-gutter-sm py-gutter-xs rounded-full font-label text-label-sm shrink-0";
  }

  if (!isVerifiedOrg) {
    orgSetup.hidden = false;
    orgCreateBox.hidden = true;
    orgVerifyBox.hidden = false;
    if (primaryOrg?.verification_status === "pending") {
      document.getElementById("orgVerifyStatusText").textContent = "Your verification request is currently pending administrator review. You can save draft vacancies now.";
      document.getElementById("orgVerifyForm").hidden = true;
    } else {
      document.getElementById("submitOrgVerifyBtn")?.addEventListener("click", async () => {
        const notes = document.getElementById("orgVerifyNotes").value.trim();
        const file = document.getElementById("orgVerifyFile").files?.[0];
        let storageKey = null;
        let fileName = null;
        if (file) {
          storageKey = `${user.id}/org-${Date.now()}-${file.name.replace(/[^\w.-]/g, "_")}`;
          fileName = file.name;
          const up = await supabase.storage.from("medlink-private-documents").upload(storageKey, file, { upsert: false });
          if (up.error) {
            feedback(up.error.message, true);
            return;
          }
        }
        const { error: verErr } = await supabase.rpc("submit_organization_verification", {
          target_org_id: primaryOrg.id,
          doc_storage_key: storageKey,
          doc_filename: fileName,
          notes,
        });
        if (verErr) feedback(verErr.message, true);
        else {
          feedback("Verification request submitted! An administrator will review it shortly.");
          window.location.reload();
        }
      });
    }
  } else {
    orgSetup.hidden = true;
  }

  // Wire Publish / Save Draft Vacancy
  const submitVacancy = async (targetStatus) => {
    const title = document.getElementById("jobTitleInput").value.trim();
    const desc = document.getElementById("jobDescInput").value.trim();
    const reqs = document.getElementById("jobReqsInput").value.trim();
    const negotiable = document.getElementById("jobSalaryNegInput").checked;
    const salMinRaw = document.getElementById("jobSalaryMinInput").value;
    const salMaxRaw = document.getElementById("jobSalaryMaxInput").value;
    const salMin = salMinRaw !== "" ? Number(salMinRaw) : null;
    const salMax = salMaxRaw !== "" ? Number(salMaxRaw) : salMin;
    const deadlineRaw = document.getElementById("jobDeadlineInput").value;

    if (!title) {
      feedback("Job title is required.", true);
      return;
    }
    if (targetStatus === "published") {
      if (!isVerifiedOrg) {
        feedback("Your organization must be verified before publishing live jobs. Save as Draft instead.", true);
        return;
      }
      if (!desc || !reqs || (!negotiable && (salMin == null || salMax == null))) {
        feedback("Fill description, requirements, and salary (or mark negotiable) to publish.", true);
        return;
      }
    }

    const { error: jobErr } = await supabase.from("jobs").insert({
      organization_id: primaryOrg.id,
      created_by: user.id,
      title,
      specialty_id: Number(document.getElementById("jobSpecialtySelect").value),
      location_city_id: Number(document.getElementById("jobCitySelect").value),
      employment_type: document.getElementById("jobTypeSelect").value,
      experience_min: Number(document.getElementById("jobExpMinInput").value || 0),
      vacancies: Number(document.getElementById("jobVacanciesInput").value || 1),
      salary_min: negotiable ? null : salMin,
      salary_max: negotiable ? null : salMax,
      salary_negotiable: negotiable,
      salary_currency: "EGP",
      application_deadline: deadlineRaw ? new Date(deadlineRaw).toISOString() : null,
      description: desc || null,
      requirements: reqs || null,
      status: targetStatus,
      published_at: targetStatus === "published" ? new Date().toISOString() : null,
    });
    if (jobErr) {
      feedback(jobErr.message, true);
      return;
    }
    document.getElementById("publishPanel").hidden = true;
    feedback(targetStatus === "published" ? "Vacancy published!" : "Vacancy saved as draft.");
    await loadEmployerDashboard(user);
  };

  const confirmBtn = document.getElementById("confirmPublishBtn");
  const draftBtn = document.getElementById("saveDraftBtn");
  confirmBtn?.replaceWith(confirmBtn.cloneNode(true));
  draftBtn?.replaceWith(draftBtn.cloneNode(true));
  document.getElementById("confirmPublishBtn")?.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopImmediatePropagation();
    submitVacancy("published");
  }, { capture: true });
  document.getElementById("saveDraftBtn")?.addEventListener("click", (e) => {
    e.preventDefault();
    submitVacancy("draft");
  });

  const organizationIds = memberships.map((member) => member.organization_id);
  const organizationNames = memberships.map((member) => member.organization?.name).filter(Boolean);
  const { data: jobs, error: jobsError } = await supabase
    .from("jobs")
    .select("id,title,status,vacancies,organization_id,description,requirements,specialty_id,location_city_id,employment_type,experience_min,salary_min,salary_max,salary_negotiable")
    .in("organization_id", organizationIds)
    .order("created_at", { ascending: false });
  if (jobsError) throw jobsError;

  // Render Manage Vacancies list
  const jobsList = document.getElementById("employerJobsList");
  if (jobsList) {
    jobsList.replaceChildren();
    if (!jobs.length) addEmptyMessage(jobsList, "No vacancies created yet. Click Publish Vacancy to add one.");
    for (const j of jobs) {
      const row = document.createElement("div");
      row.className = "bg-light-surface-container-low rounded p-gutter-md flex flex-wrap items-center justify-between gap-gutter-sm";
      row.append(createText("div", "font-label text-label-lg", `${j.title} • ${j.status} (${j.vacancies} openings)`));
      const acts = document.createElement("div");
      acts.className = "flex gap-gutter-xs";
      if (j.status !== "published" && isVerifiedOrg) {
        const pb = createText("button", "px-gutter-sm py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-sm", "Publish");
        pb.type = "button";
        pb.addEventListener("click", async () => {
          const { error: uErr } = await supabase.from("jobs").update({ status: "published", published_at: new Date().toISOString() }).eq("id", j.id);
          if (uErr) feedback(uErr.message, true);
          else await loadEmployerDashboard(user);
        });
        acts.append(pb);
      }
      if (j.status === "published") {
        const ps = createText("button", "px-gutter-sm py-gutter-xs rounded border border-light-outline-variant font-label text-label-sm", "Pause");
        ps.type = "button";
        ps.addEventListener("click", async () => {
          await supabase.from("jobs").update({ status: "paused" }).eq("id", j.id);
          await loadEmployerDashboard(user);
        });
        acts.append(ps);
      }
      if (j.status !== "closed") {
        const cl = createText("button", "px-gutter-sm py-gutter-xs rounded border border-light-outline-variant text-light-error font-label text-label-sm", "Close");
        cl.type = "button";
        cl.addEventListener("click", async () => {
          await supabase.from("jobs").update({ status: "closed" }).eq("id", j.id);
          await loadEmployerDashboard(user);
        });
        acts.append(cl);
      }
      row.append(acts);
      jobsList.append(row);
    }
  }

  const jobIds = jobs.map((job) => job.id);
  const { data: applications, error: applicationsError } = jobIds.length
    ? await supabase
      .from("applications")
      .select("id,job_id,status,applied_at,cover_letter,job:jobs(title),candidate:job_seeker_profiles(id,first_name,last_name,headline),cv:professional_documents(storage_key,original_filename)")
      .in("job_id", jobIds)
      .order("applied_at", { ascending: false })
    : { data: [], error: null };
  if (applicationsError) throw applicationsError;

  const metrics = document.querySelectorAll("main section.grid > div > span:last-child");
  const shortlisted = applications.filter((application) => application.status === "shortlisted").length;
  const applicationIds = applications.map((application) => application.id);
  const { count: interviewsCount, error: interviewError } = applicationIds.length
    ? await supabase.from("interviews").select("id", { count: "exact", head: true }).in("application_id", applicationIds).eq("status", "scheduled")
    : { count: 0, error: null };
  if (interviewError) throw interviewError;
  [jobs.filter((job) => job.status === "published").length, applications.length, shortlisted, interviewsCount || 0]
    .forEach((value, index) => { if (metrics[index]) metrics[index].textContent = String(value); });

  const atsEl = document.getElementById("navAtsCount");
  if (atsEl) atsEl.textContent = String(applications.length);
  const jobsLabel = document.getElementById("navManageJobsLabel");
  if (jobsLabel) jobsLabel.textContent = `Manage Jobs (${jobs.length})`;

  const title = document.querySelector("#employerApplications")?.previousElementSibling?.querySelector("h1");
  if (title) title.textContent = `Applicants • ${organizationNames.join(", ")}`;
  container.replaceChildren();
  if (!applications.length) {
    addEmptyMessage(container, jobs.length ? "No applications have been received yet." : "Create a vacancy to start receiving applications.");
    return;
  }

  for (const application of applications) {
    const card = document.createElement("article");
    card.dataset.candidateCard = "";
    card.dataset.stage = application.status.replaceAll("_", " ");
    card.className = "bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-sm";
    const candName = application.candidate ? `${application.candidate.first_name} ${application.candidate.last_name}` : `Candidate ${application.id.slice(0, 6)}`;
    card.append(
      createText("h2", "font-title text-title-lg text-light-on-surface", `${candName} — ${application.job?.title || "Vacancy"}`),
      createText("p", "font-body text-body-md text-light-on-surface-variant", `${application.candidate?.headline || ""} • Status: ${application.status.replaceAll("_", " ")} • ${formatDate(application.applied_at)}`),
    );

    const actions = document.createElement("div");
    actions.className = "flex flex-wrap gap-gutter-xs pt-gutter-xs";

    if (application.cv?.storage_key) {
      const cvBtn = createText("button", "px-gutter-sm py-gutter-xs rounded border border-light-outline-variant font-label text-label-sm", "View CV");
      cvBtn.type = "button";
      cvBtn.addEventListener("click", async () => {
        const { data, error: urlErr } = await supabase.storage.from("medlink-private-documents").createSignedUrl(application.cv.storage_key, 60);
        if (urlErr) feedback(urlErr.message, true);
        else window.open(data.signedUrl, "_blank", "noopener");
      });
      actions.append(cvBtn);
    }

    const msgBtn = createText("button", "px-gutter-sm py-gutter-xs rounded border border-light-outline-variant font-label text-label-sm", "Message");
    msgBtn.type = "button";
    msgBtn.addEventListener("click", async () => {
      const { data: convId, error: cErr } = await supabase.rpc("open_recruitment_conversation", { target_application_id: application.id });
      if (cErr) feedback(cErr.message, true);
      else window.location.href = `messages.html?conversation=${encodeURIComponent(convId)}`;
    });
    actions.append(msgBtn);

    const setStage = async (nextStatus) => {
      const { error: uErr } = await supabase.from("applications").update({ status: nextStatus }).eq("id", application.id);
      if (uErr) feedback(uErr.message, true);
      else {
        feedback(`Updated to ${nextStatus.replaceAll("_", " ")}.`);
        await loadEmployerDashboard(user);
      }
    };

    if (application.status === "applied" || application.status === "under_review") {
      const slBtn = createText("button", "px-gutter-sm py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-sm", "Shortlist");
      slBtn.type = "button";
      slBtn.addEventListener("click", () => setStage("shortlisted"));
      actions.append(slBtn);
    }
    if (["applied", "under_review", "shortlisted"].includes(application.status)) {
      const ivBtn = createText("button", "px-gutter-sm py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-sm", "Schedule Interview");
      ivBtn.type = "button";
      ivBtn.addEventListener("click", async () => {
        const when = window.prompt("Interview date & time (YYYY-MM-DD HH:MM)", new Date(Date.now() + 86400000).toISOString().slice(0, 16).replace("T", " "));
        if (!when) return;
        const loc = window.prompt("Location or meeting URL", "Main Hospital, Cairo") || "";
        const { error: ivErr } = await supabase.from("interviews").insert({
          application_id: application.id,
          scheduled_by: user.id,
          interview_type: loc.startsWith("http") ? "video" : "in_person",
          scheduled_at: new Date(when).toISOString(),
          location: loc.startsWith("http") ? null : loc,
          meeting_url: loc.startsWith("http") ? loc : null,
        });
        if (ivErr) { feedback(ivErr.message, true); return; }
        await setStage("interview_scheduled");
      });
      actions.append(ivBtn);
    }
    if (["shortlisted", "interview_scheduled", "interview_completed"].includes(application.status)) {
      const offBtn = createText("button", "px-gutter-sm py-gutter-xs rounded bg-light-primary text-light-on-primary font-label text-label-sm", "Send Offer");
      offBtn.type = "button";
      offBtn.addEventListener("click", async () => {
        const sal = window.prompt("Monthly salary offer (EGP):", "25000");
        if (!sal || Number.isNaN(Number(sal))) return;
        const { error: oErr } = await supabase.from("job_offers").insert({
          application_id: application.id,
          salary: Number(sal),
          currency: "EGP",
          employment_type: "full_time",
          start_date: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
        });
        if (oErr) { feedback(oErr.message, true); return; }
        await setStage("offer_sent");
      });
      actions.append(offBtn);
    }
    if (application.status === "offer_accepted" || application.status === "offer_sent") {
      const hireBtn = createText("button", "px-gutter-sm py-gutter-xs rounded bg-success text-on-success font-label text-label-sm", "Mark Hired");
      hireBtn.type = "button";
      hireBtn.addEventListener("click", () => setStage("hired"));
      actions.append(hireBtn);
    }
    if (!["hired", "rejected", "withdrawn"].includes(application.status)) {
      const rejBtn = createText("button", "px-gutter-sm py-gutter-xs rounded border border-light-outline-variant text-light-error font-label text-label-sm", "Reject");
      rejBtn.type = "button";
      rejBtn.addEventListener("click", () => setStage("rejected"));
      actions.append(rejBtn);
    }

    card.append(actions);
    container.append(card);
  }

  const stageFilter = document.getElementById("stageFilter");
  stageFilter?.addEventListener("change", () => {
    container.querySelectorAll("[data-candidate-card]").forEach((card) => {
      card.hidden = stageFilter.value !== "all" && card.dataset.stage.toLowerCase() !== stageFilter.value.toLowerCase();
    });
  });
}

/* --------------------------------------------------------------------------
 * 6. TALENT SEARCH & DIRECT INVITATIONS
 * -------------------------------------------------------------------------- */
async function loadTalentSearch(user) {
  const results = document.getElementById("talentResults");
  if (!results) return;
  const { data: memberships, error: memberError } = await supabase
    .from("organization_members")
    .select("organization_id")
    .eq("user_id", user.id)
    .eq("status", "active");
  if (memberError) throw memberError;
  if (!memberships.length) {
    showEmpty(results, "Register your organization in the Employer Dashboard before searching and inviting candidates.");
    return;
  }
  const organizationIds = memberships.map((membership) => membership.organization_id);
  const [profilesResult, jobsResult, citiesResult] = await Promise.all([
    supabase.from("job_seeker_profiles")
      .select("id,first_name,last_name,headline,city:cities!job_seeker_profiles_city_id_fkey(name_en),expected_salary_min,expected_salary_max,salary_currency,availability_status,professional_specialties(specialty:specialties(name_en)),education(degree,institution,graduation_year),work_experiences(job_title,start_date)")
      .neq("profile_visibility", "private")
      .limit(100),
    supabase.from("jobs").select("id,title,organization_id").in("organization_id", organizationIds).eq("status", "published"),
    supabase.from("cities").select("name_en").order("name_en"),
  ]);
  if (profilesResult.error) throw profilesResult.error;
  if (jobsResult.error) throw jobsResult.error;

  const talentCity = document.getElementById("talentCity");
  if (talentCity && citiesResult.data?.length) {
    talentCity.replaceChildren(new Option("All Governorates", "all"));
    for (const c of citiesResult.data) talentCity.add(new Option(c.name_en, c.name_en));
  }

  const profiles = profilesResult.data;
  const renderResults = () => {
    const query = document.getElementById("talentQuery").value.trim().toLowerCase();
    const city = document.getElementById("talentCity").value;
    const matches = profiles.filter((profile) => {
      const specialtyText = (profile.professional_specialties || []).map((item) => item.specialty?.name_en || "").join(" ");
      const searchable = `${profile.first_name} ${profile.last_name} ${profile.headline || ""} ${specialtyText}`.toLowerCase();
      return (!query || searchable.includes(query)) && (city === "all" || profile.city?.name_en === city);
    });
    results.replaceChildren();
    if (!matches.length) {
      addEmptyMessage(results, "No visible professional profiles match your search yet.");
      return;
    }
    for (const candidate of matches) {
      const card = document.createElement("article");
      card.className = "h-full bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-md";
      const experience = candidate.work_experiences?.[0]?.job_title;
      const education = candidate.education?.[0];
      const specialty = candidate.professional_specialties?.map((item) => item.specialty?.name_en).filter(Boolean).join(", ");
      const header = document.createElement("header");
      header.className = "flex flex-col gap-gutter-xs";
      header.append(
        createText("h2", "font-title text-title-lg text-light-on-surface", `${candidate.first_name} ${candidate.last_name}`),
        createText("p", "font-body text-body-md text-light-on-surface-variant", [candidate.headline, candidate.city?.name_en].filter(Boolean).join(" • ")),
      );
      const summary = [specialty, education ? `${education.degree}${education.institution ? ` • ${education.institution}` : ""}` : "", experience].filter(Boolean).join(" • ");
      const footer = document.createElement("footer");
      footer.className = "flex flex-col gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant";
      footer.append(createText("span", "font-mono text-mono-md text-light-primary tabular-nums", formatMoney(candidate.expected_salary_min, candidate.expected_salary_max, candidate.salary_currency)));
      const actions = document.createElement("div");
      actions.className = "flex flex-wrap gap-gutter-sm";
      const save = document.createElement("button");
      save.type = "button";
      save.textContent = "Save candidate";
      save.className = "px-gutter-md py-gutter-sm rounded border border-light-outline-variant font-label text-label-md";
      save.addEventListener("click", async () => {
        const { error: saveError } = await supabase.from("saved_candidates").insert({
          organization_id: organizationIds[0],
          profile_id: candidate.id,
          saved_by: user.id,
        });
        if (saveError) feedback(saveError.message, true);
        else feedback("Candidate saved.");
      });
      actions.append(save);
      if (jobsResult.data.length) {
        const select = document.createElement("select");
        select.className = "w-full sm:w-auto min-w-0 rounded border border-light-outline-variant px-gutter-sm py-gutter-xs";
        select.add(new Option("Choose a vacancy", ""));
        for (const job of jobsResult.data) select.add(new Option(job.title, job.id));
        const invite = document.createElement("button");
        invite.type = "button";
        invite.textContent = "Invite";
        invite.className = "px-gutter-md py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-md";
        invite.addEventListener("click", async () => {
          if (!select.value) {
            feedback("Choose a vacancy before sending an invitation.", true);
            return;
          }
          const { error: inviteError } = await supabase.from("candidate_invitations").insert({
            job_id: select.value,
            candidate_profile_id: candidate.id,
            invited_by: user.id,
          });
          if (inviteError) feedback(inviteError.message, true);
          else feedback("Invitation sent.");
        });
        actions.append(select, invite);
      }
      footer.append(actions);
      card.append(header, createText("p", "font-body text-body-md text-light-on-surface-variant", summary), footer);
      results.append(card);
    }
  };
  document.getElementById("talentSearchBtn").addEventListener("click", renderResults);
  document.getElementById("talentQuery").addEventListener("input", renderResults);
  document.getElementById("talentCity").addEventListener("change", renderResults);
  renderResults();
}

/* --------------------------------------------------------------------------
 * 7. MESSAGES & NOTIFICATIONS
 * -------------------------------------------------------------------------- */
async function loadMessages(user) {
  const conversationList = document.getElementById("conversationList");
  const messageList = document.getElementById("threadMessages");
  const notifications = document.getElementById("notifList");
  if (!conversationList || !messageList || !notifications) return;

  const { data: participantRows, error: participantError } = await supabase
    .from("conversation_participants")
    .select("conversation_id")
    .eq("user_id", user.id);
  if (participantError) throw participantError;
  const conversationIds = participantRows.map((row) => row.conversation_id);
  const { data: conversations, error: conversationError } = conversationIds.length
    ? await supabase.from("conversations").select("id,application_id,invitation_id,updated_at").in("id", conversationIds).order("updated_at", { ascending: false })
    : { data: [], error: null };
  if (conversationError) throw conversationError;
  const { data: allMessages, error: messageError } = conversationIds.length
    ? await supabase.from("messages").select("id,conversation_id,sender_id,content,attachment_key,created_at").in("conversation_id", conversationIds).order("created_at")
    : { data: [], error: null };
  if (messageError) throw messageError;

  const requestedConversation = new URLSearchParams(window.location.search).get("conversation");
  const selectedConversation = conversations.some((item) => item.id === requestedConversation)
    ? requestedConversation
    : conversations[0]?.id;
  conversationList.querySelectorAll("button, p").forEach((el) => el.remove());

  if (!conversations.length) {
    conversationList.append(createText("p", "font-body text-body-md text-light-on-surface-variant", "No conversations yet."));
    messageList.replaceChildren();
    addEmptyMessage(messageList, "Messages will appear here when a conversation is opened from an application or invitation.");
    document.getElementById("sendMsgBtn").disabled = true;
    const attachBtn = document.getElementById("attachMsgBtn");
    if (attachBtn) attachBtn.disabled = true;
  } else {
    document.getElementById("sendMsgBtn").disabled = false;
    const attachBtn = document.getElementById("attachMsgBtn");
    const attachInput = document.getElementById("msgAttachmentInput");
    if (attachBtn) attachBtn.disabled = false;
    const renderThread = (conversationId) => {
      const conversation = conversations.find((item) => item.id === conversationId);
      if (!conversation) return;
      document.getElementById("threadTitle").textContent = "Recruitment conversation";
      document.getElementById("threadSubtitle").textContent = conversation.application_id
        ? `Application ${conversation.application_id.slice(0, 8)}`
        : "Candidate invitation";
      messageList.replaceChildren();
      const thread = allMessages.filter((message) => message.conversation_id === conversationId);
      if (!thread.length) addEmptyMessage(messageList, "No messages in this conversation yet.");
      for (const message of thread) {
        const outgoing = message.sender_id === user.id;
        const bubble = document.createElement("div");
        bubble.className = `${outgoing ? "self-end bg-light-primary text-light-on-primary" : "self-start bg-light-surface-container-low text-light-on-surface"} max-w-[88%] sm:max-w-prose break-words rounded-md p-gutter-md flex flex-col gap-gutter-xs`;
        if (message.content) bubble.append(createText("p", "font-body text-body-md", message.content));
        if (message.attachment_key) {
          const attBtn = createText("button", "underline text-sm text-left", "📎 Download attachment");
          attBtn.type = "button";
          attBtn.addEventListener("click", async () => {
            const { data } = await supabase.storage.from("medlink-private-documents").createSignedUrl(message.attachment_key, 60);
            if (data?.signedUrl) window.open(data.signedUrl, "_blank", "noopener");
          });
          bubble.append(attBtn);
        }
        bubble.append(createText("span", "font-mono text-mono-md opacity-75", formatDate(message.created_at)));
        messageList.append(bubble);
      }
      messageList.dataset.activeConversation = conversationId;
    };

    for (const conversation of conversations) {
      const latest = allMessages.filter((message) => message.conversation_id === conversation.id).at(-1);
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.conversationId = conversation.id;
      button.className = "text-left bg-light-surface-container-lowest border border-light-outline-variant rounded p-gutter-md flex flex-col gap-gutter-xs hover:bg-light-surface-container-low";
      button.append(
        createText("span", "font-label text-label-lg text-light-on-surface", `Conversation ${conversation.id.slice(0, 8)}`),
        createText("span", "font-body text-body-md text-light-on-surface-variant", latest?.content || "No messages"),
      );
      button.addEventListener("click", () => {
        const url = new URL(window.location.href);
        url.searchParams.set("conversation", conversation.id);
        window.history.replaceState({}, "", url);
        renderThread(conversation.id);
      });
      conversationList.append(button);
    }

    renderThread(selectedConversation);

    const sendButton = document.getElementById("sendMsgBtn");
    const sendTextMessage = async (event) => {
      event?.preventDefault();
      event?.stopImmediatePropagation();
      const content = document.getElementById("msgInput").value.trim();
      const conversationId = messageList.dataset.activeConversation;
      if (!content || !conversationId) return;
      const { data: inserted, error: sendError } = await supabase
        .from("messages")
        .insert({ conversation_id: conversationId, sender_id: user.id, content })
        .select("id,conversation_id,sender_id,content,attachment_key,created_at")
        .single();
      if (sendError) {
        feedback(sendError.message, true);
        return;
      }
      allMessages.push(inserted);
      document.getElementById("msgInput").value = "";
      renderThread(conversationId);
    };
    sendButton.addEventListener("click", sendTextMessage, { capture: true });
    document.getElementById("msgForm")?.addEventListener("submit", sendTextMessage);

    if (attachBtn && attachInput) {
      attachBtn.addEventListener("click", () => attachInput.click());
      attachInput.addEventListener("change", async () => {
        const file = attachInput.files?.[0];
        const conversationId = messageList.dataset.activeConversation;
        if (!file || !conversationId) return;
        if (file.size > 5 * 1024 * 1024) {
          feedback("Attachments must be 5 MB or smaller.", true);
          attachInput.value = "";
          return;
        }
        const safeName = file.name.replace(/[^\w.-]/g, "_");
        const key = `${user.id}/msg-${Date.now()}-${safeName}`;
        const { error: upErr } = await supabase.storage.from("medlink-private-documents").upload(key, file, { upsert: false, contentType: file.type || undefined });
        if (upErr) {
          feedback(upErr.message, true);
          attachInput.value = "";
          return;
        }
        const { data: inserted, error: msgErr } = await supabase
          .from("messages")
          .insert({ conversation_id: conversationId, sender_id: user.id, content: `Attached: ${file.name}`, attachment_key: key })
          .select("id,conversation_id,sender_id,content,attachment_key,created_at")
          .single();
        attachInput.value = "";
        if (msgErr) {
          feedback(msgErr.message, true);
          return;
        }
        allMessages.push(inserted);
        renderThread(conversationId);
      });
    }
  }

  // Report abuse button
  const reportBtn = [...document.querySelectorAll("section header button")].find((b) => /report/i.test(b.textContent || ""));
  reportBtn?.addEventListener("click", async () => {
    const convId = messageList.dataset.activeConversation;
    const targetMsg = allMessages.filter((m) => m.conversation_id === convId && m.sender_id !== user.id).at(-1);
    if (!targetMsg) {
      feedback("No incoming message to report in this thread.", true);
      return;
    }
    const reason = window.prompt("Reason for reporting abusive message:");
    if (!reason) return;
    const { error: repErr } = await supabase.from("reports").insert({
      reported_by: user.id, target_type: "message", target_id: targetMsg.id, reason: reason.trim().slice(0, 100),
    });
    if (repErr) feedback(repErr.message, true);
    else feedback("Message reported to moderators.");
  });

  const { data: notificationRows, error: notificationsError } = await supabase
    .from("notifications")
    .select("id,title,body,is_read,created_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(30);
  if (notificationsError) throw notificationsError;
  notifications.replaceChildren();
  if (!notificationRows.length) addEmptyMessage(notifications, "No notifications yet.");
  for (const notification of notificationRows) {
    const row = document.createElement("div");
    row.className = "notif-item bg-light-surface-container-low rounded p-gutter-sm flex items-start gap-gutter-sm";
    row.dataset.notificationId = notification.id;
    row.append(
      createText("span", `w-2 h-2 rounded-full mt-2 shrink-0 ${notification.is_read ? "bg-light-outline" : "bg-accent"}`, ""),
      createText("span", "font-label text-label-md text-light-on-surface", notification.title),
      createText("p", "font-body text-body-md text-light-on-surface-variant", notification.body),
    );
    notifications.append(row);
  }
  document.getElementById("markAllReadBtn").addEventListener("click", async () => {
    const { error: updateError } = await supabase.from("notifications").update({ is_read: true }).eq("user_id", user.id).eq("is_read", false);
    if (updateError) feedback(updateError.message, true);
    else {
      notifications.querySelectorAll(".notif-item span:first-child").forEach((dot) => { dot.className = "w-2 h-2 rounded-full mt-2 shrink-0 bg-light-outline"; });
      setShellBadges({ unreadCount: 0 });
      feedback("Notifications marked as read.");
    }
  });
}

/* --------------------------------------------------------------------------
 * 8. ADMIN VERIFICATION QUEUE
 * -------------------------------------------------------------------------- */
async function loadAdminVerification() {
  const queue = document.getElementById("verificationQueue");
  if (!queue) return;
  const [{ data: requests, error }, organizationCount, jobCount, profileCount, auditResult] = await Promise.all([
    supabase.from("verification_requests")
      .select("id,status,submitted_at,review_notes,organization:organizations(id,name,verification_status),documents:verification_documents(storage_key,original_filename)")
      .eq("status", "pending")
      .order("submitted_at", { ascending: true }),
    supabase.from("organizations").select("id", { count: "exact", head: true }).eq("verification_status", "approved"),
    supabase.from("jobs").select("id", { count: "exact", head: true }).eq("status", "published"),
    supabase.from("job_seeker_profiles").select("id", { count: "exact", head: true }),
    supabase.from("audit_logs").select("action,entity_type,entity_id,created_at").order("created_at", { ascending: false }).limit(10),
  ]);
  if (error) throw error;
  const metricValues = document.querySelectorAll("main section.grid > div > span:last-child");
  if (metricValues[0]) metricValues[0].textContent = String(organizationCount.count || 0);
  if (metricValues[1]) metricValues[1].textContent = String(requests.length);
  if (metricValues[2]) metricValues[2].textContent = String(jobCount.count || 0);
  if (metricValues[3]) metricValues[3].textContent = String(profileCount.count || 0);
  queue.replaceChildren();
  const pendingCount = document.getElementById("pendingCount");
  if (pendingCount) pendingCount.textContent = String(requests.length);

  if (!requests.length) {
    addEmptyMessage(queue, "There are no pending organization verification requests.");
  } else {
    for (const request of requests) {
      const card = document.createElement("article");
      card.className = "bg-light-surface-container-low border border-light-outline-variant rounded-md p-gutter-md flex flex-col md:flex-row md:items-center justify-between gap-gutter-md";
      const info = document.createElement("div");
      info.className = "flex flex-col gap-gutter-xs";
      info.append(
        createText("h2", "font-title text-title-lg text-light-on-surface", request.organization?.name || "Organization"),
        createText("p", "font-body text-body-md text-light-on-surface-variant", `Submitted ${formatDate(request.submitted_at)} • ${request.review_notes || ""}`),
      );
      if (request.documents?.length) {
        const docBtn = createText("button", "text-left underline font-label text-label-sm text-light-primary", `📎 ${request.documents[0].original_filename}`);
        docBtn.type = "button";
        docBtn.addEventListener("click", async () => {
          const { data } = await supabase.storage.from("medlink-private-documents").createSignedUrl(request.documents[0].storage_key, 60);
          if (data?.signedUrl) window.open(data.signedUrl, "_blank", "noopener");
        });
        info.append(docBtn);
      }
      const actions = document.createElement("div");
      actions.className = "flex items-center gap-gutter-sm shrink-0";
      const rejBtn = createText("button", "px-gutter-md py-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-lg text-light-error hover:bg-light-error-container", "Reject");
      rejBtn.type = "button";
      const appBtn = createText("button", "px-gutter-md py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container", "Approve Verification");
      appBtn.type = "button";

      const handleDecision = async (decision) => {
        const note = decision === "rejected" ? (window.prompt("Rejection reason (optional):") || "") : "Documents verified";
        const { error: revErr } = await supabase.rpc("review_verification_request", {
          target_request_id: request.id,
          decision,
          notes: note,
        });
        if (revErr) feedback(revErr.message, true);
        else {
          feedback(`Organization ${decision}.`);
          await loadAdminVerification();
        }
      };
      rejBtn.addEventListener("click", () => handleDecision("rejected"));
      appBtn.addEventListener("click", () => handleDecision("approved"));
      actions.append(rejBtn, appBtn);
      card.append(info, actions);
      queue.append(card);
    }
  }

  const auditBox = document.querySelector("main section:last-child > div");
  if (auditBox && auditResult.data) {
    auditBox.replaceChildren();
    if (!auditResult.data.length) addEmptyMessage(auditBox, "No audit activity yet.");
    for (const r of auditResult.data) {
      const row = document.createElement("div");
      row.className = "flex flex-wrap items-center justify-between gap-gutter-sm py-gutter-xs border-b border-light-outline-variant";
      row.append(
        createText("span", "", `${r.action} • ${r.entity_type}`),
        createText("span", "font-mono text-mono-md tabular-nums", formatDate(r.created_at)),
      );
      auditBox.append(row);
    }
  }
}

/* --------------------------------------------------------------------------
 * 9. ADMIN USERS, REPORTS & SPECIALTIES MANAGEMENT
 * -------------------------------------------------------------------------- */
let supplyDemandChartInstance = null;
let platformMixChartInstance = null;

async function loadAdminManagement() {
  const reportsContainer = document.getElementById("adminReports");
  if (!reportsContainer) return;

  const [
    usersResult,
    rolesResult,
    reportsResult,
    specialtiesResult,
    jobsListResult,
    appsListResult,
    orgsResult,
    profSpecsResult,
  ] = await Promise.all([
    supabase.from("users").select("id,email,phone,status,created_at").order("created_at", { ascending: false }).limit(500),
    supabase.from("user_roles").select("user_id,role:roles(name)"),
    supabase.from("reports").select("id,target_type,target_id,reason,description,status,created_at").in("status", ["open", "in_review"]).order("created_at", { ascending: false }),
    supabase.from("specialties").select("id,name_en,name_ar,is_active").order("name_en"),
    supabase.from("jobs").select("id,title,specialty_id,status"),
    supabase.from("applications").select("id,job_id"),
    supabase.from("organizations").select("id,verification_status"),
    supabase.from("professional_specialties").select("profile_id,specialty_id"),
  ]);
  if (usersResult.error) throw usersResult.error;
  if (rolesResult.error) throw rolesResult.error;
  if (reportsResult.error) throw reportsResult.error;
  if (specialtiesResult.error) throw specialtiesResult.error;

  const allJobs = jobsListResult.data || [];
  const publishedJobs = allJobs.filter((j) => j.status === "published");
  const allApps = appsListResult.data || [];
  const allProfSpecs = profSpecsResult.data || [];
  const specialtiesData = specialtiesResult.data || [];

  const allUsers = usersResult.data || [];
  const allRoles = rolesResult.data || [];
  const roleMap = new Map();
  for (const row of allRoles) {
    if (!roleMap.has(row.user_id)) roleMap.set(row.user_id, []);
    if (row.role?.name) roleMap.get(row.user_id).push(row.role.name);
  }

  let seekersCount = 0;
  let employersCount = 0;
  let adminsCount = 0;
  let activeCount = 0;
  let pendingCount = 0;
  let suspendedCount = 0;
  let newLast7Days = 0;
  const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;

  for (const u of allUsers) {
    const r = roleMap.get(u.id) || [];
    if (r.includes("admin")) adminsCount += 1;
    else if (r.includes("employer")) employersCount += 1;
    else seekersCount += 1;

    if (u.status === "active") activeCount += 1;
    else if (u.status === "pending") pendingCount += 1;
    else if (u.status === "suspended") suspendedCount += 1;

    if (u.created_at && new Date(u.created_at).getTime() >= sevenDaysAgo) {
      newLast7Days += 1;
    }
  }

  const setText = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = String(val);
  };
  const totalUsers = allUsers.length;
  const orgsData = orgsResult.data || [];
  const approvedOrgs = orgsData.filter((o) => o.verification_status === "approved").length;
  const activeSpecs = (specialtiesResult.data || []).filter((s) => s.is_active).length;

  setText("statTotalUsers", totalUsers);
  setText("statSeekers", seekersCount);
  setText("statEmployers", employersCount);
  setText("statPublishedJobs", publishedJobs.length);
  setText("statApplications", allApps.length);
  setText("statOrganizations", orgsData.length);

  const isArabic = document.documentElement.getAttribute("lang") === "ar";
  const updatedEl = document.getElementById("statsUpdatedAt");
  if (updatedEl) {
    const t = new Date().toLocaleTimeString(isArabic ? "ar-EG" : "en-US", { hour: "2-digit", minute: "2-digit" });
    updatedEl.textContent = isArabic ? `آخر تحديث: ${t}` : `Updated: ${t}`;
  }

  const barsContainer = document.getElementById("userStatusBars");
  if (barsContainer) {
    barsContainer.replaceChildren();
    const statuses = [
      { label: isArabic ? "نشط (Active)" : "Active", count: activeCount, color: "#15803D" },
      { label: isArabic ? "قيد التفعيل (Pending)" : "Pending", count: pendingCount, color: "#D97706" },
      { label: isArabic ? "موقوف (Suspended)" : "Suspended", count: suspendedCount, color: "#BA1A1A" },
    ];
    for (const s of statuses) {
      const pct = totalUsers > 0 ? Math.round((s.count / totalUsers) * 100) : 0;
      const item = document.createElement("div");
      item.className = "flex flex-col gap-1";
      const top = document.createElement("div");
      top.className = "flex items-center justify-between font-label text-label-md";
      top.append(
        createText("span", "text-light-on-surface", s.label),
        createText("span", "font-mono text-mono-md text-light-on-surface-variant tabular-nums", `${s.count} (${pct}%)`),
      );
      const track = document.createElement("div");
      track.className = "w-full h-2.5 rounded-full bg-light-surface-container-high overflow-hidden";
      const fill = document.createElement("div");
      fill.className = "h-full rounded-full";
      fill.style.width = `${pct}%`;
      fill.style.backgroundColor = s.color;
      track.append(fill);
      item.append(top, track);
      barsContainer.append(item);
    }
  }

  const activityContainer = document.getElementById("activitySummary");
  if (activityContainer) {
    activityContainer.replaceChildren();
    const tiles = [
      { label: isArabic ? "مستخدمون جدد (7 أيام)" : "New Users (7d)", value: newLast7Days },
      { label: isArabic ? "مؤسسات موثقة" : "Verified Orgs", value: approvedOrgs },
      { label: isArabic ? "بلاغات مفتوحة" : "Open Reports", value: (reportsResult.data || []).length },
      { label: isArabic ? "تخصصات مفعّلة" : "Active Specialties", value: activeSpecs },
      { label: isArabic ? "حسابات الإدارة" : "Admins", value: adminsCount },
    ];
    for (const tile of tiles) {
      const box = document.createElement("div");
      box.className = "bg-light-surface-container-low rounded p-gutter-sm flex flex-col gap-0.5";
      box.append(
        createText("span", "font-headline text-title-lg text-light-primary tabular-nums", String(tile.value)),
        createText("span", "font-label text-label-sm text-light-on-surface-variant", tile.label),
      );
      activityContainer.append(box);
    }
  }

  // Build supply vs demand breakdown by specialty
  const jobsBySpec = new Map();
  for (const job of publishedJobs) {
    if (job.specialty_id != null) {
      jobsBySpec.set(job.specialty_id, (jobsBySpec.get(job.specialty_id) || 0) + 1);
    }
  }
  const seekersBySpec = new Map();
  for (const ps of allProfSpecs) {
    if (ps.specialty_id != null) {
      seekersBySpec.set(ps.specialty_id, (seekersBySpec.get(ps.specialty_id) || 0) + 1);
    }
  }
  const specRows = specialtiesData
    .map((s) => ({
      id: s.id,
      label: isArabic ? s.name_ar : s.name_en,
      jobs: jobsBySpec.get(s.id) || 0,
      seekers: seekersBySpec.get(s.id) || 0,
    }))
    .filter((r) => r.jobs > 0 || r.seekers > 0)
    .sort((a, b) => (b.jobs + b.seekers) - (a.jobs + a.seekers));

  const chartRows = specRows.length > 0
    ? specRows.slice(0, 10)
    : specialtiesData.slice(0, 6).map((s) => ({
      label: isArabic ? s.name_ar : s.name_en,
      jobs: 0,
      seekers: 0,
    }));

  if (window.Chart) {
    const sdCanvas = document.getElementById("supplyDemandChart");
    if (sdCanvas) {
      if (supplyDemandChartInstance) supplyDemandChartInstance.destroy();
      supplyDemandChartInstance = new window.Chart(sdCanvas, {
        type: "bar",
        data: {
          labels: chartRows.map((r) => r.label),
          datasets: [
            {
              label: isArabic ? "الوظائف المتاحة" : "Available Jobs",
              data: chartRows.map((r) => r.jobs),
              backgroundColor: "#005454",
              borderRadius: 6,
            },
            {
              label: isArabic ? "الباحثون عن عمل" : "Job Seekers",
              data: chartRows.map((r) => r.seekers),
              backgroundColor: "#D97706",
              borderRadius: 6,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { position: "top" },
          },
          scales: {
            y: { beginAtZero: true, ticks: { precision: 0 } },
          },
        },
      });
    }

    const mixCanvas = document.getElementById("platformMixChart");
    if (mixCanvas) {
      if (platformMixChartInstance) platformMixChartInstance.destroy();
      platformMixChartInstance = new window.Chart(mixCanvas, {
        type: "doughnut",
        data: {
          labels: isArabic
            ? ["وظائف منشورة", "باحثون عن عمل", "أصحاب عمل", "طلبات التوظيف"]
            : ["Published Jobs", "Job Seekers", "Employers", "Applications"],
          datasets: [{
            data: [publishedJobs.length, seekersCount, employersCount, allApps.length],
            backgroundColor: ["#15803D", "#005454", "#904D00", "#D97706"],
            borderWidth: 2,
            borderColor: "#FFFFFF",
          }],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { position: "bottom" },
          },
        },
      });
    }
  }

  // Generate actionable decision insights straight from live data
  const insightsContainer = document.getElementById("analyticsInsights");
  if (insightsContainer) {
    insightsContainer.replaceChildren();
    const appliedJobIds = new Set(allApps.map((a) => a.job_id));
    const zeroAppJobs = publishedJobs.filter((j) => !appliedJobIds.has(j.id));
    const needsCandidates = specRows.filter((r) => r.jobs > r.seekers).sort((a, b) => (b.jobs - b.seekers) - (a.jobs - a.seekers));
    const needsJobs = specRows.filter((r) => r.seekers > r.jobs).sort((a, b) => (b.seekers - b.jobs) - (a.seekers - a.jobs));

    const insights = [];
    if (needsCandidates.length > 0) {
      const top = needsCandidates[0];
      insights.push({
        tone: "warning",
        title: isArabic ? `تخصص يحتاج إعلانات لجذب مرشحين` : "Needs Candidate Marketing",
        body: isArabic
          ? `${top.label}: ${top.jobs} وظيفة مقابل ${top.seekers} باحث عن عمل فقط. زوّد الإعلانات لهذا التخصص.`
          : `${top.label}: ${top.jobs} open jobs vs ${top.seekers} seekers. Boost ads for candidates here.`,
      });
    }
    if (needsJobs.length > 0) {
      const top = needsJobs[0];
      insights.push({
        tone: "primary",
        title: isArabic ? `فرصة لجذب مستشفيات وعيادات` : "High Candidate Supply",
        body: isArabic
          ? `${top.label}: ${top.seekers} باحث عن عمل مقابل ${top.jobs} وظيفة متاحة. استقطب جهات توظيف لهذا التخصص.`
          : `${top.label}: ${top.seekers} seekers vs ${top.jobs} open jobs. Recruit more employers in this sector.`,
      });
    }
    insights.push({
      tone: zeroAppJobs.length > 0 ? "error" : "success",
      title: isArabic ? `وظائف بدون أي متقدمين` : "Jobs With 0 Applications",
      body: isArabic
        ? zeroAppJobs.length > 0
          ? `يوجد ${zeroAppJobs.length} وظيفة منشورة لم تتلقَّ أي تقديم حتى الآن — يُنصح بترويجها أو مراجعة شروطها.`
          : `ممتاز! جميع الوظائف المنشورة تلقت تقديمات بالفعل.`
        : zeroAppJobs.length > 0
          ? `${zeroAppJobs.length} published job(s) have no applications yet — promote them or review requirements.`
          : "Great! Every published job has received applications.",
    });

    for (const ins of insights) {
      const card = document.createElement("div");
      const borderColor = ins.tone === "warning" ? "border-r-4 border-r-amber-600" : ins.tone === "error" ? "border-r-4 border-r-red-600" : ins.tone === "success" ? "border-r-4 border-r-green-600" : "border-r-4 border-r-teal-700";
      card.className = `bg-light-surface-container-low rounded-md p-gutter-md flex flex-col gap-1 border border-light-outline-variant ${borderColor}`;
      card.append(
        createText("span", "font-label text-label-md text-light-on-surface", ins.title),
        createText("p", "font-body text-body-md text-light-on-surface-variant", ins.body),
      );
      insightsContainer.append(card);
    }
  }

  reportsContainer.replaceChildren();
  if (!reportsResult.data.length) addEmptyMessage(reportsContainer, "No open reports.");
  for (const report of reportsResult.data) {
    const card = document.createElement("article");
    card.className = "bg-light-surface-container-low rounded p-gutter-md flex flex-col gap-gutter-sm";
    card.append(
      createText("span", "font-label text-label-lg text-light-on-surface", `${report.target_type}: ${report.reason}`),
      createText("p", "font-body text-body-md text-light-on-surface-variant", report.description || `Reported item ${report.target_id} • ${formatDate(report.created_at)}`),
    );
    const actions = document.createElement("div");
    actions.className = "flex flex-wrap gap-gutter-sm";
    for (const [label, status] of [["Resolve", "resolved"], ["Dismiss", "dismissed"]]) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "px-gutter-md py-gutter-xs rounded border border-light-outline-variant font-label text-label-md";
      button.textContent = label;
      button.addEventListener("click", async () => {
        const { error: updateError } = await supabase.from("reports").update({ status, reviewed_by: (await getCurrentUser()).id }).eq("id", report.id);
        if (updateError) feedback(updateError.message, true);
        else {
          card.remove();
          feedback(`Report ${status}.`);
        }
      });
      actions.append(button);
    }
    card.append(actions);
    reportsContainer.append(card);
  }
}

/* --------------------------------------------------------------------------
 * 9b. ADMIN DEDICATED USER ACCOUNTS & ROLE CONTROL
 * -------------------------------------------------------------------------- */
async function loadAdminUsers() {
  const usersContainer = document.getElementById("adminUsers");
  if (!usersContainer) return;

  const isArabic = document.documentElement.getAttribute("lang") === "ar";
  const searchInput = document.getElementById("userSearchInput");
  const roleFilter = document.getElementById("roleFilter");
  const statusFilter = document.getElementById("statusFilter");

  let allUsers = [];
  let roleMap = new Map();

  function renderUsers() {
    const q = (searchInput?.value || "").trim().toLowerCase();
    const roleVal = roleFilter?.value || "all";
    const statusVal = statusFilter?.value || "all";

    const filtered = allUsers.filter((account) => {
      const roles = roleMap.get(account.id) || [];
      const roleLabel = roles.includes("admin") ? "Admin" : roles.includes("employer") ? "Employer" : "Job Seeker";
      const hay = `${account.email || ""} ${account.phone || ""} ${account.id}`.toLowerCase();
      if (q && !hay.includes(q)) return false;
      if (roleVal !== "all" && roleLabel !== roleVal) return false;
      if (statusVal !== "all" && account.status !== statusVal) return false;
      return true;
    });

    usersContainer.replaceChildren();
    if (!filtered.length) {
      addEmptyMessage(usersContainer, isArabic ? "لا توجد حسابات مطابقة." : "No matching user accounts found.");
      return;
    }

    for (const account of filtered.slice(0, 200)) {
      const roles = roleMap.get(account.id) || [];
      const roleLabel = roles.includes("admin") ? "Admin" : roles.includes("employer") ? "Employer" : "Job Seeker";
      const row = document.createElement("div");
      row.className = "bg-light-surface-container-low border border-light-outline-variant rounded-md p-gutter-md flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm";

      const left = document.createElement("div");
      left.className = "flex flex-col gap-0.5 min-w-0";
      left.append(
        createText("span", "font-label text-label-lg text-light-on-surface truncate", account.email || account.phone || account.id),
        createText("span", "font-body text-body-md text-light-on-surface-variant", `${roleLabel} • ${account.status} • Joined ${formatDate(account.created_at)}`),
      );

      const right = document.createElement("div");
      right.className = "flex items-center gap-gutter-xs shrink-0";
      const statusBadgeClass = account.status === "active"
        ? "bg-success-container text-on-success-container"
        : account.status === "suspended"
          ? "bg-light-error-container text-light-on-error-container"
          : "bg-warning-container text-on-warning-container";
      right.append(createText("span", `px-gutter-sm py-1 rounded-full font-label text-label-sm ${statusBadgeClass}`, account.status));

      if (!roles.includes("admin")) {
        const isSusp = account.status === "suspended";
        const btn = createText("button", "px-gutter-md py-1 rounded border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-sm text-light-error hover:bg-light-error-container", isSusp ? (isArabic ? "إعادة تفعيل" : "Reactivate") : (isArabic ? "إيقاف" : "Suspend"));
        btn.type = "button";
        btn.addEventListener("click", async () => {
          const nextStatus = isSusp ? "active" : "suspended";
          const { error: uErr } = await supabase.from("users").update({ status: nextStatus }).eq("id", account.id);
          if (uErr) feedback(uErr.message, true);
          else {
            feedback(isArabic ? `تم تحديث حالة الحساب إلى ${nextStatus}.` : `User ${nextStatus}.`);
            await refreshUsers();
          }
        });
        right.append(btn);
      }

      row.append(left, right);
      usersContainer.append(row);
    }
  }

  async function refreshUsers() {
    const [usersResult, rolesResult] = await Promise.all([
      supabase.from("users").select("id,email,phone,status,created_at").order("created_at", { ascending: false }).limit(500),
      supabase.from("user_roles").select("user_id,role:roles(name)"),
    ]);
    if (usersResult.error) throw usersResult.error;
    if (rolesResult.error) throw rolesResult.error;

    allUsers = usersResult.data || [];
    roleMap = new Map();
    for (const row of rolesResult.data || []) {
      if (!roleMap.has(row.user_id)) roleMap.set(row.user_id, []);
      if (row.role?.name) roleMap.get(row.user_id).push(row.role.name);
    }

    const setVal = (id, v) => {
      const el = document.getElementById(id);
      if (el) el.textContent = String(v);
    };
    setVal("usersStatTotal", allUsers.length);
    setVal("usersStatActive", allUsers.filter((u) => u.status === "active").length);
    setVal("usersStatPending", allUsers.filter((u) => u.status === "pending").length);
    setVal("usersStatSuspended", allUsers.filter((u) => u.status === "suspended").length);
    renderUsers();
  }

  if (searchInput && !searchInput.dataset.bound) {
    searchInput.dataset.bound = "1";
    searchInput.addEventListener("input", renderUsers);
  }
  if (roleFilter && !roleFilter.dataset.bound) {
    roleFilter.dataset.bound = "1";
    roleFilter.addEventListener("change", renderUsers);
  }
  if (statusFilter && !statusFilter.dataset.bound) {
    statusFilter.dataset.bound = "1";
    statusFilter.addEventListener("change", renderUsers);
  }

  await refreshUsers();
}

/* --------------------------------------------------------------------------
 * 10. ADMIN DEDICATED MEDICAL SPECIALTIES CRUD
 * -------------------------------------------------------------------------- */
async function loadAdminSpecialties() {
  const listEl = document.getElementById("specManagerList");
  if (!listEl) return;

  const isArabic = document.documentElement.getAttribute("lang") === "ar";
  const createForm = document.getElementById("specCreateForm");
  const searchInput = document.getElementById("specSearchInput");
  const editModal = document.getElementById("editSpecModal");
  const editForm = document.getElementById("editSpecForm");
  const editId = document.getElementById("editSpecId");
  const editEn = document.getElementById("editSpecEn");
  const editAr = document.getElementById("editSpecAr");
  const editActive = document.getElementById("editSpecActive");

  let rowsCache = [];

  function renderRows() {
    const q = (searchInput?.value || "").trim().toLowerCase();
    const filtered = rowsCache.filter((s) => !q || s.name_en.toLowerCase().includes(q) || s.name_ar.toLowerCase().includes(q));
    listEl.replaceChildren();
    if (!filtered.length) {
      addEmptyMessage(listEl, isArabic ? "لا توجد تخصصات مطابقة." : "No matching specialties found.");
      return;
    }

    for (const spec of filtered) {
      const row = document.createElement("div");
      row.className = "bg-light-surface-container-low border border-light-outline-variant rounded-md p-gutter-md flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm";

      const info = document.createElement("div");
      info.className = "flex flex-col gap-0.5 min-w-0";
      info.append(
        createText("span", "font-label text-label-lg text-light-on-surface", spec.name_en),
        createText("span", "font-body text-body-md text-light-on-surface-variant", spec.name_ar),
      );

      const controls = document.createElement("div");
      controls.className = "flex flex-wrap items-center gap-gutter-xs shrink-0";

      const badge = createText(
        "span",
        `px-gutter-sm py-1 rounded-full font-label text-label-sm ${spec.is_active ? "bg-success-container text-on-success-container" : "bg-warning-container text-on-warning-container"}`,
        spec.is_active ? (isArabic ? "مفعّل" : "Active") : (isArabic ? "موقوف" : "Inactive"),
      );

      const editBtn = createText("button", "px-gutter-sm py-1 rounded border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-sm text-light-primary hover:bg-light-surface-variant", isArabic ? "تعديل" : "Edit");
      editBtn.type = "button";
      editBtn.addEventListener("click", () => {
        editId.value = String(spec.id);
        editEn.value = spec.name_en;
        editAr.value = spec.name_ar;
        editActive.checked = Boolean(spec.is_active);
        editModal.hidden = false;
      });

      const toggleBtn = createText("button", "px-gutter-sm py-1 rounded border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-sm text-light-on-surface hover:bg-light-surface-variant", spec.is_active ? (isArabic ? "إيقاف" : "Deactivate") : (isArabic ? "تفعيل" : "Activate"));
      toggleBtn.type = "button";
      toggleBtn.addEventListener("click", async () => {
        const { error } = await supabase.from("specialties").update({ is_active: !spec.is_active }).eq("id", spec.id);
        if (error) feedback(error.message, true);
        else {
          feedback(isArabic ? "تم تحديث حالة التخصص في Supabase." : "Specialty status updated in Supabase.");
          await refreshList();
        }
      });

      const delBtn = createText("button", "px-gutter-sm py-1 rounded border border-light-outline-variant bg-light-surface-container-lowest font-label text-label-sm text-light-error hover:bg-light-error-container", isArabic ? "حذف" : "Delete");
      delBtn.type = "button";
      delBtn.addEventListener("click", async () => {
        if (!window.confirm(isArabic ? `هل أنت متأكد من حذف تخصص "${spec.name_en}"؟` : `Delete specialty "${spec.name_en}"?`)) return;
        const { error } = await supabase.from("specialties").delete().eq("id", spec.id);
        if (error) {
          if (error.code === "23503") {
            feedback(isArabic ? "لا يمكن حذف هذا التخصص لأنه مرتبط بوظائف أو حسابات حالية — يمكنك إيقافه (Deactivate) بدلاً من الحذف." : "Cannot delete: specialty is linked to existing jobs or profiles. Deactivate it instead.", true);
          } else if (error.code === "42501") {
            feedback(isArabic ? "صلاحية الحذف غير مفعلة بعد في Supabase. شغّل migration: 20261224103500_grant_specialties_delete.sql" : "DELETE permission not granted yet. Run migration 20261224103500_grant_specialties_delete.sql in Supabase.", true);
          } else {
            feedback(error.message, true);
          }
        } else {
          feedback(isArabic ? "تم حذف التخصص بنجاح من Supabase." : "Specialty deleted from Supabase.");
          await refreshList();
        }
      });

      controls.append(badge, editBtn, toggleBtn, delBtn);
      row.append(info, controls);
      listEl.append(row);
    }
  }

  async function refreshList() {
    const { data, error } = await supabase.from("specialties").select("id,name_en,name_ar,is_active").order("name_en");
    if (error) {
      feedback(error.message, true);
      return;
    }
    rowsCache = data || [];
    const totalEl = document.getElementById("specTotalCount");
    const activeEl = document.getElementById("specActiveCount");
    const inactiveEl = document.getElementById("specInactiveCount");
    const activeCount = rowsCache.filter((s) => s.is_active).length;
    if (totalEl) totalEl.textContent = String(rowsCache.length);
    if (activeEl) activeEl.textContent = String(activeCount);
    if (inactiveEl) inactiveEl.textContent = String(rowsCache.length - activeCount);
    renderRows();
  }

  if (!createForm.dataset.bound) {
    createForm.dataset.bound = "1";
    createForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const nameEn = (document.getElementById("newSpecEn")?.value || "").trim();
      const nameAr = (document.getElementById("newSpecAr")?.value || "").trim();
      if (!nameEn || !nameAr) return;
      const { error } = await supabase.from("specialties").insert({ name_en: nameEn, name_ar: nameAr, is_active: true });
      if (error) {
        feedback(error.message, true);
      } else {
        createForm.reset();
        feedback(isArabic ? `تم إضافة تخصص "${nameEn}" وحفظه في Supabase.` : `Specialty "${nameEn}" added to Supabase.`);
        await refreshList();
      }
    });
  }

  if (!searchInput.dataset.bound) {
    searchInput.dataset.bound = "1";
    searchInput.addEventListener("input", renderRows);
  }

  const closeModal = () => { editModal.hidden = true; };
  document.getElementById("closeEditSpecModal")?.addEventListener("click", closeModal);
  document.getElementById("cancelEditSpecBtn")?.addEventListener("click", closeModal);

  if (!editForm.dataset.bound) {
    editForm.dataset.bound = "1";
    editForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const id = Number(editId.value);
      const nameEn = editEn.value.trim();
      const nameAr = editAr.value.trim();
      const isActive = editActive.checked;
      if (!id || !nameEn || !nameAr) return;
      const { error } = await supabase.from("specialties").update({ name_en: nameEn, name_ar: nameAr, is_active: isActive }).eq("id", id);
      if (error) {
        feedback(error.message, true);
      } else {
        closeModal();
        feedback(isArabic ? "تم حفظ تعديلات التخصص في Supabase." : "Specialty updated in Supabase.");
        await refreshList();
      }
    });
  }

  await refreshList();
}

/* --------------------------------------------------------------------------
 * INITIALIZATION
 * -------------------------------------------------------------------------- */
async function initialize() {
  if (!supabase) {
    if (page === "index.html") showEmpty(document.getElementById("jobsGrid"), "Vacancies are temporarily unavailable. Please try again later.");
    else document.querySelector("main")?.setAttribute("hidden", "");
    feedback("Service temporarily unavailable. Please try again later.", true);
    return;
  }
  try {
    if (page === "index.html") {
      await loadJobs();
      return;
    }
    if (page === "job-details.html") {
      await loadJobDetails();
      return;
    }
    const rolesByPage = {
      "profile.html": ["job_seeker", "admin"],
      "applications.html": ["job_seeker", "admin"],
      "employer-dashboard.html": ["employer", "admin"],
      "talent-search.html": ["employer", "admin"],
      "messages.html": ["job_seeker", "employer", "admin"],
      "admin-verification.html": ["admin"],
      "admin-management.html": ["admin"],
      "admin-users.html": ["admin"],
      "admin-specialties.html": ["admin"],
    };
    const allowedRoles = rolesByPage[page];
    if (allowedRoles) {
      const user = await requireRoles(allowedRoles);
      if (!user) return;
      if (page === "profile.html") await loadProfile(user);
      else if (page === "applications.html") await loadApplications(user);
      else if (page === "employer-dashboard.html") await loadEmployerDashboard(user);
      else if (page === "talent-search.html") await loadTalentSearch(user);
      else if (page === "messages.html") await loadMessages(user);
      else if (page === "admin-verification.html") await loadAdminVerification();
      else if (page === "admin-management.html") await loadAdminManagement();
      else if (page === "admin-users.html") await loadAdminUsers();
      else if (page === "admin-specialties.html") await loadAdminSpecialties();
    }
  } catch (error) {
    if (page === "index.html") showEmpty(document.getElementById("jobsGrid"), "Unable to load current vacancies.");
    else document.querySelector("main")?.setAttribute("hidden", "");
    feedback(error.message || "Unable to load data from Supabase.", true);
  }
}

initialize();
