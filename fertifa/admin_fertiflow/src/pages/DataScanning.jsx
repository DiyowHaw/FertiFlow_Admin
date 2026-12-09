import { useEffect, useMemo, useState } from "react";
import AdminLayout from "./AdminLayout";
import { apiFetch } from "../lib/api";
import "../styles/Pengguna.css";
import "../styles/DataScanning.css";
import {
  IconDownload,
  IconTrash,
  IconClose,
} from "../components/Icons.jsx";

const PAGE_SIZE = 10;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

const parseISODate = (iso) => {
  const [year, month, day] = String(iso).split("-").map(Number);
  return new Date(year, (month || 1) - 1, day || 1);
};

const formatDate = (iso) => {
  const date = parseISODate(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return `${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
};

const formatChartDate = (iso) => {
  const date = parseISODate(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return `${date.getDate()}/${date.getMonth() + 1}`;
};

/* ------------------------------------------------------------------ */
/*  Helper ringkasan & filter periode                                  */
/* ------------------------------------------------------------------ */
const buildSummary = (rows, periodText) => {
  const total = rows.length;
  const issueCount = rows.filter((row) => !row.isHealthy).length;
  const healthyCount = total - issueCount;
  const issuePct = total > 0 ? Math.round((issueCount / total) * 100) : 0;
  const healthyPct = total > 0 ? 100 - issuePct : 0;

  const counts = new Map();
  rows.forEach((row) => {
    const label = row.condition || (row.isHealthy ? "Sehat" : "Tidak diketahui");
    counts.set(label, (counts.get(label) || 0) + 1);
  });

  const breakdown = [...counts.entries()]
    .filter(([label]) => label !== "Sehat")
    .map(([label, count]) => ({ label, count, type: "issue" }))
    .sort((a, b) => b.count - a.count);

  if (healthyCount > 0) {
    breakdown.push({ label: "Sehat", count: healthyCount, type: "healthy" });
  }

  return { total, issueCount, issuePct, healthyCount, healthyPct, breakdown, periodText };
};

const rowsInRange = (rows, range) => {
  const days = range === "7d" ? 7 : 30;
  const cutoff = new Date();
  cutoff.setHours(0, 0, 0, 0);
  cutoff.setDate(cutoff.getDate() - (days - 1));

  return rows
    .filter((row) => {
      const date = parseISODate(row.date);
      return !Number.isNaN(date.getTime()) && date >= cutoff;
    })
    .sort((a, b) => {
      // id berupa string (mis. "scan_abc"), jadi bandingkan sebagai teks.
      if (a.date === b.date) return String(b.id).localeCompare(String(a.id));
      return a.date < b.date ? 1 : -1;
    });
};

/* ------------------------------------------------------------------ */
/*  Dialog (mengikuti gaya halaman Pengguna)                           */
/* ------------------------------------------------------------------ */
function Dialog({ label, titleId, onClose, children }) {
  useEffect(() => {
    const onKey = (event) => event.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="backdrop" onMouseDown={onClose}>
      <div
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="dialog-top">
          <span className="dialog-label" id={titleId}>
            {label}
          </span>
          <button type="button" className="dialog-close" onClick={onClose} aria-label="Tutup">
            <IconClose />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Grafik hasil scanning interaktif                                   */
/* ------------------------------------------------------------------ */
function ScanLineChart({ data, yMax, yTicks, series, formatValue }) {
  const [selectedIdx, setSelectedIdx] = useState(null);

  const width = 460;
  const height = 205;
  const padLeft = 34;
  const padRight = 14;
  const padTop = 12;
  const padBottom = 26;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const getX = (idx) =>
    padLeft + (idx / Math.max(data.length - 1, 1)) * plotW;
  const getY = (value) => padTop + plotH - (Math.min(yMax, Math.max(0, value)) / yMax) * plotH;
  const labelIndexes =
    data.length <= 6
      ? data.map((_, index) => index)
      : [...new Set([0, 1, 2, 3, 4, 5].map((step) => Math.round((step * (data.length - 1)) / 5)))];

  const buildPath = (key) =>
    data
      .map((item, index) => `${index === 0 ? "M" : "L"} ${getX(index).toFixed(1)} ${getY(item[key]).toFixed(1)}`)
      .join(" ");

  const activePoint =
    selectedIdx !== null && selectedIdx < data.length ? data[selectedIdx] : null;
  const activeX = activePoint ? getX(selectedIdx) : 0;
  const lastIdx = data.length - 1;
  const placeTooltipLeft = selectedIdx !== null && selectedIdx > data.length / 2;

  return (
    <div className="chart-area scan-chart-wrap">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="chart-svg"
        onMouseLeave={() => setSelectedIdx(null)}
      >
        {yTicks.map((tick) => {
          const y = getY(tick);
          return (
            <g key={tick}>
              <line x1={padLeft} y1={y} x2={width - padRight} y2={y} className="grid-line" />
              <text x={padLeft - 8} y={y + 3.5} textAnchor="end" className="axis-text">
                {tick}
              </text>
            </g>
          );
        })}

        {labelIndexes.map((idx) => (
          <text key={idx} x={getX(idx)} y={height - 6} textAnchor="middle" className="axis-text">
            {data[idx].label}
          </text>
        ))}

        {selectedIdx !== null && (
          <line
            x1={activeX}
            y1={padTop}
            x2={activeX}
            y2={padTop + plotH}
            className="cursor-line"
          />
        )}

        {series.map((item) => (
          <path
            key={item.key}
            d={buildPath(item.key)}
            className="line"
            stroke={item.color}
          />
        ))}

        {series.map((item) => (
          <circle
            key={`end-${item.key}`}
            cx={getX(lastIdx)}
            cy={getY(data[lastIdx][item.key])}
            r="4.2"
            fill={item.color}
          />
        ))}

        {activePoint &&
          series.map((item) => (
            <circle
              key={`active-${item.key}`}
              cx={activeX}
              cy={getY(activePoint[item.key])}
              r="4.8"
              fill={item.color}
              stroke="var(--surface)"
              strokeWidth="1.5"
            />
          ))}

        {data.map((item, idx) => {
          const sliceW = plotW / data.length;
          return (
            <rect
              key={`${item.label}-${idx}`}
              x={getX(idx) - sliceW / 2}
              y={padTop}
              width={sliceW}
              height={plotH}
              fill="transparent"
              style={{ cursor: "pointer" }}
              onMouseEnter={() => setSelectedIdx(idx)}
              onClick={() => setSelectedIdx(idx)}
            />
          );
        })}
      </svg>

      {activePoint && (
        <div
          className={`tooltip scan-chart-tooltip ${placeTooltipLeft ? "left-side" : "right-side"}`}
          style={{
            left: placeTooltipLeft
              ? `calc(${(activeX / width) * 100}% - 12px)`
              : `calc(${(activeX / width) * 100}% + 12px)`,
          }}
        >
          <strong className="tooltip-title">{activePoint.label}</strong>
          {series.map((item) => (
            <div key={item.key} className="tooltip-row">
              <span>
                <i className="dot" style={{ backgroundColor: item.color }} />
                {item.label}
              </span>
              <strong>{formatValue(activePoint[item.key])}</strong>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Halaman Data Scanning                                              */
/* ------------------------------------------------------------------ */
export default function DataScanning({ onNavigate, onLogout }) {
  const [scans, setScans] = useState([]);
  const [summaryRange, setSummaryRange] = useState("7d");
  const [tableRange, setTableRange] = useState("7d");
  const [page, setPage] = useState(1);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [toastMessage, setToastMessage] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    let cancelled = false;

    const fetchScans = async () => {
      try {
        const res = await apiFetch("/admin/scans");
        if (!res.ok) throw new Error("Gagal mengambil data scanning");

        const data = await res.json();
        if (cancelled) return;

        const mapped = (data.scans || []).map((scan) => ({
          id: scan.id,
          date: scan.date,
          user: scan.user,
          userId: scan.user_id,
          soil: Number(scan.soil) || 0,
          temp: Number(scan.temp) || 0,
          hum: Number(scan.hum) || 0,
          condition: scan.condition,
          isHealthy: Boolean(scan.isHealthy),
        }));

        setScans(mapped);
      } catch (err) {
        if (!cancelled) {
          console.error("Gagal memuat data scanning:", err);
          setLoadError(
            err instanceof Error
              ? err.message
              : "Tidak dapat memuat data dari Firebase."
          );
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    fetchScans();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = setTimeout(() => setToastMessage(""), 4500);
    return () => clearTimeout(timer);
  }, [toastMessage]);

  const summaryRows = useMemo(() => rowsInRange(scans, summaryRange), [scans, summaryRange]);
  const tableRows = useMemo(() => rowsInRange(scans, tableRange), [scans, tableRange]);

  // Kembali ke halaman pertama saat periode tabel diganti.
  const changeTableRange = (range) => {
    setTableRange(range);
    setPage(1);
  };

  const currentSummary = useMemo(
    () =>
      buildSummary(
        summaryRows,
        summaryRange === "7d" ? "7 hari terakhir" : "1 bulan terakhir"
      ),
    [summaryRows, summaryRange]
  );
  const allSummary = useMemo(() => buildSummary(scans, ""), [scans]);
  const userCount = useMemo(
    () => new Set(scans.map((scan) => scan.userId || scan.user).filter(Boolean)).size,
    [scans]
  );
  const scanTrend = useMemo(() => {
    const daily = new Map();
    scans.forEach((scan) => {
      if (!scan.date) return;
      const current = daily.get(scan.date) || { total: 0, issue: 0, healthy: 0 };
      current.total += 1;
      current[scan.isHealthy ? "healthy" : "issue"] += 1;
      daily.set(scan.date, current);
    });

    return [...daily.entries()]
      .sort(([dateA], [dateB]) => dateA.localeCompare(dateB))
      .slice(-14)
      .map(([date, counts]) => ({
        label: formatChartDate(date),
        ...counts,
      }));
  }, [scans]);
  const chartMax = Math.max(1, ...scanTrend.map((day) => day.total));
  const chartStep = Math.max(1, Math.ceil(chartMax / 4));
  const chartTicks = Array.from(
    { length: Math.ceil(chartMax / chartStep) + 1 },
    (_, index) => index * chartStep
  );
  const chartScale = chartTicks[chartTicks.length - 1] || 1;

  const pageCount = Math.max(1, Math.ceil(tableRows.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const pageStart = (currentPage - 1) * PAGE_SIZE;
  const visibleRows = tableRows.slice(pageStart, pageStart + PAGE_SIZE);

  const handleDownloadCSV = () => {
    const headers = [
      "Tanggal",
      "Pengguna",
      "Kelembapan tanah (%)",
      "Suhu (C)",
      "Kelembapan udara (%)",
      "Kondisi tanaman",
    ];
    const csvCell = (value) => `"${String(value ?? "").replaceAll('"', '""')}"`;
    const rows = scans.map((scan) => [
      scan.date,
      scan.user,
      scan.soil,
      scan.temp,
      scan.hum,
      scan.condition,
    ]);
    const csvContent = [headers, ...rows]
      .map((row) => row.map(csvCell).join(","))
      .join("\r\n");

    const link = document.createElement("a");
    link.setAttribute(
      "href",
      `data:text/csv;charset=utf-8,${encodeURIComponent(csvContent)}`
    );
    link.setAttribute("download", "data-hasil-scanning.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;

    const target = deleteTarget;
    setDeleteTarget(null);

    try {
      const res = await apiFetch(`/admin/scans/${target.id}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Gagal menghapus data scanning");

      setScans((prev) => prev.filter((scan) => scan.id !== target.id));
      setToastMessage(`Data scanning ${target.user} dihapus`);
    } catch (err) {
      console.warn(err);
      setToastMessage("Gagal menghapus data scanning. Coba lagi.");
    }
  };

  return (
    <AdminLayout
      active="scanning"
      title="Data Scanning"
      userCount={userCount}
      onNavigate={onNavigate}
      onLogout={onLogout}
    >
      <p className="page-eyebrow">Data aktual dari Firebase</p>
      <h1 className="page-title">Data Hasil Scanning</h1>

      <section className="card scan-source">
        <p className="scan-source-text">
          Sumber data: <strong>Firestore · data_scanning</strong> ·{" "}
          {isLoading ? "Memuat..." : loadError ? "Data tidak tersedia" : `${scans.length} hasil`}
        </p>
        <button
          type="button"
          className="btn-outline scan-csv-btn"
          onClick={handleDownloadCSV}
          disabled={isLoading || Boolean(loadError) || scans.length === 0}
        >
          <IconDownload />
          <span>Unduh CSV</span>
        </button>
      </section>

      {loadError && (
        <p className="empty" role="alert">
          Gagal memuat data scanning dari Firebase: {loadError}
        </p>
      )}

      <section className="stats scan-kpi-grid">
        <article className="card stat">
          <span className="stat-label">Total hasil scanning</span>
          <strong className="stat-value">
            {isLoading || loadError ? "—" : scans.length.toLocaleString("id-ID")}
          </strong>
          <span className="stat-note">Dokumen Firestore</span>
        </article>

        <article className="card stat">
          <span className="stat-label">Ditemukan masalah</span>
          <strong className="stat-value">
            {isLoading || loadError ? "—" : allSummary.issueCount.toLocaleString("id-ID")}
          </strong>
          <span className="stat-note">Hasil tidak sehat</span>
        </article>

        <article className="card stat">
          <span className="stat-label">Tidak ditemukan masalah</span>
          <strong className="stat-value">
            {isLoading || loadError ? "—" : allSummary.healthyCount.toLocaleString("id-ID")}
          </strong>
          <span className="stat-note">Hasil sehat</span>
        </article>

        <article className="card stat">
          <span className="stat-label">Pengguna yang memindai</span>
          <strong className="stat-value">
            {isLoading || loadError ? "—" : userCount.toLocaleString("id-ID")}
          </strong>
          <span className="stat-note">Berdasarkan data scan</span>
        </article>
      </section>

      <section className="scan-charts">
        <article className="card panel">
          <div className="panel-head">
            <div>
              <h2 className="panel-title">Jumlah hasil scanning per hari</h2>
              <p className="panel-sub">Jumlah dokumen nyata per tanggal</p>
            </div>
          </div>

          <div className="chart-legend">
            <span>
              <i className="dot" style={{ backgroundColor: "var(--sky)" }} />
              Total scan
            </span>
          </div>

          {isLoading ? (
            <p className="empty">Memuat data dari Firebase...</p>
          ) : scanTrend.length > 0 ? (
            <ScanLineChart
              data={scanTrend}
              yMax={chartScale}
              yTicks={chartTicks}
              series={[{ key: "total", label: "Total scan", color: "var(--sky)" }]}
              formatValue={(value) => value.toLocaleString("id-ID")}
            />
          ) : (
            <p className="empty">
              {loadError ? "Grafik tidak tersedia karena data gagal dimuat." : "Belum ada hasil scanning di Firebase."}
            </p>
          )}
        </article>

        <article className="card panel">
          <div className="panel-head">
            <div>
              <h2 className="panel-title">Kondisi hasil per hari</h2>
              <p className="panel-sub">Jumlah hasil sehat dan bermasalah</p>
            </div>
          </div>

          <div className="chart-legend">
            <span>
              <i className="dot" style={{ backgroundColor: "var(--brand)" }} />
              Sehat
            </span>
            <span>
              <i className="dot" style={{ backgroundColor: "var(--warn)" }} />
              Bermasalah
            </span>
          </div>

          {isLoading ? (
            <p className="empty">Memuat data dari Firebase...</p>
          ) : scanTrend.length > 0 ? (
            <ScanLineChart
              data={scanTrend}
              yMax={chartScale}
              yTicks={chartTicks}
              series={[
                { key: "healthy", label: "Sehat", color: "var(--brand)" },
                { key: "issue", label: "Bermasalah", color: "var(--warn)" },
              ]}
              formatValue={(value) => value.toLocaleString("id-ID")}
            />
          ) : (
            <p className="empty">
              {loadError ? "Grafik tidak tersedia karena data gagal dimuat." : "Belum ada hasil scanning di Firebase."}
            </p>
          )}
        </article>
      </section>

      <article className="card pg-card scan-section">
        <div className="scan-card-head">
          <div>
            <h2 className="pg-title">Hasil Data Scanning</h2>
            <p className="pg-sub">
              {isLoading
                ? "Memuat data dari Firebase..."
                : loadError
                  ? "Data tidak tersedia"
                  : `${currentSummary.total} hasil scanning · ${currentSummary.periodText} · Firestore`}
            </p>
          </div>

          <div className="segmented" role="tablist" aria-label="Periode hasil data scanning">
            <button
              type="button"
              role="tab"
              aria-selected={summaryRange === "7d"}
              className={summaryRange === "7d" ? "is-active" : ""}
              onClick={() => setSummaryRange("7d")}
            >
              7 hari
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={summaryRange === "1m"}
              className={summaryRange === "1m" ? "is-active" : ""}
              onClick={() => setSummaryRange("1m")}
            >
              1 bulan
            </button>
          </div>
        </div>

        <div className="scan-boxes">
          <div className="scan-box scan-box--issue">
            <span className="scan-box-label">Ditemukan masalah</span>
            <div className="scan-box-value">
              <strong className="scan-issue">
                {isLoading || loadError ? "—" : currentSummary.issueCount}
              </strong>{" "}
              <span>foto</span>
            </div>
            <span className="scan-box-pct">
              {isLoading || loadError ? "—" : `${currentSummary.issuePct}% dari semua scan`}
            </span>
          </div>

          <div className="scan-box scan-box--healthy">
            <span className="scan-box-label">Tidak ditemukan masalah</span>
            <div className="scan-box-value">
              <strong className="scan-healthy">
                {isLoading || loadError ? "—" : currentSummary.healthyCount}
              </strong>{" "}
              <span>foto</span>
            </div>
            <span className="scan-box-pct">
              {isLoading || loadError ? "—" : `${currentSummary.healthyPct}% dari semua scan`}
            </span>
          </div>
        </div>

        <div className="scan-stacked-bar">
          <div
            className="scan-stacked-issue"
            style={{ width: `${currentSummary.issuePct}%` }}
          />
          <div
            className="scan-stacked-healthy"
            style={{ width: `${currentSummary.healthyPct}%` }}
          />
        </div>

        <div className="chart-legend scan-legend">
          <span>
            <i className="dot" style={{ backgroundColor: "var(--warn)" }} />
            Ditemukan masalah
          </span>
          <span>
            <i className="dot" style={{ backgroundColor: "var(--brand)" }} />
            Tidak ditemukan masalah (Sehat)
          </span>
        </div>

        <div className="scan-breakdown">
          {currentSummary.breakdown.map((item) => {
            const widthPct =
              currentSummary.total > 0
                ? Math.max(6, Math.round((item.count / currentSummary.total) * 100))
                : 0;

            return (
              <div key={item.label} className="scan-breakdown-row">
                <span className="scan-breakdown-label">{item.label}</span>
                <div className="scan-breakdown-track">
                  <div
                    className={`scan-breakdown-fill scan-breakdown-fill--${
                      item.type === "healthy" ? "healthy" : "issue"
                    }`}
                    style={{ width: `${widthPct}%` }}
                  />
                </div>
                <span className="scan-breakdown-count">{item.count} foto</span>
              </div>
            );
          })}

          {currentSummary.breakdown.length === 0 && (
            <p className="empty">
              {isLoading
                ? "Memuat data dari Firebase..."
                : loadError
                  ? "Rincian tidak tersedia karena data gagal dimuat."
                  : "Belum ada data scanning pada periode ini."}
            </p>
          )}
        </div>

      </article>

      <article className="card pg-card scan-section">
        <div className="scan-card-head">
          <div>
            <h2 className="pg-title">Data scanning harian</h2>
            <p className="pg-sub">
              {isLoading || loadError ? "Data tidak tersedia" : `${tableRows.length} data`} ·{" "}
              {tableRange === "7d" ? "7 hari terakhir" : "30 hari terakhir"} · Firestore
            </p>
          </div>

          <div className="segmented" role="tablist" aria-label="Periode data scanning harian">
            <button
              type="button"
              role="tab"
              aria-selected={tableRange === "7d"}
              className={tableRange === "7d" ? "is-active" : ""}
              onClick={() => changeTableRange("7d")}
            >
              7 hari
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tableRange === "1m"}
              className={tableRange === "1m" ? "is-active" : ""}
              onClick={() => changeTableRange("1m")}
            >
              1 bulan
            </button>
          </div>
        </div>

        <div className="table-wrap">
          <table className="table scan-table">
            <thead>
              <tr>
                <th style={{ width: "14%" }}>TANGGAL</th>
                <th style={{ width: "18%" }}>PENGGUNA</th>
                <th style={{ width: "14%" }} className="th-right">
                  TANAH (%)
                </th>
                <th style={{ width: "12%" }} className="th-right">
                  SUHU (°C)
                </th>
                <th style={{ width: "14%" }} className="th-right">
                  UDARA (%)
                </th>
                <th style={{ width: "18%" }}>KONDISI TANAMAN</th>
                <th style={{ width: "10%" }} className="th-right">
                  AKSI
                </th>
              </tr>
            </thead>
            <tbody>
              {visibleRows.map((row) => (
                <tr key={row.id}>
                  <td className="scan-date">{formatDate(row.date)}</td>
                  <td className="cell-name">{row.user}</td>
                  <td className="th-right scan-num">{row.soil}%</td>
                  <td className="th-right scan-num">{row.temp.toFixed(1)}°C</td>
                  <td className="th-right scan-num">{row.hum}%</td>
                  <td>
                    <span className={`pill ${row.isHealthy ? "pill--on" : "pill--off"}`}>
                      <i className="pill-dot" />
                      {row.condition}
                    </span>
                  </td>
                  <td>
                    <div className="row-actions">
                      <button
                        type="button"
                        className="icon-btn"
                        onClick={() => setDeleteTarget(row)}
                        title={`Hapus data ${row.user}`}
                        aria-label={`Hapus data ${row.user}`}
                      >
                        <IconTrash />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {tableRows.length > 0 && (
          <div className="scan-pagination">
            <span className="scan-pagination-info">
              Menampilkan {pageStart + 1}–
              {Math.min(pageStart + PAGE_SIZE, tableRows.length)} dari{" "}
              {tableRows.length} data
            </span>
            <div className="scan-pagination-actions">
              <button
                type="button"
                className="btn-outline"
                onClick={() => setPage((value) => Math.max(1, Math.min(value, pageCount) - 1))}
                disabled={currentPage <= 1}
              >
                Sebelumnya
              </button>
              <span className="scan-pagination-page">
                Halaman {currentPage} / {pageCount}
              </span>
              <button
                type="button"
                className="btn-outline"
                onClick={() => setPage((value) => Math.min(pageCount, Math.min(value, pageCount) + 1))}
                disabled={currentPage >= pageCount}
              >
                Berikutnya
              </button>
            </div>
          </div>
        )}

        {visibleRows.length === 0 && (
          <p className="empty">
            {isLoading
              ? "Memuat data dari Firebase..."
              : loadError
                ? "Data tidak tersedia karena gagal dimuat."
                : "Belum ada data scanning pada periode ini."}
          </p>
        )}
      </article>

      {deleteTarget && (
        <Dialog
          label="HAPUS DATA SCANNING"
          titleId="scan-delete-label"
          onClose={() => setDeleteTarget(null)}
        >
          <h2 className="dialog-title">Hapus data {deleteTarget.user}?</h2>
          <p className="dialog-text">
            Data scanning tanggal <strong>{formatDate(deleteTarget.date)}</strong> akan dihapus
            dari daftar data scanning harian.
          </p>

          <div className="scan-metrics">
            <div className="scan-mini">
              <span className="scan-mini-label">
                Kelembapan
                <br />
                tanah
              </span>
              <strong className="scan-mini-value">{deleteTarget.soil}%</strong>
            </div>

            <div className="scan-mini">
              <span className="scan-mini-label">Suhu udara</span>
              <strong className="scan-mini-value">{deleteTarget.temp.toFixed(1)}°C</strong>
            </div>

            <div className="scan-mini">
              <span className="scan-mini-label">
                Kelembapan
                <br />
                udara
              </span>
              <strong className="scan-mini-value">{deleteTarget.hum}%</strong>
            </div>

            <div className="scan-mini">
              <span className="scan-mini-label">Kondisi</span>
              <strong className="scan-mini-value">{deleteTarget.condition}</strong>
            </div>
          </div>

          <div className="dialog-actions">
            <button
              type="button"
              className="btn btn-outline-solid"
              onClick={() => setDeleteTarget(null)}
            >
              Batal
            </button>
            <button type="button" className="btn btn-danger" onClick={handleConfirmDelete}>
              <IconTrash />
              <span>Hapus data</span>
            </button>
          </div>
        </Dialog>
      )}

      {toastMessage && (
        <div className="scan-toast" role="status">
          {toastMessage}
        </div>
      )}
    </AdminLayout>
  );
}
