import React, { useEffect, useState, useMemo } from "react";
import AdminLayout from "./AdminLayout";
import { apiFetch } from "../lib/api";
import "../styles/Pengguna.css";
import "../styles/AktivitasSensor.css";
import {
  DownloadIcon,
  SearchIcon,
  CloseIcon,
  IconSoil,
  IconTemp,
  IconHum,
} from "../components/Icons.jsx";

const csvCell = (value) => `"${String(value ?? "").replace(/"/g, '""')}"`;

/* Komponen Grafik SVG Interaktif di dalam Modal */
function SensorChart({ data = [], timeframe }) {
  const [hoveredIdx, setHoveredIdx] = useState(null);

  if (!data.length) {
    return <p className="empty">Belum ada riwayat data grafik untuk rentang waktu ini.</p>;
  }

  const width = 760;
  const height = 225;
  const padLeft = 36;
  const padRight = 18;
  const padTop = 14;
  const padBottom = 28;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const getX = (index) => {
    if (data.length <= 1) return padLeft;
    return padLeft + (index / (data.length - 1)) * plotW;
  };

  const getY = (val) => {
    const clamped = Math.max(0, Math.min(100, Number(val) || 0));
    return padTop + plotH - (clamped / 100) * plotH;
  };

  const buildPath = (key) =>
    data
      .map(
        (item, idx) =>
          `${idx === 0 ? "M" : "L"} ${getX(idx).toFixed(1)} ${getY(item[key]).toFixed(1)}`
      )
      .join(" ");

  const yTicks = [0, 25, 50, 75, 100];
  const xLabelIndices =
    timeframe === "24h" && data.length > 8
      ? [0, 4, 8, 12, 16, 20].filter((idx) => idx < data.length)
      : data.map((_, i) => i);

  const safeHoveredIdx =
    hoveredIdx !== null && hoveredIdx < data.length ? hoveredIdx : null;
  const activePoint = safeHoveredIdx !== null ? data[safeHoveredIdx] : null;
  const activeX = safeHoveredIdx !== null ? getX(safeHoveredIdx) : 0;
  const hitWidth = plotW / Math.max(data.length, 1);

  return (
    <div className="ff-chart-wrapper">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="ff-chart-svg"
        onMouseLeave={() => setHoveredIdx(null)}
      >
        {/* Garis bantu horizontal & label sumbu Y */}
        {yTicks.map((tick) => {
          const y = getY(tick);
          return (
            <g key={tick}>
              <line
                x1={padLeft}
                y1={y}
                x2={width - padRight}
                y2={y}
                className="ff-chart-grid"
              />
              <text
                x={padLeft - 10}
                y={y + 4}
                textAnchor="end"
                className="ff-chart-axis-text"
              >
                {tick}
              </text>
            </g>
          );
        })}

        {/* Label sumbu X */}
        {xLabelIndices.map((idx) => {
          if (!data[idx]) return null;
          return (
            <text
              key={idx}
              x={getX(idx)}
              y={height - 6}
              textAnchor="middle"
              className="ff-chart-axis-text"
            >
              {data[idx].time}
            </text>
          );
        })}

        {/* Garis vertikal saat hover */}
        {safeHoveredIdx !== null && (
          <line
            x1={activeX}
            y1={padTop}
            x2={activeX}
            y2={padTop + plotH}
            className="ff-chart-hover-line"
          />
        )}

        {/* Kurva Data */}
        <path
          d={buildPath("hum")}
          fill="none"
          stroke="var(--sky)"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        <path
          d={buildPath("soil")}
          fill="none"
          stroke="var(--brand)"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        <path
          d={buildPath("temp")}
          fill="none"
          stroke="var(--warn)"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />

        {/* Titik pada setiap data */}
        {data.map((item, idx) => {
          const cx = getX(idx);
          const isLast = idx === data.length - 1;
          const isHovered = idx === safeHoveredIdx;
          const radius = isLast || isHovered ? 5.2 : 3.4;

          return (
            <g key={idx}>
              {/* Titik Kelembapan Udara (Biru) */}
              <circle
                cx={cx}
                cy={getY(item.hum)}
                r={radius}
                fill={isLast || isHovered ? "var(--sky)" : "var(--surface)"}
                stroke="var(--sky)"
                strokeWidth="2"
              />
              {/* Titik Suhu Udara (Oranye) */}
              <circle
                cx={cx}
                cy={getY(item.temp)}
                r={radius}
                fill={isLast || isHovered ? "var(--warn)" : "var(--surface)"}
                stroke="var(--warn)"
                strokeWidth="2"
              />
              {/* Titik Kelembapan Tanah (Hijau) */}
              <circle
                cx={cx}
                cy={getY(item.soil)}
                r={radius}
                fill={isLast || isHovered ? "var(--brand)" : "var(--surface)"}
                stroke="var(--brand)"
                strokeWidth="2"
              />
              {/* Area tangkap interaksi kursor/sentuhan */}
              <rect
                x={cx - hitWidth / 2}
                y={padTop}
                width={hitWidth}
                height={plotH}
                fill="transparent"
                style={{ cursor: "pointer" }}
                onMouseEnter={() => setHoveredIdx(idx)}
                onClick={() => setHoveredIdx(idx)}
              />
            </g>
          );
        })}
      </svg>

      {/* Tooltip melayang ketika titik disentuh/di-hover */}
      {activePoint && (
        <div
          className="ff-chart-tooltip"
          style={{
            left: `${Math.min(Math.max((activeX / width) * 100, 14), 84)}%`,
          }}
        >
          <div className="ff-tooltip-time">Pukul {activePoint.time}</div>
          <div className="ff-tooltip-row">
            <span className="ff-dot ff-dot-green" /> Kelembapan tanah:{" "}
            <strong>{Number(activePoint.soil || 0)}%</strong>
          </div>
          <div className="ff-tooltip-row">
            <span className="ff-dot ff-dot-orange" /> Suhu udara:{" "}
            <strong>{Number(activePoint.temp || 0).toFixed(1)}°C</strong>
          </div>
          <div className="ff-tooltip-row">
            <span className="ff-dot ff-dot-blue" /> Kelembapan udara:{" "}
            <strong>{Number(activePoint.hum || 0)}%</strong>
          </div>
        </div>
      )}
    </div>
  );
}

