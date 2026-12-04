import { supabase } from "@/lib/supabase";

export async function sendStatusEmailRequest(url: string, init?: RequestInit) {
  const { data: { session }, error } = await supabase.auth.getSession();
  if (error || !session?.access_token) throw new Error("Inicia sesion como administrador.");
  const headers = new Headers(init?.headers);
  headers.set("Authorization", `Bearer ${session.access_token}`);
  return fetch(url, { ...init, headers });
}
