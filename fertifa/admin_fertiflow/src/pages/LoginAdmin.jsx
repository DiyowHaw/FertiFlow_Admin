import { useState } from "react";
import logo from "../assets/logo.png";
import "../styles/LoginAdmin.css";
import { apiFetch } from "../lib/api";

export default function LoginAdmin({ onLoginSuccess }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    try {
      const response = await apiFetch("/admin/login", {
        method: "POST",
        body: JSON.stringify({
          email: email.trim(),
          password,
        }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        setError(data.message || "Email atau kata sandi admin salah.");
        return;
      }

      if (!data.token) {
        setError("Respons login tidak valid. Silakan coba lagi.");
        return;
      }

      localStorage.setItem("admin_token", data.token);
      localStorage.setItem("admin_data", JSON.stringify(data.user || {}));

      if (onLoginSuccess) onLoginSuccess();
    } catch (err) {
      setError(
        err.message ||
          "Tidak bisa terhubung ke server API. Pastikan backend Next.js sedang berjalan."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="login-page">
      <div className="login-wrap">
        <div className="brand">
          <img className="brand-logo" src={logo} alt="FertiFlow Admin" />
        </div>

        <h1 className="login-title">Masuk Admin</h1>
        <p className="login-subtitle">
          Lihat ringkasan pengguna, aktivitas sensor, data scanning model, dan
          akses pengguna.
        </p>

        <form className="login-card" onSubmit={handleSubmit}>
          <label className="field-label" htmlFor="email">
            Email admin
          </label>
          <input
            id="email"
            className="field-input"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            required
          />

          <label className="field-label field-label--spaced" htmlFor="password">
            Kata sandi
          </label>
          <input
            id="password"
            className="field-input"
            type="password"
            placeholder="Masukkan kata sandi"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            required
          />

          {error && <p className="field-error">{error}</p>}

          <button type="submit" className="btn-submit" disabled={loading}>
            {loading ? "Memproses..." : "Masuk"}
          </button>
        </form>
      </div>
    </main>
  );
}
