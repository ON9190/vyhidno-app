import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const base = process.env.APP_ORIGIN || "http://localhost:3000";
  return {
    rules: [{ userAgent: "*", allow: ["/", "/ceny"], disallow: ["/api/", "/profil", "/bazhannia", "/spovishchennia", "/pro/oplata", "/l/"] }],
    sitemap: `${base}/sitemap.xml`,
  };
}
