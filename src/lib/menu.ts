// One list of everything a guest can choose from: treatments first, then special packages.

import { isPlaceholderService } from "./brand.ts";
import { formatPrice } from "./format.ts";
import { serviceImage } from "./service-images.ts";
import type { Package, Service } from "./types.ts";

export type MenuItem =
  | {
      kind: "treatment";
      id: string;
      name: string;
      description: string;
      expect: string[];
      price: string;
      image: string;
      /** Shown from the flyers until the real service exists; can't be booked online. */
      placeholder: boolean;
    }
  | {
      kind: "package";
      id: string;
      name: string;
      label: string;
      description: string;
      includes: string[];
      price: string;
      image: string;
    };

export function menuItems(services: Service[], packages: Package[], currency: string): MenuItem[] {
  return [
    ...services.map(
      (s): MenuItem => ({
        kind: "treatment",
        id: s.id,
        name: s.name,
        description: s.description,
        expect: s.expect ?? [],
        price: formatPrice(s.price, currency),
        image: serviceImage(s.name, s.image),
        placeholder: isPlaceholderService(s.id),
      }),
    ),
    ...packages.map(
      (p): MenuItem => ({
        kind: "package",
        id: p.id,
        name: p.name,
        label: p.label,
        description: p.description,
        includes: p.includes,
        price: formatPrice(p.price, currency),
        image: p.image,
      }),
    ),
  ];
}
