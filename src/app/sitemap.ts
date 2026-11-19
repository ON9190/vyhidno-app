import type { MetadataRoute } from "next";
import { MODELS } from "@/lib/catalog";

export const dynamic = "force-dynamic";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = process.env.APP_ORIGIN || "http://localhost:3000";
  const now = new Date();
  return [
    { url: `${base}/`, lastModified: now, changeFrequency: "hourly", priority: 1 },
    { url: `${base}/znakhidky`, lastModified: now, changeFrequency: "hourly", priority: 0.9 },
    { url: `${base}/ceny`, lastModified: now, changeFrequency: "daily", priority: 0.9 },
    { url: `${base}/zbirka`, changeFrequency: "weekly", priority: 0.7 },
    { url: `${base}/pro`, changeFrequency: "monthly", priority: 0.6 },
    ...MODELS.map((m) => ({ url: `${base}/ceny/${m.id}`, lastModified: now, changeFrequency: "daily" as const, priority: 0.8 })),
  ];
}
