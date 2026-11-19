import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Вигідно — радар цін на комп'ютерні деталі",
    short_name: "Вигідно",
    description: "Комп'ютерні деталі, дешевші за ринок. Сповіщення за хвилини.",
    id: "/",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#F4F6FA",
    theme_color: "#0B1B33",
    lang: "uk",
    categories: ["shopping", "utilities"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Мої бажання", url: "/bazhannia" },
      { name: "Підбір збірки", url: "/zbirka" },
    ],
  };
}
