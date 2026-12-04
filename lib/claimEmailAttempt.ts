import { supabaseAdmin } from "@/lib/supabaseAdmin";

// A persistent first-attempt timestamp bounds retries to Resend's deduplication window.
export async function claimEmailAttempt(orderId: string, kind: "confirmation" | "shipping") {
  const started = kind === "confirmation" ? "confirmation_email_started_at" : "shipping_email_started_at";
  const sent = kind === "confirmation" ? "confirmation_email_sent_at" : "shipping_email_sent_at";
  const { error: claimError } = await supabaseAdmin.from("orders")
    .update({ [started]: new Date().toISOString() })
    .eq("id", orderId).is(started, null).is(sent, null);
  if (claimError) throw new Error("No se pudo registrar el intento de correo.");
  const { data: row, error } = await supabaseAdmin.from("orders")
    .select("confirmation_email_started_at, confirmation_email_sent_at, shipping_email_started_at, shipping_email_sent_at")
    .eq("id", orderId).single();
  if (error || !row) throw new Error("No se pudo comprobar el intento de correo.");
  if (row[sent]) return false;
  const first = Date.parse(row[started] ?? "");
  if (!Number.isFinite(first) || Date.now() - first >= 23 * 3600000) {
    throw new Error("Correo requiere revision manual: ventana de reintento agotada.");
  }
  return true;
}
