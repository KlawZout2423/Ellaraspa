import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  return ["", "/book", "/about", "/location", "/my-booking", "/privacy"].map((path) => ({
    url: `${siteUrl()}${path}`,
  }));
}
