import { StudioShell } from "@/components/studio-shell";
import { StudioUserProvider } from "@/components/studio-user-context";

export default function StudioLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const siteName = process.env.NEXT_PUBLIC_SITE_NAME || "拾光志";

  return (
    <StudioUserProvider>
      <StudioShell siteName={siteName}>{children}</StudioShell>
    </StudioUserProvider>
  );
}
