import { NextRequest, NextResponse } from "next/server";

export const maxDuration = 60;

const SUPABASE_URL =
  process.env.SUPABASE_URL ||
  process.env.NEXT_PUBLIC_SUPABASE_URL ||
  "https://zfwkjhnojwfsjleoipin.supabase.co";
const SUPABASE_ANON_KEY =
  process.env.SUPABASE_ANON_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  "sb_publishable_nvQM5NDLwpxFzMPGriCUpg_n3QDDxX1";
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY || "";
const OPENROUTER_MODEL =
  process.env.OPENROUTER_MODEL || "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free";

const ATS_SYSTEM_PROMPT = `You are an expert ATS (Applicant Tracking System) resume reviewer and recruiter.
You will receive a candidate's CV, document structure metrics, and optionally a job description.
Analyze BOTH structure/layout metrics and full content quality.

SCORING (total 100):
1. format (20)
2. structure (15)
3. keywords (25)
4. experience (25)
5. skills (5)
6. language (10)

RULES:
- Base every point only on what is in the CV and metrics. Never invent experience, numbers, or skills.
- For each problem, quote where it appears, explain why it hurts, and show how to fix it. Use [X] for unknown numbers.
- If the file is not a CV, set "is_cv" to false and leave other fields empty.
- Write all feedback in Egyptian Arabic. Keep suggested CV text in the CV's own language.

OUTPUT: return only valid JSON, no markdown, in this shape:
{
  "is_cv": true,
  "total_score": 0,
  "scores": {"format": 0, "structure": 0, "keywords": 0, "experience": 0, "skills": 0, "language": 0},
  "summary": "",
  "strengths": [""],
  "problems": [{"severity": "high | medium | low", "section": "", "quote": "", "problem": "", "fix": "", "example": ""}],
  "missing_keywords": [""],
  "top_3_actions": [""]
}`;

function getCurrentMonthStart() {
  const now = new Date();
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}-01`;
}

function getNextMonthStart() {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)).toISOString();
}

function getDbHeaders(token: string) {
  if (SUPABASE_SERVICE_ROLE_KEY) {
    return { apikey: SUPABASE_SERVICE_ROLE_KEY, Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}` };
  }
  return { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${token}` };
}

async function fetchTextWithTimeout(url: string, init: RequestInit = {}, timeoutMs = 10000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { ...init, signal: controller.signal });
    const text = await response.text();
    return { response, text };
  } finally {
    clearTimeout(timer);
  }
}

function parseJson(text: string) {
  const cleaned = text.trim().replace(/^```json\s*/i, "").replace(/^```\s*/i, "").replace(/\s*```$/, "").trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const s = cleaned.indexOf("{");
    const e = cleaned.lastIndexOf("}");
    if (s !== -1 && e > s) return JSON.parse(cleaned.slice(s, e + 1));
    throw new Error("invalid_json_from_model");
  }
}

async function verifyUser(token: string) {
  const { response, text } = await fetchTextWithTimeout(`${SUPABASE_URL}/auth/v1/user`, {
    headers: { Authorization: `Bearer ${token}`, apikey: SUPABASE_SERVICE_ROLE_KEY || SUPABASE_ANON_KEY },
  });
  return response.ok ? JSON.parse(text) : null;
}

async function getMonthlyReview(userId: string, reviewMonth: string, token: string) {
  const url = `${SUPABASE_URL}/rest/v1/cv_reviews?user_id=eq.${encodeURIComponent(userId)}&review_month=eq.${encodeURIComponent(reviewMonth)}&select=*&limit=1`;
  const { response, text } = await fetchTextWithTimeout(url, { headers: getDbHeaders(token) });
  if (!response.ok) {
    if (text.includes("PGRST205") || text.includes("does not exist")) throw new Error("table_missing");
    throw new Error(`db_read_failed:${response.status}`);
  }
  const rows = JSON.parse(text);
  return Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
}

