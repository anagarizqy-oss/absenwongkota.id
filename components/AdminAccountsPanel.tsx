"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Building2,
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import type {
  AdminSession,
  ManagedAdminAccount,
  WilayahBreakdownItem,
} from "@/lib/types";

interface AdminAccountsPanelProps {
  admin: AdminSession;
  desaList: WilayahBreakdownItem[];
}

export function AdminAccountsPanel({
  admin,
  desaList,
}: AdminAccountsPanelProps) {
  const [accounts, setAccounts] = useState<ManagedAdminAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<"ALL" | "DESA" | "KELOMPOK">(
    "ALL"
  );
  const [desaFilter, setDesaFilter] = useState<number>(0);

  const [revealAll, setRevealAll] = useState(false);
  const [revealedIds, setRevealedIds] = useState<Record<number, boolean>>({});
  const [copiedKey, setCopiedKey] = useState<string>("");

  const [editingAccount, setEditingAccount] =
    useState<ManagedAdminAccount | null>(null);
  const [editNama, setEditNama] = useState("");
  const [editPassword, setEditPassword] = useState("");
  const [showEditPassword, setShowEditPassword] = useState(true);
  const [saving, setSaving] = useState(false);
  const [resettingId, setResettingId] = useState<number | null>(null);
  const [editError, setEditError] = useState("");
  const [successBanner, setSuccessBanner] = useState("");

  const fetchAccountsList = useCallback(async () => {
    const res = await fetch("/api/admin-accounts", { cache: "no-store" });
    const json = await res.json();
    if (!res.ok) {
      throw new Error(json.error || "Gagal memuat daftar akun admin.");
    }
    return (json.accounts ?? []) as ManagedAdminAccount[];
  }, []);

  const loadAccounts = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const list = await fetchAccountsList();
      setAccounts(list);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Tidak dapat terhubung ke server."
      );
    } finally {
      setLoading(false);
    }
  }, [fetchAccountsList]);

  useEffect(() => {
    let cancelled = false;
    fetchAccountsList()
      .then((list) => {
        if (!cancelled) {
          setAccounts(list);
          setError("");
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Tidak dapat terhubung ke server."
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [fetchAccountsList]);

  const filteredAccounts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return accounts.filter((acc) => {
      if (roleFilter !== "ALL" && acc.role !== roleFilter) return false;
      if (desaFilter && acc.desaId !== desaFilter) return false;
      if (q) {
        const hay = `${acc.username} ${acc.namaLengkap} ${acc.desaNama ?? ""} ${acc.kelompokNama ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [accounts, search, roleFilter, desaFilter]);

  const desaCount = useMemo(
    () => accounts.filter((a) => a.role === "DESA").length,
    [accounts]
  );
  const kelompokCount = useMemo(
    () => accounts.filter((a) => a.role === "KELOMPOK").length,
    [accounts]
  );

  const toggleRevealRow = (id: number) => {
    setRevealedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleCopy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(""), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const openEditModal = (acc: ManagedAdminAccount) => {
    setEditingAccount(acc);
    setEditNama(acc.namaLengkap);
    setEditPassword("");
    setEditError("");
    setShowEditPassword(true);
  };

  const generateRandomPassword = () => {
    const chars = "abcdefghjkmnpqrstuvwxyz23456789";
    let res = "wkt";
    for (let i = 0; i < 6; i++) {
      res += chars[Math.floor(Math.random() * chars.length)];
    }
    setEditPassword(res);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAccount) return;
    setEditError("");
    setSaving(true);

    try {
      const payload: { namaLengkap: string; newPassword?: string } = {
        namaLengkap: editNama,
      };
      if (editPassword.trim().length > 0) {
        payload.newPassword = editPassword.trim();
      }

      const res = await fetch(`/api/admin-accounts/${editingAccount.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        setEditError(json.error || "Gagal menyimpan perubahan akun.");
        setSaving(false);
        return;
      }

      setAccounts((prev) =>
        prev.map((a) => (a.id === editingAccount.id ? json.account : a))
      );
      setSuccessBanner(json.message || "Akun admin berhasil diperbarui.");
      setEditingAccount(null);
      setTimeout(() => setSuccessBanner(""), 4000);
    } catch {
      setEditError("Terjadi kesalahan koneksi.");
    }
    setSaving(false);
  };

  const handleResetSessions = async (acc: ManagedAdminAccount) => {
    if (
      !window.confirm(
        `Putuskan semua sesi login aktif untuk akun ${acc.username} (${acc.namaLengkap})?\nSemua perangkat yang sedang login dengan akun ini harus masuk ulang.`
      )
    ) {
      return;
    }

    setResettingId(acc.id);
    setEditError("");
    try {
      const res = await fetch(`/api/admin-accounts/${acc.id}/sessions`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok) {
        if (editingAccount?.id === acc.id) {
          setEditError(json.error || "Gagal mereset sesi login.");
        } else {
          setError(json.error || "Gagal mereset sesi login.");
        }
        return;
      }

      setSuccessBanner(
        `Semua perangkat pada akun ${acc.username} berhasil diputuskan.`
      );
      setTimeout(() => setSuccessBanner(""), 4000);
    } catch {
      if (editingAccount?.id === acc.id) {
        setEditError("Terjadi kesalahan koneksi saat mereset sesi.");
      } else {
        setError("Terjadi kesalahan koneksi saat mereset sesi.");
      }
    } finally {
      setResettingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-extrabold text-slate-900 sm:text-xl">
                {admin.role === "DAERAH"
                  ? "Kelola Akun & Kata Sandi Admin Desa & Kelompok"
                  : `Kelola Akun & Kata Sandi Admin Kelompok — Desa ${admin.desaNama ?? ""}`}
              </h1>
              <p className="mt-0.5 text-xs text-slate-500">
                {admin.role === "DAERAH"
                  ? `Pantau kata sandi dan bantu reset akun apabila Admin Desa (${desaCount}) atau Admin Kelompok (${kelompokCount}) lupa kata sandi.`
                  : `Pantau kata sandi dan bantu reset akun apabila Admin Kelompok (${kelompokCount}) di Desa ${admin.desaNama ?? ""} lupa kata sandi.`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setRevealAll((v) => !v)}
              className={`inline-flex min-h-[42px] items-center gap-2 rounded-xl border px-3.5 text-xs font-semibold transition ${
                revealAll
                  ? "border-emerald-600 bg-emerald-50 text-emerald-800"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              {revealAll ? (
                <>
                  <EyeOff className="h-4 w-4" />
                  Sembunyikan Semua Sandi
                </>
              ) : (
                <>
                  <Eye className="h-4 w-4 text-emerald-600" />
                  Tampilkan Semua Sandi
                </>
              )}
            </button>
            <button
              type="button"
              onClick={loadAccounts}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loading ? "animate-spin text-emerald-600" : ""}`}
              />
              Segarkan
            </button>
          </div>
        </div>

        {successBanner && (
          <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
            {successBanner}
          </div>
        )}

        {error && (
          <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
            {error}
          </div>
        )}

        {/* Filter Bar */}
        <div className="mt-5 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari username, nama, atau wilayah..."
              className="min-h-[44px] w-full rounded-xl border border-slate-200 pl-9 pr-3 text-sm outline-none focus:border-emerald-600"
            />
          </div>

          {admin.role === "DAERAH" && (
            <>
              <select
                value={roleFilter}
                onChange={(e) =>
                  setRoleFilter(e.target.value as "ALL" | "DESA" | "KELOMPOK")
                }
                className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-emerald-600"
              >
                <option value="ALL">
                  Semua Level ({accounts.length})
                </option>
                <option value="DESA">Admin Desa ({desaCount})</option>
                <option value="KELOMPOK">
                  Admin Kelompok ({kelompokCount})
                </option>
              </select>

              <select
                value={desaFilter}
                onChange={(e) => setDesaFilter(Number(e.target.value))}
                className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-emerald-600"
              >
                <option value={0}>Semua Desa</option>
                {desaList.map((d) => (
                  <option key={d.id} value={d.id}>
                    Desa {d.nama}
                  </option>
                ))}
              </select>
            </>
          )}
        </div>

        {/* Account List */}
        {loading ? (
          <div className="mt-5 rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
            Memuat daftar akun admin...
          </div>
        ) : filteredAccounts.length === 0 ? (
          <div className="mt-5 rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
            Tidak ada akun admin yang cocok dengan pencarian.
          </div>
        ) : (
          <>
            <p className="mt-4 flex items-center justify-between text-[11px] font-semibold text-emerald-700 sm:hidden">
              <span>Geser ke samping untuk akun admin lainnya</span>
              <span>{filteredAccounts.length} Akun →</span>
            </p>
            <div className="mt-2.5 flex snap-x snap-mandatory gap-3 overflow-x-auto pb-2 sm:mt-5 sm:block sm:divide-y sm:divide-slate-100 sm:overflow-visible sm:rounded-2xl sm:border sm:border-slate-200 sm:pb-0">
              {filteredAccounts.map((acc) => {
                const isVisible = revealAll || Boolean(revealedIds[acc.id]);
                const passwordDisplay = acc.passwordPlain
                  ? isVisible
                    ? acc.passwordPlain
                    : "••••••••••"
                  : "Belum tercatat (klik Atur Sandi)";

                return (
                  <div
                    key={acc.id}
                    className="flex w-[86%] shrink-0 snap-start flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition hover:bg-slate-50/70 sm:w-auto sm:shrink sm:rounded-none sm:border-0 sm:shadow-none lg:flex-row lg:items-center lg:justify-between"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            acc.role === "DESA"
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-slate-100 text-slate-700"
                          }`}
                        >
                          {acc.role === "DESA" ? (
                            <Building2 className="h-3 w-3" />
                          ) : (
                            <Users className="h-3 w-3" />
                          )}
                          {acc.role === "DESA" ? "Admin Desa" : "Admin Kelompok"}
                        </span>

                        <span className="text-xs font-semibold text-slate-500">
                          {acc.role === "DESA"
                            ? `Desa ${acc.desaNama ?? ""}`
                            : `${acc.kelompokNama ?? ""} • Desa ${acc.desaNama ?? ""}`}
                        </span>
                      </div>

                      <div className="truncate text-sm font-bold text-slate-900">
                        {acc.namaLengkap}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                        <span>Username:</span>
                        <code className="max-w-full truncate rounded-md bg-slate-100 px-2 py-0.5 font-mono font-bold text-slate-800">
                          {acc.username}
                        </code>
                        <button
                          type="button"
                          onClick={() =>
                            handleCopy(acc.username, `user-${acc.id}`)
                          }
                          className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                          title="Salin username"
                        >
                          {copiedKey === `user-${acc.id}` ? (
                            <Check className="h-3 w-3 text-emerald-600" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                        </button>
                      </div>
                    </div>

                    {/* Password Viewer & Reset Action */}
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                      <div className="flex min-h-[42px] items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5">
                        <div className="flex min-w-0 items-center gap-2">
                          <KeyRound className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                          <span
                            className={`truncate font-mono text-xs font-bold ${
                              acc.passwordPlain
                                ? "text-slate-900"
                                : "font-sans font-medium text-amber-700"
                            }`}
                          >
                            {passwordDisplay}
                          </span>
                        </div>

                        {acc.passwordPlain && (
                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              onClick={() => toggleRevealRow(acc.id)}
                              className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 hover:bg-white hover:text-slate-800"
                              aria-label={
                                isVisible
                                  ? "Sembunyikan sandi"
                                  : "Lihat sandi"
                              }
                            >
                              {isVisible ? (
                                <EyeOff className="h-3.5 w-3.5" />
                              ) : (
                                <Eye className="h-3.5 w-3.5" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleCopy(
                                  acc.passwordPlain ?? "",
                                  `pass-${acc.id}`
                                )
                              }
                              className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-500 hover:bg-white hover:text-slate-800"
                              aria-label="Salin kata sandi"
                            >
                              {copiedKey === `pass-${acc.id}` ? (
                                <Check className="h-3.5 w-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" />
                              )}
                            </button>
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openEditModal(acc)}
                          className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-700"
                        >
                          <KeyRound className="h-3.5 w-3.5" />
                          Atur Sandi / Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleResetSessions(acc)}
                          disabled={resettingId === acc.id}
                          className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 text-xs font-semibold text-amber-800 transition hover:bg-amber-100 disabled:opacity-60"
                        >
                          <LogOut className="h-3.5 w-3.5" />
                          {resettingId === acc.id ? "Mereset..." : "Reset Sesi"}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Modal Edit Akun & Reset Kata Sandi */}
      {editingAccount && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-t-3xl border border-slate-200 bg-white p-6 shadow-2xl sm:rounded-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <span className="inline-block rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                  {editingAccount.role === "DESA"
                    ? `Admin Desa ${editingAccount.desaNama ?? ""}`
                    : `Admin Kelompok ${editingAccount.kelompokNama ?? ""}`}
                </span>
                <h3 className="mt-1 text-base font-bold text-slate-900">
                  Atur Akun: {editingAccount.username}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingAccount(null)}
                className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="mt-4 space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Nama Lengkap Admin
                </label>
                <input
                  type="text"
                  required
                  value={editNama}
                  onChange={(e) => setEditNama(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-slate-200 px-3.5 text-sm outline-none focus:border-emerald-600"
                />
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-slate-700">
                    Kata Sandi Baru (Opsional, min 6 karakter)
                  </label>
                </div>
                <div className="relative">
                  <input
                    type={showEditPassword ? "text" : "password"}
                    value={editPassword}
                    onChange={(e) => setEditPassword(e.target.value)}
                    placeholder="Kosongkan jika tidak ingin ubah sandi"
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 pl-3.5 pr-10 text-sm outline-none focus:border-emerald-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowEditPassword((v) => !v)}
                    className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100"
                  >
                    {showEditPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>

                <div className="mt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setEditPassword("admin313354")}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    Reset ke admin313354
                  </button>
                  <button
                    type="button"
                    onClick={generateRandomPassword}
                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100"
                  >
                    <Sparkles className="h-3 w-3" />
                    Buat Sandi Acak
                  </button>
                  <button
                    type="button"
                    onClick={() => handleResetSessions(editingAccount)}
                    disabled={resettingId === editingAccount.id}
                    className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-60"
                  >
                    <LogOut className="h-3 w-3" />
                    {resettingId === editingAccount.id
                      ? "Mereset Sesi..."
                      : "Putuskan Semua Perangkat"}
                  </button>
                </div>
              </div>

              {editError && (
                <div className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                  {editError}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setEditingAccount(null)}
                  className="min-h-[44px] rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[44px] rounded-xl bg-emerald-600 px-5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                >
                  {saving ? "Menyimpan..." : "Simpan Perubahan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
