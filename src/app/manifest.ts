import type { MetadataRoute } from "next";

type ManifestWithShareTarget = MetadataRoute.Manifest & {
  share_target?: {
    action: string;
    method: "GET" | "POST";
    enctype?: string;
    params: {
      title?: string;
      text?: string;
      url?: string;
      files?: Array<{
        name: string;
        accept: string[];
      }>;
    };
  };
};

export default function manifest(): ManifestWithShareTarget {
  const siteName = process.env.NEXT_PUBLIC_SITE_NAME || "拾光志";
  return {
    name: siteName,
    short_name: "拾光志",
    description: "年度热力图、食记与体重、个人备忘与装修记录",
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
        src: "/logo.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
    ],
    share_target: {
      action: "/share-target",
      method: "POST",
      enctype: "multipart/form-data",
      params: {
        title: "title",
        text: "text",
        url: "url",
        files: [
          {
            name: "images",
            accept: ["image/*"],
          },
        ],
      },
    },
  };
}
