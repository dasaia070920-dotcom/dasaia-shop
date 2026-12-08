
"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";

import ProductForm from "../components/ProductForm";
import ProductList from "../components/ProductList";
import SearchBar from "../components/SearchBar";

import { Product } from "@/types/product";

export default function ProductsPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [search, setSearch] = useState("");

  const formRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    loadProducts();
  }, []);

  async function loadProducts() {
    const { data, error } = await supabase
      .from("products")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      alert(error.message);
      return;
    }

    setProducts(data || []);
  }

  function editProduct(product: Product) {
    setEditingProduct(product);

    formRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  }

  async function saveProduct(product: Omit<Product, "id">) {
    if (editingProduct) {
      const { data, error } = await supabase
        .from("products")
        .update(product)
        .eq("id", editingProduct.id)
        .select("id")
        .single();

      if (error || !data) {
        throw new Error(
          error?.message || "No se ha podido actualizar el producto."
        );
      }

      alert("✅ Producto actualizado correctamente");

      setEditingProduct(null);
      await loadProducts();
      return;
    }

    const { error } = await supabase
      .from("products")
      .insert([product]);

    if (error) {
      throw new Error(error.message);
    }

    alert("✅ Producto añadido correctamente");

    await loadProducts();
  }

  async function deleteProduct(id: string) {
    if (!confirm("¿Eliminar este producto?")) return;

    const { data, error } = await supabase
      .from("products")
      .delete()
      .eq("id", id)
      .select("id")
      .single();

    if (error || !data) {
      alert(
        error?.message || "No se ha podido eliminar el producto."
      );
      return;
    }

    alert("✅ Producto eliminado correctamente");

    if (editingProduct?.id === id) {
      setEditingProduct(null);
    }

    await loadProducts();
  }

  function cancelEdit() {
    setEditingProduct(null);
  }

  const filteredProducts = useMemo(() => {
    return products.filter((product) =>
      product.name.toLowerCase().includes(search.toLowerCase())
    );
  }, [products, search]);

  return (
    <>
      <h1 className="mb-10 text-4xl font-bold">
        Gestión de Productos
      </h1>

      <div className="mb-8 flex flex-wrap gap-4">
        <a href="/admin/envios"
           className="rounded-xl bg-black px-5 py-3 text-white">
          Gestion de envios
        </a>
        <a href="/admin/proveedores"
           className="rounded-xl bg-black px-5 py-3 text-white">
          Proveedores y dropshipping
        </a>
      </div>

      <div ref={formRef} className="scroll-mt-24">
        {editingProduct && (
          <div className="mb-5 rounded-xl border border-blue-200 bg-blue-50 p-4 text-blue-800">
            Estás editando: <strong>{editingProduct.name}</strong>
          </div>
        )}

        <ProductForm
          onSave={saveProduct}
          editingProduct={editingProduct}
          onCancelEdit={cancelEdit}
        />
      </div>

      <SearchBar
        value={search}
        onChange={setSearch}
      />

      <h2 className="mb-6 mt-12 text-3xl font-bold">
        Productos
      </h2>

      <ProductList
        products={filteredProducts}
        onEdit={editProduct}
        onDelete={deleteProduct}
      />
    </>
  );
}
