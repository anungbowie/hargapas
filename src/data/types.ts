import type { Bp, Rp } from '../domain/money';
import type { Unit } from '../domain/units';
import type { LaborInput, OtherCost } from '../domain/hpp';
import type { PricingMethod } from '../domain/pricing';
import type { RoundingMode } from '../domain/rounding';
import type { TierConfig } from '../domain/tiers';
import type { ChannelFees } from '../domain/channel';

export type SectionKey = 'bahan' | 'tenaga' | 'mesin' | 'kemasan' | 'biayaLain' | 'setup';

export interface ProductionType {
  id: string;
  name: string;
  /** Kunci ikon (lihat ui/icons). */
  icon: string;
  /** Warna aksen (hex). */
  color: string;
  description: string;
  /** Komponen biaya yang ditampilkan di form produk. */
  sections: SectionKey[];
  defaultLaborMode: LaborInput['mode'];
  /** Label hasil per batch, mis. "potong", "pcs", "order". */
  unitLabel: string;
  builtin: boolean;
  order: number;
}

export interface Material {
  id: string;
  name: string;
  unit: Unit;
  pricePerUnit: Rp;
  updatedAt: number;
  isSample?: boolean;
}

export interface PriceHistory {
  id?: number;
  materialId: string;
  price: Rp;
  unit: Unit;
  changedAt: number;
}

export interface RecipeLine {
  materialId: string;
  qty: number;
  qtyUnit: Unit;
  wasteBp: Bp;
}

export interface Product {
  id: string;
  name: string;
  typeId: string;
  batchYield: number;
  recipe: RecipeLine[];
  labor: LaborInput;
  packagingPerUnit: Rp;
  otherCosts: OtherCost[];
  setup?: { cost: Rp; orderQty: number };
  machine?: { hoursPerBatch: number; ratePerHour: Rp };
  pricing: { method: PricingMethod; value: number };
  rounding: RoundingMode;
  /** Harga jual yang benar-benar dipakai sekarang (kosong = ikut rekomendasi). */
  currentPrice?: Rp;
  competitorPrice?: Rp;
  tiers: TierConfig;
  notes: string;
  isSample?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface Overhead {
  id: string;
  name: string;
  monthlyRp: Rp;
  isSample?: boolean;
  /** Untuk urutan tampil (baris baru selalu di bawah). Data lama tanpa nilai ini dianggap paling awal. */
  createdAt?: number;
}

export interface Channel extends ChannelFees {
  id: string;
  name: string;
  enabled: boolean;
  order: number;
}

export interface Settings {
  id: 'app';
  businessName: string;
  /** Margin di bawah ini = "tipis". */
  thinBelowBp: Bp;
  /** Margin minimum untuk alert harga bahan naik. */
  minMarginBp: Bp;
  defaultMarginBp: Bp;
  overheadMethod: 'perUnit' | 'perHour';
  monthlyUnits: number;
  monthlyHours: number;
  pphEnabled: boolean;
  pphBp: Bp;
  ppnEnabled: boolean;
  ppnBp: Bp;
  defaultRounding: RoundingMode;
  lastBackupAt: number | null;
  onboardingDone: boolean;
  createdAt: number;
}
