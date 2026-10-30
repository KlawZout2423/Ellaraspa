import { socialLinks } from "@/lib/contact";
import type { Settings } from "@/lib/types";

/** Nothing shows until the owner has added a social page in Settings. */
export function SocialLinks({
  settings,
  className,
  linkClassName,
}: {
  settings: Settings;
  className: string;
  linkClassName: string;
}) {
  const links = socialLinks(settings);
  if (links.length === 0) return null;
  return (
    <p className={className}>
      {links.map((link, i) => (
        <span key={link.label}>
          {i > 0 && " · "}
          <a href={link.href} target="_blank" rel="noopener noreferrer" className={linkClassName}>
            {link.label}
          </a>
        </span>
      ))}
    </p>
  );
}
