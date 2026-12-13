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
function SensorChart({ data, timeframe }) {
  const [hoveredIdx, setHoveredIdx] = useState(null);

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
    const clamped = Math.max(0, Math.min(100, val));
    return padTop + plotH - (clamped / 100) * plotH;
  };

  const buildPath = (key) =>
    data
      .map((item, idx) => `${idx === 0 ? "M" : "L"} ${getX(idx).toFixed(1)} ${getY(item[key]).toFixed(1)}`)
      .join(" ");

  const yTicks = [0, 25, 50, 75, 100];
  const xLabelIndices = timeframe === "24h" ? [0, 4, 8, 12, 16, 20] : data.map((_, i) => i);

  const activePoint = hoveredIdx !== null ? data[hoveredIdx] : null;
  const activeX = hoveredIdx !== null ? getX(hoveredIdx) : 0;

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
              <text x={padLeft - 10} y={y + 4} textAnchor="end" className="ff-chart-axis-text">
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
        {hoveredIdx !== null && (
          <line
            x1={activeX}
            y1={padTop}
            x2={activeX}
            y2={padTop + plotH}
            className="ff-chart-hover-line"
          />
        )}

        {/* Kurva Data */}
        <path d={buildPath("hum")} fill="none" stroke="var(--sky)" strokeWidth="2.2" strokeLinejoin="round" />
        <path d={buildPath("soil")} fill="none" stroke="var(--brand)" strokeWidth="2.2" strokeLinejoin="round" />
        <path d={buildPath("temp")} fill="none" stroke="var(--warn)" strokeWidth="2.2" strokeLinejoin="round" />

        {/* Titik pada setiap data */}
        {data.map((item, idx) => {
          const cx = getX(idx);
          const isLast = idx === data.length - 1;
          const isHovered = idx === hoveredIdx;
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
                x={cx - plotW / data.length / 2}
                y={padTop}
                width={plotW / data.length}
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
            <span className="ff-dot ff-dot-green" /> Kelembapan tanah: <strong>{activePoint.soil}%</strong>
          </div>
          <div className="ff-tooltip-row">
            <span className="ff-dot ff-dot-orange" /> Suhu udara: <strong>{activePoint.temp.toFixed(1)}°C</strong>
          </div>
          <div className="ff-tooltip-row">
            <span className="ff-dot ff-dot-blue" /> Kelembapan udara: <strong>{activePoint.hum}%</strong>
          </div>
        </div>
      )}
    </div>
  );
}

const mapSensor = (sensor) => ({
  deviceCode: sensor.device || "-",
  id:
    sensor.device && sensor.device !== "-"
      ? sensor.device
      : `pengguna-${sensor.id}-${sensor.name}`,
  user: sensor.name,
  status: sensor.status || "Terhubung",
  active: sensor.is_online === true,
  updatedAt: sensor.updated_at || null,
  soilMoisture: Number(sensor.moisture) || 0,
  airTemp: Number(sensor.temp) || 0,
  airHumidity: Number(sensor.humidity) || 0,
  tank: Number(sensor.tandon) || 0,
  water7d: Number(sensor.water7d) || 0,
  history24h: (sensor.history_24h || []).map((p) => ({
    time: p.time,
    soil: Number(p.soil) || 0,
    temp: Number(p.temp) || 0,
    hum: Number(p.air ?? p.hum) || 0,
  })),
  history7d: (sensor.history_7d || []).map((p) => ({
    time: p.time,
    soil: Number(p.soil) || 0,
    temp: Number(p.temp) || 0,
    hum: Number(p.air ?? p.hum) || 0,
  })),
});

