import { createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AlertTriangle, ArrowLeft, CheckCircle2, Info, Loader2, XCircle } from 'lucide-react';
import { friendlyError, withDbRetry } from '../data/errors';
import { parseDecimal, parsePercent, parseRupiah } from '../domain/validate';
import { formatNumber } from '../domain/format';
import { bpToPercent } from '../domain/money';
import type { Status } from '../domain/pricing';
import { STATUS_LABEL } from '../domain/pricing';

/* ---------------- Form error registry ---------------- */
type ErrCtx = { set: (key: string, err: boolean) => void };
const FormErrorsContext = createContext<ErrCtx | null>(null);

export function useFormErrors() {
  const [errors, setErrors] = useState<Record<string, boolean>>({});
  const set = useCallback((key: string, err: boolean) => {
    setErrors((prev) => (!!prev[key] === err ? prev : { ...prev, [key]: err }));
  }, []);
  const count = Object.values(errors).filter(Boolean).length;
  // ctx harus stabil supaya efek di field tidak berulang.
  const ctx = useMemo(() => ({ set }), [set]);
  return { count, ctx };
}
export const FormErrorsProvider = FormErrorsContext.Provider;

/* ---------------- Fields ---------------- */
export function Field({ label, hint, error, htmlFor, children }: { label: ReactNode; hint?: ReactNode; error?: string | null; htmlFor?: string; children: ReactNode }) {
  return (
    <div className="field">
      <label className="field-label" htmlFor={htmlFor}>{label}</label>
      {children}
      {error ? <span className="field-error" role="alert">{error}</span> : hint ? <span className="field-hint">{hint}</span> : null}
    </div>
  );
}

export function TextField({ label, value, onChange, placeholder, hint, maxLength = 120, required, autoFocus, multiline }: {
  label: ReactNode; value: string; onChange: (v: string) => void; placeholder?: string; hint?: ReactNode; maxLength?: number; required?: boolean; autoFocus?: boolean; multiline?: boolean;
}) {
  const id = useId();
  const errCtx = useContext(FormErrorsContext);
  const empty = required && value.trim() === '';
  // useLayoutEffect: status error terdaftar sebelum layar digambar, jadi tombol Simpan tidak "berkedip" nonaktif setelah mengetik.
  useLayoutEffect(() => { errCtx?.set(id, !!empty); return () => errCtx?.set(id, false); }, [empty, id, errCtx]);
  return (
    <Field label={label} hint={hint} error={empty ? 'Wajib diisi' : null} htmlFor={id}>
      <div className={`input-wrap ${empty ? 'invalid' : ''}`}>
        {multiline ? (
          <textarea id={id} value={value} maxLength={maxLength} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
        ) : (
          <input id={id} type="text" value={value} maxLength={maxLength} placeholder={placeholder} autoFocus={autoFocus} onChange={(e) => onChange(e.target.value)} enterKeyHint="next" />
        )}
      </div>
    </Field>
  );
}

type NumKind = 'rupiah' | 'decimal' | 'percent' | 'int';

function display(kind: NumKind, v: number | undefined): string {
  if (v === undefined || v === null || !Number.isFinite(v)) return '';
  if (kind === 'rupiah' || kind === 'int') return formatNumber(v);
  if (kind === 'percent') return formatNumber(bpToPercent(v), 2);
  return formatNumber(v, 4);
}

/**
 * Input angka dengan keyboard numerik. Nilai hanya diteruskan ke onChange kalau valid,
 * jadi kosong/NaN/negatif tidak pernah lolos ke perhitungan.
 */
