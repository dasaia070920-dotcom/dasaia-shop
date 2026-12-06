import type { Metadata } from "next";
import { notFound } from "next/navigation";
import ProductDetail from "@/app/components/ProductDetail";
import { getSEOProduct } from "@/lib/seoProducts";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ id: string }>;
};

export async function generateMetadata({
  params,
}: Props): Promise<Metadata> {
  const { id } = await params;
  const product = await getSEOProduct(id);

  if (!product) {
    return {
      title: "Producto no encontrado",
      robots: { index: false, follow: false },
    };
  }

  const description = String(product.description || product.name)
    .replace(/\s+/g, " ")
    .slice(0, 160);

  const url = `https://dasaia.es/product/${product.id}`;

  return {
    title: product.name,
    description,
    alternates: { canonical: url },
    openGraph: {
      title: `${product.name} | DASAIA`,
      description,
      url,
      images: product.image ? [product.image] : [],
    },
    twitter: {
      card: "summary_large_image",
      title: product.name,
      description,
      images: product.image ? [product.image] : [],
    },
  };
}

export default async function ProductPage({ params }: Props) {
  const { id } = await params;
  const product = await getSEOProduct(id);

  if (!product) notFound();

  const structuredData = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: product.description || product.name,
    image: product.image
      ? [new URL(product.image, "https://dasaia.es").href]
      : undefined,
    sku: product.id,
    category: product.category,
    offers: {
      "@type": "Offer",
      url: `https://dasaia.es/product/${product.id}`,
      priceCurrency: "EUR",
      price: Number(product.price).toFixed(2),
      availability: Number(product.stock) > 0
        ? "https://schema.org/InStock"
        : "https://schema.org/OutOfStock",
    },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(structuredData).replace(/</g, "\\u003c"),
        }}
      />
      <ProductDetail
        product={{
          id: product.id,
          name: product.name,
          price: Number(product.price),
          description: product.description || "",
          image: product.image,
          stock: Number(product.stock) || 0,
        }}
      />
    </>
  );
}