import { DEFAULT_TIERS } from '../domain/tiers';
import type { Channel, Material, Overhead, Product, ProductionType, Settings } from './types';

export const DEFAULT_SETTINGS = (now = Date.now()): Settings => ({
  id: 'app',
  businessName: '',
  thinBelowBp: 2000,
  minMarginBp: 2000,
  defaultMarginBp: 4000,
  overheadMethod: 'perUnit',
  monthlyUnits: 2000,
  monthlyHours: 200,
  pphEnabled: false,
  pphBp: 50,
  ppnEnabled: false,
  ppnBp: 1100,
  defaultRounding: 'r500',
  lastBackupAt: null,
  onboardingDone: false,
  createdAt: now,
});

export const BUILTIN_TYPES: ProductionType[] = [
  { id: 'makanan', name: 'Makanan & Minuman', icon: 'food', color: '#f97316', description: 'Bahan baku, susut, kemasan, gas/listrik, tenaga kerja', sections: ['bahan', 'tenaga', 'kemasan', 'biayaLain'], defaultLaborMode: 'hourly', unitLabel: 'porsi', builtin: true, order: 1 },
  { id: 'garmen', name: 'Garmen & Jahit', icon: 'shirt', color: '#3b82f6', description: 'Kain per meter + waste, aksesoris, ongkos jahit, finishing', sections: ['bahan', 'tenaga', 'setup', 'kemasan', 'biayaLain'], defaultLaborMode: 'perUnit', unitLabel: 'pcs', builtin: true, order: 2 },
  { id: 'kerajinan', name: 'Kerajinan Handmade', icon: 'craft', color: '#ec4899', description: 'Bahan, jam kerja per unit, tarif per jam', sections: ['bahan', 'tenaga', 'kemasan', 'biayaLain'], defaultLaborMode: 'hourly', unitLabel: 'pcs', builtin: true, order: 3 },
  { id: 'percetakan', name: 'Percetakan & Sablon', icon: 'print', color: '#06b6d4', description: 'Bahan, setup cost dibagi jumlah order, ongkos cetak per pcs', sections: ['bahan', 'setup', 'tenaga', 'kemasan', 'biayaLain'], defaultLaborMode: 'perUnit', unitLabel: 'pcs', builtin: true, order: 4 },
  { id: 'manufaktur', name: 'Manufaktur & Assembly', icon: 'factory', color: '#6366f1', description: 'BOM, jam mesin, tenaga kerja langsung', sections: ['bahan', 'mesin', 'tenaga', 'kemasan', 'biayaLain'], defaultLaborMode: 'hourly', unitLabel: 'unit', builtin: true, order: 5 },
  { id: 'jasa', name: 'Jasa', icon: 'service', color: '#10b981', description: 'Jam kerja, transport, alat/bahan habis pakai', sections: ['tenaga', 'bahan', 'biayaLain'], defaultLaborMode: 'hourly', unitLabel: 'job', builtin: true, order: 6 },
];

/** Fee contoh — angka marketplace berubah-ubah, user wajib cek & sesuaikan. */
export const DEFAULT_CHANNELS: Channel[] = [
  { id: 'offline', name: 'Offline / langsung', feeBp: 0, voucherBp: 0, discountBp: 0, serviceFeeRp: 0, shippingSubsidyRp: 0, enabled: true, order: 1 },
  { id: 'shopee', name: 'Shopee', feeBp: 800, voucherBp: 200, discountBp: 0, serviceFeeRp: 1250, shippingSubsidyRp: 0, enabled: true, order: 2 },
  { id: 'tokotiktok', name: 'Tokopedia / TikTok Shop', feeBp: 650, voucherBp: 200, discountBp: 0, serviceFeeRp: 1000, shippingSubsidyRp: 0, enabled: true, order: 3 },
  { id: 'reseller', name: 'Channel reseller (diskon 20%)', feeBp: 0, voucherBp: 0, discountBp: 2000, serviceFeeRp: 0, shippingSubsidyRp: 0, enabled: true, order: 4 },
  { id: 'grosir', name: 'Channel grosir (diskon 25%)', feeBp: 0, voucherBp: 0, discountBp: 2500, serviceFeeRp: 0, shippingSubsidyRp: 0, enabled: true, order: 5 },
];

export const SAMPLE_OVERHEADS: Overhead[] = [
  { id: 'smp-oh-sewa', name: 'Sewa tempat', monthlyRp: 1_000_000, isSample: true },
  { id: 'smp-oh-listrik', name: 'Listrik & air', monthlyRp: 300_000, isSample: true },
  { id: 'smp-oh-internet', name: 'Internet', monthlyRp: 200_000, isSample: true },
  { id: 'smp-oh-alat', name: 'Penyusutan alat', monthlyRp: 250_000, isSample: true },
];

const m = (id: string, name: string, unit: Material['unit'], pricePerUnit: number, now: number): Material => ({
  id: `smp-${id}`, name, unit, pricePerUnit, updatedAt: now, isSample: true,
});

