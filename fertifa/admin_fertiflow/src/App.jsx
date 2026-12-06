import React, { useEffect, useState } from "react";
import LoginAdmin from "./pages/LoginAdmin.jsx";
import Dashboard from "./pages/dashboard.jsx";
import DataScanning from "./pages/DataScanning.jsx";
import Pengguna from "./pages/Pengguna.jsx";
import AktivitasSensor from "./pages/AktivitasSensor.jsx";
import RiwayatPengguna from "./pages/RiwayatPengguna.jsx";
import SaranMasukan from "./pages/SaranMasukan.jsx";
import { clearAdminSession, SESSION_EXPIRED_EVENT } from "./lib/api";

const hasValidToken = () => {
  try {
    const token = localStorage.getItem("admin_token");
    if (typeof token !== "string" || token.split(".").length !== 3) {
      clearAdminSession();
      return false;
    }

    // Backend menerbitkan JWT dengan klaim exp (detik Unix). Cek di sisi
    // klien supaya UI tidak menampilkan halaman admin dengan token mati.
    const payload = JSON.parse(
      decodeURIComponent(
        atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))
          .split("")
          .map((c) => `%${c.charCodeAt(0).toString(16).padStart(2, "0")}`)
          .join("")
      )
    );
    const expired =
      typeof payload.exp === "number" && Math.floor(Date.now() / 1000) >= payload.exp;

    if (expired || payload.exp === undefined) {
      clearAdminSession();
      return false;
    }
    return true;
  } catch {
    clearAdminSession();
    return false;
  }
};

export default function App() {
  const [isLoggedIn, setIsLoggedIn] = useState(hasValidToken);
  const [adminPage, setAdminPage] = useState("dashboard");

  useEffect(() => {
    const handleExpired = () => {
      setIsLoggedIn(false);
      setAdminPage("dashboard");
    };
    window.addEventListener(SESSION_EXPIRED_EVENT, handleExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, handleExpired);
  }, []);

  // Kalau sudah login, tampilkan halaman admin. Kalau belum, tampilkan Login.
  const handleLogout = async () => {
    const token = localStorage.getItem("admin_token");
    if (token) {
      // Endpoint logout backend bersifat stateless; abaikan kegagalan jaringan.
      try {
        await fetch(`${import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000/api"}/admin/logout`, {
          method: "POST",
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${token}`,
          },
        });
      } catch {
        // Sudah logout lokal tetap diproses.
      }
    }
    clearAdminSession();
    setIsLoggedIn(false);
    setAdminPage("dashboard");
  };

  const renderAdminPage = () => {
    if (adminPage === "pengguna") {
      return <Pengguna onNavigate={setAdminPage} onLogout={handleLogout} />;
    }

    if (adminPage === "sensor") {
      return <AktivitasSensor onNavigate={setAdminPage} onLogout={handleLogout} />;
    }

    if (adminPage === "saran") {
      return <SaranMasukan onNavigate={setAdminPage} onLogout={handleLogout} />;
    }

    if (adminPage === "scanning") {
      return <DataScanning onNavigate={setAdminPage} onLogout={handleLogout} />;
    }

    if (adminPage === "riwayat-pengguna") {
      return <RiwayatPengguna onNavigate={setAdminPage} onLogout={handleLogout} />;
    }

    return (
      <Dashboard
        onNavigate={setAdminPage}
        onLogout={handleLogout}
        initialPage={adminPage}
      />
    );
  };

  return (
    <div>
      {isLoggedIn ? renderAdminPage() : <LoginAdmin onLoginSuccess={() => setIsLoggedIn(true)} />}
    </div>
  );
}
