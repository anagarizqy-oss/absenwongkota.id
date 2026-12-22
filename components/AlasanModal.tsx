"use client";

import React, { useState } from "react";
import { X } from "lucide-react";

interface AlasanTarget {
  anggotaId: number;
  nama: string;
  status: "IZIN" | "SAKIT";
  initialAlasan?: string | null;
}

interface AlasanModalProps {
  target: AlasanTarget | null;
  onClose: () => void;
  onConfirm: (alasan: string) => void;
}

function AlasanModalForm({
  target,
  onClose,
  onConfirm,
}: {
  target: AlasanTarget;
  onClose: () => void;
  onConfirm: (alasan: string) => void;
}) {
  const [alasan, setAlasan] = useState(target.initialAlasan ?? "");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onConfirm(alasan.trim());
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md rounded-t-3xl border border-slate-200 bg-white p-6 shadow-2xl sm:rounded-2xl">
        <div className="flex items-center justify-between pb-3">
          <div>
            <span
              className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-bold ${
                target.status === "IZIN"
                  ? "bg-amber-100 text-amber-800"
                  : "bg-rose-100 text-rose-800"
              }`}
            >
              Status {target.status}
            </span>
            <h3 className="mt-1 text-base font-bold text-slate-900">
              {target.nama}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Alasan / Keterangan {target.status === "IZIN" ? "Izin" : "Sakit"}
            </label>
            <textarea
              rows={3}
              required
              value={alasan}
              onChange={(e) => setAlasan(e.target.value)}
              placeholder={
                target.status === "IZIN"
                  ? "Contoh: Ada acara keluarga / bekerja lembur"
                  : "Contoh: Sedang demam / kurang enak badan"
              }
              className="w-full rounded-xl border border-slate-200 p-3 text-sm outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="submit"
              className="min-h-[44px] rounded-xl bg-emerald-600 px-5 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              Simpan Status
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function AlasanModal({ target, onClose, onConfirm }: AlasanModalProps) {
  if (!target) return null;
  return (
    <AlasanModalForm
      key={`${target.anggotaId}-${target.status}`}
      target={target}
      onClose={onClose}
      onConfirm={onConfirm}
    />
  );
}