const mapHistoryPoint = (p) => ({
  time: p?.time || p?.label || "",
  soil: Number(p?.soil ?? p?.tanah) || 0,
  temp: Number(p?.temp ?? p?.suhu) || 0,
  hum: Number(p?.air ?? p?.hum ?? p?.udara) || 0,
});

const mapSensor = (sensor, index = 0) => {
  const status = sensor?.status || "Terhubung";
  const isActive = String(status).toLowerCase() !== "nonaktif";
  const deviceId = String(sensor?.device || sensor?.id_sensor || `device-${index + 1}`);

  return {
    rowKey: `${sensor?.id ?? index}-${deviceId}`,
    id: deviceId,
    user: sensor?.name || sensor?.nama_pengguna || "Pengguna",
    status,
    active: isActive,
    soilMoisture: isActive ? Number(sensor?.moisture) || 0 : 0,
    airTemp: isActive ? Number(sensor?.temp) || 0 : 0,
    airHumidity: isActive ? Number(sensor?.humidity) || 0 : 0,
    tank: isActive ? Number(sensor?.tandon) || 0 : 0,
    water7d: isActive ? Number(sensor?.water7d) || 0 : 0,
    history24h: Array.isArray(sensor?.history_24h)
      ? sensor.history_24h.map(mapHistoryPoint)
      : [],
    history7d: Array.isArray(sensor?.history_7d)
      ? sensor.history_7d.map(mapHistoryPoint)
      : [],
  };
};

