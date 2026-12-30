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
