import type { Metadata } from "next";
import AdminLayoutOriginal from "./AdminLayoutOriginal";

export const metadata: Metadata = {
  title: "Administración",
  robots: { index: false, follow: false },
};

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AdminLayoutOriginal>
      {children}
    </AdminLayoutOriginal>
  );
}