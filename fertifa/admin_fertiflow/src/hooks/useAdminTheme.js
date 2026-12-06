import { useCallback, useEffect, useState } from "react";

const STORAGE_KEY = "admin_theme";

/**
 * Menyimpan preferensi mode gelap/terang agar tetap sama
 * saat berpindah halaman (Dashboard, Pengguna, Aktivitas Sensor).
 */
export default function useAdminTheme() {
  const [dark, setDark] = useState(() => {
    if (typeof window === "undefined") return false;
    return localStorage.getItem(STORAGE_KEY) === "dark";
  });

  const toggle = useCallback(() => {
    setDark((prev) => {
      const next = !prev;
      localStorage.setItem(STORAGE_KEY, next ? "dark" : "light");
      return next;
    });
  }, []);

  // Sinkronkan jika tema diubah dari tab browser lain.
  useEffect(() => {
    const onStorage = (event) => {
      if (event.key !== STORAGE_KEY) return;
      setDark(event.newValue === "dark");
    };

    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  return [dark, toggle];
}
