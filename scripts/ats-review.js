import { supabase } from "./supabase-client.js";

const quotaBadge = document.getElementById("quotaBadge");
const quotaBadgeText = document.getElementById("quotaBadgeText");
const statusAlert = document.getElementById("statusAlert");
const authRequiredCard = document.getElementById("authRequiredCard");
const reviewFormCard = document.getElementById("reviewFormCard");
const atsForm = document.getElementById("atsForm");
const cvFileInput = document.getElementById("cvFileInput");
const extractStatus = document.getElementById("extractStatus");
const cvTextInput = document.getElementById("cvTextInput");
const jdTextInput = document.getElementById("jdTextInput");
const submitReviewBtn = document.getElementById("submitReviewBtn");
const submitBtnText = document.getElementById("submitBtnText");
const reportSection = document.getElementById("reportSection");
const historySection = document.getElementById("historySection");
const historyList = document.getElementById("historyList");
const langToggleBtn = document.getElementById("langToggleBtn");
const langToggleLabel = document.getElementById("langToggleLabel");

let currentFilename = "pasted-cv.txt";
let currentSourceType = "text";
let currentSession = null;
let extractedCvText = "";
let currentStructureMetrics = null;

if (window.pdfjsLib) {
  window.pdfjsLib.GlobalWorkerOptions.workerSrc =
    "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
}

function showAlert(message, tone = "info") {
  statusAlert.textContent = message;
  statusAlert.hidden = false;
  if (tone === "error") {
    statusAlert.className = "rounded-md p-gutter-md font-body text-body-md border border-red-200 bg-light-error-container text-light-on-error-container";
  } else if (tone === "success") {
    statusAlert.className = "rounded-md p-gutter-md font-body text-body-md border border-green-200 bg-success-container text-on-success-container";
  } else if (tone === "warning") {
    statusAlert.className = "rounded-md p-gutter-md font-body text-body-md border border-amber-200 bg-warning-container text-on-warning-container";
  } else {
    statusAlert.className = "rounded-md p-gutter-md font-body text-body-md border border-light-outline-variant bg-light-surface-container-low text-light-on-surface";
  }
}

function formatArabicDate(isoDate) {
  if (!isoDate) return "";
  try {
    return new Date(isoDate).toLocaleDateString("ar-EG", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });
  } catch {
    return isoDate.slice(0, 10);
  }
}

function escapeEl(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text != null) el.textContent = String(text);
  return el;
}

function setQuotaBadge(state, label) {
  quotaBadgeText.textContent = label;
  const icon = quotaBadge.querySelector(".material-symbols-outlined");
  if (state === "available") {
    quotaBadge.className = "inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-success-container text-on-success-container font-label text-label-md shrink-0 self-start";
    if (icon) icon.textContent = "check_circle";
  } else if (state === "used") {
    quotaBadge.className = "inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-warning-container text-on-warning-container font-label text-label-md shrink-0 self-start";
    if (icon) icon.textContent = "schedule";
  } else {
    quotaBadge.className = "inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-light-surface-variant text-light-on-surface-variant font-label text-label-md shrink-0 self-start";
    if (icon) icon.textContent = "info";
  }
}

async function syncHeaderAndNav(user) {
  const nameEl = document.getElementById("headerUserName");
  const subEl = document.getElementById("headerUserSub");
  const appsBadge = document.getElementById("navAppsCount");
  if (!user) return;

  const { data: profile } = await supabase
    .from("job_seeker_profiles")
    .select("id, first_name, last_name, headline")
    .eq("user_id", user.id)
    .maybeSingle();

  if (profile) {
    const fullName = [profile.first_name, profile.last_name].filter(Boolean).join(" ").trim();
    if (fullName && nameEl) nameEl.textContent = fullName;
    if (profile.headline && subEl) subEl.textContent = profile.headline;

    const { count } = await supabase
      .from("applications")
      .select("id", { count: "exact", head: true })
      .eq("candidate_profile_id", profile.id);
    if (appsBadge && typeof count === "number") appsBadge.textContent = String(count);
  } else if (user.email && nameEl) {
    nameEl.textContent = user.email.split("@")[0];
  }
}

