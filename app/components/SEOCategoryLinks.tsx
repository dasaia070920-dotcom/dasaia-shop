import Link from "next/link";
import { seoCategories } from "@/lib/seoCategories";

export default function SEOCategoryLinks() {
  return (
    <section className="px-6 py-12 text-center">
      <h2 className="mb-6 text-2xl font-semibold">
        Explora nuestras colecciones
      </h2>

      <div className="flex flex-wrap justify-center gap-3">
        {seoCategories.map(category => (
          <Link
            key={category.slug}
            href={`/categoria/${category.slug}`}
            className="rounded-full border border-gray-300 bg-white px-6 py-3 text-sm transition hover:bg-black hover:text-white"
          >
            {category.name}
          </Link>
        ))}
      </div>
    </section>
  );
}