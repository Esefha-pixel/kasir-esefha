import {saveProductsBatch, type ProductItem, type ProductType} from '../db/indexedDb';

const SEED_STORAGE_KEY = 'kasir_esefha_test_1000_seeded_v1';

interface CategoryTemplate {
  kategori: string;
  jenis: ProductType;
  names: string[];
  units: string[];
  minPrice: number;
  maxPrice: number;
}

const TEMPLATES: CategoryTemplate[] = [
  {
    kategori: 'Makanan',
    jenis: 'produk',
    names: [
      'Mie Goreng Instan',
      'Mie Kuah Soto',
      'Nasi Goreng Spesial',
      'Ayam Geprek Sambal Bawang',
      'Roti Bakar Cokelat',
      'Bakso Urat Sapi',
      'Soto Ayam Kampung',
      'Nasi Uduk Komplit',
      'Seblak Ceker Pedas',
      'Martabak Mini Keju',
      'Nugget Ayam Crispy',
      'Sosis Bakar Lada Hitam',
    ],
    units: ['pcs', 'porsi', 'bungkus', 'kotak'],
    minPrice: 3000,
    maxPrice: 35000,
  },
  {
    kategori: 'Minuman',
    jenis: 'produk',
    names: [
      'Es Teh Manis',
      'Kopi Susu Gula Aren',
      'Air Mineral 600ml',
      'Teh Botol Original',
      'Jus Jeruk Segar',
      'Susu UHT Full Cream',
      'Kopi Hitam Tubruk',
      'Matcha Latte Dingin',
      'Cokelat Panas',
      'Sirup Melon Segar',
      'Minuman Isotonik',
      'Wedang Jahe Hangat',
    ],
    units: ['cup', 'botol', 'gelas', 'kotak'],
    minPrice: 2500,
    maxPrice: 24000,
  },
  {
    kategori: 'Sembako',
    jenis: 'produk',
    names: [
      'Beras Pulen',
      'Minyak Goreng Pouch',
      'Gula Pasir Putih',
      'Tepung Terigu Serbaguna',
      'Telur Ayam Negeri',
      'Kecap Manis Botol',
      'Saus Sambal Pedas',
      'Garam Halus Beryodium',
      'Santan Kemasan',
      'Margarin Serbaguna',
      'Tepung Bumbu Crispy',
      'Kaldu Bubuk Ayam',
    ],
    units: ['kg', 'bungkus', 'botol', 'liter', 'pak'],
    minPrice: 4000,
    maxPrice: 95000,
  },
  {
    kategori: 'Snack',
    jenis: 'produk',
    names: [
      'Keripik Singkong Balado',
      'Biskuit Cokelat Krim',
      'Kacang Atom Gurih',
      'Wafer Vanila Renyah',
      'Keripik Kentang Asin',
      'Permen Mint Segar',
      'Cokelat Batang Susu',
      'Kue Nastar Mini',
      'Makaroni Pedas Daun Jeruk',
      'Basreng Renyah',
    ],
    units: ['bungkus', 'pak', 'pcs', 'toples'],
    minPrice: 1500,
    maxPrice: 28000,
  },
  {
    kategori: 'ATK',
    jenis: 'produk',
    names: [
      'Pulpen Gel Hitam',
      'Buku Tulis 38 Lembar',
      'Pensil 2B Kayu',
      'Penghapus Karet Putih',
      'Spidol Papan Tulis',
      'Map Plastik Kancing',
      'Kertas HVS A4',
      'Lakban Bening Lebar',
      'Penggaris Besi 30cm',
      'Amplop Cokelat Besar',
    ],
    units: ['pcs', 'pak', 'rim', 'buah'],
    minPrice: 2000,
    maxPrice: 55000,
  },
  {
    kategori: 'Kebutuhan Rumah',
    jenis: 'produk',
    names: [
      'Sabun Cuci Piring Jeruk',
      'Detergen Cair Harum',
      'Tisu Wajah 250 Lembar',
      'Spons Cuci Piring',
      'Pewangi Pakaian Sachet',
      'Pasta Gigi Herbal',
      'Sikat Gigi Lembut',
      'Sabun Mandi Batang',
      'Sampo Anti Ketombe',
      'Pembersih Lantai Wangi',
    ],
    units: ['pcs', 'botol', 'bungkus', 'pak'],
    minPrice: 2000,
    maxPrice: 42000,
  },
  {
    kategori: 'Aksesoris',
    jenis: 'produk',
    names: [
      'Kabel Data USB-C',
      'Charger Adapter Fast',
      'Earphone Kabel Stereo',
      'Casing HP Bening',
      'Tempered Glass HP',
      'Baterai AA Alkaline',
      'Lampu LED 9 Watt',
      'Stop Kontak 4 Lubang',
    ],
    units: ['pcs', 'unit', 'set'],
    minPrice: 8000,
    maxPrice: 120000,
  },
  {
    kategori: 'Jasa',
    jenis: 'jasa',
    names: [
      'Fotokopi Hitam Putih',
      'Cetak Dokumen Warna',
      'Laminating A4',
      'Jilid Spiral Dokumen',
      'Cuci Motor Bersih',
      'Tambal Ban Tubeless',
      'Bungkus Kado Rapi',
      'Antar Pesanan Area Dekat',
    ],
    units: ['lembar', 'kali', 'paket', 'jam'],
    minPrice: 500,
    maxPrice: 45000,
  },
];

