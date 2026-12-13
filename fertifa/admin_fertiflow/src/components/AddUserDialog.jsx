import { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { apiFetch } from "../lib/api";
import "../styles/AddUserDialog.css";
import { CloseIcon, CheckIcon } from "./Icons.jsx";

const DEVICE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

const DEFAULT_MAP_CENTER = [-5.429, 105.261];
const DEFAULT_MAP_ZOOM = 12;

const makeDeviceId = () => {
  let code = "";
  for (let i = 0; i < 4; i += 1) {
    code += DEVICE_CHARS[Math.floor(Math.random() * DEVICE_CHARS.length)];
  }
  return `ESP32-${code}`;
};

const makeEmptyForm = () => ({
  name: "",
  email: "",
  address: "",
  gps: "",
  sameAddress: false,
  farmAddress: "",
  landLength: "0",
  landWidth: "0",
  device: makeDeviceId(),
  akses: true,
  sendInvite: true,
});

const formatNumber = (value) => {
  const number = Number(value);
  if (!Number.isFinite(number)) return "";
  return new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 }).format(number);
};

const parseGps = (value) => {
  const parts = String(value).split(",").map((part) => part.trim());
  if (parts.length !== 2) return null;

  const lat = Number(parts[0]);
  const lon = Number(parts[1]);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;

  return { lat, lon };
};

const STEPS = [
  { id: 1, label: "Data pengguna" },
  { id: 2, label: "Data lahan" },
  { id: 3, label: "Perangkat & akses" },
];

