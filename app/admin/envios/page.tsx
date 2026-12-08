"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";

type Country = {
  code: string;
  name: string;
  enabled: boolean;
  shipping_cents: number | null;
  free_from_cents: number | null;
  delivery_min: number | null;
  delivery_max: number | null;
};

export default function ShippingAdmin() {
  const [countries, setCountries] = useState<Country[]>([]);
  const [authorized, setAuthorized] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
  const [message, setMessage] = useState("");

  async function load() {
    setLoading(true);

    const { data: { user } } = await supabase.auth.getUser();

    const adminEmail =
      process.env.NEXT_PUBLIC_SUPABASE_URL ===
      "https://knbbqfslitkqvhwwfeop.supabase.co"
        ? "elyycoco2017@gmail.com"
        : "dasaia070920@gmail.com";

    if (user?.email !== adminEmail) {
      setLoading(false);
      return;
    }

    setAuthorized(true);

    const { data, error } = await supabase
      .from("shipping_countries")
      .select("*")
      .order("name");

    if (error) setMessage(error.message);
    else setCountries(data || []);

    setLoading(false);
  }

  useEffect(() => {
    void load();
  }, []);

  function change(code: string, values: Partial<Country>) {
    setCountries(previous => previous.map(country =>
      country.code === code
        ? { ...country, ...values }
        : country
    ));
  }

  async function save(country: Country) {
    if (saving) return;

    if (
      country.delivery_min !== null &&
      country.delivery_max !== null &&
      country.delivery_max < country.delivery_min
    ) {
      setMessage("Revisa los plazos de entrega.");
      return;
    }

    setSaving(country.code);
    setMessage("");

    try {
      const { error } = await supabase
        .from("shipping_countries")
        .update({
          shipping_cents: country.shipping_cents,
          free_from_cents: country.free_from_cents,
          delivery_min: country.delivery_min,
          delivery_max: country.delivery_max,
        })
        .eq("code", country.code)
        .select("code")
        .single();

      if (error) throw error;

      setMessage(`Configuracion de ${country.name} guardada.`);
    } catch (error) {
      setMessage(
        (error as { message?: string })?.message ||
        "No se pudo guardar."
      );
    } finally {
      setSaving(null);
    }
  }

  if (loading) return <p>Cargando...</p>;

  if (!authorized) {
    return <p>No tienes permiso para acceder.</p>;
  }

  return (
    <main className="space-y-6">
      <Link href="/admin/products" className="underline">
        Volver a productos
      </Link>

      <h1 className="text-4xl font-bold">
        Gestion de envios internacionales
      </h1>

      <p className="text-gray-600">
        Configura las tarifas y los plazos de cada pais.
        La activacion internacional permanece pendiente.
      </p>

      {message && (
        <p className="rounded-xl bg-gray-100 p-4">
          {message}
        </p>
      )}

      <div className="grid gap-5 xl:grid-cols-2">
        {countries.map(country => (
          <section
            key={country.code}
            className="space-y-4 rounded-2xl bg-white p-6 shadow"
          >
            <h2 className="text-2xl font-semibold">
              {country.name}
            </h2>

            <p className="text-sm text-gray-500">
              {country.enabled ? "Activado" : "Pendiente de activacion"}
            </p>

            <label className="block">
              Gastos de envio (EUR)
              <input
                type="number"
                min="0"
                step="0.01"
                value={country.shipping_cents === null
                  ? ""
                  : country.shipping_cents / 100}
                onChange={e => change(country.code, {
                  shipping_cents: e.target.value === ""
                    ? null
                    : Math.round(Number(e.target.value) * 100)
                })}
                className="mt-2 w-full rounded-xl border p-3"
              />
            </label>

            <label className="block">
              Envio gratis desde (EUR)
              <input
                type="number"
                min="0"
                step="0.01"
                placeholder="Sin envio gratuito"
                value={country.free_from_cents === null
                  ? ""
                  : country.free_from_cents / 100}
                onChange={e => change(country.code, {
                  free_from_cents: e.target.value === ""
                    ? null
                    : Math.round(Number(e.target.value) * 100)
                })}
                className="mt-2 w-full rounded-xl border p-3"
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              {(["delivery_min", "delivery_max"] as const).map(field => (
                <label key={field}>
                  {field === "delivery_min"
                    ? "Dias minimos"
                    : "Dias maximos"}
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={country[field] ?? ""}
                    onChange={e => change(country.code, {
                      [field]: e.target.value === ""
                        ? null
                        : Number(e.target.value)
                    })}
                    className="mt-2 w-full rounded-xl border p-3"
                  />
                </label>
              ))}
            </div>

            <button
              type="button"
              disabled={saving !== null}
              onClick={() => void save(country)}
              className="w-full rounded-xl bg-black py-3 text-white disabled:opacity-50"
            >
              {saving === country.code
                ? "Guardando..."
                : "Guardar configuracion"}
            </button>
          </section>
        ))}
      </div>
    </main>
  );
}