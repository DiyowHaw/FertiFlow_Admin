/* oxlint-disable react/only-export-components */
/* ------------------------------------------------------------------ */
/*  Ikon FertiFlow                                                     */
/*  Semua ikon memakai path dari daftar yang diberikan agar gaya        */
/*  garisnya konsisten di seluruh halaman admin.                        */
/* ------------------------------------------------------------------ */

const ICONS = {
  trend: <path d="m3 17 6-6 4 4 8-8M15 7h6v6" />,
  history: (
    <>
      <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
      <path d="M3 3v5h5" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  chev: <path d="m6 9 6 6 6-6" />,
  chat: (
    <>
      <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1.1-4.6A8 8 0 1 1 21 12Z" />
      <path d="M8.5 10.5h7M8.5 14h4.5" />
    </>
  ),
  pin: (
    <>
      <path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21Z" />
      <circle cx="12" cy="9.5" r="2.5" />
    </>
  ),
  send: <path d="M21 3 10 14M21 3l-7 18-4-7-7-4 18-7Z" />,
  ext: (
    <path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
  ),
  mail: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="m3 7 9 6 9-6" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  check: <path d="m5 12 4.5 4.5L19 7" />,
  close: <path d="M6 6l12 12M18 6 6 18" />,
  grid: (
    <>
      <rect x="3" y="3" width="7" height="9" rx="1.5" />
      <rect x="14" y="3" width="7" height="5" rx="1.5" />
      <rect x="14" y="12" width="7" height="9" rx="1.5" />
      <rect x="3" y="16" width="7" height="5" rx="1.5" />
    </>
  ),
  restore: (
    <path d="M20 11a8 8 0 0 0-14.6-3.5M4 4v4h4M4 13a8 8 0 0 0 14.6 3.5M20 20v-4h-4" />
  ),
  cpu: (
    <>
      <rect x="6" y="6" width="12" height="12" rx="2" />
      <path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4" />
    </>
  ),
  users: (
    <>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14a5.5 5.5 0 0 1 3.5 6" />
    </>
  ),
  upload: (
    <path d="M12 16V4M7 9l5-5 5 5M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" />
  ),
  eye: (
    <>
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  trash: (
    <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </>
  ),
  download: (
    <path d="M12 4v12M7 11l5 5 5-5M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" />
  ),
  pump: (
    <>
      <path d="M12 2.5s-6.5 7.2-6.5 12a6.5 6.5 0 0 0 13 0c0-4.8-6.5-12-6.5-12Z" />
      <path d="M9.5 15.5a2.5 2.5 0 0 0 2.5 2.5" />
    </>
  ),
  userCheck: (
    <>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20a6.5 6.5 0 0 1 13 0" />
      <path d="m16 11 2 2 4-4" />
    </>
  ),
  soil: (
    <>
      <path d="M12 3s-4.5 5-4.5 8.3a4.5 4.5 0 0 0 9 0C16.5 8 12 3 12 3Z" />
      <path d="M3 18c2 0 2-1.2 4.5-1.2S10 18 12 18s2-1.2 4.5-1.2S19 18 21 18M3 21.5h18" />
    </>
  ),
  thermo: (
    <>
      <path d="M14 14.8V5a2 2 0 0 0-4 0v9.8a4 4 0 1 0 4 0Z" />
      <path d="M12 9v7" />
    </>
  ),
  humid: (
    <>
      <path d="M9.5 4S5 9 5 12.5a4.5 4.5 0 0 0 9 0C14 9 9.5 4 9.5 4Z" />
      <path d="M17.5 3S15 5.8 15 7.8a2.5 2.5 0 0 0 5 0C20 5.8 17.5 3 17.5 3ZM17.5 13s-2 2.2-2 3.8a2 2 0 0 0 4 0c0-1.6-2-3.8-2-3.8Z" />
    </>
  ),
  userOff: (
    <>
      <circle cx="9" cy="8" r="3.5" />
      <path d="M2.5 20a6.5 6.5 0 0 1 13 0" />
      <path d="m17 8 5 5M22 8l-5 5" />
    </>
  ),
  // Ikon Keluar tetap memakai bentuk lama (pintu + panah) karena tidak ada
  // padanan logout yang pas di daftar ikon.
  logout: (
    <>
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <path d="m16 17 5-5-5-5" />
      <path d="M21 12H9" />
    </>
  ),
  // Tidak ada padanan bulan/matahari di daftar, jadi dipertahankan agar
  // tombol ganti tema tetap jelas.
  moon: (
    <path d="M20.5 14.2A8.5 8.5 0 0 1 9.8 3.5a8.5 8.5 0 1 0 10.7 10.7Z" />
  ),
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6" />
    </>
  ),
};

export function Icon({ name, size = 20, children, ...props }) {
  const content = children ?? ICONS[name];
  if (!content) return null;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {content}
    </svg>
  );
}

const makeIcon = (name, defaultSize = 20) => {
  function NamedIcon({ size = defaultSize, ...props }) {
    return <Icon name={name} size={size} {...props} />;
  }
  NamedIcon.displayName = `Icon(${name})`;
  return NamedIcon;
};

/* Navigasi & umum */
export const IconGrid = makeIcon("grid");
export const IconUsers = makeIcon("users");
export const IconFeedback = makeIcon("chat");
export const IconTrend = makeIcon("trend");
export const IconChip = makeIcon("cpu");
export const IconHistory = makeIcon("history");
export const IconUserCheck = makeIcon("userCheck");
export const IconUserOff = makeIcon("userOff");
export const IconLogout = makeIcon("logout");
export const IconMoon = makeIcon("moon");
export const IconSun = makeIcon("sun");

export function IconChevron({ open = false, size = 18, style, ...props }) {
  return (
    <Icon
      name="chev"
      size={size}
      style={{
        transform: open ? "rotate(180deg)" : "none",
        transition: "transform 0.2s ease",
        ...style,
      }}
      {...props}
    />
  );
}

/* Aksi & status */
export const IconSearch = makeIcon("search", 20);
export const IconEye = makeIcon("eye", 18);
export const IconTrash = makeIcon("trash", 16);
export const IconClose = makeIcon("close", 20);
export const IconDownload = makeIcon("download", 16);
export const IconRestore = makeIcon("restore", 16);
export const IconClockWarning = makeIcon("history", 18);
export const PinIcon = makeIcon("pin", 22);
export const ExtIcon = makeIcon("ext", 14);
export const SendIcon = makeIcon("send", 18);
export const MailIcon = makeIcon("mail", 18);
export const UploadIcon = makeIcon("upload", 18);
export const PumpIcon = makeIcon("pump", 20);

/* Alias nama lama agar pemakaian di halaman tidak perlu diubah semua. */
export const SearchIcon = makeIcon("search", 20);
export const EyeIcon = makeIcon("eye", 18);
export const CloseIcon = makeIcon("close", 18);
export const DownloadIcon = makeIcon("download", 16);

export function CheckIcon({ size = 13, strokeWidth = 3, ...props }) {
  return (
    <Icon
      name="check"
      size={size}
      strokeWidth={strokeWidth}
      {...props}
    />
  );
}

export function PlusIcon({ size = 15, strokeWidth = 2.4, ...props }) {
  return (
    <Icon name="plus" size={size} strokeWidth={strokeWidth} {...props} />
  );
}

/* Ikon sensor KPI */
export const IconSoil = makeIcon("soil", 24);
export const IconTemp = makeIcon("thermo", 24);
export const IconHum = makeIcon("humid", 24);
