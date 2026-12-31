import type {
  KepengurusanItem,
  PeranPengurusType,
  TingkatSesiType,
} from "./types";

export const TINGKAT_ORDER: TingkatSesiType[] = ["DAERAH", "DESA", "KELOMPOK"];

export const PERAN_PENGURUS_META: Record<
  PeranPengurusType,
  {
    label: string;
    shortLabel: string;
    badgeClass: string;
    order: number;
  }
> = {
  KIAYI: {
    label: "Bapak Kiayi",
    shortLabel: "Kiayi",
    badgeClass:
      "bg-amber-100 text-amber-900 ring-1 ring-amber-300",
    order: 0,
  },
  WAKIL_KIAYI: {
    label: "Wakil Kiayi",
    shortLabel: "Wakil Kiayi",
    badgeClass:
      "bg-indigo-100 text-indigo-800 ring-1 ring-indigo-300",
    order: 1,
  },
  PENGURUS: {
    label: "Pengurus",
    shortLabel: "Pengurus",
    badgeClass:
      "bg-emerald-100 text-emerald-800 ring-1 ring-emerald-300",
    order: 2,
  },
};

export function parseTargetPengurusJson(raw: unknown): TingkatSesiType[] {
  if (!Array.isArray(raw)) return [];
  const valid = new Set<string>(TINGKAT_ORDER);
  const unique = Array.from(
    new Set(
      raw
        .map((v) => String(v ?? "").toUpperCase().trim())
        .filter((v) => valid.has(v))
    )
  ) as TingkatSesiType[];
  return unique.sort(
    (a, b) => TINGKAT_ORDER.indexOf(a) - TINGKAT_ORDER.indexOf(b)
  );
}

/**
 * Mengembalikan opsi target pengurus yang boleh dipilih oleh tiap role admin
 * saat membuat/mengedit pengajian:
 * - DAERAH: Pengurus Daerah, Pengurus Desa, Pengurus Kelompok
 * - DESA: Pengurus Desa, Pengurus Kelompok
 * - KELOMPOK: Pengurus Kelompok
 */
export function getAllowedTargetPengurusOptions(
  role: TingkatSesiType
): Array<{ id: TingkatSesiType; label: string; desc: string }> {
  if (role === "DAERAH") {
    return [
      {
        id: "DAERAH",
        label: "Pengurus Daerah",
        desc: "Kiayi, Wakil Kiayi & Pengurus Daerah",
      },
      {
        id: "DESA",
        label: "Pengurus Tiap Desa",
        desc: "Kiayi, Wakil Kiayi & Pengurus seluruh Desa",
      },
      {
        id: "KELOMPOK",
        label: "Pengurus Tiap Kelompok",
        desc: "Kiayi, Wakil Kiayi & Pengurus seluruh Kelompok",
      },
    ];
  }
  if (role === "DESA") {
    return [
      {
        id: "DESA",
        label: "Pengurus Desa",
        desc: "Kiayi, Wakil Kiayi & Pengurus Desa ini",
      },
      {
        id: "KELOMPOK",
        label: "Pengurus Tiap Kelompok",
        desc: "Kiayi, Wakil Kiayi & Pengurus tiap Kelompok di Desa ini",
      },
    ];
  }
  return [
    {
      id: "KELOMPOK",
      label: "Pengurus Kelompok",
      desc: "Kiayi, Wakil Kiayi & Pengurus Kelompok ini",
    },
  ];
}

export function formatTargetPengurusLabel(
  targetPengurus: TingkatSesiType[]
): string {
  if (!targetPengurus || targetPengurus.length === 0) {
    return "Semua Jamaah";
  }
  const labels = targetPengurus.map((t) =>
    t === "DAERAH"
      ? "Pengurus Daerah"
      : t === "DESA"
        ? "Pengurus Desa"
        : "Pengurus Kelompok"
  );
  return `${labels.join(" + ")} (Wajib Kiayi & Wakil)`;
}

