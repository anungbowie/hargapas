import { useState } from 'react';
import { Upload } from 'lucide-react';
import type { AppData } from '../../hooks/data';
import { parseCsv, rowsToMaterials, type ImportRow } from '../../data/importMaterials';
import { saveMaterial } from '../../data/repo';
import { formatRp } from '../../domain/format';
import { UNIT_LABEL } from '../../domain/units';
import { Notice, Screen, useToast } from '../../ui/kit';
import { back } from '../../hooks/route';

export function ImportMaterials({ data }: { data: AppData }) {
  const [rows, setRows] = useState<ImportRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const byName = new Map(data.materials.map((m) => [m.name.trim().toLowerCase(), m]));
  const valid = rows?.filter((r) => !r.error) ?? [];

  const onFile = async (f: File | undefined) => {
    setError(null); setRows(null);
    if (!f) return;
    if (f.size > 5 * 1024 * 1024) return setError('File terlalu besar (maks 5 MB).');
    try {
      let table: unknown[][];
      if (/\.xlsx$/i.test(f.name)) {
        const { readSheet } = await import('read-excel-file/browser');
        table = (await readSheet(f)) as unknown[][];
      } else if (/\.(csv|txt)$/i.test(f.name)) {
        table = parseCsv(await f.text());
      } else return setError('Format tidak didukung. Pakai .xlsx atau .csv');
      const r = rowsToMaterials(table);
      if (r.error) return setError(r.error);
      setRows(r.rows);
    } catch {
      setError('File tidak bisa dibaca. Pastikan file Excel (.xlsx) atau CSV yang valid.');
    }
  };

  const onImport = async () => {
    setBusy(true);
    let created = 0, updated = 0;
    try {
      for (const r of valid) {
        const ex = byName.get(r.name.toLowerCase());
        if (ex) {
          if (ex.pricePerUnit !== r.price || ex.unit !== r.unit) { await saveMaterial({ id: ex.id, name: ex.name, unit: r.unit!, pricePerUnit: r.price! }); updated++; }
        } else { await saveMaterial({ name: r.name, unit: r.unit!, pricePerUnit: r.price! }); created++; }
      }
      toast(`${created} bahan baru, ${updated} diperbarui`);
      back('bahan');
    } finally { setBusy(false); }
  };

  return (
    <Screen title="Import bahan" onBack={() => back('bahan')}>
      <div className="stack-lg">
        <Notice kind="info">
          File Excel (.xlsx) atau CSV dengan 3 kolom: <b>nama, satuan, harga</b>. Satuan: kg, gram, liter, ml, pcs, meter, cm. Bahan yang namanya sama akan diperbarui harganya.
        </Notice>
        <div className="table-scroll" tabIndex={0} role="region" aria-label="Tabel, geser ke samping untuk melihat semua kolom">
          <table className="tbl"><thead><tr><th>nama</th><th>satuan</th><th className="num">harga</th></tr></thead>
            <tbody><tr><td>Tepung terigu</td><td>kg</td><td className="num">12000</td></tr><tr><td>Kain katun</td><td>meter</td><td className="num">45000</td></tr></tbody></table>
        </div>
        <label className="btn btn-primary btn-block" style={{ position: 'relative' }}>
          <Upload size={20} /> Pilih file
          <input type="file" accept=".xlsx,.csv,.txt,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={(e) => onFile(e.target.files?.[0])} style={{ position: 'absolute', inset: 0, opacity: 0 }} />
        </label>
        {error && <Notice kind="error">{error}</Notice>}
        {rows && (
          <section className="stack">
            <div className="row between"><b>{valid.length} siap diimpor</b>{rows.length - valid.length > 0 && <span className="small" style={{ color: 'var(--rugi)' }}>{rows.length - valid.length} baris dilewati</span>}</div>
            <div className="table-scroll" tabIndex={0} role="region" aria-label="Tabel, geser ke samping untuk melihat semua kolom" style={{ maxHeight: 360 }}>
              <table className="tbl">
                <thead><tr><th>Baris</th><th className="sticky-col">Nama</th><th>Satuan</th><th className="num">Harga</th><th>Keterangan</th></tr></thead>
                <tbody>
                  {rows.slice(0, 500).map((r) => (
                    <tr key={r.line} style={r.error ? { color: 'var(--rugi)' } : undefined}>
                      <td>{r.line}</td><td className="sticky-col">{r.name || '–'}</td><td>{r.unit ? UNIT_LABEL[r.unit] : '–'}</td>
                      <td className="num">{r.price === null ? '–' : formatRp(r.price)}</td>
                      <td>{r.error ?? (byName.has(r.name.toLowerCase()) ? 'Perbarui' : 'Baru')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button className="btn btn-lime btn-block" disabled={!valid.length || busy} onClick={onImport}>Import {valid.length} bahan</button>
          </section>
        )}
      </div>
    </Screen>
  );
}
