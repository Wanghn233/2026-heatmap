import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  const siteName = process.env.NEXT_PUBLIC_SITE_NAME || "筑家志 · 2026";
  return {
    name: siteName,
    short_name: "筑家志",
    description: "装修进度甘特图、施工日记、年度热力图与个人备忘空间",
    start_url: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#F7F8F7",
    theme_color: "#F7F8F7",
    icons: [
      {
        src: "/192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/512.png",
        sizes: "512x512",
        type: "image/png",
      },
      {
        src: "/512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: "/logo.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
    ],
  };
}
