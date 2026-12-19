export const ESEFHA_ICON_COLORS = {
  primary: '#087DEB',
  secondary: '#42B5F5',
  inactive: '#94A3B8',
  success: '#0F9F83',
} as const;

export const ESEFHA_ICON_SIGNATURE_COLORS: Record<EsefhaIconName, {primary: string; secondary: string}> = {
  beranda: {primary: '#0284C7', secondary: '#38BDF8'},
  kasir: {primary: '#D97706', secondary: '#FBBF24'},
  produk: {primary: '#059669', secondary: '#34D399'},
  riwayat: {primary: '#7C3AED', secondary: '#A78BFA'},
  laporan: {primary: '#4F46E5', secondary: '#818CF8'},
  pengaturan: {primary: '#475569', secondary: '#94A3B8'},
  shift: {primary: '#0D9488', secondary: '#2DD4BF'},
  pelanggan: {primary: '#DB2777', secondary: '#F472B6'},
  tambah_produk: {primary: '#2563EB', secondary: '#60A5FA'},
  barang_masuk: {primary: '#16A34A', secondary: '#4ADE80'},
  barang_keluar: {primary: '#DC2626', secondary: '#F87171'},
  opname: {primary: '#0891B2', secondary: '#22D3EE'},
  mutasi: {primary: '#9333EA', secondary: '#C084FC'},
  supplier: {primary: '#B45309', secondary: '#F59E0B'},
  lisensi: {primary: '#D97706', secondary: '#FCD34D'},
  monitoring: {primary: '#2563EB', secondary: '#93C5FD'},
  akun: {primary: '#0284C7', secondary: '#7DD3FC'},
  profil: {primary: '#4F46E5', secondary: '#A5B4FC'},
  tema: {primary: '#EA580C', secondary: '#FB923C'},
  gaya: {primary: '#0D9488', secondary: '#5EEAD4'},
  tampilan_kasir: {primary: '#CA8A04', secondary: '#FDE047'},
  struk: {primary: '#475569', secondary: '#CBD5E1'},
  cadangan: {primary: '#16A34A', secondary: '#86EFAC'},
  keamanan: {primary: '#DC2626', secondary: '#FCA5A5'},
  kebijakan: {primary: '#6366F1', secondary: '#C7D2FE'},
  bantuan: {primary: '#0284C7', secondary: '#BAE6FD'},
  branding: {primary: '#9333EA', secondary: '#E879F9'},
};

export type EsefhaIconName =
  | 'beranda'
  | 'kasir'
  | 'produk'
  | 'riwayat'
  | 'laporan'
  | 'pengaturan'
  | 'shift'
  | 'pelanggan'
  | 'tambah_produk'
  | 'barang_masuk'
  | 'barang_keluar'
  | 'opname'
  | 'mutasi'
  | 'supplier'
  | 'lisensi'
  | 'monitoring'
  | 'akun'
  | 'profil'
  | 'tema'
  | 'gaya'
  | 'tampilan_kasir'
  | 'struk'
  | 'cadangan'
  | 'keamanan'
  | 'kebijakan'
  | 'bantuan'
  | 'branding';

export type EsefhaIconVariant = 'inactive' | 'active';

export type EsefhaColorRole = 'primary' | 'secondary';

interface EsefhaLayerBase {
  role: EsefhaColorRole;
  paint: 'fill' | 'stroke';
  /**
   * Opacity applied to secondary layer when falling back to currentColor
   * (i.e. when no explicit secondaryColor prop is provided).
   */
  fallbackOpacity?: number;
  strokeWidth?: number;
  strokeLinecap?: 'round' | 'butt' | 'square';
  strokeLinejoin?: 'round' | 'miter' | 'bevel';
  fillRule?: 'nonzero' | 'evenodd';
  clipRule?: 'nonzero' | 'evenodd';
  /**
   * Optional negative cutout paths rendered via a unique per-instance <mask>.
   */
  cutoutStrokes?: Array<{
    d: string;
    strokeWidth: number;
    strokeLinecap?: 'round' | 'butt' | 'square';
    strokeLinejoin?: 'round' | 'miter' | 'bevel';
  }>;
}

export interface EsefhaPathLayer extends EsefhaLayerBase {
  tag: 'path';
  d: string;
}

export interface EsefhaRectLayer extends EsefhaLayerBase {
  tag: 'rect';
  x: number;
  y: number;
  width: number;
  height: number;
  rx?: number;
}

export interface EsefhaCircleLayer extends EsefhaLayerBase {
  tag: 'circle';
  cx: number;
  cy: number;
  r: number;
}

