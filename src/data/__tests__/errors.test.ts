import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { friendlyError, isConnectionError, withDbRetry } from '../errors';
import { HargaDB } from '../db';
import { saveMaterial } from '../repo';

const domErr = (name: string, message = '') => Object.assign(new Error(message), { name });

describe('friendlyError: pesan yang terlihat, bukan ditelan', () => {
  it('penyimpanan penuh', () => {
    expect(friendlyError(domErr('QuotaExceededError'))).toMatch(/Penyimpanan HP penuh/);
  });
  it('koneksi ditutup browser (Chrome Android setelah di latar belakang)', () => {
    expect(friendlyError(domErr('InvalidStateError', "Failed to execute 'transaction' on 'IDBDatabase': The database connection is closing."))).toMatch(/Koneksi ke penyimpanan HP terputus/);
    expect(friendlyError(domErr('DatabaseClosedError'))).toMatch(/terputus/);
  });
  it('versi app lain terbuka', () => {
    expect(friendlyError(domErr('VersionError'))).toMatch(/versi HargaPas lain/);
  });
  it('error Dexie yang membungkus error asli (inner)', () => {
    expect(friendlyError(Object.assign(new Error('x'), { name: 'AbortError', inner: { name: 'QuotaExceededError' } }))).toMatch(/penuh/);
  });
  it('error lain tetap punya pesan dan ajakan coba lagi', () => {
    expect(friendlyError(new Error('boom'))).toBe('Gagal menyimpan: boom. Data lain tetap aman. Coba lagi.');
    expect(friendlyError(undefined)).toBe('Gagal menyimpan. Data lain tetap aman. Coba lagi.');
  });
});

describe('isConnectionError', () => {
  it('mengenali error koneksi', () => {
    expect(isConnectionError(domErr('InvalidStateError'))).toBe(true);
    expect(isConnectionError(domErr('UnknownError', 'Connection to Indexed Database server lost. Refresh the page to try again'))).toBe(true);
    expect(isConnectionError(domErr('QuotaExceededError'))).toBe(false);
    expect(isConnectionError(new Error('validasi'))).toBe(false);
  });
});

describe('withDbRetry', () => {
  it('mencoba ulang sekali jika koneksi terputus, lalu berhasil', async () => {
    let calls = 0;
    const r = await withDbRetry(async () => { calls++; if (calls === 1) throw domErr('DatabaseClosedError'); return 'ok'; });
    expect(r).toBe('ok');
    expect(calls).toBe(2);
  });
  it('error lain langsung dilempar tanpa coba ulang', async () => {
    let calls = 0;
    await expect(withDbRetry(async () => { calls++; throw domErr('QuotaExceededError'); })).rejects.toThrow();
    expect(calls).toBe(1);
  });
  it('kalau coba ulang juga gagal, error dilempar (supaya tampil ke pengguna)', async () => {
    await expect(withDbRetry(async () => { throw domErr('InvalidStateError'); })).rejects.toThrow();
  });
});

describe('saveMaterial mengembalikan bahan lengkap', () => {
  it('bisa langsung dipakai di resep tanpa menunggu daftar diperbarui', async () => {
    const database = new HargaDB('hargajual_test_errors');
    const r = await saveMaterial({ name: 'Keju', unit: 'kg', pricePerUnit: 57000 }, database);
    expect(r.material).toMatchObject({ id: r.id, name: 'Keju', unit: 'kg', pricePerUnit: 57000 });
    expect(await database.materials.get(r.id)).toMatchObject({ name: 'Keju', pricePerUnit: 57000 });
    // 5 bahan berturut-turut: ID unik, semua tersimpan
    const ids = new Set<string>([r.id]);
    for (const n of ['A', 'B', 'C', 'D']) ids.add((await saveMaterial({ name: n, unit: 'pcs', pricePerUnit: 1 }, database)).id);
    expect(ids.size).toBe(5);
    expect(await database.materials.count()).toBe(5);
  });
});