function renderScoreBar(label, value, max) {
  const pct = max > 0 ? Math.max(0, Math.min(100, Math.round((value / max) * 100))) : 0;
  const row = escapeEl("div", "flex flex-col gap-1");
  const header = escapeEl("div", "flex items-center justify-between font-label text-label-md");
  header.append(
    escapeEl("span", "text-light-on-surface", label),
    escapeEl("span", "font-mono text-mono-md text-light-primary tabular-nums", `${value} / ${max}`),
  );
  const track = escapeEl("div", "w-full h-2.5 rounded-full bg-light-surface-container-high overflow-hidden");
  const bar = escapeEl("div", "h-full rounded-full transition-all", "");
  bar.style.width = `${pct}%`;
  bar.style.backgroundColor = pct >= 75 ? "#15803D" : pct >= 50 ? "#D97706" : "#BA1A1A";
  track.append(bar);
  row.append(header, track);
  return row;
}

function severityMeta(severity) {
  if (severity === "high") {
    return {
      label: "أولوية عالية",
      badgeClass: "bg-light-error-container text-light-on-error-container",
      borderClass: "border-r-4 border-r-red-600",
    };
  }
  if (severity === "low") {
    return {
      label: "ملاحظة بسيطة",
      badgeClass: "bg-light-surface-variant text-light-on-surface-variant",
      borderClass: "border-r-4 border-r-teal-700",
    };
  }
  return {
    label: "أولوية متوسطة",
    badgeClass: "bg-warning-container text-on-warning-container",
    borderClass: "border-r-4 border-r-amber-600",
  };
}

