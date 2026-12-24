import { supabase } from "../supabase-client.js";
import { feedback, formatDate, createText, addEmptyMessage } from "../core/ui.js";

async function getCurrentUser() {
  const { data, error } = await supabase.auth.getUser();
  if (error?.name === "AuthSessionMissingError") return null;
  if (error) throw error;
  return data.user;
}

/* --------------------------------------------------------------------------
 * 8. ADMIN VERIFICATION QUEUE
 * -------------------------------------------------------------------------- */
export async function loadAdminVerification() {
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

export async function loadAdminManagement() {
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
export async function loadAdminUsers() {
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
export async function loadAdminSpecialties() {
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

