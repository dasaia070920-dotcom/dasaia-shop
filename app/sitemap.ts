import type { MetadataRoute } from "next";
import { getSEOCatalog } from "@/lib/seoProducts";
import { seoCategories } from "@/lib/seoCategories";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = "https://dasaia.es";
  const products = await getSEOCatalog();

  return [
    { url: base },
    { url: `${base}/legal` },
    { url: `${base}/privacy` },
    { url: `${base}/terms` },
    { url: `${base}/cookies` },
    ...seoCategories
      .filter(c => products.some(p => p.category === c.name))
      .map(c => ({
        url: `${base}/categoria/${c.slug}`,
      })),
    ...products.map(product => ({
      url: `${base}/product/${product.id}`,
    })),
  ];
}