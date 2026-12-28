import { z } from "zod";

// Metro resolves a literal require() to an asset ID on native and a local path on web.
const webPath = z.string().regex(/^(?:\/|\.\/)?assets\/(?:[\w-]+\/)*[\w.-]+\.webp(?:\?[\w=&.-]+)?$/);
const publicText = z
  .string()
  .trim()
  .min(1)
  .max(80)
  .regex(/^[^@\r\n]+$/);
const photo = z.strictObject({
  asset: z.union([z.int().positive(), webPath, z.object({ uri: webPath })]),
  rightsVerified: z.literal(true),
  credit: publicText,
  licence: publicText,
});
type Photo = z.infer<typeof photo>;
type Registry = Record<string, { shared?: Photo; branches?: Record<string, Photo> }>;

// Register only public assets and attribution here. Keep proof of permission private.
// A shared photo must represent all branches. See docs/MANDSKABSFORDELE.md.
const photos: Registry = {};

export function photosFor(shopId: string, branchId: string, demo: boolean, registry = photos): Photo[] {
  if (demo || shopId.startsWith("demo-") || branchId.startsWith("demo-")) return [];
  const shop = registry[shopId];
  if (!shop) return [];
  return [shop.branches?.[branchId], shop.shared].flatMap((entry) => {
    if (!entry) return [];
    const result = photo.safeParse(entry);
    return result.success ? [result.data] : [];
  });
}
