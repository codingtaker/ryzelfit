import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "RYZELFit", short_name: "RYZELFit", lang: "fr", start_url: "/", display: "standalone",
    description: "Des quêtes de sport chaque jour, entre amis.",
    background_color: "#0d1b21", theme_color: "#0d1b21",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
