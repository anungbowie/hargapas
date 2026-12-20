/* Ilustrasi SVG buatan sendiri (tanpa aset luar), gaya flat + blob khas anak muda. */
const LIME = '#c6f432';
const VIOLET = '#7c3aed';
const DEEP = '#2e1065';
const PINK = '#f472b6';
const PEACH = '#fdba74';

export function HeroIllus({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 200 170" role="img" aria-label="Ilustrasi kalkulator dan label harga">
      <ellipse cx="100" cy="158" rx="70" ry="8" fill="#000" opacity=".15" />
      <path d="M40 40c20-30 90-38 120-8s20 90-18 108-96 6-108-30 -14-50 6-70z" fill="#fff" opacity=".14" />
      {/* calculator / phone */}
      <rect x="62" y="22" width="76" height="128" rx="16" fill={DEEP} />
      <rect x="68" y="30" width="64" height="112" rx="11" fill="#fff" />
      <rect x="74" y="38" width="52" height="26" rx="7" fill={LIME} />
      <text x="121" y="57" textAnchor="end" fontSize="13" fontWeight="800" fill={DEEP} fontFamily="sans-serif">Rp</text>
      {[0, 1, 2].map((r) =>
        [0, 1, 2].map((c) => (
          <rect key={`${r}${c}`} x={76 + c * 17} y={72 + r * 17} width="13" height="12" rx="4" fill={r === 2 && c === 2 ? VIOLET : '#ede9fe'} />
        )),
      )}
      <rect x="76" y="123" width="47" height="12" rx="4" fill={PINK} />
      {/* price tag */}
      <g transform="rotate(-18 150 70)">
        <path d="M128 58h38l10 12-10 12h-38z" fill={LIME} stroke={DEEP} strokeWidth="2.5" strokeLinejoin="round" />
        <circle cx="168" cy="70" r="3" fill={DEEP} />
        <text x="134" y="75" fontSize="11" fontWeight="800" fill={DEEP} fontFamily="sans-serif">CUAN</text>
      </g>
      {/* coins */}
      <g>
        <ellipse cx="44" cy="132" rx="18" ry="6" fill="#f59e0b" />
        <rect x="26" y="118" width="36" height="14" fill="#fbbf24" />
        <ellipse cx="44" cy="118" rx="18" ry="6" fill="#fde68a" />
        <ellipse cx="40" cy="108" rx="16" ry="5.5" fill="#f59e0b" />
        <rect x="24" y="98" width="32" height="10" fill="#fbbf24" />
        <ellipse cx="40" cy="98" rx="16" ry="5.5" fill="#fde68a" />
      </g>
      {/* sparkles */}
      <path d="M30 40l3 8 8 3-8 3-3 8-3-8-8-3 8-3z" fill={LIME} />
      <path d="M170 120l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#fff" />
      <circle cx="160" cy="28" r="4" fill={PINK} />
    </svg>
  );
}

export function EmptyIllus({ kind = 'box' }: { kind?: 'box' | 'search' }) {
  return (
    <svg viewBox="0 0 200 150" role="img" aria-label="Belum ada data">
      <ellipse cx="100" cy="135" rx="70" ry="9" fill={VIOLET} opacity=".12" />
      <path d="M30 60c10-40 120-50 145-10s-5 80-60 82-95-32-85-72z" fill={VIOLET} opacity=".08" />
      {kind === 'box' ? (
        <g>
          <path d="M60 62l40-18 40 18v46l-40 18-40-18z" fill="#ddd6fe" stroke={DEEP} strokeWidth="2.5" strokeLinejoin="round" />
          <path d="M60 62l40 18 40-18M100 80v46" fill="none" stroke={DEEP} strokeWidth="2.5" strokeLinejoin="round" />
          <path d="M60 62l-12 14 40 18 12-14z" fill={LIME} stroke={DEEP} strokeWidth="2.5" strokeLinejoin="round" />
          <path d="M140 62l12 14-40 18-12-14z" fill="#fff" stroke={DEEP} strokeWidth="2.5" strokeLinejoin="round" />
        </g>
      ) : (
        <g>
          <circle cx="92" cy="74" r="30" fill="#fff" stroke={DEEP} strokeWidth="3" />
          <circle cx="92" cy="74" r="20" fill={LIME} opacity=".6" />
          <path d="M114 96l22 22" stroke={DEEP} strokeWidth="8" strokeLinecap="round" />
        </g>
      )}
      <path d="M40 40l2.5 6 6 2.5-6 2.5-2.5 6-2.5-6-6-2.5 6-2.5z" fill={PINK} />
      <circle cx="165" cy="45" r="5" fill={LIME} />
    </svg>
  );
}