export default function AktivitasSensor({ onNavigate, onLogout }) {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedDevice, setSelectedDevice] = useState(null);
  const [timeframe, setTimeframe] = useState("24h");
  const [devices, setDevices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Tutup modal grafik dengan Escape dan kunci scroll latar.
  useEffect(() => {
    if (!selectedDevice) return;
    const onKey = (event) => {
      if (event.key === "Escape") setSelectedDevice(null);
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKey);

    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [selectedDevice]);

  // Ambil data sensor dari API Next.js + Firestore
  useEffect(() => {
    let cancelled = false;

    const fetchSensors = async () => {
      setLoading(true);
      setError("");

      try {
        const res = await apiFetch("/admin/sensors");
        const data = await res.json().catch(() => ({}));

        if (!res.ok) {
          throw new Error(data?.message || "Gagal mengambil data sensor");
        }

        if (!cancelled) {
          const mapped = (data.sensors || []).map(mapSensor);
          setDevices(mapped);
        }
      } catch (err) {
        console.warn("Gagal memuat data sensor:", err);
        if (!cancelled) {
          setError(
            "Tidak bisa memuat data sensor dari API. Periksa koneksi server lalu muat ulang halaman."
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    fetchSensors();

    return () => {
      cancelled = true;
    };
  }, []);

  // Filter tabel berdasarkan pencarian nama atau ID perangkat
  const filteredDevices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return devices;
    return devices.filter(
      (d) =>
        String(d.user || "").toLowerCase().includes(q) ||
        String(d.id || "").toLowerCase().includes(q)
    );
  }, [devices, searchQuery]);

  const activeDevices = useMemo(
    () => devices.filter((device) => device.active !== false),
    [devices]
  );

  // Ringkasan rata-rata hanya dari perangkat yang aktif
  const summary = useMemo(() => {
    if (activeDevices.length === 0) {
      return { soil: 0, temp: "0.0", hum: 0, count: 0 };
    }
    const soil =
      activeDevices.reduce((sum, d) => sum + d.soilMoisture, 0) /
      activeDevices.length;
    const temp =
      activeDevices.reduce((sum, d) => sum + d.airTemp, 0) /
      activeDevices.length;
    const hum =
      activeDevices.reduce((sum, d) => sum + d.airHumidity, 0) /
      activeDevices.length;
    return {
      soil: Math.round(soil),
      temp: temp.toFixed(1),
      hum: Math.round(hum),
      count: activeDevices.length,
    };
  }, [activeDevices]);

  // Ekspor data ke file CSV (dengan BOM UTF-8 agar simbol °C terbaca rapi di Excel)
  const handleDownloadCSV = () => {
    const headers = [
      "Pengguna",
      "Perangkat",
      "Status",
      "Kelembapan Tanah (%)",
      "Suhu Udara (°C)",
      "Kelembapan Udara (%)",
      "Tandon (%)",
    ];
    const rows = filteredDevices.map((d) => [
      csvCell(d.user),
      csvCell(d.id),
      csvCell(d.status),
      csvCell(`${d.soilMoisture}%`),
      csvCell(`${d.airTemp.toFixed(1)}°C`),
      csvCell(`${d.airHumidity}%`),
      csvCell(`${d.tank}%`),
    ]);

    const csvString = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob(["\uFEFF" + csvString], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", "aktivitas-sensor-fertiflow.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const openDeviceModal = (device) => {
    setSelectedDevice(device);
    setTimeframe("24h");
  };

  return (
    <AdminLayout
      active="sensor"
      title="Aktivitas Sensor"
      userCount={devices.length}
      onNavigate={onNavigate}
      onLogout={onLogout}
    >
      <p className="page-eyebrow">Kondisi sensor semua pengguna</p>
      <h1 className="page-title">Aktivitas Sensor Pengguna</h1>

      <div className="stats ff-sensor-stats">
        <article className="card stat stat--soil">
          <span className="stat-icon" aria-hidden="true">
            <IconSoil />
          </span>
          <span className="stat-label">Kelembapan tanah</span>
          <strong className="stat-value">{summary.soil}%</strong>
          <span className="stat-note">
            rata-rata {summary.count} perangkat aktif
          </span>
        </article>

        <article className="card stat stat--temp">
          <span className="stat-icon" aria-hidden="true">
            <IconTemp />
          </span>
          <span className="stat-label">Suhu udara</span>
          <strong className="stat-value">{summary.temp}°C</strong>
          <span className="stat-note">
            rata-rata {summary.count} perangkat aktif
          </span>
        </article>

        <article className="card stat stat--hum">
          <span className="stat-icon" aria-hidden="true">
            <IconHum />
          </span>
          <span className="stat-label">Kelembapan udara</span>
          <strong className="stat-value">{summary.hum}%</strong>
          <span className="stat-note">
            rata-rata {summary.count} perangkat aktif
          </span>
        </article>
      </div>

      <article className="card pg-card ff-sensor-card">
        <div className="pg-head">
          <div>
            <h3 className="pg-title">Semua perangkat</h3>
            <p className="pg-sub">
              {devices.length} perangkat · {activeDevices.length} aktif ·{" "}
              {filteredDevices.length} ditampilkan. Klik baris untuk melihat grafik
              sensor pengguna.
            </p>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            style={{
              marginBottom: 16,
              padding: "12px 14px",
              borderRadius: 12,
              background: "#fef2f2",
              border: "1px solid #fecaca",
              color: "#dc2626",
              fontSize: 13.5,
            }}
          >
            {error}
          </div>
        )}

        <div className="pg-toolbar">
          <label className="search">
            <SearchIcon />
            <input
              type="search"
              placeholder="Cari nama atau ID perangkat"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </label>

          <button
            type="button"
            className="btn-outline ff-csv-btn"
            onClick={handleDownloadCSV}
            disabled={filteredDevices.length === 0}
          >
            <DownloadIcon />
            <span>Unduh CSV</span>
          </button>
        </div>

        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th style={{ width: "24%" }}>PENGGUNA</th>
                <th style={{ width: "18%" }}>PERANGKAT</th>
                <th style={{ width: "15%" }} className="th-right">
                  TANAH (%)
                </th>
                <th style={{ width: "14%" }} className="th-right">
                  SUHU (°C)
                </th>
                <th style={{ width: "16%" }} className="th-right">
                  UDARA (%)
                </th>
                <th style={{ width: "13%" }} className="th-right">
                  TANDON (%)
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredDevices.map((device) => (
                <tr
                  key={device.rowKey}
                  tabIndex={0}
                  onClick={() => openDeviceModal(device)}
                  onKeyDown={(e) => e.key === "Enter" && openDeviceModal(device)}
                  title={`Klik untuk melihat grafik ${device.user}`}
                >
                  <td className="cell-name">
                    {device.user}
                    {device.active === false && (
                      <span className="pill pill--off" style={{ marginLeft: 8 }}>
                        <i className="pill-dot" />
                        Nonaktif
                      </span>
                    )}
                  </td>
                  <td className="cell-small">{device.id}</td>
                  <td className="th-right">{device.soilMoisture}%</td>
                  <td className="th-right">{device.airTemp.toFixed(1)}°C</td>
                  <td className="th-right">{device.airHumidity}%</td>
                  <td className="th-right">{device.tank}%</td>
                </tr>
              ))}
            </tbody>
          </table>

          {loading && (
            <p className="empty">Memuat data aktivitas sensor...</p>
          )}

          {!loading && filteredDevices.length === 0 && (
            <p className="empty">
              {devices.length === 0
                ? "Belum ada data pengguna atau perangkat."
                : `Tidak ada perangkat atau pengguna yang cocok dengan "${searchQuery}"`}
            </p>
          )}
        </div>
      </article>

      {/* MODAL DIALOG GRAFIK SENSOR PENGGUNA */}
      {selectedDevice && (
        <div className="backdrop" onMouseDown={() => setSelectedDevice(null)}>
          <div
            className="dialog ff-sensor-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="sensor-dialog-title"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="dialog-top">
              <span className="dialog-label">AKTIVITAS SENSOR</span>
              <button
                type="button"
                className="dialog-close"
                onClick={() => setSelectedDevice(null)}
                aria-label="Tutup dialog"
              >
                <CloseIcon />
              </button>
            </div>

            <h2 className="dialog-title" id="sensor-dialog-title">
              {selectedDevice.user}
            </h2>

            <div className="ff-modal-subrow">
              <span className="ff-modal-device-id">{selectedDevice.id}</span>
              <div
                className="ff-segmented-control"
                role="tablist"
                aria-label="Rentang waktu"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={timeframe === "24h"}
                  className={`ff-seg-btn ${timeframe === "24h" ? "active" : ""}`}
                  onClick={() => setTimeframe("24h")}
                >
                  24 jam
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={timeframe === "7d"}
                  className={`ff-seg-btn ${timeframe === "7d" ? "active" : ""}`}
                  onClick={() => setTimeframe("7d")}
                >
                  7 hari
                </button>
              </div>
            </div>

            {/* 5 KARTU METRIK DETAIL */}
            <div className="ff-modal-metrics-grid">
              <div className="ff-metric-box">
                <span className="ff-metric-box-label">
                  Kelembapan
                  <br />
                  tanah
                </span>
                <strong className="ff-metric-box-val">
                  {selectedDevice.soilMoisture}%
                </strong>
              </div>

              <div className="ff-metric-box">
                <span className="ff-metric-box-label">Suhu udara</span>
                <strong className="ff-metric-box-val">
                  {selectedDevice.airTemp.toFixed(1)}°C
                </strong>
              </div>

              <div className="ff-metric-box">
                <span className="ff-metric-box-label">
                  Kelembapan
                  <br />
                  udara
                </span>
                <strong className="ff-metric-box-val">
                  {selectedDevice.airHumidity}%
                </strong>
              </div>

              <div className="ff-metric-box">
                <span className="ff-metric-box-label">Tandon</span>
                <strong className="ff-metric-box-val">
                  {selectedDevice.tank}%
                </strong>
              </div>

              <div className="ff-metric-box">
                <span className="ff-metric-box-label">Air 7 hari</span>
                <strong className="ff-metric-box-val">
                  {selectedDevice.water7d} L
                </strong>
              </div>
            </div>

            {/* LEGENDA GRAFIK */}
            <div className="ff-chart-legend">
              <span className="ff-legend-item">
                <span className="ff-dot ff-dot-green" /> Kelembapan tanah (%)
              </span>
              <span className="ff-legend-item">
                <span className="ff-dot ff-dot-orange" /> Suhu udara (°C)
              </span>
              <span className="ff-legend-item">
                <span className="ff-dot ff-dot-blue" /> Kelembapan udara (%)
              </span>
              <span className="ff-legend-period">
                · {timeframe === "24h" ? "24 jam terakhir" : "7 hari terakhir"}
              </span>
            </div>

            {/* AREA GRAFIK GARIS */}
            <SensorChart
              data={
                timeframe === "24h"
                  ? selectedDevice.history24h
                  : selectedDevice.history7d
              }
              timeframe={timeframe}
            />

            <p className="ff-modal-hint">
              Arahkan kursor atau ketuk grafik untuk melihat angka di tiap titik.
            </p>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}