export function formatKepengurusanBadge(item: KepengurusanItem): string {
  const levelLabel =
    item.tingkat === "DAERAH"
      ? "Daerah"
      : item.tingkat === "DESA"
        ? `Desa${item.desaNama ? ` ${item.desaNama}` : ""}`
        : `Kelompok${item.kelompokNama ? ` ${item.kelompokNama}` : ""}`;

  if (item.peran === "KIAYI") {
    return `Kiayi ${levelLabel}`;
  }
  if (item.peran === "WAKIL_KIAYI") {
    return `Wakil Kiayi ${levelLabel}`;
  }
  const bagian = item.jabatan?.trim();
  return bagian ? `Pengurus ${levelLabel}: ${bagian}` : `Pengurus ${levelLabel}`;
}

export function sortKepengurusans(
  list: KepengurusanItem[]
): KepengurusanItem[] {
  return [...list].sort((a, b) => {
    const tCmp = TINGKAT_ORDER.indexOf(a.tingkat) - TINGKAT_ORDER.indexOf(b.tingkat);
    if (tCmp !== 0) return tCmp;
    return PERAN_PENGURUS_META[a.peran].order - PERAN_PENGURUS_META[b.peran].order;
  });
}

const JABATAN_PRIORITY_KEYWORDS: Array<{ match: RegExp; weight: number }> = [
  { match: /^ketua\s*(umum)?$/i, weight: 10 },
  { match: /^ketua\b/i, weight: 15 },
  { match: /^wakil\s*ketua\b/i, weight: 20 },
  { match: /^sekretaris\b/i, weight: 30 },
  { match: /^wakil\s*sekretaris\b/i, weight: 35 },
  { match: /^bendahara\b/i, weight: 40 },
  { match: /^wakil\s*bendahara\b/i, weight: 45 },
];

export interface JabatanGroupMeta {
  key: string;
  label: string;
  priority: number;
}

/**
 * Mengelompokkan & mengurutkan jabatan pengurus secara otomatis:
 * 1. Bapak Kiayi
 * 2. Wakil Kiayi
 * 3. Jabatan struktural inti (Ketua, Wakil Ketua, Sekretaris, Bendahara)
 * 4. Jabatan lainnya yang diisi admin (urut A-Z, digabung case-insensitive)
 * 5. Pengurus tanpa keterangan jabatan (paling akhir)
 */
export function resolveJabatanGroupMeta(
  peran: PeranPengurusType,
  jabatan: string | null | undefined
): JabatanGroupMeta {
  if (peran === "KIAYI") {
    return { key: "PERAN:KIAYI", label: "Bapak Kiayi", priority: 0 };
  }
  if (peran === "WAKIL_KIAYI") {
    return { key: "PERAN:WAKIL_KIAYI", label: "Wakil Kiayi", priority: 1 };
  }
  const clean = String(jabatan ?? "").replace(/\s+/g, " ").trim();
  if (!clean) {
    return {
      key: "JABATAN:__KOSONG__",
      label: "Pengurus (Tanpa Keterangan Jabatan)",
      priority: 999,
    };
  }
  const lower = clean.toLowerCase();
  let priority = 100;
  for (const rule of JABATAN_PRIORITY_KEYWORDS) {
    if (rule.match.test(clean)) {
      priority = rule.weight;
      break;
    }
  }
  const titleLabel = clean
    .split(" ")
    .map((word) =>
      word.length <= 3 && word === word.toUpperCase()
        ? word
        : word.charAt(0).toUpperCase() + word.slice(1)
    )
    .join(" ");

  return {
    key: `JABATAN:${lower}`,
    label: titleLabel,
    priority,
  };
}

export function compareJabatanGroups(
  a: JabatanGroupMeta,
  b: JabatanGroupMeta
): number {
  if (a.priority !== b.priority) return a.priority - b.priority;
  return a.label.localeCompare(b.label, "id", { sensitivity: "base" });
}
