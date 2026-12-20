import { D, bpToFraction, type Bp } from './money';
import type { HppInput } from './hpp';

export interface WhatIf {
  /** Kenaikan harga semua bahan (bp, boleh negatif untuk turun, min -100%). */
  materialChangeBp: Bp;
  /** Perubahan volume produksi bulanan (bp, boleh negatif, min -100%). */
  volumeChangeBp: Bp;
}

export const NO_CHANGE: WhatIf = { materialChangeBp: 0, volumeChangeBp: 0 };

/** Terapkan skenario what-if ke input HPP (tanpa mengubah input asli). */
export function applyWhatIf(input: HppInput, w: WhatIf): HppInput {
  const mat = D(1).plus(bpToFraction(Math.max(-10000, w.materialChangeBp)));
  const vol = D(1).plus(bpToFraction(Math.max(-10000, w.volumeChangeBp)));
  return {
    ...input,
    materials: input.materials.map((m) => ({ ...m, pricePerUnit: mat.times(m.pricePerUnit).toNumber() })),
    overhead: input.overhead
      ? {
          ...input.overhead,
          monthlyUnits: vol.times(input.overhead.monthlyUnits).toNumber(),
          monthlyHours: vol.times(input.overhead.monthlyHours).toNumber(),
        }
      : undefined,
  };
}
