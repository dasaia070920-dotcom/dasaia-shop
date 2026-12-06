import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { cache } from "react";
import Navbar from "@/app/components/Navbar";
import Footer from "@/app/components/Footer";
import { getSEOCatalog } from "@/lib/seoProducts";
import { seoCategories } from "@/lib/seoCategories";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ slug: string }>;
};

const loadCategory = cache(async (slug: string) => {
  const category = seoCategories.find(c => c.slug === slug);

  if (!category) notFound();

  const catalog = await getSEOCatalog();
  const products = catalog.filter(
    p => p.category === category.name
  );

  return { category, products };
});

export async function generateMetadata({
  params,
}: Props): Promise<Metadata> {
  const { slug } = await params;
  const { category, products } = await loadCategory(slug);

  return {
    title: `${category.name} - Comprar online`,
    description: `Descubre la colección de ${category.name.toLowerCase()} de DASAIA. Envío gratis desde 60 €.`,
    alternates: {
      canonical: `https://dasaia.es/categoria/${slug}`,
    },
    robots: {
      index: products.length > 0,
      follow: true,
    },
  };
}

export default async function CategoryPage({ params }: Props) {
  const { slug } = await params;
  const { category, products } = await loadCategory(slug);

  return (
    <>
      <Navbar />

      <main className="mx-auto min-h-screen max-w-7xl px-6 py-16">
        <Link href="/" className="text-sm text-gray-500">
          Inicio / Colecciones
        </Link>

        <h1 className="mb-4 mt-6 text-4xl font-semibold">
          {category.name}
        </h1>

        <p className="mb-10 text-gray-600">
          Descubre nuestra colección. Elegancia para cada día.
        </p>

        <div className="mb-10 flex flex-wrap gap-3">
          {seoCategories.map(c => (
            <Link
              key={c.slug}
              href={`/categoria/${c.slug}`}
              className="rounded-full border px-5 py-2 text-sm hover:bg-black hover:text-white"
            >
              {c.name}
            </Link>
          ))}
        </div>

        {products.length === 0 ? (
          <p>Próximamente nuevos productos en esta colección.</p>
        ) : (
          <div className="grid grid-cols-2 gap-5 lg:grid-cols-4">
            {products.map(product => (
              <Link
                key={product.id}
                href={`/product/${product.id}`}
                className="overflow-hidden rounded-2xl bg-white shadow-sm transition hover:shadow-lg"
              >
                <img
                  src={product.image}
                  alt={product.name}
                  loading="lazy"
                  className="aspect-square w-full object-cover"
                />

                <div className="p-4">
                  <h2 className="font-semibold">{product.name}</h2>

                  <p className="mt-2 text-lg font-bold">
                    {Number(product.price).toFixed(2)} €
                  </p>

                  <p className="mt-1 text-xs text-gray-500">
                    {Number(product.stock) > 0
                      ? "Disponible"
                      : "Agotado"}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        )}
      </main>

      <Footer />
    </>
  );
}