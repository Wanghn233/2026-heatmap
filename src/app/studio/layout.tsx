import { StudioShell } from "@/components/studio-shell";

export default function StudioLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const siteName = process.env.NEXT_PUBLIC_SITE_NAME || "筑家志 · 2026";
  return <StudioShell siteName={siteName}>{children}</StudioShell>;
}
