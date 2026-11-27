"use client";

import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";

import { removePushSubscription, savePushSubscription, sendTestPush } from "@/app/actions/push";
import { Button } from "@/components/ui/button";

function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

type Status = "checking" | "unsupported" | "denied" | "off" | "on";

export function PushSettings() {
  const [status, setStatus] = useState<Status>("checking");
  const [sub, setSub] = useState<PushSubscription | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    (async () => {
      if (
        !("serviceWorker" in navigator) ||
        !("PushManager" in window) ||
        !("Notification" in window)
      ) {
        setStatus("unsupported");
        return;
      }
      const reg = await navigator.serviceWorker.register("/sw.js", {
        scope: "/",
        updateViaCache: "none",
      });
      const existing = await reg.pushManager.getSubscription();
      setSub(existing);
      setStatus(Notification.permission === "denied" ? "denied" : existing ? "on" : "off");
    })().catch(() => setStatus("unsupported"));
  }, []);

  const enable = () =>
    start(async () => {
      try {
        const key = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
        if (!key) throw new Error("VAPID key belum diatur");
        const permission = await Notification.requestPermission();
        if (permission !== "granted") {
          setStatus(permission === "denied" ? "denied" : "off");
          return;
        }
        const reg = await navigator.serviceWorker.ready;
        const s = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(key),
        });
        await savePushSubscription(JSON.parse(JSON.stringify(s)));
        setSub(s);
        setStatus("on");
        toast.success("Notifikasi aktif di perangkat ini");
      } catch (e) {
        toast.error(`Gagal mengaktifkan: ${(e as Error).message}`);
      }
    });

  const disable = () =>
    start(async () => {
      if (!sub) return;
      await removePushSubscription(sub.endpoint);
      await sub.unsubscribe();
      setSub(null);
      setStatus("off");
      toast.success("Notifikasi dimatikan di perangkat ini");
    });

  const test = () =>
    start(async () => {
      const r = await sendTestPush();
      if (r.sent > 0) toast.success(`Terkirim ke ${r.sent} perangkat`);
      else toast.error("Tidak ada perangkat yang menerima. Aktifkan notifikasi dulu.");
    });

  return (
    <div className="space-y-3 text-sm">
      <p>
        {status === "checking" && "Memeriksa…"}
        {status === "unsupported" &&
          "Browser ini belum mendukung notifikasi. Di iPhone, tambahkan situs ini lewat “Add to Home Screen”, lalu buka dari ikon di layar utama."}
        {status === "denied" &&
          "Notifikasi diblokir. Izinkan dari pengaturan situs di browser, lalu muat ulang halaman ini."}
        {status === "off" && "Notifikasi belum aktif di perangkat ini."}
        {status === "on" &&
          "Notifikasi aktif di perangkat ini. Kamu akan dikabari tiap pagi kalau ada lowongan yang cocok."}
      </p>
      <div className="flex flex-wrap gap-2">
        {status === "off" && (
          <Button onClick={enable} disabled={pending}>
            Aktifkan notifikasi
          </Button>
        )}
        {status === "on" && (
          <>
            <Button variant="outline" onClick={test} disabled={pending}>
              Kirim notifikasi tes
            </Button>
            <Button variant="ghost" onClick={disable} disabled={pending}>
              Matikan
            </Button>
          </>
        )}
      </div>
      <p className="text-muted-foreground text-xs">
        Di iPhone, notifikasi hanya jalan setelah situs ditambahkan lewat “Add to Home Screen” (iOS
        16.4 ke atas).
      </p>
    </div>
  );
}
