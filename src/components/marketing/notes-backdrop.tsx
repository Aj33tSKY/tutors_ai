/**
 * Worn handwriting and print across a panel (a prototype of the "notes everywhere" look). Purely decorative: everything is placed in
 * container-width units (cqw) inside a safe box (the CSS leaves room for the torn edge above), so every word, number and line is drawn
 * whole rather than cropped. A rough-ink filter eats into the edges so it reads as printed and written on old paper, not typeset.
 * The giant "I" on the left and "get" on the right frame the card that says "I get it". Content is real lesson working.
 */
type Note = { text: string; x: number; y: number; size: number; rotate: number; opacity: number; font: "caveat" | "beanie" | "serif" };
const NOTES: Note[] = [
  { text: "I", x: 5, y: 14, size: 22, rotate: -4, opacity: .88, font: "caveat" },
  { text: "F = ma", x: 3, y: 1, size: 5.2, rotate: 7, opacity: .55, font: "caveat" },
  { text: "ΔH < 0", x: 3, y: 58, size: 4.4, rotate: -5, opacity: .5, font: "beanie" },
  { text: "a = v² / r", x: 3, y: 72, size: 3.6, rotate: -4, opacity: .5, font: "beanie" },
  { text: "every question has a way in", x: 17.2, y: 95, size: 1.7, rotate: -90, opacity: .8, font: "serif" },
  { text: "and you can find it", x: 19.2, y: 83, size: 1.7, rotate: -90, opacity: .8, font: "serif" },
  { text: "get", x: 86, y: 71, size: 19, rotate: -90, opacity: .88, font: "caveat" },
  { text: "pH = −log[H⁺]", x: 79, y: 2, size: 2.8, rotate: 5, opacity: .45, font: "caveat" },
  { text: "check units!", x: 80, y: 12, size: 3, rotate: 7, opacity: .55, font: "beanie" },
];

export function NotesBackdrop() {
  return (
    <>
      <svg width="0" height="0" aria-hidden="true" style={{ position: "absolute" }}>
        <filter id="landing-ink" x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="2" seed="4" result="warp" />
          <feDisplacementMap in="SourceGraphic" in2="warp" scale="5" result="rough" />
          <feTurbulence type="fractalNoise" baseFrequency="1.2" numOctaves="2" seed="9" result="speck" />
          <feColorMatrix in="speck" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -2.2 2.1" result="holes" />
          <feComposite in="rough" in2="holes" operator="in" />
        </filter>
      </svg>
      <div className="landing-notes" aria-hidden="true">
        <svg className="landing-notes__scribbles" viewBox="0 0 100 100" preserveAspectRatio="none">
          <ellipse cx="9.5" cy="50" rx="7" ry="39" transform="rotate(10 9.5 50)" />
          <path d="M3 90 C9 80 15 96 22 86" />
          <circle className="dot" cx="3.5" cy="8" r="1.4" />
          <ellipse cx="90.5" cy="52" rx="6" ry="37" transform="rotate(-9 90.5 52)" />
          <path d="M62 5 C70 15 84 7 96 20" />
          <circle className="dot" cx="96.5" cy="92" r="1.3" />
        </svg>
        <div className="landing-notes__ruler" style={{ left: "1.5%", top: "6%", transform: "rotate(90deg) translateY(-100%)" }}>
          {["01", "02", "03", "04", "05", "06", "07", "08", "09", "10"].map((n) => <span key={n}>{n}</span>)}
        </div>
        {NOTES.map((n) => (
          <span key={n.text} className={`landing-notes__note landing-notes__note--${n.font}`}
            style={{ left: `${n.x}%`, top: `${n.y}%`, fontSize: `${n.size}cqw`, opacity: n.opacity, transform: `rotate(${n.rotate}deg)` }}>{n.text}</span>
        ))}
      </div>
    </>
  );
}
