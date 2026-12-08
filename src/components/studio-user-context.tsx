"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { readLocalCache, writeLocalCache } from "@/lib/local-cache";

export type StudioUserContextValue = {
  currentUserId: "user1" | "user2";
  displayName: string;
  user1Name: string;
  user2Name: string;
};

const DEFAULT_USER: StudioUserContextValue = {
  currentUserId: "user1",
  displayName: "大宝贝",
  user1Name: "大宝贝",
  user2Name: "小宝贝",
};

const StudioUserContext = createContext<StudioUserContextValue>(DEFAULT_USER);

export function StudioUserProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [user, setUser] = useState<StudioUserContextValue>(DEFAULT_USER);

  useEffect(() => {
    const cached = readLocalCache<StudioUserContextValue>("studio_user");
    if (cached && cached.currentUserId) {
      setUser(cached);
    }

    fetch("/api/auth/me", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && data.currentUserId) {
          const next: StudioUserContextValue = {
            currentUserId: data.currentUserId === "user2" ? "user2" : "user1",
            displayName: String(data.displayName || "大宝贝"),
            user1Name: String(data.user1Name || "大宝贝"),
            user2Name: String(data.user2Name || "小宝贝"),
          };
          setUser(next);
          writeLocalCache("studio_user", next);
        }
      })
      .catch(() => {});
  }, []);

  return (
    <StudioUserContext.Provider value={user}>
      {children}
    </StudioUserContext.Provider>
  );
}

export function useStudioUser() {
  return useContext(StudioUserContext);
}
