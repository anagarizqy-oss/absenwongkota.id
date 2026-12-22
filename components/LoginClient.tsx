"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Building2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  MapPin,
  ShieldCheck,
  Sparkles,
  User,
  Users,
} from "lucide-react";
import { BrandLogo } from "./BrandLogo";
import { InstallShortcutButton } from "./InstallShortcutButton";
import type { RoleAdminType } from "@/lib/types";

export interface PublicKelompokOption {
  id: number;
  nama: string;
  desaId: number;
  adminUsername: string;
}

export interface PublicDesaOption {
  id: number;
  nama: string;
  kode: string;
  adminUsername: string;
  kelompoks: PublicKelompokOption[];
}

interface LoginClientProps {
  desas: PublicDesaOption[];
}

export function LoginClient({ desas }: LoginClientProps) {
  const router = useRouter();
  const [role, setRole] = useState<RoleAdminType>("DAERAH");
  const [selectedDesaId, setSelectedDesaId] = useState<number>(
    desas[0]?.id ?? 0
  );
  const [selectedKelompokId, setSelectedKelompokId] = useState<number>(
    desas[0]?.kelompoks[0]?.id ?? 0
  );
  const [username, setUsername] = useState<string>("admin_daerah");
  const [password, setPassword] = useState<string>("");
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>("");

  const activeDesa = useMemo(
    () => desas.find((d) => d.id === selectedDesaId) ?? desas[0],
    [desas, selectedDesaId]
  );

  const kelompokList = activeDesa?.kelompoks ?? [];

  const handleRoleChange = (nextRole: RoleAdminType) => {
    setRole(nextRole);
    setError("");
    if (nextRole === "DAERAH") {
      setUsername("admin_daerah");
    } else if (nextRole === "DESA") {
      const d = activeDesa ?? desas[0];
      if (d) {
        setSelectedDesaId(d.id);
        setUsername(d.adminUsername);
      }
    } else {
      const d = activeDesa ?? desas[0];
      const k = d?.kelompoks[0];
      if (d) setSelectedDesaId(d.id);
      if (k) {
        setSelectedKelompokId(k.id);
        setUsername(k.adminUsername);
      }
    }
  };

  const handleDesaChange = (nextDesaId: number) => {
    setSelectedDesaId(nextDesaId);
    setError("");
    const d = desas.find((item) => item.id === nextDesaId);
    if (!d) return;
    if (role === "DESA") {
      setUsername(d.adminUsername);
    } else if (role === "KELOMPOK") {
      const firstK = d.kelompoks[0];
      if (firstK) {
        setSelectedKelompokId(firstK.id);
        setUsername(firstK.adminUsername);
      } else {
        setSelectedKelompokId(0);
        setUsername("");
      }
    }
  };

  const handleKelompokChange = (nextKelompokId: number) => {
    setSelectedKelompokId(nextKelompokId);
    setError("");
    const k = kelompokList.find((item) => item.id === nextKelompokId);
    if (k && role === "KELOMPOK") {
      setUsername(k.adminUsername);
    }
  };

  const submitLogin = async (loginUsername: string, loginPassword: string) => {
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: loginUsername,
          password: loginPassword,
          role,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Gagal masuk ke sistem.");
        setLoading(false);
        return;
      }
      router.push("/");
      router.refresh();
    } catch {
      setError("Tidak dapat terhubung ke server.");
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitLogin(username, password);
  };

  const handleDemoLogin = async () => {
    const demoUser =
      role === "DAERAH"
        ? "admin_daerah"
        : role === "DESA"
          ? activeDesa?.adminUsername || "admin_wonogiri"
          : kelompokList.find((k) => k.id === selectedKelompokId)
              ?.adminUsername || "admin_bulusari";

    setUsername(demoUser);
    setPassword("admin313354");
    await submitLogin(demoUser, "admin313354");
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 py-8">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex flex-col items-center text-center">
          <BrandLogo size="lg" />
          <p className="mt-3 text-sm text-slate-500">
            Sistem Presensi Pengajian Daerah Wonogiri Kota
          </p>
        </div>

        <div className="mt-6">
          <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-slate-500">
            Pilih Level Admin
          </label>
          <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-100 p-1">
            {[
              { id: "DAERAH" as const, label: "Admin Daerah", icon: ShieldCheck },
              { id: "DESA" as const, label: "Admin Desa", icon: Building2 },
              { id: "KELOMPOK" as const, label: "Admin Kelompok", icon: Users },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = role === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleRoleChange(tab.id)}
                  className={`flex min-h-[44px] flex-col items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold transition ${
                    active
                      ? "bg-emerald-600 text-white shadow-sm"
                      : "text-slate-600 hover:bg-white/70 hover:text-slate-900"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span className="leading-tight">{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {role === "DAERAH" ? (
            <div className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-3 text-sm text-emerald-900">
              <MapPin className="h-4 w-4 shrink-0 text-emerald-600" />
              <div>
                <div className="text-xs font-medium text-emerald-700">
                  Wilayah Aktif
                </div>
                <div className="font-semibold">Daerah Wonogiri Kota</div>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div>
                <label
                  htmlFor="desa-select"
                  className="mb-1.5 block text-xs font-semibold text-slate-700"
                >
                  Pilih Desa
                </label>
                <select
                  id="desa-select"
                  value={selectedDesaId}
                  onChange={(e) => handleDesaChange(Number(e.target.value))}
                  className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm font-medium text-slate-900 outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/20"
                >
                  {desas.map((d) => (
                    <option key={d.id} value={d.id}>
                      Desa {d.nama} ({d.kelompoks.length} Kelompok)
                    </option>
                  ))}
                </select>
              </div>

              {role === "KELOMPOK" && (
                <div>
                  <label
                    htmlFor="kelompok-select"
                    className="mb-1.5 block text-xs font-semibold text-slate-700"
                  >
                    Pilih Kelompok
                  </label>
                  <select
                    id="kelompok-select"
                    value={selectedKelompokId}
                    onChange={(e) =>
                      handleKelompokChange(Number(e.target.value))
                    }
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm font-medium text-slate-900 outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/20"
                  >
                    {kelompokList.map((k) => (
                      <option key={k.id} value={k.id}>
                        {k.nama}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}

          <div>
            <label
              htmlFor="username-input"
              className="mb-1.5 block text-xs font-semibold text-slate-700"
            >
              Username Admin
            </label>
            <div className="relative">
              <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="username-input"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Contoh: admin_daerah"
                required
                className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3.5 text-sm text-slate-900 outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="password-input"
              className="mb-1.5 block text-xs font-semibold text-slate-700"
            >
              Kata Sandi
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="password-input"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Masukkan kata sandi"
                required
                className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white pl-10 pr-11 text-sm text-slate-900 outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                aria-label={
                  showPassword
                    ? "Sembunyikan kata sandi"
                    : "Tampilkan kata sandi"
                }
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60"
          >
            <KeyRound className="h-4 w-4" />
            {loading ? "Memproses..." : "Masuk ke Dashboard"}
          </button>

          <button
            type="button"
            disabled={loading}
            onClick={handleDemoLogin}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/80 px-4 text-sm font-semibold text-emerald-700 transition hover:bg-emerald-100 disabled:opacity-60"
          >
            <Sparkles className="h-4 w-4" />
            Masuk Cepat (Akun Demo)
          </button>
        </form>

        <InstallShortcutButton variant="login" />

        <p className="mt-4 text-center text-xs text-slate-400">
          Kata sandi bawaan seluruh akun admin:{" "}
          <code className="font-mono font-semibold text-slate-600">
            admin313354
          </code>
        </p>
      </div>
    </div>
  );
}
