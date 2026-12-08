import { LanguageProvider } from "./components/Language";
import type { Metadata } from "next";
import { Geist } from "next/font/google";
import "./globals.css";

import { CartProvider } from "./context/CartContext";
import { FavoritesProvider } from "./context/FavoritesContext";
import HomeButton from "./components/HomeButton";

const geist = Geist({
  subsets: ["latin"],
  variable: "--font-geist-sans",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://dasaia.es"),
  title: {
    default: "DASAIA | Moda, Perfumes, Belleza y Accesorios Online",
    template: "%s | DASAIA",
  },
  description: "Descubre la colección de moda, perfumes, cosmética, joyería y accesorios de DASAIA. Elegancia para cada día. Envío gratis desde 60 €.",
  applicationName: "DASAIA",
  openGraph: {
    type: "website",
    locale: "es_ES",
    siteName: "DASAIA",
    title: "DASAIA | Moda, Belleza y Accesorios",
    description: "Elegancia para cada día. Descubre nuestras colecciones.",
  },
  twitter: {
    card: "summary_large_image",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" className={geist.variable}>
      <body className="bg-[#faf9f7] text-black antialiased">
        <LanguageProvider>
        <FavoritesProvider>
          <CartProvider>
            {children}
            <HomeButton />
          </CartProvider>
        </FavoritesProvider>
        </LanguageProvider>
      </body>
    </html>
  );
}
