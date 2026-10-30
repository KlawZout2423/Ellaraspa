import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      // "/book/" is each guest's own booking page; "/book" itself stays open.
      disallow: ["/dashboard", "/login", "/book/"],
    },
    sitemap: `${siteUrl()}/sitemap.xml`,
  };
}
