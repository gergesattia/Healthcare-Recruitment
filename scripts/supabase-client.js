import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const config = window.MEDLINK_SUPABASE_CONFIG || {};
const configured = Boolean(
  config.url
  && config.publishableKey
  && !config.url.includes("YOUR_PROJECT_REF")
  && !config.publishableKey.includes("YOUR_SUPABASE_PUBLISHABLE_KEY"),
);

export const supabase = configured
  ? createClient(config.url, config.publishableKey)
  : null;