export function NumberField({ label, value, onChange, kind = 'rupiah', prefix, suffix, hint, allowEmpty = false, maxPercent, min, placeholder, compact }: {
  label: ReactNode; value: number | undefined; onChange: (v: number) => void; kind?: NumKind; prefix?: string; suffix?: string; hint?: ReactNode;
  allowEmpty?: boolean; maxPercent?: number; min?: number; placeholder?: string; compact?: boolean;
}) {
  const id = useId();
  const errCtx = useContext(FormErrorsContext);
  const [text, setText] = useState(() => display(kind, value));
  const [error, setError] = useState<string | null>(null);
  const focused = useRef(false);

  useEffect(() => {
    if (!focused.current) setText(display(kind, value));
  }, [value, kind]);
  useLayoutEffect(() => { errCtx?.set(id, !!error); }, [error, id, errCtx]);
  useLayoutEffect(() => () => errCtx?.set(id, false), [id, errCtx]);

  const parse = (t: string) => {
    if (kind === 'rupiah') return parseRupiah(t, { allowEmpty });
    if (kind === 'percent') return parsePercent(t, { allowEmpty, maxPercent });
    const r = parseDecimal(t, { allowEmpty });
    if (r.ok && kind === 'int' && !Number.isInteger(r.value)) return { ok: false as const, error: 'Harus bilangan bulat' };
    return r;
  };

  const handle = (t: string) => {
    setText(t);
    const r = parse(t);
    if (!r.ok) return setError(r.error);
    if (min !== undefined && r.value < min) return setError(`Minimal ${formatNumber(min, 4)}`);
    setError(null);
    onChange(r.value);
  };

  // Tampilkan tafsiran angka kalau ada titik/koma, supaya salah ketik tidak lolos diam-diam.
  const parsedNow = !error && /[.,]/.test(text) ? parse(text) : null;
  const readAs = parsedNow && parsedNow.ok
    ? kind === 'percent' ? `${formatNumber(bpToPercent(parsedNow.value), 2)}%` : formatNumber(parsedNow.value, kind === 'decimal' ? 4 : 0)
    : null;
  const shownHint = readAs && focused.current ? <>Dibaca sebagai <b>{readAs}</b>{hint ? <> · {hint}</> : null}</> : hint;

  return (
    <Field label={label} hint={compact ? undefined : shownHint} error={error} htmlFor={id}>
      <div className={`input-wrap ${error ? 'invalid' : ''}`}>
        {prefix && <span className="input-affix">{prefix}</span>}
        <input
          id={id}
          type="text"
          inputMode={kind === 'rupiah' || kind === 'int' ? 'numeric' : 'decimal'}
          autoComplete="off"
          value={text}
          placeholder={placeholder ?? '0'}
          onFocus={(e) => { focused.current = true; e.currentTarget.select(); }}
          onBlur={() => { focused.current = false; if (!error) setText(display(kind, value)); }}
          onChange={(e) => handle(e.target.value)}
          aria-invalid={!!error}
          enterKeyHint="next"
        />
        {suffix && <span className="input-affix">{suffix}</span>}
      </div>
    </Field>
  );
}

export function SelectField<T extends string>({ label, value, onChange, options, hint }: {
  label: ReactNode; value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; hint?: ReactNode;
}) {
  const id = useId();
  return (
    <Field label={label} hint={hint} htmlFor={id}>
      <div className="input-wrap">
        <select id={id} value={value} onChange={(e) => onChange(e.target.value as T)}>
          {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      </div>
    </Field>
  );
}

export function Segmented<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[]; label?: string }) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}>{o.label}</button>
      ))}
    </div>
  );
}

export function Toggle({ label, hint, checked, onChange }: { label: ReactNode; hint?: ReactNode; checked: boolean; onChange: (v: boolean) => void }) {
  const id = useId();
  return (
    <div className="toggle">
      <label htmlFor={id} className="grow">
        <div className="bold">{label}</div>
        {hint && <div className="small muted">{hint}</div>}
      </label>
      <span className="switch">
        <input id={id} type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
        <span />
      </span>
    </div>
  );
}

/* ---------------- Display ---------------- */
export function StatusBadge({ status }: { status: Status }) {
  return <span className={`status ${status}`}>{STATUS_LABEL[status]}</span>;
}

export function Notice({ kind = 'info', children }: { kind?: 'info' | 'warn' | 'error' | 'ok'; children: ReactNode }) {
  const Icon = kind === 'error' ? XCircle : kind === 'warn' ? AlertTriangle : kind === 'ok' ? CheckCircle2 : Info;
  return (
    <div className={`notice ${kind}`} role={kind === 'error' ? 'alert' : undefined}>
      <Icon size={18} aria-hidden />
      <div>{children}</div>
    </div>
  );
}

export function Screen({ title, onBack, actions, children, bodyClass }: { title: ReactNode; onBack: () => void; actions?: ReactNode; children: ReactNode; bodyClass?: string }) {
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, []);
  return (
    <div className="screen" role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : undefined}>
      <header className="screen-head">
        <button className="icon-btn" onClick={onBack} aria-label="Kembali"><ArrowLeft size={20} /></button>
        <h1 className="screen-title">{title}</h1>
        {actions}
      </header>
      <div className={`screen-body ${bodyClass ?? ''}`}>{children}</div>
    </div>
  );
}

/* ---------------- Dialog ---------------- */
export function Dialog({ title, children, onClose }: { title: ReactNode; children: ReactNode; onClose: () => void }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="backdrop" onClick={onClose}>
      <div className="dialog" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <h2 className="dialog-title">{title}</h2>
        {children}
      </div>
    </div>
  );
}