export interface EsefhaLineLayer extends EsefhaLayerBase {
  tag: 'line';
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export type EsefhaSvgLayer =
  | EsefhaPathLayer
  | EsefhaRectLayer
  | EsefhaCircleLayer
  | EsefhaLineLayer;

export interface EsefhaIconDefinition {
  name: EsefhaIconName;
  label: string;
  concept: string;
  viewBox: '0 0 24 24';
  variants: Record<EsefhaIconVariant, EsefhaSvgLayer[]>;
}

const GEAR_HEX_PATH =
  'M 9.73 5.01 L 10.21 2.77 A 9.4 9.4 0 0 1 13.79 2.77 L 14.27 5.01 L 16.92 6.54 L 19.09 5.83 A 9.4 9.4 0 0 1 20.89 8.94 L 19.19 10.47 L 19.19 13.53 L 20.89 15.06 A 9.4 9.4 0 0 1 19.09 18.17 L 16.92 17.46 L 14.27 18.99 L 13.79 21.23 A 9.4 9.4 0 0 1 10.21 21.23 L 9.73 18.99 L 7.08 17.46 L 4.91 18.17 A 9.4 9.4 0 0 1 3.11 15.06 L 4.81 13.53 L 4.81 10.47 L 3.11 8.94 A 9.4 9.4 0 0 1 4.91 5.83 L 7.08 6.54 Z';

const CIRCLE_SUBPATH = (cx: number, cy: number, r: number): string =>
  `M ${cx - r} ${cy} A ${r} ${r} 0 1 0 ${cx + r} ${cy} A ${r} ${r} 0 1 0 ${cx - r} ${cy} Z`;

export const ESEFHA_ICON_REGISTRY: Record<EsefhaIconName, EsefhaIconDefinition> = {
  beranda: {
    name: 'beranda',
    label: 'Beranda',
    concept: 'Siluet toko/rumah geometris dengan atap miring dua-nada dan pintu kasir.',
    viewBox: '0 0 24 24',
    variants: {
      inactive: [
        {
          tag: 'path',
          role: 'primary',
          paint: 'stroke',
          d: 'M4 10.6 L12 4.25 L20 10.6',
          strokeWidth: 1.85,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        },
        {
          tag: 'path',
          role: 'primary',
          paint: 'stroke',
          d: 'M6 9.5 V18.25 A2 2 0 0 0 8 20.25 H16 A2 2 0 0 0 18 18.25 V9.5',
          strokeWidth: 1.85,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        },
        {
          tag: 'rect',
          role: 'primary',
          paint: 'stroke',
          x: 9.75,
          y: 13.75,
          width: 4.5,
          height: 6.5,
          rx: 1.1,
          strokeWidth: 1.75,
        },
      ],
      active: [
        {
          tag: 'path',
          role: 'primary',
          paint: 'fill',
          fillRule: 'evenodd',
          clipRule: 'evenodd',
          d: [
            'M12 4.1 L19.6 10.1 A1 1 0 0 1 20 10.9 V18.25 A2.25 2.25 0 0 1 17.75 20.5 H6.25 A2.25 2.25 0 0 1 4 18.25 V10.9 A1 1 0 0 1 4.4 10.1 Z',
            'M10.75 13.5 H13.25 A1.25 1.25 0 0 1 14.5 14.75 V20.5 H9.5 V14.75 A1.25 1.25 0 0 1 10.75 13.5 Z',
          ].join(' '),
        },
        {
          tag: 'path',
          role: 'secondary',
          paint: 'stroke',
          fallbackOpacity: 0.92,
          d: 'M3.5 10.4 L12 3.75 L20.5 10.4',
          strokeWidth: 2.1,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        },
        {
          tag: 'rect',
          role: 'secondary',
          paint: 'fill',
          fallbackOpacity: 0.52,
          x: 9.5,
          y: 13.5,
          width: 5,
          height: 7,
          rx: 1.25,
        },
      ],
    },
  },

  kasir: {
    name: 'kasir',
    label: 'Kasir',
    concept: 'Terminal POS ramping dengan layar nominal dan tombol bayar vertikal khas.',
    viewBox: '0 0 24 24',
    variants: {
      inactive: [
        {
          tag: 'rect',
          role: 'primary',
          paint: 'stroke',
          x: 4,
          y: 2.25,
          width: 16,
          height: 19.5,
          rx: 3.5,
          strokeWidth: 1.85,
        },
        {
          tag: 'rect',
          role: 'primary',
          paint: 'stroke',
          x: 7.25,
          y: 5.5,
          width: 9.5,
          height: 3.5,
          rx: 1.2,
          strokeWidth: 1.65,
        },
        {tag: 'circle', role: 'primary', paint: 'fill', cx: 8.25, cy: 12.6, r: 1.05},
        {tag: 'circle', role: 'primary', paint: 'fill', cx: 11.75, cy: 12.6, r: 1.05},
        {tag: 'circle', role: 'primary', paint: 'fill', cx: 8.25, cy: 16.6, r: 1.05},
        {tag: 'circle', role: 'primary', paint: 'fill', cx: 11.75, cy: 16.6, r: 1.05},
        {
          tag: 'rect',
          role: 'primary',
          paint: 'fill',
          x: 14.35,
          y: 11.45,
          width: 2.65,
          height: 6.3,
          rx: 1.32,
        },
      ],
      active: [
        {
          tag: 'path',
          role: 'primary',
          paint: 'fill',
          fillRule: 'evenodd',
          clipRule: 'evenodd',
          d: [
            // Outer terminal body (4..20, 2.25..21.75, rx=3.5)
            'M7.5 2.25 H16.5 A3.5 3.5 0 0 1 20 5.75 V18.25 A3.5 3.5 0 0 1 16.5 21.75 H7.5 A3.5 3.5 0 0 1 4 18.25 V5.75 A3.5 3.5 0 0 1 7.5 2.25 Z',
            // Cutout display screen (7..17, 5.25..9, rx=1.25)
            'M8.25 5.25 H15.75 A1.25 1.25 0 0 1 17 6.5 V7.75 A1.25 1.25 0 0 1 15.75 9 H8.25 A1.25 1.25 0 0 1 7 7.75 V6.5 A1.25 1.25 0 0 1 8.25 5.25 Z',
            // Cutout 2x2 numeric dots
            CIRCLE_SUBPATH(8.25, 12.6, 1.1),
            CIRCLE_SUBPATH(11.75, 12.6, 1.1),
            CIRCLE_SUBPATH(8.25, 16.6, 1.1),
            CIRCLE_SUBPATH(11.75, 16.6, 1.1),
            // Cutout tall Pay / Total capsule (14.25..17, 11.35..17.85, rx=1.375)
            'M15.625 11.35 A1.375 1.375 0 0 1 17 12.725 V16.475 A1.375 1.375 0 0 1 14.25 16.475 V12.725 A1.375 1.375 0 0 1 15.625 11.35 Z',
          ].join(' '),
        },
        {
          tag: 'rect',
          role: 'secondary',
          paint: 'fill',
          fallbackOpacity: 0.32,
          x: 7,
          y: 5.25,
          width: 10,
          height: 3.75,
          rx: 1.25,
        },
      ],
    },
  },

  produk: {
    name: 'produk',
    label: 'Produk',
    concept: 'Kotak inventaris geometris datar 2D dengan tutup kotak dan blok label SKU.',
    viewBox: '0 0 24 24',
    variants: {
      inactive: [
        {
          tag: 'rect',
          role: 'primary',
          paint: 'stroke',
          x: 3.5,
          y: 4,
          width: 17,
          height: 16,
          rx: 3,
          strokeWidth: 1.85,
        },
        {
          tag: 'line',
          role: 'primary',
          paint: 'stroke',
          x1: 3.5,
          y1: 8.75,
          x2: 20.5,
          y2: 8.75,
          strokeWidth: 1.85,
        },
        {
          tag: 'line',
          role: 'primary',
          paint: 'stroke',
          x1: 9.5,
          y1: 6.4,
          x2: 14.5,
          y2: 6.4,
          strokeWidth: 1.75,
          strokeLinecap: 'round',
        },
        {
          tag: 'rect',
          role: 'primary',
          paint: 'stroke',
          x: 7,
          y: 12,
          width: 5.5,
          height: 4.5,
          rx: 1,
          strokeWidth: 1.65,
        },
        {
          tag: 'line',
          role: 'primary',
          paint: 'stroke',
          x1: 15,
          y1: 12.85,
          x2: 17.25,
          y2: 12.85,
          strokeWidth: 1.75,
          strokeLinecap: 'round',
        },
        {
          tag: 'line',
          role: 'primary',
          paint: 'stroke',
          x1: 15,
          y1: 15.65,
          x2: 17.25,
          y2: 15.65,
          strokeWidth: 1.75,
          strokeLinecap: 'round',
        },
      ],
      active: [
        // Top lid accent strip with handle slot cutout
        {
          tag: 'path',
          role: 'secondary',
          paint: 'fill',
          fallbackOpacity: 0.72,
          fillRule: 'evenodd',
          clipRule: 'evenodd',
          d: [
            'M6.5 4 H17.5 A3 3 0 0 1 20.5 7 V8.1 H3.5 V7 A3 3 0 0 1 6.5 4 Z',
            'M9.5 5.4 H14.5 A0.85 0.85 0 0 1 14.5 7.1 H9.5 A0.85 0.85 0 0 1 9.5 5.4 Z',
          ].join(' '),
        },
        // Main crate body with SKU badge window + 2 inventory tally slots cutout
        {
          tag: 'path',
          role: 'primary',
          paint: 'fill',
          fillRule: 'evenodd',
          clipRule: 'evenodd',
          d: [
            'M3.5 9.5 H20.5 V17 A3 3 0 0 1 17.5 20 H6.5 A3 3 0 0 1 3.5 17 V9.5 Z',
            // SKU label cutout (x=7..12.5, y=12..16.5, rx=1)
            'M8 12 H11.5 A1 1 0 0 1 12.5 13 V15.5 A1 1 0 0 1 11.5 16.5 H8 A1 1 0 0 1 7 15.5 V13 A1 1 0 0 1 8 12 Z',
            // Tally line 1 cutout
            'M15 12.1 H17.25 A0.85 0.85 0 0 1 17.25 13.8 H15 A0.85 0.85 0 0 1 15 12.1 Z',
            // Tally line 2 cutout
            'M15 15 H17.25 A0.85 0.85 0 0 1 17.25 16.7 H15 A0.85 0.85 0 0 1 15 15 Z',
          ].join(' '),
        },
      ],
    },
  },

  riwayat: {
    name: 'riwayat',
    label: 'Riwayat',
    concept: 'Struk bergerigi bawah dengan lencana jam kronologis di sudut kanan bawah.',
    viewBox: '0 0 24 24',
    variants: {
      inactive: [
        {
          tag: 'path',
          role: 'primary',
          paint: 'stroke',
          d: 'M17 10.6 V5 A2 2 0 0 0 15 3 H6 A2 2 0 0 0 4 5 V20 L6.5 18.25 L9 20 L11.1 18.5',
          strokeWidth: 1.85,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        },
        {
          tag: 'line',
          role: 'primary',
          paint: 'stroke',
          x1: 7.25,
          y1: 7.5,
          x2: 13.75,
          y2: 7.5,
          strokeWidth: 1.8,
          strokeLinecap: 'round',
        },
        {
          tag: 'line',
          role: 'primary',
          paint: 'stroke',
          x1: 7.25,
          y1: 11,
          x2: 11.25,
          y2: 11,
          strokeWidth: 1.8,
          strokeLinecap: 'round',
        },
        {
          tag: 'circle',
          role: 'primary',
          paint: 'stroke',
          cx: 16.5,
          cy: 16.5,
          r: 4.25,
          strokeWidth: 1.85,
        },
        {
          tag: 'path',
          role: 'primary',
          paint: 'stroke',
          d: 'M16.5 14.5 V16.65 L18.1 17.6',
          strokeWidth: 1.75,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        },
      ],
      active: [
        // Solid receipt body contoured cleanly around the history badge, with transaction lines cutout
        {
          tag: 'path',
          role: 'primary',
          paint: 'fill',
          fillRule: 'evenodd',
          clipRule: 'evenodd',
          d: [
            'M6 3 H15 A2 2 0 0 1 17 5 V10.7 A5.75 5.75 0 0 0 11.05 18.55 L9 20 L6.5 18.25 L4 20 V5 A2 2 0 0 1 6 3 Z',
            // Line 1 cutout
            'M7.25 6.6 H13.75 A0.9 0.9 0 0 1 13.75 8.4 H7.25 A0.9 0.9 0 0 1 7.25 6.6 Z',
            // Line 2 cutout
            'M7.25 10.1 H11.25 A0.9 0.9 0 0 1 11.25 11.9 H7.25 A0.9 0.9 0 0 1 7.25 10.1 Z',
          ].join(' '),
        },
        // History clock dial badge with masked crisp hands cutout
        {
          tag: 'circle',
          role: 'secondary',
          paint: 'fill',
          fallbackOpacity: 0.88,
          cx: 16.5,
          cy: 16.5,
          r: 4.4,
          cutoutStrokes: [
            {
              d: 'M16.5 14.35 V16.65 L18.15 17.65',
              strokeWidth: 1.75,
              strokeLinecap: 'round',
              strokeLinejoin: 'round',
            },
          ],
        },
      ],
    },
  },

  laporan: {
    name: 'laporan',
    label: 'Laporan',
    concept: 'Tiga batang analitik bertingkat dengan panah pertumbuhan penjualan ke atas.',
    viewBox: '0 0 24 24',
    variants: {
      inactive: [
        {
          tag: 'line',
          role: 'primary',
          paint: 'stroke',
          x1: 3.5,
          y1: 20,
          x2: 20.5,
          y2: 20,
          strokeWidth: 1.85,
          strokeLinecap: 'round',
        },
        {
          tag: 'rect',
          role: 'primary',
          paint: 'stroke',
          x: 4.75,
          y: 13.5,
          width: 3.5,
          height: 4.25,
          rx: 1.05,
          strokeWidth: 1.75,
        },
        {
          tag: 'rect',
          role: 'primary',
          paint: 'stroke',
          x: 10.25,
          y: 10.5,
          width: 3.5,
          height: 7.25,
          rx: 1.05,
          strokeWidth: 1.75,
        },
        {
          tag: 'rect',
          role: 'primary',
          paint: 'stroke',
          x: 15.75,
          y: 8,
          width: 3.5,
          height: 9.75,
          rx: 1.05,
          strokeWidth: 1.75,
        },
        {
          tag: 'path',
          role: 'primary',
          paint: 'stroke',
          d: 'M4.5 9.75 L10 5.75 L13.5 7.45 L19.25 3.5',
          strokeWidth: 1.85,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        },
        {
          tag: 'path',
          role: 'primary',
          paint: 'stroke',
          d: 'M16.25 3.5 H19.25 V6.4',
          strokeWidth: 1.85,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        },
      ],
      active: [
        {
          tag: 'line',
          role: 'primary',
          paint: 'stroke',
          x1: 3.5,
          y1: 20,
          x2: 20.5,
          y2: 20,
          strokeWidth: 2,
          strokeLinecap: 'round',
        },
        {
          tag: 'rect',
          role: 'primary',
          paint: 'fill',
          x: 4.5,
          y: 13.25,
          width: 3.9,
          height: 4.75,
          rx: 1.2,
        },
        {
          tag: 'rect',
          role: 'primary',
          paint: 'fill',
          x: 10.05,
          y: 10.25,
          width: 3.9,
          height: 7.75,
          rx: 1.2,
        },
        {
          tag: 'rect',
          role: 'secondary',
          paint: 'fill',
          fallbackOpacity: 0.78,
          x: 15.6,
          y: 7.75,
          width: 3.9,
          height: 10.25,
          rx: 1.2,
        },
        {
          tag: 'path',
          role: 'secondary',
          paint: 'stroke',
          fallbackOpacity: 0.92,
          d: 'M4.5 9.75 L10 5.75 L13.5 7.45 L19.25 3.5',
          strokeWidth: 2.1,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        },
        {
          tag: 'path',
          role: 'secondary',
          paint: 'stroke',
          fallbackOpacity: 0.92,
          d: 'M16.15 3.5 H19.25 V6.5',
          strokeWidth: 2.1,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        },
      ],
    },
  },

  pengaturan: {
    name: 'pengaturan',
    label: 'Pengaturan',
    concept: 'Cincin kendali presisi 6-lobus geometris dengan titik kalibrasi pusat.',
    viewBox: '0 0 24 24',
    variants: {
      inactive: [
        {
          tag: 'path',
          role: 'primary',
          paint: 'stroke',
          d: GEAR_HEX_PATH,
          strokeWidth: 1.85,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        },
        {
          tag: 'circle',
          role: 'primary',
          paint: 'stroke',
          cx: 12,
          cy: 12,
          r: 3.1,
          strokeWidth: 1.85,
        },
      ],
      active: [
        {
          tag: 'path',
          role: 'primary',
          paint: 'fill',
          fillRule: 'evenodd',
          clipRule: 'evenodd',
          d: `${GEAR_HEX_PATH} ${CIRCLE_SUBPATH(12, 12, 4.15)}`,
        },
        {
          tag: 'circle',
          role: 'secondary',
          paint: 'fill',
          fallbackOpacity: 0.88,
          cx: 12,
          cy: 12,
          r: 2.15,
        },
      ],
    },
  },

  shift: {
    name: 'shift',
    label: 'Shift Kasir',
    concept: 'Laci uang kasir geometris dengan celah koin dan pegangan laci.',
    viewBox: '0 0 24 24',
    variants: {
      inactive: [
        {tag: 'rect', role: 'primary', paint: 'stroke', x: 3.75, y: 4.5, width: 16.5, height: 15, rx: 3, strokeWidth: 1.85},
        {tag: 'line', role: 'primary', paint: 'stroke', x1: 3.75, y1: 11.75, x2: 20.25, y2: 11.75, strokeWidth: 1.8},
        {tag: 'line', role: 'primary', paint: 'stroke', x1: 8.5, y1: 8.1, x2: 15.5, y2: 8.1, strokeWidth: 1.75, strokeLinecap: 'round'},
        {tag: 'line', role: 'primary', paint: 'stroke', x1: 9.5, y1: 15.5, x2: 14.5, y2: 15.5, strokeWidth: 1.85, strokeLinecap: 'round'},
      ],
      active: [
        {
          tag: 'path',
          role: 'secondary',
          paint: 'fill',
          fallbackOpacity: 0.72,
          fillRule: 'evenodd',
          clipRule: 'evenodd',
          d: 'M6.75 4.5 H17.25 A3 3 0 0 1 20.25 7.5 V11 H3.75 V7.5 A3 3 0 0 1 6.75 4.5 Z M8.5 7.1 H15.5 A0.9 0.9 0 0 1 15.5 8.9 H8.5 A0.9 0.9 0 0 1 8.5 7.1 Z',
        },
        {
          tag: 'path',
          role: 'primary',
          paint: 'fill',
          fillRule: 'evenodd',
          clipRule: 'evenodd',
          d: 'M3.75 12.25 H20.25 V16.5 A3 3 0 0 1 17.25 19.5 H6.75 A3 3 0 0 1 3.75 16.5 V12.25 Z M9.5 14.85 H14.5 A0.95 0.95 0 0 1 14.5 16.75 H9.5 A0.95 0.95 0 0 1 9.5 14.85 Z',
        },
      ],
    },
  },

  pelanggan: {
    name: 'pelanggan',
    label: 'Pelanggan',
    concept: 'Profil anggota pelanggan dengan siluet kartu member dua-nada.',
    viewBox: '0 0 24 24',
    variants: {
      inactive: [
        {tag: 'circle', role: 'primary', paint: 'stroke', cx: 12, cy: 8.25, r: 3.35, strokeWidth: 1.85},
        {tag: 'path', role: 'primary', paint: 'stroke', d: 'M5.25 19.25 A6.75 5.75 0 0 1 18.75 19.25', strokeWidth: 1.85, strokeLinecap: 'round'},
      ],
      active: [
        {tag: 'circle', role: 'secondary', paint: 'fill', fallbackOpacity: 0.85, cx: 12, cy: 8.15, r: 3.6},
        {tag: 'path', role: 'primary', paint: 'fill', d: 'M5 19.75 A7 6.1 0 0 1 19 19.75 A1 1 0 0 1 18 20.5 H6 A1 1 0 0 1 5 19.75 Z'},
      ],
    },
  },

  tambah_produk: {
    name: 'tambah_produk',
    label: 'Tambah Produk',
    concept: 'Ubin kotak tambah produk cepat dengan tanda plus presisi.',
    viewBox: '0 0 24 24',
    variants: {
      inactive: [
        {tag: 'rect', role: 'primary', paint: 'stroke', x: 4, y: 4, width: 16, height: 16, rx: 4, strokeWidth: 1.85},
        {tag: 'line', role: 'primary', paint: 'stroke', x1: 12, y1: 8.25, x2: 12, y2: 15.75, strokeWidth: 1.9, strokeLinecap: 'round'},
        {tag: 'line', role: 'primary', paint: 'stroke', x1: 8.25, y1: 12, x2: 15.75, y2: 12, strokeWidth: 1.9, strokeLinecap: 'round'},
      ],
      active: [
        {
          tag: 'rect',
          role: 'primary',
          paint: 'fill',
          x: 4,
          y: 4,
          width: 16,
          height: 16,
          rx: 4.2,
          cutoutStrokes: [
            {d: 'M12 8.15 V15.85 M8.15 12 H15.85', strokeWidth: 2.2, strokeLinecap: 'round'},
          ],
        },
        {tag: 'circle', role: 'secondary', paint: 'fill', fallbackOpacity: 0.72, cx: 18, cy: 6, r: 2.1},
      ],
    },
  },

  barang_masuk: {
    name: 'barang_masuk',
    label: 'Barang Masuk',
    concept: 'Baki penerimaan barang dengan panah masuk ke dalam kotak.',
    viewBox: '0 0 24 24',
    variants: {
      inactive: [
        {tag: 'path', role: 'primary', paint: 'stroke', d: 'M4.5 14.25 V17.75 A2.25 2.25 0 0 0 6.75 20 H17.25 A2.25 2.25 0 0 0 19.5 17.75 V14.25', strokeWidth: 1.85, strokeLinecap: 'round', strokeLinejoin: 'round'},
        {tag: 'line', role: 'primary', paint: 'stroke', x1: 12, y1: 4.25, x2: 12, y2: 14.75, strokeWidth: 1.85, strokeLinecap: 'round'},
        {tag: 'path', role: 'primary', paint: 'stroke', d: 'M8.25 11.25 L12 15 L15.75 11.25', strokeWidth: 1.85, strokeLinecap: 'round', strokeLinejoin: 'round'},
      ],
      active: [
        {
          tag: 'path',
          role: 'secondary',
          paint: 'fill',
          fallbackOpacity: 0.78,
          d: 'M4.25 14 H7.5 A4.5 4.5 0 0 0 16.5 14 H19.75 V17.75 A2.5 2.5 0 0 1 17.25 20.25 H6.75 A2.5 2.5 0 0 1 4.25 17.75 Z',
        },
        {
          tag: 'path',
          role: 'primary',
          paint: 'stroke',
          d: 'M12 4.25 V14.75',
          strokeWidth: 2.25,
          strokeLinecap: 'round',
        },
        {
          tag: 'path',
          role: 'primary',
          paint: 'stroke',
          d: 'M8.25 11.25 L12 15 L15.75 11.25',
          strokeWidth: 2.25,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
        },
      ],
    },
  },

  barang_keluar: {
    name: 'barang_keluar',
    label: 'Barang Keluar',
    concept: 'Baki pengeluaran barang non-penjualan dengan panah keluar ke atas.',
    viewBox: '0 0 24 24',
    variants: {
      inactive: [
        {tag: 'path', role: 'primary', paint: 'stroke', d: 'M4.5 14.25 V17.75 A2.25 2.25 0 0 0 6.75 20 H17.25 A2.25 2.25 0 0 0 19.5 17.75 V14.25', strokeWidth: 1.85, strokeLinecap: 'round', strokeLinejoin: 'round'},
        {tag: 'line', role: 'primary', paint: 'stroke', x1: 12, y1: 15, x2: 12, y2: 4.5, strokeWidth: 1.85, strokeLinecap: 'round'},
        {tag: 'path', role: 'primary', paint: 'stroke', d: 'M8.25 8 L12 4.25 L15.75 8', strokeWidth: 1.85, strokeLinecap: 'round', strokeLinejoin: 'round'},
      ],
      active: [
        {
          tag: 'path',
          role: 'secondary',
          paint: 'fill',
          fallbackOpacity: 0.78,
          d: 'M4.25 14.25 H19.75 V17.75 A2.5 2.5 0 0 1 17.25 20.25 H6.75 A2.5 2.5 0 0 1 4.25 17.75 Z',
        },
        {tag: 'line', role: 'primary', paint: 'stroke', x1: 12, y1: 14.75, x2: 12, y2: 4.5, strokeWidth: 2.25, strokeLinecap: 'round'},
        {tag: 'path', role: 'primary', paint: 'stroke', d: 'M8.25 8 L12 4.25 L15.75 8', strokeWidth: 2.25, strokeLinecap: 'round', strokeLinejoin: 'round'},
      ],
    },
  },

  opname: {
    name: 'opname',
    label: 'Stock Opname',
    concept: 'Papan klip pemeriksaan fisik stok dengan tanda centang terkalibrasi.',
    viewBox: '0 0 24 24',
    variants: {
      inactive: [
        {tag: 'rect', role: 'primary', paint: 'stroke', x: 5.25, y: 4.75, width: 13.5, height: 15.75, rx: 2.6, strokeWidth: 1.85},
        {tag: 'rect', role: 'primary', paint: 'stroke', x: 9, y: 2.75, width: 6, height: 3.25, rx: 1.25, strokeWidth: 1.75},
        {tag: 'path', role: 'primary', paint: 'stroke', d: 'M9 13.25 L11.1 15.35 L15.25 10.75', strokeWidth: 1.85, strokeLinecap: 'round', strokeLinejoin: 'round'},
      ],
      active: [
        {
          tag: 'rect',
          role: 'primary',
          paint: 'fill',
          x: 5.25,
          y: 5,
          width: 13.5,
          height: 15.5,
          rx: 2.75,
          cutoutStrokes: [
            {d: 'M8.9 13.25 L11.1 15.45 L15.35 10.75', strokeWidth: 2.15, strokeLinecap: 'round', strokeLinejoin: 'round'},
          ],
        },
        {tag: 'rect', role: 'secondary', paint: 'fill', fallbackOpacity: 0.85, x: 8.75, y: 2.75, width: 6.5, height: 3.5, rx: 1.4},
      ],
    },
  },

  mutasi: {
    name: 'mutasi',
    label: 'Mutasi Stok',
    concept: 'Panah ganda dua arah untuk pelacakan pergerakan keluar-masuk barang.',
    viewBox: '0 0 24 24',
    variants: {
      inactive: [
        {tag: 'line', role: 'primary', paint: 'stroke', x1: 5, y1: 8.5, x2: 18.5, y2: 8.5, strokeWidth: 1.85, strokeLinecap: 'round'},
        {tag: 'path', role: 'primary', paint: 'stroke', d: 'M15 5.25 L18.5 8.5 L15 11.75', strokeWidth: 1.85, strokeLinecap: 'round', strokeLinejoin: 'round'},
        {tag: 'line', role: 'primary', paint: 'stroke', x1: 19, y1: 15.5, x2: 5.5, y2: 15.5, strokeWidth: 1.85, strokeLinecap: 'round'},
        {tag: 'path', role: 'primary', paint: 'stroke', d: 'M9 12.25 L5.5 15.5 L9 18.75', strokeWidth: 1.85, strokeLinecap: 'round', strokeLinejoin: 'round'},
      ],
      active: [
        {tag: 'line', role: 'primary', paint: 'stroke', x1: 5, y1: 8.5, x2: 18.5, y2: 8.5, strokeWidth: 2.2, strokeLinecap: 'round'},
        {tag: 'path', role: 'primary', paint: 'stroke', d: 'M15 5.25 L18.5 8.5 L15 11.75', strokeWidth: 2.2, strokeLinecap: 'round', strokeLinejoin: 'round'},
        {tag: 'line', role: 'secondary', paint: 'stroke', fallbackOpacity: 0.88, x1: 19, y1: 15.5, x2: 5.5, y2: 15.5, strokeWidth: 2.2, strokeLinecap: 'round'},
        {tag: 'path', role: 'secondary', paint: 'stroke', fallbackOpacity: 0.88, d: 'M9 12.25 L5.5 15.5 L9 18.75', strokeWidth: 2.2, strokeLinecap: 'round', strokeLinejoin: 'round'},
      ],
    },
  },

  supplier: {
    name: 'supplier',
    label: 'Supplier',
    concept: 'Truk distribusi geometris dengan kabin dan kontainer barang.',
    viewBox: '0 0 24 24',
    variants: {
      inactive: [
        {tag: 'rect', role: 'primary', paint: 'stroke', x: 3, y: 6.25, width: 11.25, height: 9.25, rx: 1.75, strokeWidth: 1.85},
        {tag: 'path', role: 'primary', paint: 'stroke', d: 'M14.25 9.25 H18.1 L20.75 12.1 V15.5 H14.25 Z', strokeWidth: 1.85, strokeLinejoin: 'round'},
        {tag: 'circle', role: 'primary', paint: 'stroke', cx: 7.25, cy: 17.75, r: 2, strokeWidth: 1.8},
        {tag: 'circle', role: 'primary', paint: 'stroke', cx: 17, cy: 17.75, r: 2, strokeWidth: 1.8},
      ],
      active: [
        {tag: 'rect', role: 'primary', paint: 'fill', x: 3, y: 6, width: 11.25, height: 9.75, rx: 2},
        {tag: 'path', role: 'secondary', paint: 'fill', fallbackOpacity: 0.82, d: 'M14.75 9.25 H18.25 L21 12.1 V15.75 H14.75 Z'},
        {tag: 'circle', role: 'primary', paint: 'fill', cx: 7.25, cy: 18, r: 2.1},
        {tag: 'circle', role: 'primary', paint: 'fill', cx: 17, cy: 18, r: 2.1},
      ],
    },
  },

  lisensi: {
    name: 'lisensi',
    label: 'Lisensi',
    concept: 'Medali lisensi resmi geometris dengan pita penanda status aktif.',
    viewBox: '0 0 24 24',
    variants: {
      inactive: [
        {tag: 'circle', role: 'primary', paint: 'stroke', cx: 12, cy: 9.25, r: 5.25, strokeWidth: 1.85},
        {tag: 'path', role: 'primary', paint: 'stroke', d: 'M8.75 13.75 L7.5 20.5 L12 18.25 L16.5 20.5 L15.25 13.75', strokeWidth: 1.85, strokeLinecap: 'round', strokeLinejoin: 'round'},
      ],
      active: [
        {tag: 'path', role: 'secondary', paint: 'fill', fallbackOpacity: 0.82, d: 'M8.5 13 L7.25 20.5 L12 18.1 L16.75 20.5 L15.5 13 Z'},
        {tag: 'circle', role: 'primary', paint: 'fill', cx: 12, cy: 9.25, r: 5.5, cutoutStrokes: [{d: 'M9.75 9.35 L11.35 10.95 L14.5 7.7', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round'}]},
      ],
    },
  },

  monitoring: {
    name: 'monitoring',
    label: 'Monitoring',
    concept: 'Layar pemantau kinerja usaha dan grafik detak penjualan.',
    viewBox: '0 0 24 24',
    variants: {
      inactive: [
        {tag: 'rect', role: 'primary', paint: 'stroke', x: 3.5, y: 4.5, width: 17, height: 12.25, rx: 2.5, strokeWidth: 1.85},
        {tag: 'line', role: 'primary', paint: 'stroke', x1: 8.5, y1: 19.75, x2: 15.5, y2: 19.75, strokeWidth: 1.85, strokeLinecap: 'round'},
        {tag: 'path', role: 'primary', paint: 'stroke', d: 'M7 11.75 L10 9 L13 12 L17 8.25', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round'},
      ],
      active: [
        {tag: 'rect', role: 'primary', paint: 'fill', x: 3.5, y: 4.5, width: 17, height: 12.25, rx: 2.6, cutoutStrokes: [{d: 'M7 11.75 L10 9 L13 12 L17 8.25', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round'}]},
        {tag: 'line', role: 'secondary', paint: 'stroke', fallbackOpacity: 0.9, x1: 8.5, y1: 19.75, x2: 15.5, y2: 19.75, strokeWidth: 2.2, strokeLinecap: 'round'},
      ],
    },
  },

  akun: {
    name: 'akun',
    label: 'Akun & Cloud',
    concept: 'Awan sinkronisasi data multi-perangkat dua-nada.',
    viewBox: '0 0 24 24',
    variants: {
      inactive: [
        {tag: 'path', role: 'primary', paint: 'stroke', d: 'M7.5 18.5 H17 A3.75 3.75 0 0 0 17.6 11.05 A5.25 5.25 0 0 0 7.45 10.2 A4.1 4.1 0 0 0 7.5 18.5 Z', strokeWidth: 1.85, strokeLinejoin: 'round'},
      ],
      active: [
        {tag: 'path', role: 'primary', paint: 'fill', d: 'M7.5 18.5 H17 A3.75 3.75 0 0 0 17.6 11.05 A5.25 5.25 0 0 0 7.45 10.2 A4.1 4.1 0 0 0 7.5 18.5 Z'},
        {tag: 'circle', role: 'secondary', paint: 'fill', fallbackOpacity: 0.85, cx: 12, cy: 13.75, r: 2.1},
      ],
    },
  },

  profil: {
    name: 'profil',
    label: 'Profil Usaha',
    concept: 'Etalase toko dengan kanopi bergelombang geometris.',
    viewBox: '0 0 24 24',
    variants: {
      inactive: [
        {tag: 'path', role: 'primary', paint: 'stroke', d: 'M4 9.5 L5.4 4.5 H18.6 L20 9.5', strokeWidth: 1.85, strokeLinejoin: 'round'},
        {tag: 'path', role: 'primary', paint: 'stroke', d: 'M4 9.5 A2.67 2.5 0 0 0 9.33 9.5 A2.67 2.5 0 0 0 14.66 9.5 A2.67 2.5 0 0 0 20 9.5', strokeWidth: 1.85},
        {tag: 'path', role: 'primary', paint: 'stroke', d: 'M5.5 12 V19.25 H18.5 V12', strokeWidth: 1.85, strokeLinejoin: 'round'},
      ],
      active: [
        {tag: 'path', role: 'secondary', paint: 'fill', fallbackOpacity: 0.82, d: 'M4 9.5 L5.4 4.5 H18.6 L20 9.5 A2.67 2.5 0 0 1 14.66 9.5 A2.67 2.5 0 0 1 9.33 9.5 A2.67 2.5 0 0 1 4 9.5 Z'},
        {tag: 'rect', role: 'primary', paint: 'fill', x: 5.5, y: 12.25, width: 13, height: 7.25, rx: 1.5, cutoutStrokes: [{d: 'M10 15.75 H14', strokeWidth: 2, strokeLinecap: 'round'}]},
      ],
    },
  },

  branding: {
    name: 'branding',
    label: 'Branding Header & Login',
    concept: 'Kanvas visual banner dan identitas gambar toko.',
    viewBox: '0 0 24 24',
    variants: {
      inactive: [
        {tag: 'rect', role: 'primary', paint: 'stroke', x: 3.75, y: 5, width: 16.5, height: 14, rx: 2.8, strokeWidth: 1.85},
        {tag: 'circle', role: 'primary', paint: 'fill', cx: 8.75, cy: 9.75, r: 1.4},
        {tag: 'path', role: 'primary', paint: 'stroke', d: 'M4.75 16.5 L9.5 12 L13 15.25 L15.75 12.75 L19.25 16.5', strokeWidth: 1.75, strokeLinecap: 'round', strokeLinejoin: 'round'},
      ],
      active: [
        {tag: 'rect', role: 'primary', paint: 'fill', x: 3.75, y: 5, width: 16.5, height: 14, rx: 2.8, cutoutStrokes: [{d: 'M4.75 16.5 L9.5 12 L13 15.25 L15.75 12.75 L19.25 16.5', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round'}]},
        {tag: 'circle', role: 'secondary', paint: 'fill', fallbackOpacity: 0.9, cx: 8.75, cy: 9.75, r: 1.75},
      ],
    },
  },

  gaya: {
    name: 'gaya',
    label: 'Gaya Tampilan',
    concept: 'Skala tipografi dan kepadatan tata letak antarmuka.',
    viewBox: '0 0 24 24',
    variants: {
      inactive: [
        {tag: 'path', role: 'primary', paint: 'stroke', d: 'M5.5 6.25 H18.5 M12 6.25 V18.5 M8.75 18.5 H15.25', strokeWidth: 1.9, strokeLinecap: 'round', strokeLinejoin: 'round'},
      ],
      active: [
        {tag: 'rect', role: 'secondary', paint: 'fill', fallbackOpacity: 0.3, x: 4, y: 4, width: 16, height: 16, rx: 4},
        {tag: 'path', role: 'primary', paint: 'stroke', d: 'M6.25 7 H17.75 M12 7 V17.75 M9 17.75 H15', strokeWidth: 2.2, strokeLinecap: 'round'},
      ],
    },
  },

  tema: {
    name: 'tema',
    label: 'Tema & Warna',
    concept: 'Lingkaran kontras warna dua-nada untuk mode terang, gelap, dan aksen.',
    viewBox: '0 0 24 24',
    variants: {
      inactive: [
        {tag: 'circle', role: 'primary', paint: 'stroke', cx: 12, cy: 12, r: 7.5, strokeWidth: 1.85},
        {tag: 'path', role: 'primary', paint: 'fill', d: 'M12 4.5 A7.5 7.5 0 0 1 12 19.5 Z'},
      ],
      active: [
        {tag: 'circle', role: 'secondary', paint: 'fill', fallbackOpacity: 0.45, cx: 12, cy: 12, r: 7.75},
        {tag: 'path', role: 'primary', paint: 'fill', d: 'M12 4.25 A7.75 7.75 0 0 1 12 19.75 Z'},
      ],
    },
  },

  tampilan_kasir: {
    name: 'tampilan_kasir',
    label: 'Tampilan Kasir',
    concept: 'Kisi tata letak kartu produk 2x2 untuk layar kasir.',
    viewBox: '0 0 24 24',
    variants: {
      inactive: [
        {tag: 'rect', role: 'primary', paint: 'stroke', x: 4.5, y: 4.5, width: 6.25, height: 6.25, rx: 1.5, strokeWidth: 1.8},
        {tag: 'rect', role: 'primary', paint: 'stroke', x: 13.25, y: 4.5, width: 6.25, height: 6.25, rx: 1.5, strokeWidth: 1.8},
        {tag: 'rect', role: 'primary', paint: 'stroke', x: 4.5, y: 13.25, width: 6.25, height: 6.25, rx: 1.5, strokeWidth: 1.8},
        {tag: 'rect', role: 'primary', paint: 'stroke', x: 13.25, y: 13.25, width: 6.25, height: 6.25, rx: 1.5, strokeWidth: 1.8},
      ],
      active: [
        {tag: 'rect', role: 'primary', paint: 'fill', x: 4.5, y: 4.5, width: 6.5, height: 6.5, rx: 1.6},
        {tag: 'rect', role: 'secondary', paint: 'fill', fallbackOpacity: 0.85, x: 13, y: 4.5, width: 6.5, height: 6.5, rx: 1.6},
        {tag: 'rect', role: 'secondary', paint: 'fill', fallbackOpacity: 0.85, x: 4.5, y: 13, width: 6.5, height: 6.5, rx: 1.6},
        {tag: 'rect', role: 'primary', paint: 'fill', x: 13, y: 13, width: 6.5, height: 6.5, rx: 1.6},
      ],
    },
  },

  struk: {
    name: 'struk',
    label: 'Pengaturan Struk',
    concept: 'Kertas struk termal bergerigi dengan tiga baris rincian harga.',
    viewBox: '0 0 24 24',
    variants: {
      inactive: [
        {tag: 'path', role: 'primary', paint: 'stroke', d: 'M6 3.5 H18 V20 L15 18.25 L12 20 L9 18.25 L6 20 Z', strokeWidth: 1.85, strokeLinejoin: 'round'},
        {tag: 'line', role: 'primary', paint: 'stroke', x1: 9, y1: 8.25, x2: 15, y2: 8.25, strokeWidth: 1.75, strokeLinecap: 'round'},
        {tag: 'line', role: 'primary', paint: 'stroke', x1: 9, y1: 11.75, x2: 15, y2: 11.75, strokeWidth: 1.75, strokeLinecap: 'round'},
      ],
      active: [
        {
          tag: 'path',
          role: 'primary',
          paint: 'fill',
          d: 'M6 3.5 H18 V20 L15 18.25 L12 20 L9 18.25 L6 20 Z',
          cutoutStrokes: [
            {d: 'M9 8.25 H15 M9 11.75 H15', strokeWidth: 1.9, strokeLinecap: 'round'},
          ],
        },
        {tag: 'rect', role: 'secondary', paint: 'fill', fallbackOpacity: 0.78, x: 8.75, y: 14, width: 6.5, height: 2, rx: 1},
      ],
    },
  },

  cadangan: {
    name: 'cadangan',
    label: 'Cadangan Data',
    concept: 'Arsip file JSON dengan indikator unduh & pulihkan.',
    viewBox: '0 0 24 24',
    variants: {
      inactive: [
        {tag: 'path', role: 'primary', paint: 'stroke', d: 'M5 14.5 V18 A2 2 0 0 0 7 20 H17 A2 2 0 0 0 19 18 V14.5', strokeWidth: 1.85, strokeLinecap: 'round'},
        {tag: 'path', role: 'primary', paint: 'stroke', d: 'M12 4.25 V14.25 M8.5 11 L12 14.5 L15.5 11', strokeWidth: 1.85, strokeLinecap: 'round', strokeLinejoin: 'round'},
      ],
      active: [
        {tag: 'rect', role: 'secondary', paint: 'fill', fallbackOpacity: 0.75, x: 4.5, y: 14.5, width: 15, height: 5.5, rx: 2},
        {tag: 'path', role: 'primary', paint: 'stroke', d: 'M12 4 V14 M8.5 10.75 L12 14.25 L15.5 10.75', strokeWidth: 2.2, strokeLinecap: 'round', strokeLinejoin: 'round'},
      ],
    },
  },

  keamanan: {
    name: 'keamanan',
    label: 'Keamanan',
    concept: 'Perisai kunci pelindung akses perangkat dan PIN Owner.',
    viewBox: '0 0 24 24',
    variants: {
      inactive: [
        {tag: 'path', role: 'primary', paint: 'stroke', d: 'M12 3.5 L18.5 6.25 V11.5 C18.5 15.8 15.75 19.2 12 20.5 C8.25 19.2 5.5 15.8 5.5 11.5 V6.25 Z', strokeWidth: 1.85, strokeLinejoin: 'round'},
        {tag: 'circle', role: 'primary', paint: 'stroke', cx: 12, cy: 11.25, r: 2, strokeWidth: 1.75},
      ],
      active: [
        {tag: 'path', role: 'primary', paint: 'fill', d: 'M12 3.5 L18.5 6.25 V11.5 C18.5 15.8 15.75 19.2 12 20.5 C8.25 19.2 5.5 15.8 5.5 11.5 V6.25 Z'},
        {tag: 'circle', role: 'secondary', paint: 'fill', fallbackOpacity: 0.9, cx: 12, cy: 11.5, r: 2.35},
      ],
    },
  },

  kebijakan: {
    name: 'kebijakan',
    label: 'Kebijakan & Ketentuan',
    concept: 'Dokumen legal resmi dengan garis tata tertib.',
    viewBox: '0 0 24 24',
    variants: {
      inactive: [
        {tag: 'rect', role: 'primary', paint: 'stroke', x: 5.5, y: 3.75, width: 13, height: 16.5, rx: 2.4, strokeWidth: 1.85},
        {tag: 'line', role: 'primary', paint: 'stroke', x1: 8.75, y1: 8.5, x2: 15.25, y2: 8.5, strokeWidth: 1.75, strokeLinecap: 'round'},
        {tag: 'line', role: 'primary', paint: 'stroke', x1: 8.75, y1: 12, x2: 15.25, y2: 12, strokeWidth: 1.75, strokeLinecap: 'round'},
        {tag: 'line', role: 'primary', paint: 'stroke', x1: 8.75, y1: 15.5, x2: 12.75, y2: 15.5, strokeWidth: 1.75, strokeLinecap: 'round'},
      ],
      active: [
        {
          tag: 'rect',
          role: 'primary',
          paint: 'fill',
          x: 5.5,
          y: 3.75,
          width: 13,
          height: 16.5,
          rx: 2.4,
          cutoutStrokes: [
            {d: 'M8.75 8.5 H15.25 M8.75 12 H15.25 M8.75 15.5 H12.75', strokeWidth: 1.85, strokeLinecap: 'round'},
          ],
        },
        {tag: 'circle', role: 'secondary', paint: 'fill', fallbackOpacity: 0.85, cx: 16.25, cy: 16.5, r: 2.25},
      ],
    },
  },

  bantuan: {
    name: 'bantuan',
    label: 'Bantuan',
    concept: 'Lingkaran panduan dengan simbol tanda tanya jelas.',
    viewBox: '0 0 24 24',
    variants: {
      inactive: [
        {tag: 'circle', role: 'primary', paint: 'stroke', cx: 12, cy: 12, r: 8, strokeWidth: 1.85},
        {tag: 'path', role: 'primary', paint: 'stroke', d: 'M9.75 9.5 A2.35 2.35 0 1 1 13.7 11.2 C13 11.8 12 12.35 12 13.5', strokeWidth: 1.8, strokeLinecap: 'round'},
        {tag: 'circle', role: 'primary', paint: 'fill', cx: 12, cy: 16.25, r: 1.05},
      ],
      active: [
        {
          tag: 'circle',
          role: 'primary',
          paint: 'fill',
          cx: 12,
          cy: 12,
          r: 8.2,
          cutoutStrokes: [
            {d: 'M9.75 9.4 A2.35 2.35 0 1 1 13.7 11.1 C13 11.7 12 12.3 12 13.5', strokeWidth: 1.9, strokeLinecap: 'round'},
          ],
        },
        {tag: 'circle', role: 'secondary', paint: 'fill', fallbackOpacity: 0.92, cx: 12, cy: 16.35, r: 1.25},
      ],
    },
  },
};

export const ESEFHA_NAV_ICON_LIST: EsefhaIconDefinition[] = [
  ESEFHA_ICON_REGISTRY.beranda,
  ESEFHA_ICON_REGISTRY.produk,
  ESEFHA_ICON_REGISTRY.kasir,
  ESEFHA_ICON_REGISTRY.laporan,
  ESEFHA_ICON_REGISTRY.pengaturan,
];
