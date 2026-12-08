import { StudioShell } from "@/components/studio-shell";
import { StudioUserProvider } from "@/components/studio-user-context";
import { getSessionUser, getUserDisplayName } from "@/lib/auth";

export default async function StudioLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const siteName = process.env.NEXT_PUBLIC_SITE_NAME || "拾光志";
  const sessionUser = await getSessionUser();
  const currentUserId = sessionUser?.userId ?? "user1";
  const user1Name = getUserDisplayName("user1");
  const user2Name = getUserDisplayName("user2");
  const displayName =
    sessionUser?.displayName ?? (currentUserId === "user2" ? user2Name : user1Name);

  return (
    <StudioUserProvider
      value={{ currentUserId, displayName, user1Name, user2Name }}
    >
      <StudioShell siteName={siteName}>{children}</StudioShell>
    </StudioUserProvider>
  );
}
