"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";

type Product = {
  id: string;
  name: string;
  image: string;
  price: number;
  stock: number;
};

type Logistics = {
  product_id: string;
  fulfillment_type: string;
  supplier_name: string;
  supplier_reference: string;
  cost_cents: number | null;
  delivery_min: number | null;
  delivery_max: number | null;
  notes: string;
};

function emptyLogistics(id: string): Logistics {
  return {
    product_id: id,
    fulfillment_type: "pending",
    supplier_name: "",
    supplier_reference: "",
    cost_cents: null,
    delivery_min: null,
    delivery_max: null,
    notes: ""
  };
}

export default function SuppliersPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [records, setRecords] =
    useState<Record<string, Logistics>>({});

  const [selected, setSelected] = useState("");
  const [authorized, setAuthorized] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  async function load() {
    try {
      const { data: { user } } =
        await supabase.auth.getUser();

      const adminEmail =
        process.env.NEXT_PUBLIC_SUPABASE_URL ===
        "https://knbbqfslitkqvhwwfeop.supabase.co"
          ? "elyycoco2017@gmail.com"
          : "dasaia070920@gmail.com";

      if (user?.email !== adminEmail) return;

      setAuthorized(true);

      const [catalog, logistics] = await Promise.all([
        supabase
          .from("products")
          .select("id,name,image,price,stock")
          .order("name"),
        supabase
          .from("product_logistics")
          .select("*")
      ]);

      if (catalog.error) throw catalog.error;
      if (logistics.error) throw logistics.error;

      const items = catalog.data || [];
      const map: Record<string, Logistics> = {};

      for (const product of items) {
        map[product.id] = emptyLogistics(product.id);
      }

      for (const record of logistics.data || []) {
        map[record.product_id] = {
          ...record,
          supplier_name: record.supplier_name || "",
          supplier_reference: record.supplier_reference || "",
          notes: record.notes || ""
        };
      }

      setProducts(items);
      setRecords(map);
      setSelected(items[0]?.id || "");
    } catch (error) {
      setMessage(
        (error as { message?: string })?.message ||
        "Error cargando productos."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  const product = products.find(p => p.id === selected);
  const record = records[selected];

  function change(values: Partial<Logistics>) {
    setRecords(previous => ({
      ...previous,
      [selected]: {
        ...previous[selected],
        ...values
      }
    }));
  }

  async function save() {
    if (!record || saving) return;

    if (
      record.fulfillment_type === "dropshipping" &&
      !record.supplier_name.trim()
    ) {
      setMessage("Introduce el nombre del proveedor.");
      return;
    }

    if (
      record.delivery_min !== null &&
      record.delivery_max !== null &&
      record.delivery_max < record.delivery_min
    ) {
      setMessage("Revisa los plazos de entrega.");
      return;
    }

    const numbers = [
      record.cost_cents,
      record.delivery_min,
      record.delivery_max
    ];

    if (numbers.some(n =>
      n !== null &&
      (!Number.isSafeInteger(n) || n < 0)
    )) {
      setMessage("Revisa los importes y plazos.");
      return;
    }

    setSaving(true);
    setMessage("");

    try {
      const { error } = await supabase
        .from("product_logistics")
        .upsert(record, {
          onConflict: "product_id"
        })
        .select("product_id")
        .single();

      if (error) throw error;

      setMessage("Informacion guardada correctamente.");
    } catch (error) {
      setMessage(
        (error as { message?: string })?.message ||
        "No se pudo guardar."
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <p>Cargando...</p>;

  if (!authorized) {
    return <p>No tienes permiso para acceder.</p>;
  }

  const difference =
    product && record?.cost_cents != null
      ? Number(product.price) - record.cost_cents / 100
      : null;

  return (
    <main className="space-y-6">
      <div className="flex flex-wrap gap-4">
        <Link href="/admin/products" className="underline">
          Productos
        </Link>
        <Link href="/admin/envios" className="underline">
          Gestion de envios
        </Link>
      </div>

      <h1 className="text-4xl font-bold">
        Proveedores y dropshipping
      </h1>

      <p className="text-gray-500">
        Informacion privada de administracion.
      </p>

      {message && (
        <p className="rounded-xl bg-gray-100 p-4">
          {message}
        </p>
      )}

      <select
        value={selected}
        disabled={saving}
        onChange={e => {
          setSelected(e.target.value);
          setMessage("");
        }}
        className="w-full rounded-xl border bg-white p-4"
      >
        {products.map(p => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
      </select>

      {product && record && (
        <div className="grid gap-6 lg:grid-cols-2">

          <section className="space-y-5 rounded-3xl bg-white p-6 shadow">
            <img
              src={product.image}
              alt={product.name}
              className="h-64 w-full rounded-xl object-contain"
            />

            <h2 className="text-2xl font-bold">
              {product.name}
            </h2>

            <p>Stock registrado: {product.stock}</p>

            <div className="space-y-3 rounded-xl bg-gray-100 p-5">
              <p>
                Precio de venta: {Number(product.price).toFixed(2)} EUR
              </p>

              <p>
                Precio de coste: {record.cost_cents === null
                  ? "Sin configurar"
                  : `${(record.cost_cents / 100).toFixed(2)} EUR`}
              </p>

              <p className={`text-xl font-bold ${
                difference !== null && difference < 0
                  ? "text-red-600"
                  : "text-green-700"
              }`}>
                Diferencia bruta: {difference === null
                  ? "Sin calcular"
                  : `${difference.toFixed(2)} EUR`}
              </p>

              <p className="text-xs text-gray-500">
                No incluye impuestos, transporte ni comisiones.
              </p>
            </div>
          </section>

          <section className="space-y-4 rounded-3xl bg-white p-6 shadow">

            <label className="block">
              Tipo de suministro
              <select
                value={record.fulfillment_type}
                onChange={e => change({
                  fulfillment_type: e.target.value
                })}
                className="mt-2 w-full rounded-xl border p-3"
              >
                <option value="pending">
                  Pendiente de configurar
                </option>
                <option value="own_stock">
                  Stock propio
                </option>
                <option value="dropshipping">
                  Dropshipping
                </option>
              </select>
            </label>

            <label className="block">
              Nombre del proveedor
              <input
                value={record.supplier_name}
                onChange={e => change({
                  supplier_name: e.target.value
                })}
                className="mt-2 w-full rounded-xl border p-3"
              />
            </label>

            <label className="block">
              Referencia del proveedor
              <input
                value={record.supplier_reference}
                onChange={e => change({
                  supplier_reference: e.target.value
                })}
                className="mt-2 w-full rounded-xl border p-3"
              />
            </label>

            <label className="block">
              Precio de coste (EUR)
              <input
                type="number"
                min="0"
                step="0.01"
                value={record.cost_cents === null
                  ? ""
                  : record.cost_cents / 100}
                onChange={e => change({
                  cost_cents: e.target.value === ""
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
                    value={record[field] ?? ""}
                    onChange={e => change({
                      [field]: e.target.value === ""
                        ? null
                        : Number(e.target.value)
                    })}
                    className="mt-2 w-full rounded-xl border p-3"
                  />
                </label>
              ))}
            </div>

            <label className="block">
              Notas privadas
              <textarea
                rows={4}
                value={record.notes}
                onChange={e => change({
                  notes: e.target.value
                })}
                className="mt-2 w-full rounded-xl border p-3"
              />
            </label>

            <button
              type="button"
              disabled={saving}
              onClick={() => void save()}
              className="w-full rounded-xl bg-black py-4 text-white disabled:opacity-50"
            >
              {saving ? "Guardando..." : "Guardar informacion"}
            </button>
          </section>
        </div>
      )}
    </main>
  );
}