async function callOpenRouter(userPayload: string) {
  const candidates = [
    { model: "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free", disableReasoning: true, timeoutMs: 25000 },
    { model: "nvidia/nemotron-3.5-lightning:free", disableReasoning: true, timeoutMs: 25000 },
    { model: "openrouter/free", disableReasoning: false, timeoutMs: 28000 },
  ];
  if (OPENROUTER_MODEL !== "openrouter/free" && !candidates.some((c) => c.model === OPENROUTER_MODEL)) {
    candidates.unshift({ model: OPENROUTER_MODEL, disableReasoning: false, timeoutMs: 25000 });
  }
  let lastErr: unknown = null;
  for (const c of candidates) {
    try {
      const body: Record<string, unknown> = {
        model: c.model,
        temperature: 0.2,
        max_tokens: 4096,
        messages: [
          { role: "system", content: ATS_SYSTEM_PROMPT },
          { role: "user", content: userPayload },
        ],
      };
      if (c.disableReasoning) body.reasoning = { enabled: false };
      const { response, text } = await fetchTextWithTimeout(
        "https://openrouter.ai/api/v1/chat/completions",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${OPENROUTER_API_KEY}`,
            "X-Title": "MedLink Egypt ATS CV Review",
          },
          body: JSON.stringify(body),
        },
        c.timeoutMs,
      );
      if (!response.ok) throw new Error(`openrouter_${response.status}`);
      const data = JSON.parse(text);
      return parseJson(data?.choices?.[0]?.message?.content || "");
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error("openrouter_failed");
}

export async function GET(req: NextRequest) {
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (!token) return NextResponse.json({ error: "unauthorized", message: "يرجى تسجيل الدخول أولاً." }, { status: 401 });
  const user = await verifyUser(token);
  if (!user?.id) return NextResponse.json({ error: "unauthorized", message: "انتهت صلاحية الجلسة." }, { status: 401 });
  const reviewMonth = getCurrentMonthStart();
  const existing = await getMonthlyReview(user.id, reviewMonth, token);
  return NextResponse.json({
    can_review: !existing,
    review_month: reviewMonth,
    next_available_at: getNextMonthStart(),
    current_review: existing,
    ai_ready: Boolean(OPENROUTER_API_KEY),
  });
}

export async function POST(req: NextRequest) {
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (!token) return NextResponse.json({ error: "unauthorized", message: "يرجى تسجيل الدخول أولاً." }, { status: 401 });
  const user = await verifyUser(token);
  if (!user?.id) return NextResponse.json({ error: "unauthorized", message: "انتهت صلاحية الجلسة." }, { status: 401 });
  if (!OPENROUTER_API_KEY) {
    return NextResponse.json({ error: "ai_unconfigured", message: "خدمة التحليل غير مفعّلة حاليًا." }, { status: 503 });
  }

  const reviewMonth = getCurrentMonthStart();
  const nextAvailableAt = getNextMonthStart();
  const existing = await getMonthlyReview(user.id, reviewMonth, token);
  if (existing) {
    return NextResponse.json(
      { error: "monthly_limit_reached", message: "لقد استخدمت مراجعتك المجانية لهذا الشهر.", next_available_at: nextAvailableAt, current_review: existing },
      { status: 429 },
    );
  }

  const body = await req.json().catch(() => ({}));
  const cvText = String(body.cvText || "").trim().slice(0, 30000);
  if (cvText.length < 30) {
    return NextResponse.json({ error: "invalid_cv_text", message: "يرجى رفع ملف CV واضح." }, { status: 400 });
  }
  const jobDescription = String(body.jobDescription || "").trim().slice(0, 10000);
  const cvFilename = String(body.filename || "cv.pdf").trim().slice(0, 180);
  const structureMetrics = body.structureMetrics || null;

  const userPayload = [
    `CV_FILENAME: ${cvFilename}`,
    structureMetrics ? `<DOCUMENT_STRUCTURE_METRICS>\n${JSON.stringify(structureMetrics)}\n</DOCUMENT_STRUCTURE_METRICS>` : "",
    `<CV_DATA>\n${cvText}\n</CV_DATA>`,
    jobDescription ? `<JOB_DESCRIPTION_DATA>\n${jobDescription}\n</JOB_DESCRIPTION_DATA>` : "",
  ].filter(Boolean).join("\n\n");

  const evaluation = await callOpenRouter(userPayload);
  const saveRes = await fetchTextWithTimeout(`${SUPABASE_URL}/rest/v1/cv_reviews`, {
    method: "POST",
    headers: { ...getDbHeaders(token), "Content-Type": "application/json", Prefer: "return=representation" },
    body: JSON.stringify({
      user_id: user.id,
      review_month: reviewMonth,
      cv_filename: cvFilename,
      job_description: jobDescription || null,
      is_cv: Boolean(evaluation?.is_cv),
      total_score: Math.max(0, Math.min(100, Math.round(Number(evaluation?.total_score || 0)))),
      result: evaluation,
    }),
  });
  if (!saveRes.response.ok) {
    return NextResponse.json({ error: "db_write_failed", message: "تعذر حفظ نتيجة المراجعة." }, { status: 500 });
  }
  return NextResponse.json({ can_review: false, review_month: reviewMonth, next_available_at: nextAvailableAt, evaluation });
}
