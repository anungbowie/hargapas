import { describe, expect, it } from 'vitest';
import { parseCsv, rowsToMaterials, normalizeUnit } from '../importMaterials';

describe('Import bahan CSV', () => {
  it('CSV dengan header dan pemisah titik koma (format Excel Indonesia)', () => {
    const csv = 'Nama;Satuan;Harga\nTepung terigu;kg;12.000\n"Gula; pasir";Kilogram;"17.500"\nTelur;butir;2000\n';
    const { rows } = rowsToMaterials(parseCsv(csv));
    expect(rows).toEqual([
      { line: 2, name: 'Tepung terigu', unit: 'kg', price: 12000 },
      { line: 3, name: 'Gula; pasir', unit: 'kg', price: 17500 },
      { line: 4, name: 'Telur', unit: 'pcs', price: 2000 },
    ]);
  });
  it('CSV tanpa header, pemisah koma', () => {
    const { rows } = rowsToMaterials(parseCsv('Kain,meter,45000\r\nBenang,gr,150'));
    expect(rows.map((r) => [r.name, r.unit, r.price])).toEqual([['Kain', 'meter', 45000], ['Benang', 'gr', 150]]);
  });
  it('baris tidak valid ditandai, tidak ikut diimpor', () => {
    const { rows } = rowsToMaterials(parseCsv('nama,satuan,harga\n,kg,1000\nMinyak,galon,5000\nGaram,kg,-5\nAir,liter,abc'));
    expect(rows.map((r) => r.error)).toEqual(['Nama kosong', 'Satuan "galon" tidak dikenal', 'Harga: Tidak boleh negatif', 'Harga: Hanya angka']);
  });
  it('angka dari Excel (number) diterima', () => {
    const { rows } = rowsToMaterials([['nama', 'satuan', 'harga'], ['Cat', 'Liter', 80000]]);
    expect(rows[0]).toMatchObject({ unit: 'liter', price: 80000 });
  });
  it('alias satuan', () => {
    expect(normalizeUnit('Gram')).toBe('gr');
    expect(normalizeUnit('lt.')).toBe('liter');
    expect(normalizeUnit('M')).toBe('meter');
    expect(normalizeUnit('ons')).toBeNull();
  });
  it('kolom kurang dari 3 -> error jelas', () => expect(rowsToMaterials([['a', 'b']]).error).toContain('nama, satuan, harga'));
});
