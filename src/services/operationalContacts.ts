import { z } from "zod";
import { copenhagenDay } from "../lib/copenhagen";

const referral = "https://www.sundhed.dk/sundhedsfaglig/information-til-praksis/hovedstaden/almen-praksis/patientbehandling/patientforloeb/visitation-hovedside/";
export const strokeSource = referral + "visitationsmeddelelser-ny/neurologi-og-neurofysiologi/apopleksi-og-trombolyse-tci-ny/";
export const cardiologySource = referral + "visitationsmeddelelser-ny/kardiologi/";
export const cviSource = referral + "central-visitation/cvi-lok-tlf-fax/";

// Only numbers already present in the seed and independently matched to
// dated public references. This verifies the listed contact role only.
// A live active record is ALSO required. No offline reinstatement, aliases,
// alternate service or rerouting from a removed specialty to another ward.
type ContactEvidence = { phone: string; scope: string; source: string; fromMonth?: string };
const reviewed = new Map<string, ContactEvidence>([
  // Hospital switchboards only. These pages give no clinical effective
  // date. Require a live directory validity interval as well.
  ["GEH_main", { phone: "+4538673867", scope: "GEH:main", source: "https://www.gentoftehospital.dk/kontakt/Sider/default.aspx" }],
  ["GLO_main", { phone: "+4538633863", scope: "GLO:main", source: "https://www.rigshospitalet.dk/praktisk-information/paaroerende/sider/kontakt-til-indlagte.aspx" }],
  ["RH_trombolyse", { phone: "+4535456381", scope: "RH:trombolyse", source: strokeSource, fromMonth: "2026-05" }],
  ["BBH_trombolyse", { phone: "+4529203449", scope: "BBH:trombolyse", source: strokeSource, fromMonth: "2026-05" }],
  ["RH_kardiologi_bagvagt", { phone: "+4535451699", scope: "RH:kard_bv", source: cardiologySource, fromMonth: "2024-05" }],
  ["rh_kardiologisk_bagvagt", { phone: "+4535451699", scope: "support:rh_kardiologisk_bagvagt", source: cardiologySource, fromMonth: "2024-05" }],
  // The four CVI lines are listed in the May 2026 notice as well as the CVI directory.
  ["cvi_byen", { phone: "+4538697711", scope: "support:cvi_byen", source: strokeSource, fromMonth: "2026-05" }],
  ["cvi_nord", { phone: "+4538697733", scope: "support:cvi_nord", source: strokeSource, fromMonth: "2026-05" }],
  ["cvi_syd", { phone: "+4538697744", scope: "support:cvi_syd", source: strokeSource, fromMonth: "2026-05" }],
  ["cvi_midt", { phone: "+4538697722", scope: "support:cvi_midt", source: strokeSource, fromMonth: "2026-05" }],
]);

const liveContact = z.object({
  active: z.literal(true),
  phone: z.string().regex(/^(?:\+45)?\d{8}$/),
  deleted: z.literal(false).optional(),
  tombstone: z.literal(false).optional(),
  tombstoned: z.literal(false).optional(),
  inactive: z.literal(false).optional(),
  status: z.literal("active").optional(),
  deletedAt: z.null().optional(),
  source: z.string().optional(),
  scope: z.string().optional(),
  effectiveFrom: z.iso.date().optional(),
  effectiveUntil: z.iso.date().optional(),
  updatedAt: z.iso.datetime({ offset: true }).optional(),
});

export function verifyActiveContact(id: string, scope: string, raw: unknown, now = new Date()) {
  const match = reviewed.get(id);
  const parsed = liveContact.safeParse(raw);
  if (!match || match.scope !== scope || !parsed.success) return null;
  const item = parsed.data;
  const today = copenhagenDay(now);
  if ((!match.fromMonth && (!item.effectiveFrom || !item.effectiveUntil)) ||
      (match.fromMonth && today.slice(0, 7) < match.fromMonth) ||
      (item.updatedAt !== undefined && Date.parse(item.updatedAt) > now.getTime()) ||
      (item.effectiveFrom !== undefined && item.effectiveFrom > today) ||
      (item.effectiveUntil !== undefined && item.effectiveUntil < today) ||
      (item.source !== undefined && item.source !== match.source) ||
      (item.scope !== undefined && item.scope !== scope)) return null;
  const phone = item.phone.startsWith("+45") ? item.phone : "+45" + item.phone;
  return phone === match.phone ? { ...item, phone, source: match.source, scope } : null;
}

// A bounded server read prevents the loading state from becoming permanent.
export async function readDirectory<T>(request: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      request,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("CONTACT_TIMEOUT")), 5_000);
      }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}
