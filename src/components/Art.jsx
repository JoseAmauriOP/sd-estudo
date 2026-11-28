// Ilustrações originais do tema "Pampa"

export function Cuia({ size = 30 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <path d="M38 6l-4 22" stroke="#e3a20b" strokeWidth="4" strokeLinecap="round" />
      <path d="M17 26h30c1 14-4 30-15 30S16 40 17 26z" fill="#b3261e" />
      <path d="M17 26h30" stroke="#fffdf6" strokeWidth="4" strokeLinecap="round" />
      <ellipse cx="32" cy="27" rx="13" ry="3" fill="#8a9a3b" />
      <path d="M22 38c3 2 7 3 10 3s7-1 10-3" stroke="#fffdf6" strokeOpacity=".35" strokeWidth="2" fill="none" />
    </svg>
  )
}

// Coxilhas do pampa ao entardecer, com um umbu solitário
export function Pampa() {
  return (
    <svg viewBox="0 0 440 150" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <circle cx="330" cy="70" r="30" fill="#e3a20b" opacity=".9" />
      <path d="M0 105 C70 80 130 95 200 88 S330 70 440 92 V150 H0Z" fill="#8a9a3b" />
      <path d="M0 120 C90 100 170 118 250 108 S380 95 440 112 V150 H0Z" fill="#1d6b3c" />
      <path d="M0 136 C110 124 220 140 300 130 S400 126 440 134 V150 H0Z" fill="#134a29" />
      <g fill="#2a2117">
        <rect x="96" y="76" width="5" height="22" rx="2" />
        <ellipse cx="98" cy="70" rx="22" ry="12" />
        <ellipse cx="86" cy="76" rx="10" ry="6" />
        <ellipse cx="112" cy="75" rx="11" ry="6" />
      </g>
      <path d="M0 150 H440" stroke="#b3261e" strokeWidth="6" />
    </svg>
  )
}