function renderReport(result, meta = {}) {
  reportSection.replaceChildren();
  reportSection.hidden = false;

  if (!result || result.is_cv === false) {
    const card = escapeEl("div", "bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-sm");
    card.append(
      escapeEl("h2", "font-title text-title-lg text-light-error", "الملف أو النص المرفوع لا يبدو كسيرة ذاتية (CV)"),
      escapeEl("p", "font-body text-body-md text-light-on-surface-variant", "تأكد إنك رافع ملف CV حقيقي بيحتوي على بيانات التواصل والخبرات والتعليم والمهارات."),
    );
    reportSection.append(card);
    return;
  }

  const score = Number(result.total_score || 0);
  const scores = result.scores || {};
  const scoreColor = score >= 75 ? "#15803D" : score >= 50 ? "#D97706" : "#BA1A1A";

  // Top Summary Card
  const hero = escapeEl("div", "bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg grid grid-cols-1 md:grid-cols-12 gap-gutter-lg items-center");
  const scoreCol = escapeEl("div", "md:col-span-4 flex flex-col items-center justify-center text-center gap-gutter-xs");
  const ring = escapeEl("div", "w-28 h-28 rounded-full flex flex-col items-center justify-center border-8", "");
  ring.style.borderColor = scoreColor;
  ring.append(
    escapeEl("span", "font-headline text-headline-md text-light-on-surface tabular-nums", String(score)),
    escapeEl("span", "font-label text-label-sm text-light-on-surface-variant", "من 100"),
  );
  scoreCol.append(ring);
  if (meta.filename) {
    scoreCol.append(escapeEl("span", "font-label text-label-sm text-light-on-surface-variant truncate max-w-full", meta.filename));
  }
  if (meta.review_month) {
    scoreCol.append(escapeEl("span", "font-label text-label-sm text-light-primary", `مراجعة شهر: ${meta.review_month.slice(0, 7)}`));
  }

  const summaryCol = escapeEl("div", "md:col-span-8 flex flex-col gap-gutter-sm");
  summaryCol.append(
    escapeEl("h2", "font-title text-title-lg text-light-on-surface", "ملخص التقييم"),
    escapeEl("p", "font-body text-body-md text-light-on-surface-variant leading-relaxed", result.summary || "—"),
  );
  hero.append(scoreCol, summaryCol);
  reportSection.append(hero);

  // Category Breakdown Card
  const breakdownCard = escapeEl("div", "bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md");
  breakdownCard.append(escapeEl("h3", "font-title text-title-md text-light-on-surface", "تفاصيل الدرجة (100 نقطة)"));
  const grid = escapeEl("div", "grid grid-cols-1 md:grid-cols-2 gap-gutter-md");
  grid.append(
    renderScoreBar("التنسيق (Format)", Number(scores.format || 0), 20),
    renderScoreBar("الهيكلة (Structure)", Number(scores.structure || 0), 15),
    renderScoreBar("الكلمات المفتاحية (Keywords)", Number(scores.keywords || 0), 25),
    renderScoreBar("الخبرات والإنجازات (Experience)", Number(scores.experience || 0), 25),
    renderScoreBar("المهارات التقنية (Skills)", Number(scores.skills || 0), 5),
    renderScoreBar("اللغة والوضوح (Language)", Number(scores.language || 0), 10),
  );
  breakdownCard.append(grid);
  reportSection.append(breakdownCard);

  // Top 3 Actions
  if (Array.isArray(result.top_3_actions) && result.top_3_actions.length > 0) {
    const actionsCard = escapeEl("div", "bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-sm");
    actionsCard.append(escapeEl("h3", "font-title text-title-md text-light-on-surface", "أهم 3 خطوات تعمَلها فورًا"));
    const ol = escapeEl("ol", "list-decimal list-inside flex flex-col gap-gutter-xs font-body text-body-md text-light-on-surface");
    result.top_3_actions.forEach((action) => ol.append(escapeEl("li", "", action)));
    actionsCard.append(ol);
    reportSection.append(actionsCard);
  }

  // Strengths & Missing Keywords
  const twoCol = escapeEl("div", "grid grid-cols-1 md:grid-cols-2 gap-gutter-lg");
  const strengthsCard = escapeEl("div", "bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-sm");
  strengthsCard.append(escapeEl("h3", "font-title text-title-md text-on-success-container", "نقاط القوة"));
  if (Array.isArray(result.strengths) && result.strengths.length > 0) {
    const ul = escapeEl("ul", "list-disc list-inside flex flex-col gap-gutter-xs font-body text-body-md text-light-on-surface");
    result.strengths.forEach((s) => ul.append(escapeEl("li", "", s)));
    strengthsCard.append(ul);
  } else {
    strengthsCard.append(escapeEl("p", "font-body text-body-md text-light-on-surface-variant", "—"));
  }

  const keywordsCard = escapeEl("div", "bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-sm");
  keywordsCard.append(escapeEl("h3", "font-title text-title-md text-light-on-surface", "كلمات مفتاحية ناقصة"));
  if (Array.isArray(result.missing_keywords) && result.missing_keywords.length > 0) {
    const chips = escapeEl("div", "flex flex-wrap gap-gutter-xs");
    result.missing_keywords.forEach((kw) => {
      chips.append(escapeEl("span", "px-gutter-sm py-1 rounded-full bg-light-surface-variant text-light-primary font-label text-label-sm", kw));
    });
    keywordsCard.append(chips);
  } else {
    keywordsCard.append(escapeEl("p", "font-body text-body-md text-light-on-surface-variant", "لا توجد كلمات مفتاحية مفقودة بارزة."));
  }
  twoCol.append(strengthsCard, keywordsCard);
  reportSection.append(twoCol);

  // Detailed Problems
  if (Array.isArray(result.problems) && result.problems.length > 0) {
    const problemsCard = escapeEl("div", "bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md");
    problemsCard.append(escapeEl("h3", "font-title text-title-md text-light-on-surface", "المشاكل التفصيلية وطريقة الحل"));

    result.problems.forEach((p) => {
      const sev = severityMeta(p.severity);
      const item = escapeEl("article", `border border-light-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-sm ${sev.borderClass}`);
      const top = escapeEl("div", "flex flex-wrap items-center gap-gutter-sm");
      top.append(escapeEl("span", `px-gutter-sm py-0.5 rounded-full font-label text-label-sm ${sev.badgeClass}`, sev.label));
      if (p.section) top.append(escapeEl("span", "font-label text-label-md text-light-on-surface", p.section));
      item.append(top);

      if (p.quote) {
        const quoteBox = escapeEl("blockquote", "bg-light-surface-container-low rounded p-gutter-sm font-mono text-mono-md text-light-on-surface-variant border border-light-outline-variant", p.quote);
        item.append(quoteBox);
      }
      if (p.problem) {
        item.append(escapeEl("p", "font-body text-body-md text-light-on-surface", `المشكلة: ${p.problem}`));
      }
      if (p.fix) {
        item.append(escapeEl("p", "font-body text-body-md text-light-primary", `الحل: ${p.fix}`));
      }
      if (p.example) {
        const exWrap = escapeEl("div", "bg-success-container/40 border border-green-200 rounded p-gutter-sm flex flex-col gap-gutter-xs");
        const exTop = escapeEl("div", "flex items-center justify-between gap-gutter-sm");
        exTop.append(escapeEl("span", "font-label text-label-sm text-on-success-container", "صياغة مقترحة:"));
        const copyBtn = escapeEl("button", "font-label text-label-sm text-light-primary hover:underline", "نسخ");
        copyBtn.type = "button";
        copyBtn.addEventListener("click", async () => {
          try {
            await navigator.clipboard.writeText(p.example);
            copyBtn.textContent = "تم النسخ ✓";
            setTimeout(() => { copyBtn.textContent = "نسخ"; }, 1800);
          } catch {
            copyBtn.textContent = "تعذر النسخ";
          }
        });
        exTop.append(copyBtn);
        const exText = escapeEl("p", "font-body text-body-md text-light-on-surface", p.example);
        exText.dir = "auto";
        exWrap.append(exTop, exText);
        item.append(exWrap);
      }
      problemsCard.append(item);
    });
    reportSection.append(problemsCard);
  }
}