export function OnboardIllus({ step }: { step: 0 | 1 | 2 }) {
  if (step === 0)
    return (
      <svg viewBox="0 0 260 220" role="img" aria-label="Bahan masuk ke kalkulator HPP">
        <circle cx="130" cy="110" r="96" fill="#fff" opacity=".1" />
        <rect x="88" y="70" width="84" height="110" rx="18" fill="#fff" />
        <rect x="100" y="84" width="60" height="26" rx="8" fill={LIME} />
        <text x="152" y="103" textAnchor="end" fontSize="13" fontWeight="800" fill={DEEP} fontFamily="sans-serif">HPP</text>
        <rect x="100" y="120" width="60" height="8" rx="4" fill="#ddd6fe" />
        <rect x="100" y="134" width="44" height="8" rx="4" fill="#ddd6fe" />
        <rect x="100" y="148" width="52" height="8" rx="4" fill="#ddd6fe" />
        <g transform="rotate(-14 50 60)"><rect x="24" y="38" width="48" height="46" rx="10" fill={PEACH} /><text x="48" y="68" textAnchor="middle" fontSize="22">🌾</text></g>
        <g transform="rotate(12 210 60)"><rect x="186" y="36" width="48" height="46" rx="10" fill={PINK} /><text x="210" y="67" textAnchor="middle" fontSize="22">🧵</text></g>
        <g transform="rotate(-8 214 160)"><rect x="192" y="138" width="44" height="42" rx="10" fill={LIME} /><text x="214" y="166" textAnchor="middle" fontSize="20">📦</text></g>
        <path d="M74 70q10 0 18 10M186 72q-10 2-16 10M192 158q-10 2-20-2" stroke="#fff" strokeWidth="3" fill="none" strokeLinecap="round" strokeDasharray="2 7" />
      </svg>
    );
  if (step === 1)
    return (
      <svg viewBox="0 0 260 220" role="img" aria-label="Harga jual dan grafik margin">
        <circle cx="130" cy="110" r="96" fill="#fff" opacity=".1" />
        <rect x="50" y="60" width="160" height="110" rx="20" fill="#fff" />
        <rect x="66" y="132" width="20" height="24" rx="5" fill="#ddd6fe" />
        <rect x="94" y="116" width="20" height="40" rx="5" fill="#c4b5fd" />
        <rect x="122" y="100" width="20" height="56" rx="5" fill={VIOLET} />
        <rect x="150" y="82" width="20" height="74" rx="5" fill={LIME} />
        <path d="M68 120l30-14 28-12 34-22" stroke={PINK} strokeWidth="4" fill="none" strokeLinecap="round" />
        <g transform="rotate(10 196 50)">
          <path d="M160 34h52l12 16-12 16h-52z" fill={LIME} stroke={DEEP} strokeWidth="3" strokeLinejoin="round" />
          <text x="168" y="56" fontSize="14" fontWeight="800" fill={DEEP} fontFamily="sans-serif">40%</text>
        </g>
        <path d="M40 180l3 7 7 3-7 3-3 7-3-7-7-3 7-3z" fill={LIME} />
      </svg>
    );
  return (
    <svg viewBox="0 0 260 220" role="img" aria-label="Data aman di HP dan bisa di-backup">
      <circle cx="130" cy="110" r="96" fill="#fff" opacity=".1" />
      <rect x="92" y="40" width="76" height="140" rx="16" fill={DEEP} />
      <rect x="98" y="48" width="64" height="124" rx="11" fill="#fff" />
      <path d="M130 78l24 9v18c0 16-11 26-24 31-13-5-24-15-24-31V87z" fill={LIME} stroke={DEEP} strokeWidth="3" strokeLinejoin="round" />
      <path d="M120 106l7 7 14-15" stroke={DEEP} strokeWidth="4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <g>
        <path d="M188 92a18 18 0 0 1 34 4 14 14 0 0 1-2 28h-34a14 14 0 0 1 2-32z" fill="#fff" />
        <path d="M204 118v-16m0 0l-7 7m7-7l7 7" stroke={VIOLET} strokeWidth="3.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      <path d="M60 70l3 7 7 3-7 3-3 7-3-7-7-3 7-3z" fill={PINK} />
      <circle cx="54" cy="150" r="7" fill={LIME} />
    </svg>
  );
}

/** HP dengan tombol Bagikan → ikon HargaPas di layar utama. */
export function InstallIllus() {
  return (
    <svg viewBox="0 0 260 220" role="img" aria-label="Tombol Bagikan lalu ikon HargaPas di layar utama">
      <circle cx="130" cy="110" r="96" fill="#fff" opacity=".1" />
      <rect x="40" y="36" width="80" height="150" rx="16" fill={DEEP} />
      <rect x="46" y="44" width="68" height="134" rx="11" fill="#fff" />
      <rect x="54" y="54" width="52" height="8" rx="4" fill="#ddd6fe" />
      <rect x="54" y="68" width="40" height="8" rx="4" fill="#ddd6fe" />
      <rect x="46" y="152" width="68" height="26" rx="0" fill="#ede9fe" />
      <g transform="translate(80 165)" stroke={VIOLET} strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path d="M-6 -2v8h12v-8" /><path d="M0 2v-12" /><path d="M-4 -7l4-4 4 4" />
      </g>
      <circle cx="80" cy="165" r="14" fill="none" stroke={LIME} strokeWidth="3" />
      <path d="M128 110q20-18 44-6" stroke="#fff" strokeWidth="3" fill="none" strokeLinecap="round" strokeDasharray="2 7" />
      <path d="M166 96l8 8-11 3" stroke="#fff" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="150" y="36" width="80" height="150" rx="16" fill={DEEP} />
      <rect x="156" y="44" width="68" height="134" rx="11" fill={VIOLET} />
      {[0, 1, 2].map((r) => [0, 1, 2].map((c) => (r === 1 && c === 1 ? null : <rect key={`${r}${c}`} x={166 + c * 18} y={62 + r * 22} width="12" height="12" rx="3" fill="#fff" opacity=".35" />)))}
      <rect x="180" y="80" width="20" height="20" rx="5" fill={LIME} />
      <text x="190" y="94" textAnchor="middle" fontSize="8" fontWeight="800" fill={DEEP} fontFamily="sans-serif">Rp</text>
      <path d="M210 70l3 7 7 3-7 3-3 7-3-7-7-3 7-3z" fill={LIME} />
    </svg>
  );
}
