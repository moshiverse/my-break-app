import { createClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const supabase =
  supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey) : null;

export function cleanCell(val) {
  return (val || "")
    .replace(/^\uFEFF/, "")
    .replace(/\u00A0/g, " ")
    .replace(/^"+|"+$/g, "")
    .trim();
}

export function normalizeSlot(row) {
  return {
    id: row.id,
    group: row.group,
    mins: Number(row.mins) || 10,
    time: row.time || "",
    name: row.name || "",
    status: row.status || "OPEN",
    startTime: row.start_time ? Number(row.start_time) : null,
  };
}