export default function Home() {
  return (
    <main
      style={{
        minHeight: "100vh",
        display: "grid",
        placeItems: "center",
        padding: 24,
        background: "#eef5f1",
        color: "#0b2e22",
        fontFamily: "system-ui, -apple-system, Segoe UI, sans-serif",
      }}
    >
      <div style={{ maxWidth: 560 }}>
        <h1 style={{ marginBottom: 8, fontSize: 34, letterSpacing: "-0.03em" }}>
          FertiFlow Admin API
        </h1>
        <p style={{ marginTop: 0, color: "#4b5e54", lineHeight: 1.6 }}>
          Backend Next.js aktif. Frontend admin tetap berjalan terpisah di Vite.
          Cek status API di <code>/api/health</code>.
        </p>
      </div>
    </main>
  );
}
