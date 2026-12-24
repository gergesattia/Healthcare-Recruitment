import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL =
  process.env.NEXT_PUBLIC_SUPABASE_URL || "https://zfwkjhnojwfsjleoipin.supabase.co";
const SUPABASE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "sb_publishable_nvQM5NDLwpxFzMPGriCUpg_n3QDDxX1";

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

export function formatMoney(
  minimum: number | null | undefined,
  maximum: number | null | undefined,
  currency = "EGP",
) {
  if (minimum == null && maximum == null) return "Salary negotiable";
  const fmt = (n: number) => Number(n).toLocaleString(undefined, { maximumFractionDigits: 0 });
  if (minimum != null && maximum != null) return `${fmt(minimum)} – ${fmt(maximum)} ${currency}`;
  return `${fmt((minimum ?? maximum) as number)} ${currency}`;
}

export function formatDate(value: string | null | undefined) {
  if (!value) return "—";
  return new Date(value).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}