export default function AddUserDialog({ users = [], onClose, onSaved }) {
  const [step, setStep] = useState(1);
  const [form, setForm] = useState(makeEmptyForm);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);
  const markerRef = useRef(null);

  const pinIcon = useMemo(
    () =>
      L.divIcon({
        className: "au-map-marker",
        html: '<span class="au-map-marker-dot"></span>',
        iconSize: [22, 22],
        iconAnchor: [11, 11],
      }),
    []
  );

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === "Escape" && !saving) onClose();
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKey);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKey);
    };
  }, [onClose, saving]);

  const landArea = useMemo(() => {
    const length = Number(form.landLength);
    const width = Number(form.landWidth);
    if (!Number.isFinite(length) || !Number.isFinite(width) || length <= 0 || width <= 0) return 0;
    return length * width;
  }, [form.landLength, form.landWidth]);

  const setField = (name, value) => {
    setError("");
    setForm((previous) => {
      const next = { ...previous, [name]: value };
      if (name === "address" && previous.sameAddress) next.farmAddress = value;
      if (name === "sameAddress" && value) next.farmAddress = previous.address;
      return next;
    });
  };

  const handleGpsChange = (value) => {
    setField("gps", value);
  };

  // Inisialisasi peta Leaflet saat langkah "Data lahan" dibuka.
  useEffect(() => {
    if (step !== 2) return;

    const container = mapContainerRef.current;
    if (!container || mapRef.current) return;

    const map = L.map(container, {
      center: DEFAULT_MAP_CENTER,
      zoom: DEFAULT_MAP_ZOOM,
      scrollWheelZoom: true,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map);

    map.on("click", (event) => {
      const { lat, lng } = event.latlng;
      setError("");
      setForm((previous) => ({
        ...previous,
        gps: `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
      }));
    });

    mapRef.current = map;
    const resizeTimer = window.setTimeout(() => map.invalidateSize(), 0);

    return () => {
      window.clearTimeout(resizeTimer);
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, [step]);

  // Sinkronkan marker peta dengan isi kolom koordinat GPS.
  useEffect(() => {
    if (step !== 2) return;

    const map = mapRef.current;
    if (!map) return;

    const parsed = parseGps(form.gps);
    if (!parsed) {
      if (markerRef.current) {
        markerRef.current.remove();
        markerRef.current = null;
      }
      return;
    }

    const latlng = [parsed.lat, parsed.lon];
    let panTimer = null;

    if (markerRef.current) {
      markerRef.current.setLatLng(latlng);
      // Geser peta setelah pengguna selesai mengetik supaya marker tetap terlihat.
      panTimer = window.setTimeout(() => map.panTo(latlng), 450);
    } else {
      markerRef.current = L.marker(latlng, { icon: pinIcon }).addTo(map);
      map.setView(latlng, Math.max(map.getZoom(), 13));
    }

    return () => {
      if (panTimer) window.clearTimeout(panTimer);
    };
  }, [form.gps, step, pinIcon]);

  const validateStepOne = () => {
    if (form.name.trim().length < 3) return "Isi nama lengkap (minimal 3 huruf).";
    if (!form.email.trim()) return "Email wajib diisi.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(form.email.trim())) {
      return "Masukkan email yang valid, misalnya nama@email.com.";
    }

    const duplicate = users.some(
      (user) => String(user.email).toLowerCase() === form.email.trim().toLowerCase()
    );
    if (duplicate) return "Email sudah terdaftar. Gunakan email lain.";

    if (form.address.trim().length < 10) {
      return "Isi alamat lengkap pengguna (minimal 10 karakter).";
    }

    return "";
  };

  const saveUser = async () => {
    if (savingRef.current) return;

    if (!form.device.trim()) {
      setError("ID perangkat ESP32 wajib diisi.");
      return;
    }

    savingRef.current = true;
    setSaving(true);
    setError("");

    try {
      const gps = parseGps(form.gps);
      const payload = {
        name: form.name.trim(),
        email: form.email.trim(),
        address: form.address.trim() || null,
        farm_address: (form.sameAddress ? form.address : form.farmAddress).trim() || null,
        latitude: gps?.lat ?? null,
        longitude: gps?.lon ?? null,
        land_length: form.landLength === "" ? null : Number(form.landLength),
        land_width: form.landWidth === "" ? null : Number(form.landWidth),
        land_area: landArea > 0 ? landArea : null,
        device: form.device.trim(),
        akses: form.akses,
        send_invite: form.sendInvite,
      };

      const response = await apiFetch("/admin/users", {
        method: "POST",
        body: JSON.stringify(payload),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        const firstError = data.errors ? Object.values(data.errors).flat()[0] : null;
        throw new Error(firstError || data.message || "Gagal menambahkan pengguna.");
      }

      savingRef.current = false;
      setSaving(false);
      if (!data.user) {
        throw new Error("Respons server tidak memuat data pengguna baru.");
      }
      onSaved(data.user, data.invitation);
    } catch (err) {
      savingRef.current = false;
      setError(
        err instanceof TypeError
          ? "Tidak dapat terhubung ke server. Pastikan backend Next.js berjalan."
          : err.message || "Gagal menambahkan pengguna."
      );
      setSaving(false);
    }
  };

  const goNext = () => {
    if (saving) return;
    setError("");

    if (step === 1) {
      const stepError = validateStepOne();
      if (stepError) {
        setError(stepError);
        return;
      }
    }

    if (step === 2) {
      const gps = parseGps(form.gps);
      if (!form.gps.trim()) {
        setError("Pilih titik lahan di peta atau isi koordinat GPS.");
        return;
      }
      if (!gps) {
        setError("Format koordinat GPS belum valid. Gunakan format lintang, bujur.");
        return;
      }
      if (!form.sameAddress && form.farmAddress.trim().length < 10) {
        setError("Isi alamat lengkap lahan minimal 10 karakter.");
        return;
      }
      if (!(Number(form.landLength) > 0)) {
        setError("Isi panjang lahan lebih dari 0.");
        return;
      }
      if (!(Number(form.landWidth) > 0)) {
        setError("Isi lebar lahan lebih dari 0.");
        return;
      }
    }

    if (step === 3) {
      const device = form.device.trim().toUpperCase();
      if (!/^ESP32-[A-Z0-9]{4}$/.test(device)) {
        setError("Format ID perangkat: ESP32- diikuti 4 huruf/angka, misalnya ESP32-A1F3.");
        return;
      }
      const deviceTaken = users.some(
        (user) => String(user.device || "").toUpperCase() === device
      );
      if (deviceTaken) {
        setError("Perangkat ini sudah dipakai pengguna lain.");
        return;
      }
      saveUser();
      return;
    }

    setStep((previous) => Math.min(3, previous + 1));
  };

  const goBack = () => {
    if (saving) return;
    setError("");
    setStep((previous) => Math.max(1, previous - 1));
  };

  const goToStep = (target) => {
    if (saving || target >= step) return;
    setError("");
    setStep(target);
  };

  const stepTitle =
    step === 1 ? "Data pengguna" : step === 2 ? "Data lahan" : "Perangkat & akses";
  const summaryFarmAddress = form.sameAddress ? form.address : form.farmAddress;

  return (
    <div className="backdrop" onMouseDown={() => !saving && onClose()}>
      <div
        className="dialog dialog--add-user"
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-user-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="dialog-top">
          <span className="dialog-label" id="add-user-title">
            TAMBAH PENGGUNA
          </span>
          <button
            type="button"
            className="dialog-close"
            onClick={onClose}
            aria-label="Tutup"
            disabled={saving}
          >
            <CloseIcon />
          </button>
        </div>

        <h2 className="dialog-title au-title">{stepTitle}</h2>

        <div className="au-steps">
          {STEPS.map((item) => {
            const state = item.id < step ? "done" : item.id === step ? "active" : "todo";
            return (
              <button
                key={item.id}
                type="button"
                className={`au-step au-step--${state}`}
                onClick={() => goToStep(item.id)}
                disabled={saving || item.id >= step}
                aria-current={item.id === step ? "step" : undefined}
              >
                <span className="au-step-badge">
                  {state === "done" ? <CheckIcon /> : item.id}
                </span>
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {error && (
          <p className="au-error" role="alert">
            {error}
          </p>
        )}

        {step === 1 && (
          <div className="au-body">
            <div className="au-field">
              <label className="au-label" htmlFor="au-name">
                Nama lengkap
              </label>
              <input
                id="au-name"
                className="au-input"
                type="text"
                placeholder="Nama lengkap pengguna"
                value={form.name}
                onChange={(event) => setField("name", event.target.value)}
                autoFocus
              />
            </div>

            <div className="au-field">
              <label className="au-label" htmlFor="au-email">
                Email
              </label>
              <input
                id="au-email"
                className="au-input"
                type="email"
                placeholder="nama@email.com"
                value={form.email}
                onChange={(event) => setField("email", event.target.value)}
              />
              <p className="au-hint">Undangan masuk dan tanggapan admin dikirim ke email ini.</p>
            </div>

            <div className="au-field">
              <label className="au-label" htmlFor="au-address">
                Alamat lengkap
              </label>
              <textarea
                id="au-address"
                className="au-textarea"
                rows={3}
                placeholder="Nama jalan, nomor rumah, kelurahan/desa, kecamatan, kota/kabupaten, kode pos"
                value={form.address}
                onChange={(event) => setField("address", event.target.value)}
              />
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="au-body">
            <div className="au-field">
              <span className="au-label">Titik lahan di peta</span>
              <div
                className="au-map"
                ref={mapContainerRef}
                aria-label="Peta titik lahan"
              />
              <p className="au-hint">
                Klik peta untuk menandai lokasi lahan. Peta memakai Leaflet +
                OpenStreetMap, dan koordinat bisa diketik manual di bawah.
              </p>
            </div>

            <div className="au-field">
              <label className="au-label" htmlFor="au-gps">
                Koordinat GPS
              </label>
              <input
                id="au-gps"
                className="au-input"
                type="text"
                placeholder="Koordinat GPS, misalnya -5.36810, 105.24160"
                value={form.gps}
                onChange={(event) => handleGpsChange(event.target.value)}
              />
              <p className="au-hint">
                Titik koordinat terisi otomatis saat peta diklik, dan bisa diketik manual.
              </p>
            </div>

            <label className="au-check">
              <input
                type="checkbox"
                checked={form.sameAddress}
                onChange={(event) => setField("sameAddress", event.target.checked)}
              />
              <span>Alamat lahan sama dengan alamat pengguna</span>
            </label>

            <div className="au-field">
              <label className="au-label" htmlFor="au-farm-address">
                Alamat lengkap lahan
              </label>
              <textarea
                id="au-farm-address"
                className="au-textarea"
                rows={3}
                placeholder="Desa/kelurahan, kecamatan, kota/kabupaten"
                value={form.sameAddress ? form.address : form.farmAddress}
                onChange={(event) => setField("farmAddress", event.target.value)}
                disabled={form.sameAddress}
              />
            </div>

            <div className="au-grid-3">
              <div className="au-field">
                <label className="au-label" htmlFor="au-length">
                  Panjang lahan (m)
                </label>
                <input
                  id="au-length"
                  className="au-input"
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="0"
                  value={form.landLength}
                  onChange={(event) => setField("landLength", event.target.value)}
                />
              </div>

              <div className="au-field">
                <label className="au-label" htmlFor="au-width">
                  Lebar lahan (m)
                </label>
                <input
                  id="au-width"
                  className="au-input"
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="0"
                  value={form.landWidth}
                  onChange={(event) => setField("landWidth", event.target.value)}
                />
              </div>

              <div className="au-field">
                <span className="au-label">Luas lahan</span>
                <input
                  className="au-input au-input--area"
                  type="text"
                  readOnly
                  value={landArea > 0 ? `${formatNumber(landArea)} m²` : ""}
                  placeholder="Otomatis dari panjang × lebar"
                />
              </div>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="au-body">
            <div className="au-field">
              <label className="au-label" htmlFor="au-device">
                ID perangkat ESP32
              </label>
              <input
                id="au-device"
                className="au-input"
                type="text"
                value={form.device}
                onChange={(event) => setField("device", event.target.value.toUpperCase())}
              />
              <p className="au-hint">Lihat stiker ID di perangkat FertiFlow milik pengguna.</p>
            </div>

            <div className="au-toggle-grid">
              <div className="au-toggle-card">
                <button
                  type="button"
                  role="switch"
                  aria-checked={form.akses}
                  aria-label="Akses aktif"
                  className={`switch ${form.akses ? "is-on" : ""}`}
                  onClick={() => setField("akses", !form.akses)}
                >
                  <span className="switch-knob" />
                </button>
                <div className="au-toggle-text">
                  <strong>Akses aktif</strong>
                  <span>Akses akun setelah pengguna membuat kata sandi</span>
                </div>
              </div>

              <div className="au-toggle-card">
                <button
                  type="button"
                  role="switch"
                  aria-checked={form.sendInvite}
                  aria-label="Kirim undangan ke email"
                  className={`switch ${form.sendInvite ? "is-on" : ""}`}
                  onClick={() => setField("sendInvite", !form.sendInvite)}
                >
                  <span className="switch-knob" />
                </button>
                <div className="au-toggle-text">
                  <strong>Kirim undangan ke email</strong>
                  <span>Berisi tautan untuk membuat kata sandi</span>
                </div>
              </div>
            </div>

            <div className="au-summary">
              <div className="au-summary-grid">
                <div>
                  <span className="au-summary-label">NAMA</span>
                  <span className="au-summary-value">{form.name || "-"}</span>
                </div>
                <div>
                  <span className="au-summary-label">EMAIL</span>
                  <span className="au-summary-value">{form.email || "-"}</span>
                </div>
                <div className="au-summary-full">
                  <span className="au-summary-label">ALAMAT LENGKAP</span>
                  <span className="au-summary-value">{form.address || "-"}</span>
                </div>
                <div className="au-summary-full">
                  <span className="au-summary-label">ALAMAT LAHAN</span>
                  <span className="au-summary-value">{summaryFarmAddress || "-"}</span>
                </div>
                <div>
                  <span className="au-summary-label">TITIK GPS</span>
                  <span className="au-summary-value">{form.gps || "-"}</span>
                </div>
                <div>
                  <span className="au-summary-label">LUAS LAHAN</span>
                  <span className="au-summary-value">
                    {landArea > 0
                      ? `${formatNumber(form.landLength)} × ${formatNumber(form.landWidth)} m · ${formatNumber(landArea)} m²`
                      : "-"}
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        <div className="au-footer">
          <button
            type="button"
            className="btn btn-outline-solid"
            onClick={step === 1 ? onClose : goBack}
            disabled={saving}
          >
            {step === 1 ? "Batal" : "Kembali"}
          </button>

          <div className="au-footer-right">
            <span className="au-step-note">Langkah {step} dari 3</span>
            <button
              type="button"
              className={`btn au-btn-primary ${step === 3 ? "au-btn-primary--save" : ""}`}
              onClick={goNext}
              disabled={saving}
            >
              {step === 3 ? (
                <>
                  <CheckIcon />
                  <span>{saving ? "Menyimpan..." : "Simpan pengguna"}</span>
                </>
              ) : (
                <span>Lanjut</span>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
