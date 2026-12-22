"use client";

import React, { useEffect, useState } from "react";
import QRCode from "qrcode";
import {
  Calendar,
  Clock,
  Copy,
  Check,
  ExternalLink,
  MapPin,
  BookOpen,
  X,
} from "lucide-react";
import { formatTanggalIndo, formatTargetPesertaLabel } from "@/lib/format";
import { formatTargetKategoriLabel } from "@/lib/kategori-usia";
import type { SesiSummary } from "@/lib/types";

interface QrProjectorModalProps {
  sesi: SesiSummary | null;
  onClose: () => void;
}

export function QrProjectorModal({ sesi, onClose }: QrProjectorModalProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [absenUrl, setAbsenUrl] = useState<string>("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!sesi) return;
    let cancelled = false;
    const origin =
      typeof window !== "undefined" ? window.location.origin : "";
    const targetUrl = `${origin}/absen/${sesi.kodeSesi}`;

    QRCode.toDataURL(targetUrl, {
      width: 420,
      margin: 2,
      color: {
        dark: "#0f172a",
        light: "#ffffff",
      },
      errorCorrectionLevel: "H",
    })
      .then((url) => {
        if (!cancelled) {
          setAbsenUrl(targetUrl);
          setQrDataUrl(url);
        }
      })
      .catch((err) => console.error("QR generation failed:", err));

    return () => {
      cancelled = true;
    };
  }, [sesi]);

  if (!sesi) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(absenUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/95 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Proyektor QR Presensi"
    >
      <div className="relative flex max-h-[95vh] w-full max-w-4xl flex-col overflow-y-auto rounded-3xl border border-emerald-500/30 bg-slate-900 text-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div className="flex items-center gap-3">
            <span
              className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wider ${
                sesi.isAktif
                  ? "bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/40"
                  : "bg-rose-500/20 text-rose-300 ring-1 ring-rose-400/40"
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  sesi.isAktif ? "animate-pulse bg-emerald-400" : "bg-rose-400"
                }`}
              />
              {sesi.isAktif ? "Sesi Aktif Dibuka" : "Sesi Ditutup"}
            </span>
            <span className="font-mono text-xs text-slate-400">
              Kode: {sesi.kodeSesi}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-slate-800 text-slate-300 transition hover:bg-slate-700 hover:text-white"
            aria-label="Tutup Proyektor QR"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid gap-8 p-6 md:grid-cols-12 md:items-center md:p-8">
          <div className="flex flex-col items-center justify-center md:col-span-5">
            <div className="rounded-3xl bg-white p-5 shadow-xl ring-4 ring-emerald-500/30">
              {qrDataUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={qrDataUrl}
                  alt={`QR Absensi ${sesi.judulAgenda}`}
                  className="h-64 w-64 object-contain sm:h-72 sm:w-72"
                />
              ) : (
                <div className="flex h-64 w-64 items-center justify-center text-sm text-slate-500">
                  Membuat QR...
                </div>
              )}
            </div>
            <p className="mt-4 text-center text-sm font-medium text-emerald-300">
              Scan QR di atas dengan kamera HP untuk mengisi presensi
            </p>
          </div>

          <div className="space-y-5 md:col-span-7">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-emerald-400">
                ABSEN WONGKOTA —{" "}
                {sesi.tingkat === "DAERAH"
                  ? "TINGKAT DAERAH"
                  : sesi.tingkat === "DESA"
                    ? `DESA ${sesi.desaNama ?? ""}`
                    : `KELOMPOK ${sesi.kelompokNama ?? ""}`}
              </p>
              <h2 className="mt-1.5 text-2xl font-extrabold leading-tight text-white sm:text-3xl">
                {sesi.judulAgenda}
              </h2>
              <p className="mt-1.5 text-xs font-semibold text-emerald-300">
                Peserta: {formatTargetPesertaLabel(sesi.targetPeserta)} •{" "}
                {formatTargetKategoriLabel(sesi.targetKategori)}
              </p>
            </div>

            <div className="grid gap-3 rounded-2xl bg-slate-800/80 p-4 text-sm text-slate-200 ring-1 ring-white/10">
              <div className="flex items-center gap-3">
                <Calendar className="h-4 w-4 shrink-0 text-emerald-400" />
                <span>{formatTanggalIndo(sesi.tanggal)}</span>
              </div>
              <div className="flex items-center gap-3">
                <Clock className="h-4 w-4 shrink-0 text-emerald-400" />
                <span>
                  {sesi.jamMulai} – {sesi.jamSelesai} WIB
                </span>
              </div>
              <div className="flex items-center gap-3">
                <MapPin className="h-4 w-4 shrink-0 text-emerald-400" />
                <span>{sesi.tempat}</span>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                <BookOpen className="h-4 w-4 text-emerald-400" />
                <span>Materi &amp; Pemateri</span>
              </div>
              <div className="grid gap-2">
                {sesi.daftarMateri.map((item, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between rounded-xl bg-slate-800/60 px-4 py-2.5 text-sm ring-1 ring-white/10"
                  >
                    <span className="font-semibold text-white">
                      {item.materi}
                    </span>
                    <span className="text-emerald-300">{item.pemateri}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-slate-800 px-4 py-2 text-sm font-semibold text-slate-100 ring-1 ring-white/15 transition hover:bg-slate-700"
              >
                {copied ? (
                  <>
                    <Check className="h-4 w-4 text-emerald-400" />
                    Tautan Disalin
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" />
                    Salin Link Absen
                  </>
                )}
              </button>
              <a
                href={`/absen/${sesi.kodeSesi}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-500"
              >
                <ExternalLink className="h-4 w-4" />
                Buka Halaman Absen
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