export default function AktivitasSensor({ onNavigate, onLogout }) {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedDevice, setSelectedDevice] = useState(null);
  const [timeframe, setTimeframe] = useState("24h");
  const [devices, setDevices] = useState([]);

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
    const fetchSensors = async () => {
      try {
        const res = await apiFetch("/admin/sensors");
        if (!res.ok) throw new Error("Gagal mengambil data sensor");
        const data = await res.json();

        const mapped = (data.sensors || []).map(mapSensor);
        setDevices(mapped);
        setSelectedDevice((current) =>
          current
            ? mapped.find((device) => device.id === current.id) || current
            : null
        );
      } catch (err) {
        console.warn("Gagal memuat data sensor:", err);
      }
    };

    fetchSensors();
    const intervalId = window.setInterval(fetchSensors, 5000);
    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") fetchSensors();
    };
    document.addEventListener("visibilitychange", refreshWhenVisible);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
    };
  }, []);

  // Filter tabel berdasarkan pencarian nama atau ID perangkat
  const filteredDevices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return devices;
    return devices.filter(
      (d) =>
        d.user.toLowerCase().includes(q) ||
        d.id.toLowerCase().includes(q)
    );
  }, [devices, searchQuery]);

  const activeDevices = useMemo(
    () => devices.filter((device) => device.active !== false),
    [devices]
  );

  // Ringkasan rata-rata hanya dari perangkat yang aktif
  const summary = useMemo(() => {
    if (activeDevices.length === 0) {
      return { soil: 0, temp: 0, hum: 0, count: 0 };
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

  // Ekspor data ke file CSV
  const handleDownloadCSV = () => {
    const headers = [
      "Pengguna",
      "Perangkat",
      "Kelembapan Tanah (%)",
      "Suhu Udara (°C)",
      "Kelembapan Udara (%)",
      "Tandon (%)",
    ];
    const rows = filteredDevices.map((d) => [
      csvCell(d.user),
      csvCell(d.id),
      csvCell(`${d.soilMoisture}%`),
      csvCell(`${d.airTemp.toFixed(1)}°C`),
      csvCell(`${d.airHumidity}%`),
      csvCell(`${d.tank}%`),
    ]);

    const csvContent =
      "data:text/csv;charset=utf-8," +
      [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", "aktivitas-sensor-fertiflow.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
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
          <span className="stat-icon" aria-hidden="true"><IconSoil /></span>
          <span className="stat-label">Kelembapan tanah</span>
          <strong className="stat-value">{summary.soil}%</strong>
          <span className="stat-note">rata-rata {summary.count} perangkat aktif</span>
        </article>

        <article className="card stat stat--temp">
          <span className="stat-icon" aria-hidden="true"><IconTemp /></span>
          <span className="stat-label">Suhu udara</span>
          <strong className="stat-value">{summary.temp}°C</strong>
          <span className="stat-note">rata-rata {summary.count} perangkat aktif</span>
        </article>

        <article className="card stat stat--hum">
          <span className="stat-icon" aria-hidden="true"><IconHum /></span>
          <span className="stat-label">Kelembapan udara</span>
          <strong className="stat-value">{summary.hum}%</strong>
          <span className="stat-note">rata-rata {summary.count} perangkat aktif</span>
        </article>
      </div>

      <article className="card pg-card ff-sensor-card">
        <div className="pg-head">
          <div>
            <h3 className="pg-title">Semua perangkat</h3>
            <p className="pg-sub">
              {devices.length} perangkat · {activeDevices.length} terhubung · {filteredDevices.length} ditampilkan. Data diperbarui otomatis setiap 5 detik.
            </p>
          </div>
        </div>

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
                  key={device.id}
                  tabIndex={0}
                  onClick={() => openDeviceModal(device)}
                  onKeyDown={(e) => e.key === "Enter" && openDeviceModal(device)}
                  title={`Klik untuk melihat grafik ${device.user}`}
                >
                  <td className="cell-name">
                    {device.user}
                    {device.status === "Nonaktif" ? (
                      <span className="pill pill--off" style={{ marginLeft: 8 }}>
                        <i className="pill-dot" />
                        Nonaktif
                      </span>
                    ) : (
                      <span
                        className={`pill ${device.active ? "" : "pill--off"}`}
                        style={{ marginLeft: 8 }}
                      >
                        <i className="pill-dot" />
                        {device.status === "Tanpa perangkat"
                          ? "Tanpa perangkat"
                          : device.active
                            ? "Online"
                            : "Offline"}
                      </span>
                    )}
                  </td>
                  <td className="cell-small">{device.deviceCode}</td>
                  <td className="th-right">{device.soilMoisture}%</td>
                  <td className="th-right">{device.airTemp.toFixed(1)}°C</td>
                  <td className="th-right">{device.airHumidity}%</td>
                  <td className="th-right">{device.tank}%</td>
                </tr>
              ))}
            </tbody>
          </table>

          {filteredDevices.length === 0 && (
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
              <span className="ff-modal-device-id">{selectedDevice.deviceCode}</span>
              <div className="ff-segmented-control" role="tablist" aria-label="Rentang waktu">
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
