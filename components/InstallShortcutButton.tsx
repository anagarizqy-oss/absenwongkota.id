"use client";

import React, { useEffect, useState, useSyncExternalStore } from "react";
import {
  CheckCircle2,
  Download,
  Laptop,
  Share,
  Smartphone,
  X,
} from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

type PlatformTab = "windows" | "android" | "ios";

function detectPlatform(): PlatformTab {
  if (typeof navigator === "undefined") return "windows";
  const ua = navigator.userAgent.toLowerCase();
  if (/iphone|ipad|ipod/.test(ua)) return "ios";
  if (/android/.test(ua)) return "android";
  return "windows";
}

function subscribeStandalone(callback: () => void) {
  if (typeof window === "undefined") return () => {};
  const mq = window.matchMedia("(display-mode: standalone)");
  mq.addEventListener("change", callback);
  return () => mq.removeEventListener("change", callback);
}

function getStandaloneSnapshot(): boolean {
  if (typeof window === "undefined") return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    Boolean(nav.standalone)
  );
}

interface InstallShortcutButtonProps {
  variant?: "sidebar" | "compact" | "login";
}

export function InstallShortcutButton({
  variant = "login",
}: InstallShortcutButtonProps) {
  const isStandalone = useSyncExternalStore(
    subscribeStandalone,
    getStandaloneSnapshot,
    () => false
  );

  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [showGuide, setShowGuide] = useState(false);
  const [activeTab, setActiveTab] = useState<PlatformTab>("windows");
  const [installedBanner, setInstalledBanner] = useState(false);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setDeferredPrompt(null);
      setInstalledBanner(true);
      setShowGuide(false);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleAppInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  if (isStandalone) {
    return null;
  }

  const handleOpenOrInstall = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setDeferredPrompt(null);
        return;
      }
    }
    setActiveTab(detectPlatform());
    setShowGuide(true);
  };

  const handleDownloadWindowsUrl = () => {
    const targetUrl =
      typeof window !== "undefined" ? `${window.location.origin}/` : "/";
    const content = `[InternetShortcut]\r\nURL=${targetUrl}\r\n`;
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "ABSEN WONGKOTA.url";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      {installedBanner ? (
        <div className="flex items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>Shortcut aplikasi terpasang!</span>
        </div>
      ) : variant === "compact" ? (
        <button
          type="button"
          onClick={handleOpenOrInstall}
          className="flex h-8 w-8 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
          title="Pasang Shortcut ke Layar Utama"
          aria-label="Pasang Shortcut ke Layar Utama"
        >
          <Download className="h-4 w-4" />
        </button>
      ) : variant === "sidebar" ? (
        <button
          type="button"
          onClick={handleOpenOrInstall}
          className="mt-2 flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/80 px-3 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100"
        >
          <Download className="h-3.5 w-3.5 shrink-0" />
          <span>Pasang Shortcut App</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={handleOpenOrInstall}
          className="mt-3 flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 text-xs font-semibold text-slate-700 transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-800"
        >
          <Smartphone className="h-4 w-4 text-emerald-600" />
          <span>Pasang Shortcut (Windows / Android / iOS)</span>
        </button>
      )}

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Panduan Pasang Shortcut ABSEN WONGKOTA"
        >
          <div className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-slate-200 bg-white p-6 shadow-2xl sm:rounded-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Pasang Shortcut ke Layar Utama
                </h3>
                <p className="text-xs text-slate-500">
                  Sekali pencet langsung membuka ABSEN WONGKOTA
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100"
                aria-label="Tutup panduan"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Pilih Perangkat */}
            <div className="mt-4 grid grid-cols-3 gap-1.5 rounded-xl bg-slate-100 p-1">
              {[
                { id: "windows" as const, label: "Windows", icon: Laptop },
                { id: "android" as const, label: "Android", icon: Smartphone },
                { id: "ios" as const, label: "iPhone / iPad", icon: Share },
              ].map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-bold transition ${
                      active
                        ? "bg-emerald-600 text-white shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="mt-4 space-y-3 text-xs leading-relaxed text-slate-700">
              {activeTab === "windows" && (
                <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  <p className="font-bold text-slate-900">
                    Cara Pasang di Windows (Chrome / Edge):
                  </p>
                  <ol className="list-decimal space-y-1.5 pl-4">
                    <li>
                      Buka web ini di <strong>Google Chrome</strong> atau{" "}
                      <strong>Microsoft Edge</strong>.
                    </li>
                    <li>
                      Klik ikon <strong>Install / Aplikasi</strong> di ujung
                      kanan kolom alamat URL (atau menu{" "}
                      <strong>⋮ → Simpan dan bagikan → Buat pintasan</strong>).
                    </li>
                    <li>
                      Centang <strong>Buka sebagai jendela</strong> agar
                      tampil seperti aplikasi desktop.
                    </li>
                  </ol>
                  <button
                    type="button"
                    onClick={handleDownloadWindowsUrl}
                    className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    <Download className="h-4 w-4" />
                    Download File Shortcut Desktop (.url)
                  </button>
                </div>
              )}

              {activeTab === "android" && (
                <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  <p className="font-bold text-slate-900">
                    Cara Pasang di HP Android (Chrome):
                  </p>
                  <ol className="list-decimal space-y-1.5 pl-4">
                    <li>
                      Buka link web ini menggunakan aplikasi{" "}
                      <strong>Google Chrome</strong>.
                    </li>
                    <li>
                      Ketuk tombol <strong>titik tiga (⋮)</strong> di pojok
                      kanan atas.
                    </li>
                    <li>
                      Pilih <strong>Tambahkan ke layar utama</strong> /{" "}
                      <strong>Install aplikasi</strong>.
                    </li>
                    <li>
                      Ikon <strong>ABSEN WONGKOTA</strong> langsung muncul di
                      layar utama HP Anda.
                    </li>
                  </ol>
                </div>
              )}

              {activeTab === "ios" && (
                <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  <p className="font-bold text-slate-900">
                    Cara Pasang di iPhone / iPad (Safari):
                  </p>
                  <ol className="list-decimal space-y-1.5 pl-4">
                    <li>
                      Pastikan membuka web ini di browser{" "}
                      <strong>Safari</strong> (bukan browser dalam WhatsApp).
                    </li>
                    <li>
                      Ketuk ikon <strong>Bagikan / Share</strong> (kotak dengan
                      panah ke atas) di bagian bawah layar.
                    </li>
                    <li>
                      Gulir ke bawah lalu pilih{" "}
                      <strong>Tambah ke Layar Utama</strong> (
                      <em>Add to Home Screen</em>).
                    </li>
                    <li>
                      Ketuk <strong>Tambah (Add)</strong> di pojok kanan atas.
                      Shortcut akan muncul seperti aplikasi iOS.
                    </li>
                  </ol>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-4 min-h-[44px] w-full rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Tutup
            </button>
          </div>
        </div>
      )}
    </>
  );
}
