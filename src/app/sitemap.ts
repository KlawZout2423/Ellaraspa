import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  return ["", "/book", "/about", "/location", "/contact", "/my-booking", "/privacy", "/terms"].map((path) => ({
    url: `${siteUrl()}${path}`,
  }));
}