function renderHistory(rows) {
  historyList.replaceChildren();
  if (!Array.isArray(rows) || rows.length === 0) {
    historySection.hidden = true;
    return;
  }
  historySection.hidden = false;
  rows.forEach((row) => {
    const btn = escapeEl("button", "w-full text-start flex flex-wrap items-center justify-between gap-gutter-sm p-gutter-md rounded border border-light-outline-variant hover:bg-light-surface-container-low transition-colors");
    btn.type = "button";
    const left = escapeEl("div", "flex flex-col gap-0.5");
    left.append(
      escapeEl("span", "font-label text-label-md text-light-on-surface", row.cv_filename || "CV Review"),
      escapeEl("span", "font-label text-label-sm text-light-on-surface-variant", `شهر: ${String(row.review_month || "").slice(0, 7)} • ${formatArabicDate(row.created_at)}`),
    );
    const right = escapeEl("span", "inline-flex items-center px-gutter-md py-1 rounded-full bg-light-surface-variant text-light-primary font-mono text-mono-md tabular-nums", row.is_cv ? `${row.total_score}/100` : "غير CV");
    btn.append(left, right);
    btn.addEventListener("click", () => {
      renderReport(row.result, { filename: row.cv_filename, review_month: row.review_month });
      reportSection.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    historyList.append(btn);
  });
}

function analyzeTextStructure(text) {
  const clean = String(text || "").trim();
  const lower = clean.toLowerCase();
  const words = clean ? clean.split(/\s+/).length : 0;
  return {
    word_count: words,
    has_email: /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i.test(clean),
    has_phone: /(\+?\d[\d\s\-()]{7,}\d)/.test(clean),
    has_linkedin: /linkedin\.com/i.test(clean),
    sections_found: {
      summary: /\b(summary|objective|profile|about me)\b|ملخص|نبذة|الهدف/i.test(lower),
      experience: /\b(experience|employment|work history|career)\b|الخبرات|الخبرة العملية|التاريخ الوظيفي/i.test(lower),
      education: /\b(education|academic|university|degree|b\.?sc|m\.?sc|mbbs|mbbch|md)\b|التعليم|المؤهل|الجامعة/i.test(lower),
      skills: /\b(skills|competencies|technical skills|tools)\b|المهارات/i.test(lower),
      certifications: /\b(certifications?|licenses?|certificates?|courses?|training)\b|الشهادات|الدورات|التراخيص/i.test(lower),
    },
    measurable_numbers_count: (clean.match(/\b\d+(\.\d+)?\s*(%|\+|k|m|years?|months?|patients?|beds?|cases?|shifts?)?/gi) || []).length,
  };
}

function renderStructureBadges(metrics) {
  const container = document.getElementById("structureBadges");
  if (!container || !metrics) return;
  container.replaceChildren();
  const badges = [];
  if (metrics.page_count != null) badges.push({ label: `${metrics.page_count} صفحة`, ok: metrics.page_count <= 2 });
  if (metrics.layout_columns === "multi") badges.push({ label: "أعمدة متعددة ⚠", ok: false });
  else if (metrics.layout_columns === "single") badges.push({ label: "عمود واحد ✓", ok: true });
  if (metrics.has_tables) badges.push({ label: "يحتوي جداول ⚠", ok: false });
  if (metrics.has_images) badges.push({ label: "يحتوي صور ⚠", ok: false });
  if (metrics.has_header_footer_text) badges.push({ label: "نص بالهيدر/الفوتر ⚠", ok: false });
  if (metrics.font_count != null) badges.push({ label: `${metrics.font_count} خطوط`, ok: metrics.font_count <= 4 });
  if (metrics.sections_found?.experience) badges.push({ label: "الخبرات ✓", ok: true });
  if (metrics.sections_found?.education) badges.push({ label: "التعليم ✓", ok: true });
  if (metrics.sections_found?.skills) badges.push({ label: "المهارات ✓", ok: true });
  if (metrics.has_email && metrics.has_phone) badges.push({ label: "التواصل ✓", ok: true });

  badges.forEach((b) => {
    const cls = b.ok
      ? "px-gutter-sm py-0.5 rounded-full bg-success-container text-on-success-container font-label text-label-sm"
      : "px-gutter-sm py-0.5 rounded-full bg-warning-container text-on-warning-container font-label text-label-sm";
    container.append(escapeEl("span", cls, b.label));
  });
}

async function extractAndAnalyzeFile(file) {
  const name = (file.name || "").toLowerCase();
  if (name.endsWith(".txt")) {
    const text = (await file.text()).trim();
    return {
      text,
      metrics: {
        file_type: "txt",
        has_selectable_text: text.length > 0,
        ...analyzeTextStructure(text),
      },
    };
  }
  if (name.endsWith(".pdf")) {
    if (!window.pdfjsLib) throw new Error("pdf_lib_missing");
    const buffer = await file.arrayBuffer();
    const pdf = await window.pdfjsLib.getDocument({ data: buffer }).promise;
    const pages = [];
    const fontSet = new Set();
    let multiColumnPages = 0;
    let headerFooterItems = 0;

    for (let i = 1; i <= pdf.numPages; i += 1) {
      const page = await pdf.getPage(i);
      const viewport = page.getViewport({ scale: 1 });
      const content = await page.getTextContent();
      const pageText = content.items.map((item) => item.str).join(" ");
      pages.push(pageText);

      const leftXs = new Set();
      const rightXs = new Set();
      for (const item of content.items) {
        if (!item.str || !item.str.trim()) continue;
        if (item.fontName) fontSet.add(item.fontName);
        const x = item.transform?.[4] ?? 0;
        const y = item.transform?.[5] ?? 0;
        if (y > viewport.height * 0.92 || y < viewport.height * 0.08) {
          headerFooterItems += 1;
        }
        if (x < viewport.width * 0.42) leftXs.add(Math.round(y / 12));
        if (x > viewport.width * 0.52) rightXs.add(Math.round(y / 12));
      }
      let overlappingRows = 0;
      for (const rowY of leftXs) {
        if (rightXs.has(rowY)) overlappingRows += 1;
      }
      if (overlappingRows >= 5) multiColumnPages += 1;
    }

    const text = pages.join("\n\n").trim();
    return {
      text,
      metrics: {
        file_type: "pdf",
        page_count: pdf.numPages,
        has_selectable_text: text.length >= 30,
        layout_columns: multiColumnPages > 0 ? "multi" : "single",
        multi_column_pages: multiColumnPages,
        font_count: fontSet.size,
        has_header_footer_text: headerFooterItems >= 2,
        ...analyzeTextStructure(text),
      },
    };
  }
  if (name.endsWith(".docx")) {
    if (!window.mammoth) throw new Error("mammoth_lib_missing");
    const buffer = await file.arrayBuffer();
    const [rawResult, htmlResult] = await Promise.all([
      window.mammoth.extractRawText({ arrayBuffer: buffer }),
      window.mammoth.convertToHtml({ arrayBuffer: buffer }),
    ]);
    const text = (rawResult.value || "").trim();
    const html = htmlResult.value || "";
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, "text/html");
    const hasTables = doc.querySelectorAll("table").length > 0;
    const hasImages = doc.querySelectorAll("img").length > 0;
    const headingCount = doc.querySelectorAll("h1,h2,h3,h4").length;
    const listItemCount = doc.querySelectorAll("li").length;
    return {
      text,
      metrics: {
        file_type: "docx",
        has_selectable_text: text.length >= 30,
        has_tables: hasTables,
        has_images: hasImages,
        heading_count: headingCount,
        list_item_count: listItemCount,
        layout_columns: hasTables ? "multi" : "single",
        ...analyzeTextStructure(text),
      },
    };
  }
  throw new Error("unsupported_format");
}

async function loadHistory(userId) {
  const { data, error } = await supabase
    .from("cv_reviews")
    .select("id, review_month, cv_filename, is_cv, total_score, result, created_at")
    .eq("user_id", userId)
    .order("review_month", { ascending: false })
    .limit(12);
  if (error) {
    console.warn("cv_reviews history load warning:", error.message);
    return [];
  }
  return data || [];
}

async function init() {
  if (!supabase) {
    setQuotaBadge("info", "غير متاح مؤقتًا");
    showAlert("الخدمة غير متاحة مؤقتًا. يرجى المحاولة لاحقًا.", "error");
    return;
  }

  const { data: sessionData } = await supabase.auth.getSession();
  currentSession = sessionData?.session || null;

  if (!currentSession?.user) {
    setQuotaBadge("info", "سجّل دخولك أولاً");
    authRequiredCard.hidden = false;
    return;
  }

  await syncHeaderAndNav(currentSession.user);

  const history = await loadHistory(currentSession.user.id);
  renderHistory(history);

  try {
    const res = await fetch("/api/ats-review", {
      headers: { Authorization: `Bearer ${currentSession.access_token}` },
    });
    const data = await res.json();

    if (!res.ok) {
      setQuotaBadge("info", "غير مفعّلة حاليًا");
      showAlert(data?.message || "خدمة مراجعة الـ CV غير مفعّلة حاليًا.", "warning");
      reviewFormCard.hidden = true;
      return;
    }

    if (data.can_review) {
      setQuotaBadge("available", "متاح مراجعة مجانية هذا الشهر");
      reviewFormCard.hidden = false;
      if (!data.ai_ready) {
        showAlert("ملاحظة: خدمة التحليل الذكي قيد التفعيل حاليًا من قِبل الإدارة.", "warning");
      }
    } else {
      const nextDate = formatArabicDate(data.next_available_at);
      setQuotaBadge("used", `تم الاستخدام • المتاح في ${nextDate}`);
      showAlert(`استخدمت مراجعتك المجانية لهذا الشهر. يمكنك عمل مراجعة جديدة في ${nextDate}.`, "warning");
      reviewFormCard.hidden = true;
      if (data.current_review?.result) {
        renderReport(data.current_review.result, {
          filename: data.current_review.cv_filename,
          review_month: data.current_review.review_month,
        });
      }
    }
  } catch (err) {
    console.warn("ATS status check failed:", err);
    setQuotaBadge("info", "تعذر التحقق");
    showAlert("تعذر الاتصال بخدمة مراجعة الـ CV الآن. حاول مرة أخرى بعد قليل.", "error");
  }
}

cvFileInput?.addEventListener("change", async () => {
  const file = cvFileInput.files?.[0];
  if (!file) return;
  if (file.size > 5 * 1024 * 1024) {
    extractStatus.textContent = "حجم الملف أكبر من 5MB";
    cvFileInput.value = "";
    return;
  }

  extractStatus.textContent = "جاري فحص الملف وبنيته...";
  try {
    const { text, metrics } = await extractAndAnalyzeFile(file);
    if (!text || text.length < 30) {
      extractedCvText = "";
      currentStructureMetrics = null;
      extractStatus.textContent = "الملف يبدو صورة ممسوحة ضوئيًا (لا يحتوي نصًا قابلًا للتحديد). ارفع PDF نصي أو استخدم اللصق اليدوي.";
      return;
    }
    // Keep extracted text in memory only (never dump raw text into visible UI)
    extractedCvText = text;
    currentStructureMetrics = metrics;
    currentFilename = file.name;
    currentSourceType = "file";
    extractStatus.textContent = "جاهز للتحليل ✓";

    const card = document.getElementById("uploadedFileCard");
    const nameEl = document.getElementById("uploadedFileName");
    const metaEl = document.getElementById("uploadedFileMeta");
    const kb = Math.max(1, Math.round(file.size / 1024));
    if (nameEl) nameEl.textContent = file.name;
    if (metaEl) metaEl.textContent = `${kb} KB • ${metrics.word_count || 0} كلمة • تم فحص البنية والمحتوى في الخلفية`;
    renderStructureBadges(metrics);
    if (card) card.hidden = false;
    const pasteDetails = document.getElementById("manualPasteDetails");
    if (pasteDetails) pasteDetails.open = false;
  } catch (err) {
    console.error("Extract error:", err);
    extractStatus.textContent = "تعذر قراءة الملف. جرّب ملف PDF/DOCX/TXT آخر.";
  }
});

document.getElementById("removeFileBtn")?.addEventListener("click", () => {
  cvFileInput.value = "";
  extractedCvText = "";
  currentStructureMetrics = null;
  currentFilename = "pasted-cv.txt";
  currentSourceType = "text";
  extractStatus.textContent = "";
  const card = document.getElementById("uploadedFileCard");
  if (card) card.hidden = true;
});

cvTextInput?.addEventListener("input", () => {
  if (!cvFileInput?.files?.length) {
    currentFilename = "pasted-cv.txt";
    currentSourceType = "text";
    currentStructureMetrics = analyzeTextStructure(cvTextInput.value);
  }
});

atsForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!currentSession?.access_token) return;

  const cvText = (currentSourceType === "file" ? extractedCvText : cvTextInput.value).trim();
  const jobDescription = jdTextInput.value.trim();

  if (cvText.length < 30) {
    showAlert("يرجى رفع ملف CV واضح أو لصق محتوى السيرة الذاتية أولاً.", "error");
    return;
  }

  submitReviewBtn.disabled = true;
  let elapsed = 0;
  submitBtnText.textContent = "جاري تحليل الـ CV...";
  showAlert("جاري تحليل البنية والمحتوى، قد يستغرق الأمر من 10 إلى 30 ثانية...", "info");
  const timerId = setInterval(() => {
    elapsed += 1;
    submitBtnText.textContent = `جاري التحليل... (${elapsed} ث)`;
  }, 1000);

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 65000);

  try {
    const res = await fetch("/api/ats-review", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${currentSession.access_token}`,
      },
      body: JSON.stringify({
        cvText,
        structureMetrics: currentStructureMetrics || analyzeTextStructure(cvText),
        jobDescription,
        filename: currentFilename,
        sourceType: currentSourceType,
      }),
      signal: controller.signal,
    });

    const rawText = await res.text();
    let data = {};
    try {
      data = rawText ? JSON.parse(rawText) : {};
    } catch {
      data = { message: "استغرق الخادم وقتًا أطول من المعتاد أو أرجع استجابة غير صالحة. لم تُستهلك محاولتك الشهرية، حاول مرة أخرى." };
    }

    if (res.status === 429) {
      const nextDate = formatArabicDate(data.next_available_at);
      setQuotaBadge("used", `تم الاستخدام • المتاح في ${nextDate}`);
      showAlert(data.message || "لقد استخدمت مراجعتك المجانية لهذا الشهر.", "warning");
      reviewFormCard.hidden = true;
      if (data.current_review?.result) {
        renderReport(data.current_review.result, {
          filename: data.current_review.cv_filename,
          review_month: data.current_review.review_month,
        });
      }
      return;
    }

    if (!res.ok) {
      showAlert(data.message || "حدث خطأ أثناء التحليل. لم تُستهلك محاولتك الشهرية.", "error");
      return;
    }

    const nextDate = formatArabicDate(data.next_available_at);
    setQuotaBadge("used", `تم الاستخدام • المتاح في ${nextDate}`);
    showAlert(`تم تحليل سيرتك الذاتية بنجاح! المراجعة التالية متاحة في ${nextDate}.`, "success");
    reviewFormCard.hidden = true;
    renderReport(data.evaluation, {
      filename: currentFilename,
      review_month: data.review_month,
    });

    const history = await loadHistory(currentSession.user.id);
    renderHistory(history);
    reportSection.scrollIntoView({ behavior: "smooth", block: "start" });
  } catch (err) {
    console.error("Submit review error:", err);
    if (err?.name === "AbortError") {
      showAlert("انتهى وقت الانتظار (65 ثانية). لم تُستهلك محاولتك الشهرية، حاول مرة أخرى.", "error");
    } else {
      showAlert("تعذر الاتصال بالخادم. لم تُستهلك محاولتك الشهرية، حاول مرة أخرى.", "error");
    }
  } finally {
    clearInterval(timerId);
    clearTimeout(timeoutId);
    submitReviewBtn.disabled = false;
    submitBtnText.textContent = "تحليل السيرة الذاتية";
  }
});

const atsI18n = {
  ar: {
    navBrowse: "تصفح الوظائف",
    navProfile: "ملفي والسيرة الذاتية",
    navAts: "مراجعة الـ CV (ATS)",
    navApps: "طلباتي",
    navSaved: "الوظائف المحفوظة",
    navInterviews: "المقابلات",
    navMessages: "الرسائل",
    pageTitle: "مراجعة السيرة الذاتية بنظام ATS",
    pageSub: "تقييم صريح ومفصّل لسيرتك الذاتية مع توصيات عملية لزيادة فرص قبولك. متاح مجانًا مرة واحدة شهريًا لكل حساب.",
    formTitle: "ابدأ مراجعة شهرك المجانية",
    formNote: "ملاحظة: يتم تحليل النص المستخرج من الملف، لذلك لن يتم الحكم على التنسيق البصري أو الخطوط.",
    uploadLabel: "ارفع ملف الـ CV (PDF أو DOCX أو TXT)",
    cvTextLabel: "أو الصق نص السيرة الذاتية مباشرة",
    jdLabel: "الوصف الوظيفي (اختياري — لمطابقة الكلمات المفتاحية بدقة أكبر)",
    quotaWarning: "بمجرد إتمام التحليل بنجاح تُستهلك مراجعتك المجانية لهذا الشهر.",
    historyTitle: "سجل المراجعات السابقة",
    toggleLabel: "English",
  },
  en: {
    navBrowse: "Browse Jobs",
    navProfile: "My Profile & CV",
    navAts: "ATS CV Review",
    navApps: "My Applications",
    navSaved: "Saved Jobs",
    navInterviews: "Interviews",
    navMessages: "Messages",
    pageTitle: "ATS Resume & CV Review",
    pageSub: "Honest, specific, actionable evaluation of your CV to improve your hiring chances. Free once per month per account.",
    formTitle: "Start your free monthly review",
    formNote: "Note: Only extracted text is analyzed, so visual layout and fonts cannot be checked.",
    uploadLabel: "Upload your CV (PDF, DOCX, or TXT)",
    cvTextLabel: "Or paste your CV text directly",
    jdLabel: "Job Description (optional — for sharper keyword matching)",
    quotaWarning: "Once analysis succeeds, your free monthly review will be used.",
    historyTitle: "Previous Reviews",
    toggleLabel: "العربية",
  },
};

langToggleBtn?.addEventListener("click", () => {
  const isArabic = document.documentElement.lang === "ar";
  const next = isArabic ? "en" : "ar";
  document.documentElement.lang = next;
  document.documentElement.dir = next === "ar" ? "rtl" : "ltr";
  const dict = atsI18n[next];
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.getAttribute("data-i18n");
    if (dict[key]) el.textContent = dict[key];
  });
  if (langToggleLabel) langToggleLabel.textContent = dict.toggleLabel;
});

init();
