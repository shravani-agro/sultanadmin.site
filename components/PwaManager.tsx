"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { cn } from "@/components/ui";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

interface PwaContextValue {
  canInstallNatively: boolean;
  isStandalone: boolean;
  isIos: boolean;
  install: () => Promise<void>;
  openGuide: () => void;
}

const PwaContext = createContext<PwaContextValue>({
  canInstallNatively: false,
  isStandalone: false,
  isIos: false,
  install: async () => {},
  openGuide: () => {},
});

export const usePwa = () => useContext(PwaContext);

const DISMISS_KEY = "sultanadmin_pwa_banner_dismissed_at";
const DISMISS_COOLDOWN_MS = 3 * 24 * 60 * 60 * 1000;

export function PwaProvider({ children }: { children: React.ReactNode }) {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState(false);
  const [isIos, setIsIos] = useState(false);
  const [showBanner, setShowBanner] = useState(false);
  const [showGuide, setShowGuide] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const standalone =
      window.matchMedia?.("(display-mode: standalone)").matches ||
      (window.navigator as { standalone?: boolean }).standalone === true;
    setIsStandalone(standalone);

    const ua = window.navigator.userAgent || "";
    const iosDevice =
      /iPhone|iPad|iPod/i.test(ua) ||
      (/Macintosh/i.test(ua) && "ontouchend" in document);
    setIsIos(iosDevice);

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/" })
        .catch((err) => console.warn("SW registration failed:", err));
    }

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      if (!standalone) {
        try {
          const dismissedAt = Number(localStorage.getItem(DISMISS_KEY) || "0");
          if (!dismissedAt || Date.now() - dismissedAt > DISMISS_COOLDOWN_MS) {
            setShowBanner(true);
          }
        } catch {
          setShowBanner(true);
        }
      }
    };

    const onAppInstalled = () => {
      setDeferredPrompt(null);
      setIsStandalone(true);
      setShowBanner(false);
      setShowGuide(false);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onAppInstalled);

    // Show gentle mobile install prompt on iOS Safari (where beforeinstallprompt doesn't exist)
    if (iosDevice && !standalone) {
      try {
        const dismissedAt = Number(localStorage.getItem(DISMISS_KEY) || "0");
        if (!dismissedAt || Date.now() - dismissedAt > DISMISS_COOLDOWN_MS) {
          setShowBanner(true);
        }
      } catch {
        setShowBanner(true);
      }
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onAppInstalled);
    };
  }, []);

  const dismissBanner = useCallback(() => {
    setShowBanner(false);
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {}
  }, []);

  const install = useCallback(async () => {
    if (deferredPrompt) {
      try {
        await deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice.outcome === "accepted") {
          setDeferredPrompt(null);
          setShowBanner(false);
          setShowGuide(false);
        }
      } catch {
        setShowGuide(true);
      }
      return;
    }
    setShowGuide(true);
  }, [deferredPrompt]);

  return (
    <PwaContext.Provider
      value={{
        canInstallNatively: Boolean(deferredPrompt),
        isStandalone,
        isIos,
        install,
        openGuide: () => setShowGuide(true),
      }}
    >
      {children}

      {/* Floating mobile/desktop install bar (hidden when already installed) */}
      {showBanner && !isStandalone && (
        <div className="fixed bottom-20 left-3 right-3 z-50 mx-auto max-w-md rounded-2xl border border-amber-400/30 bg-slate-900/95 p-3.5 text-white shadow-2xl backdrop-blur-xl lg:bottom-5 lg:left-auto lg:right-5">
          <div className="flex items-center gap-3">
            <img
              src="/icons/icon-192.png"
              alt="SultanAdmin"
              className="h-11 w-11 shrink-0 rounded-xl ring-1 ring-amber-400/30"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold text-white">Install SultanAdmin App</p>
              <p className="truncate text-xs text-slate-300">
                1-tap home screen access &amp; full-screen mode
              </p>
            </div>
            <button
              type="button"
              onClick={install}
              className="shrink-0 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-extrabold text-slate-950 shadow-md transition hover:bg-amber-400 active:scale-95"
            >
              Install
            </button>
            <button
              type="button"
              onClick={dismissBanner}
              aria-label="Dismiss install banner"
              className="shrink-0 rounded-lg p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* Cross-phone install guide modal (iOS Safari + Android browsers without native prompt) */}
      {showGuide && !isStandalone && (
        <div
          className="fixed inset-0 z-[70] flex items-end justify-center bg-black/70 p-4 backdrop-blur-sm sm:items-center"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-white/15 bg-slate-900 p-5 text-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center gap-3">
              <img
                src="/icons/icon-192.png"
                alt="SultanAdmin"
                className="h-12 w-12 rounded-xl ring-1 ring-amber-400/30"
              />
              <div className="flex-1">
                <h3 className="text-base font-extrabold">Install SultanAdmin</h3>
                <p className="text-xs text-slate-400">Works on Android &amp; iPhone</p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                ✕
              </button>
            </div>

            {isIos ? (
              <ol className="space-y-2.5 rounded-xl bg-white/5 p-3.5 text-xs leading-relaxed text-slate-200">
                <li>
                  <strong className="text-amber-400">1.</strong> Open this page in{" "}
                  <strong>Safari</strong>.
                </li>
                <li>
                  <strong className="text-amber-400">2.</strong> Tap the{" "}
                  <strong>Share (□↑)</strong> button at the bottom/top toolbar.
                </li>
                <li>
                  <strong className="text-amber-400">3.</strong> Scroll and tap{" "}
                  <strong>&ldquo;Add to Home Screen&rdquo;</strong>, then tap{" "}
                  <strong>Add</strong>.
                </li>
              </ol>
            ) : (
              <ol className="space-y-2.5 rounded-xl bg-white/5 p-3.5 text-xs leading-relaxed text-slate-200">
                <li>
                  <strong className="text-amber-400">1.</strong> Tap your browser menu{" "}
                  <strong>(⋮)</strong> in the top-right corner of Chrome / Edge / Samsung Internet.
                </li>
                <li>
                  <strong className="text-amber-400">2.</strong> Tap{" "}
                  <strong>&ldquo;Install app&rdquo;</strong> or{" "}
                  <strong>&ldquo;Add to Home screen&rdquo;</strong>.
                </li>
                <li>
                  <strong className="text-amber-400">3.</strong> Confirm{" "}
                  <strong>Install</strong> to launch full-screen anytime.
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-4 w-full rounded-xl bg-amber-500 py-2.5 text-xs font-extrabold text-slate-950 hover:bg-amber-400"
            >
              Got It
            </button>
          </div>
        </div>
      )}
    </PwaContext.Provider>
  );
}

export function InstallAppButton({
  variant = "compact",
  className,
}: {
  variant?: "compact" | "sidebar" | "login";
  className?: string;
}) {
  const { isStandalone, install } = usePwa();
  if (isStandalone) return null;

  if (variant === "login") {
    return (
      <button
        type="button"
        onClick={install}
        className={cn(
          "mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-amber-400/30 bg-amber-500/10 px-4 py-2.5 text-xs font-bold text-amber-300 transition hover:bg-amber-500/20 active:scale-[0.99]",
          className
        )}
      >
        <span>📲</span>
        <span>Install SultanAdmin App on Phone</span>
      </button>
    );
  }

  if (variant === "sidebar") {
    return (
      <button
        type="button"
        onClick={install}
        className={cn(
          "mb-2 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-rose-500 px-3 py-2 text-xs font-bold text-white shadow-sm transition hover:brightness-105 active:scale-[0.98]",
          className
        )}
      >
        <span>📲</span>
        <span>Install App</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={install}
      className={cn(
        "flex h-9 items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/10 px-2.5 text-xs font-bold text-amber-700 dark:text-amber-300 transition hover:bg-amber-500/20 active:scale-95",
        className
      )}
      title="Install SultanAdmin App on this device"
    >
      <span>📲</span>
      <span className="hidden sm:inline">Install App</span>
    </button>
  );
}
