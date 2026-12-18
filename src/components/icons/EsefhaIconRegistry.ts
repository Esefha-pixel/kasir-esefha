export const ESEFHA_ICON_COLORS = {
  primary: '#087DEB',
  secondary: '#42B5F5',
  inactive: '#94A3B8',
  success: '#0F9F83',
} as const;

export type EsefhaIconName = 'kasir' | 'produk' | 'riwayat' | 'laporan' | 'pengaturan';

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
};

export const ESEFHA_NAV_ICON_LIST: EsefhaIconDefinition[] = [
  ESEFHA_ICON_REGISTRY.kasir,
  ESEFHA_ICON_REGISTRY.produk,
  ESEFHA_ICON_REGISTRY.riwayat,
  ESEFHA_ICON_REGISTRY.laporan,
  ESEFHA_ICON_REGISTRY.pengaturan,
];
