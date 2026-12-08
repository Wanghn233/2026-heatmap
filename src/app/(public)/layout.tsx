import { PublicShell } from "@/components/public-shell";
import { isAdminAuthenticated } from "@/lib/auth";

export default async function PublicLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const siteName = process.env.NEXT_PUBLIC_SITE_NAME || "拾光志 · 2026";
  const isAuthed = await isAdminAuthenticated();

  return (
    <PublicShell siteName={siteName} isAuthed={isAuthed}>
      {children}
    </PublicShell>
  );
}
