import { getSEOCatalog } from "@/lib/seoProducts";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const base = "https://dasaia.es";

function xml(value: unknown): string {
  return String(value ?? "")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export async function GET() {
  try {
    const products = await getSEOCatalog();

    const items = products.map(product => {
      const price = Number(product.price);
      const stock = Number(product.stock);

      if (
        !product.id ||
        !product.name ||
        !product.description ||
        !product.image ||
        !Number.isFinite(price) ||
        price <= 0 ||
        !Number.isFinite(stock)
      ) return "";

      let image: URL;

      try {
        image = new URL(product.image, base);
        if (!["http:", "https:"].includes(image.protocol)) {
          return "";
        }
      } catch {
        return "";
      }

      return `
        <item>
          <g:id>${xml(product.id)}</g:id>
          <g:title>${xml(String(product.name).slice(0, 150))}</g:title>
          <g:description>${xml(String(product.description).slice(0, 5000))}</g:description>
          <g:link>${base}/product/${xml(product.id)}</g:link>
          <g:image_link>${xml(image.href)}</g:image_link>
          <g:price>${price.toFixed(2)} EUR</g:price>
          <g:availability>${stock > 0 ? "in_stock" : "out_of_stock"}</g:availability>
          <g:product_type>${xml(product.category)}</g:product_type>
        </item>
      `;
    }).join("");

    const feed = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">
  <channel>
    <title>DASAIA</title>
    <link>${base}</link>
    <description>Catalogo de productos DASAIA</description>
    ${items}
  </channel>
</rss>`;

    return new Response(feed, {
      headers: {
        "Content-Type": "application/xml; charset=utf-8",
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("Error en catalogo Google:", error);

    return new Response("Catalogo temporalmente no disponible", {
      status: 503,
    });
  }
}