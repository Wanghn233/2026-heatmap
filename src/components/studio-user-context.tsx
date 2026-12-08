"use client";

import { createContext, useContext } from "react";

export type StudioUserContextValue = {
  currentUserId: "user1" | "user2";
  displayName: string;
  user1Name: string;
  user2Name: string;
};

const StudioUserContext = createContext<StudioUserContextValue>({
  currentUserId: "user1",
  displayName: "大宝贝",
  user1Name: "大宝贝",
  user2Name: "小宝贝",
});

export function StudioUserProvider({
  value,
  children,
}: {
  value: StudioUserContextValue;
  children: React.ReactNode;
}) {
  return (
    <StudioUserContext.Provider value={value}>
      {children}
    </StudioUserContext.Provider>
  );
}

export function useStudioUser() {
  return useContext(StudioUserContext);
}
