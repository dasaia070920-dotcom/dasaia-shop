import { createClient } from "@supabase/supabase-js";
import { cache } from "react";

function catalog() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
      global: {
        fetch: (input, init) =>
          fetch(input, { ...init, cache: "no-store" }),
      },
    }
  );
}

export const getSEOProduct = cache(async (id: string) => {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    return null;
  }

  const { data, error } = await catalog()
    .from("products")
    .select("id,name,description,price,image,stock,category")
    .eq("id", id)
    .maybeSingle();

  if (error) throw new Error(error.message);
  return data;
});

export async function getSEOCatalog() {
  const { data, error } = await catalog()
    .from("products")
    .select("id,name,description,price,image,stock,category")
    .order("name");

  if (error) throw new Error(error.message);
  return data || [];
}