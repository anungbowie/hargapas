import { describe, expect, it } from 'vitest';
import { parseRupiah, parseDecimal, parsePercent } from '../validate';
import { formatRp, formatBp } from '../format';

describe('Validasi input', () => {
  it.each([
    ['1.250.000', 1250000], ['Rp 1.250.000', 1250000], ['1250000', 1250000], ['0', 0], ['12.500,60', 12501],
  ])('rupiah "%s" -> %i', (s, v) => expect(parseRupiah(s)).toEqual({ ok: true, value: v }));
  it.each(['', '-5000', 'abc', '12a', '2.000.000.000.000'])('rupiah "%s" ditolak', (s) => expect(parseRupiah(s).ok).toBe(false));
  it('kosong boleh kalau allowEmpty', () => expect(parseRupiah('', { allowEmpty: true })).toEqual({ ok: true, value: 0 }));
  it('NaN/Infinity ditolak', () => {
    expect(parseRupiah(NaN).ok).toBe(false);
    expect(parseDecimal(Infinity).ok).toBe(false);
  });
  it.each([['1,2', 1.2], ['1.2', 1.2], ['250', 250], ['0,25', 0.25], ['0.250', 0.25], ['1.250', 1.25], ['1.000.000', 1000000], ['1.250,5', 1250.5]])('desimal "%s" -> %d', (s, v) =>
    expect(parseDecimal(s)).toEqual({ ok: true, value: v }));
  it('desimal negatif ditolak', () => expect(parseDecimal('-1').ok).toBe(false));
  it.each(['1.2.3', '12.5,5', '1..2'])('desimal format salah "%s" ditolak (tidak diam-diam jadi angka lain)', (s) => expect(parseDecimal(s).ok).toBe(false));
  it.each(['1.2.3', '12.5', '1.25', '1.2500', '.500'])('rupiah dengan titik ribuan salah "%s" ditolak', (s) => expect(parseRupiah(s).ok).toBe(false));
  it('rupiah "1.250" = seribu dua ratus lima puluh', () => expect(parseRupiah('1.250')).toEqual({ ok: true, value: 1250 }));
  it('persen "8,5" -> 850 bp; "120" ditolak', () => {
    expect(parsePercent('8,5')).toEqual({ ok: true, value: 850 });
    expect(parsePercent('120').ok).toBe(false);
  });
});

describe('Format', () => {
  it('Rp 1.250.000', () => expect(formatRp(1250000)).toBe('Rp 1.250.000'));
  it('negatif', () => expect(formatRp(-5000)).toBe('-Rp 5.000'));
  it('persen', () => {
    expect(formatBp(4000)).toBe('40%');
    expect(formatBp(850)).toBe('8,5%');
  });
});