type ConfirmOpts = { title: string; message: ReactNode; confirmLabel?: string; danger?: boolean };
const ConfirmCtx = createContext<(o: ConfirmOpts) => Promise<boolean>>(async () => false);
export const useConfirm = () => useContext(ConfirmCtx);

type ToastItem = { id: number; text: string; kind: 'ok' | 'error' };
type ToastFn = (text: string, kind?: 'ok' | 'error') => void;
const ToastCtx = createContext<ToastFn>(() => {});
export const useToast = () => useContext(ToastCtx);

/* ---------------- Aksi simpan ---------------- */
/**
 * Satu-satunya jalur untuk tombol Simpan: flag "menyimpan" selalu dikembalikan (finally),
 * kegagalan ditampilkan sebagai pesan, dan koneksi IndexedDB yang ditutup browser dicoba ulang sekali.
 */
export function useSaveAction() {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);
  const run = useCallback(async (fn: () => Promise<void>) => {
    if (busy.current) return; // cegah tap ganda
    busy.current = true;
    setSaving(true);
    setError(null);
    try {
      await withDbRetry(fn);
    } catch (e) {
      console.error('Gagal menyimpan', e);
      setError(friendlyError(e));
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }, []);
  return { saving, error, run, clearError: () => setError(null) };
}

/**
 * Tombol Simpan dengan status yang selalu jelas:
 * aktif · menyimpan (ikon berputar) · nonaktif karena validasi (alasan tertulis di bawah tombol).
 */
export function SaveButton({ onClick, saving, disabledReason, error, label = 'Simpan', className = 'btn btn-primary', block }: {
  onClick: () => void; saving: boolean; disabledReason?: string | null; error?: string | null; label?: ReactNode; className?: string; block?: boolean;
}) {
  const id = useId();
  const disabled = saving || !!disabledReason;
  return (
    <div className="save-wrap" style={block ? { gridColumn: '1 / -1' } : undefined}>
      <button className={`${className} ${block ? 'btn-block' : ''}`} onClick={onClick} disabled={disabled} aria-busy={saving || undefined}
        aria-describedby={disabledReason || error ? id : undefined} data-state={saving ? 'saving' : disabledReason ? 'invalid' : 'ready'}>
        {saving ? <><Loader2 size={18} className="spin" aria-hidden /> Menyimpan…</> : label}
      </button>
      {error ? <div id={id} className="save-msg error" role="alert">{error}</div>
        : disabledReason && !saving ? <div id={id} className="save-msg">{disabledReason}</div> : null}
    </div>
  );
}

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [confirm, setConfirm] = useState<(ConfirmOpts & { resolve: (v: boolean) => void }) | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const ask = useCallback((o: ConfirmOpts) => new Promise<boolean>((resolve) => setConfirm({ ...o, resolve })), []);
  const toast = useCallback<ToastFn>((text, kind = 'ok') => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-1), { id, text, kind }]); // maks. 2 sekaligus supaya tidak menutupi layar
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), kind === 'error' ? 7000 : 3200);
  }, []);
  // Jaring pengaman: error async yang lolos dari handler mana pun tetap terlihat oleh pengguna.
  useEffect(() => {
    const onRej = (ev: PromiseRejectionEvent) => { toast(friendlyError(ev.reason), 'error'); };
    window.addEventListener('unhandledrejection', onRej);
    return () => window.removeEventListener('unhandledrejection', onRej);
  }, [toast]);
  const close = (v: boolean) => { confirm?.resolve(v); setConfirm(null); };
  return (
    <ConfirmCtx.Provider value={ask}>
      <ToastCtx.Provider value={toast}>
        {children}
        <div className="toasts" aria-live="polite">
          {toasts.map((t) => <div key={t.id} className={`toast ${t.kind === 'error' ? 'toast-error' : ''}`} role={t.kind === 'error' ? 'alert' : undefined}>{t.kind === 'error' ? <XCircle size={18} /> : <CheckCircle2 size={18} />}{t.text}</div>)}
        </div>
        {confirm && (
          <Dialog title={confirm.title} onClose={() => close(false)}>
            <div className="stack">
              <div className="muted">{confirm.message}</div>
              <div className="grid-2 mt">
                <button className="btn btn-ghost" onClick={() => close(false)}>Batal</button>
                <button className={`btn ${confirm.danger ? 'btn-danger' : 'btn-primary'}`} onClick={() => close(true)}>{confirm.confirmLabel ?? 'Ya, lanjut'}</button>
              </div>
            </div>
          </Dialog>
        )}
      </ToastCtx.Provider>
    </ConfirmCtx.Provider>
  );
}