const VARIANTS = [
  'Original',
  'Spesial',
  'Jumbo',
  'Mini',
  'Pedas',
  'Manis',
  'Hemat',
  'Premium',
  'Ekonomis',
  'Keluarga',
];

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function pickRandom<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

export function generateRandomProducts(count = 1000): ProductItem[] {
  const now = Date.now();
  const batchPrefix = `${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const items: ProductItem[] = [];

  for (let i = 0; i < count; i += 1) {
    const seq = i + 1;
    const template = pickRandom(TEMPLATES);
    const baseName = pickRandom(template.names);
    const variant = pickRandom(VARIANTS);
    const unit = pickRandom(template.units);

    const step = 500;
    const minSteps = Math.max(1, Math.round(template.minPrice / step));
    const maxSteps = Math.max(minSteps, Math.round(template.maxPrice / step));
    const hargaJual = randomInt(minSteps, maxSteps) * step;

    const hasCost = Math.random() > 0.18;
    const marginFactor = 0.65 + Math.random() * 0.22;
    const hargaModal = hasCost
      ? Math.max(500, Math.round((hargaJual * marginFactor) / 100) * 100)
      : null;

    let stok: number | null = null;
    if (template.jenis === 'produk') {
      const roll = Math.random();
      if (roll < 0.05) {
        stok = 0;
      } else if (roll < 0.9) {
        stok = randomInt(5, 160);
      } else {
        stok = null;
      }
    }

    const padded = String(seq).padStart(4, '0');
    const barcodeNum = 899100000000 + ((now % 100000) * 1000 + seq);

    items.push({
      id: `prd_uji_${batchPrefix}_${seq}`,
      jenis: template.jenis,
      nama: `${baseName} ${variant} #${padded}`,
      kode: `UJI-${padded}`,
      barcode: String(barcodeNum),
      ...(Math.random() < 0.06 ? {favorit: true} : {}),
      hargaJual,
      hargaModal,
      kategori: template.kategori,
      satuan: unit,
      stok,
      createdAt: now - (count - seq),
      updatedAt: now - (count - seq),
    });
  }

  return items;
}

export async function ensureTestProductsSeeded(): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  try {
    if (window.localStorage.getItem(SEED_STORAGE_KEY) === '1') {
      return false;
    }
    const items = generateRandomProducts(1000);
    await saveProductsBatch(items);
    window.localStorage.setItem(SEED_STORAGE_KEY, '1');
    return true;
  } catch {
    return false;
  }
}