export function sampleMaterials(now = Date.now()): Material[] {
  return [
    m('tepung', 'Tepung terigu', 'kg', 12_000, now),
    m('gula', 'Gula pasir', 'kg', 17_000, now),
    m('telur', 'Telur ayam', 'kg', 28_000, now),
    m('coklat', 'Dark chocolate compound', 'kg', 85_000, now),
    m('mentega', 'Mentega', 'kg', 60_000, now),
    m('kain', 'Kain cotton combed 30s', 'meter', 45_000, now),
    m('label', 'Label & hangtag', 'pcs', 1_500, now),
    m('benang', 'Benang rajut katun', 'kg', 120_000, now),
    m('ring', 'Ring gantungan kunci', 'pcs', 1_000, now),
    m('vinyl', 'Vinyl stiker A3', 'pcs', 6_000, now),
    m('hollow', 'Besi hollow 2x2', 'meter', 25_000, now),
    m('baut', 'Baut + mur', 'pcs', 300, now),
    m('cat', 'Cat besi', 'liter', 80_000, now),
    m('pembersih', 'Cairan pembersih AC', 'liter', 50_000, now),
  ];
}

export function sampleProducts(now = Date.now()): Product[] {
  const base = { tiers: { ...DEFAULT_TIERS }, notes: '', isSample: true, createdAt: now, updatedAt: now };
  return [
    {
      ...base, id: 'smp-p-brownies', name: 'Brownies panggang (contoh)', typeId: 'makanan', batchYield: 20,
      recipe: [
        { materialId: 'smp-tepung', qty: 250, qtyUnit: 'gr', wasteBp: 0 },
        { materialId: 'smp-gula', qty: 200, qtyUnit: 'gr', wasteBp: 0 },
        { materialId: 'smp-telur', qty: 250, qtyUnit: 'gr', wasteBp: 0 },
        { materialId: 'smp-coklat', qty: 200, qtyUnit: 'gr', wasteBp: 500 },
        { materialId: 'smp-mentega', qty: 150, qtyUnit: 'gr', wasteBp: 0 },
      ],
      labor: { mode: 'hourly', hoursPerBatch: 2, ratePerHour: 15_000 }, packagingPerUnit: 1_500,
      otherCosts: [{ label: 'Gas', amount: 4_000, per: 'batch' }],
      pricing: { method: 'margin', value: 4000 }, rounding: 'psych', competitorPrice: 7_000,
    },
    {
      ...base, id: 'smp-p-kaos', name: 'Kaos sablon (contoh)', typeId: 'garmen', batchYield: 1,
      recipe: [
        { materialId: 'smp-kain', qty: 1.2, qtyUnit: 'meter', wasteBp: 1000 },
        { materialId: 'smp-label', qty: 1, qtyUnit: 'pcs', wasteBp: 0 },
      ],
      labor: { mode: 'perUnit', perUnitRp: 15_000 }, packagingPerUnit: 1_000,
      otherCosts: [{ label: 'Finishing & lipat', amount: 2_000, per: 'unit' }],
      setup: { cost: 150_000, orderQty: 50 },
      pricing: { method: 'margin', value: 4000 }, rounding: 'r1000', competitorPrice: 120_000,
    },
    {
      ...base, id: 'smp-p-rajut', name: 'Gantungan kunci rajut (contoh)', typeId: 'kerajinan', batchYield: 1,
      recipe: [
        { materialId: 'smp-benang', qty: 30, qtyUnit: 'gr', wasteBp: 500 },
        { materialId: 'smp-ring', qty: 1, qtyUnit: 'pcs', wasteBp: 0 },
      ],
      labor: { mode: 'hourly', hoursPerBatch: 0.75, ratePerHour: 20_000 }, packagingPerUnit: 1_000, otherCosts: [],
      pricing: { method: 'markup', value: 6000 }, rounding: 'r1000',
    },
    {
      ...base, id: 'smp-p-stiker', name: 'Stiker vinyl A3 (contoh)', typeId: 'percetakan', batchYield: 1,
      recipe: [{ materialId: 'smp-vinyl', qty: 1, qtyUnit: 'pcs', wasteBp: 500 }],
      labor: { mode: 'perUnit', perUnitRp: 5_000 }, packagingPerUnit: 500, otherCosts: [],
      setup: { cost: 50_000, orderQty: 20 },
      pricing: { method: 'margin', value: 3500 }, rounding: 'r500',
    },
    {
      ...base, id: 'smp-p-rak', name: 'Rak besi mini (contoh)', typeId: 'manufaktur', batchYield: 1,
      recipe: [
        { materialId: 'smp-hollow', qty: 2, qtyUnit: 'meter', wasteBp: 500 },
        { materialId: 'smp-baut', qty: 8, qtyUnit: 'pcs', wasteBp: 0 },
        { materialId: 'smp-cat', qty: 100, qtyUnit: 'ml', wasteBp: 1000 },
      ],
      labor: { mode: 'hourly', hoursPerBatch: 1, ratePerHour: 25_000 }, packagingPerUnit: 3_000, otherCosts: [],
      machine: { hoursPerBatch: 0.5, ratePerHour: 30_000 },
      pricing: { method: 'margin', value: 3000 }, rounding: 'r1000',
    },
    {
      ...base, id: 'smp-p-servis', name: 'Servis AC rumahan (contoh)', typeId: 'jasa', batchYield: 1,
      recipe: [{ materialId: 'smp-pembersih', qty: 200, qtyUnit: 'ml', wasteBp: 0 }],
      labor: { mode: 'hourly', hoursPerBatch: 2, ratePerHour: 50_000 }, packagingPerUnit: 0,
      otherCosts: [{ label: 'Transport', amount: 25_000, per: 'unit' }],
      pricing: { method: 'profit', value: 50_000 }, rounding: 'r1000', competitorPrice: 175_000,
    },
  ];
}
