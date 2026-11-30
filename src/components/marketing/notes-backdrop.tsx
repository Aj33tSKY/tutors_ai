/**
 * Worn handwriting and print across a panel (a prototype of the "notes everywhere" look). Purely decorative: everything is placed in
 * container-width units (cqw) so the sheet scales with the card it sits in, and a rough-ink filter eats into the edges so it reads
 * as printed and written on old paper rather than typeset. Content is real lesson working: equations, a margin note, a ruler of numbers.
 */
type Note = { text: string; x: number; y: number; size: number; rotate: number; opacity: number; font: "caveat" | "beanie" | "serif" };
const NOTES: Note[] = [
  { text: "it.", x: 5, y: 102, size: 34, rotate: -90, opacity: .88, font: "caveat" },
  { text: "I", x: 6, y: 22, size: 24, rotate: -4, opacity: .86, font: "caveat" },
  { text: "F = ma", x: 17, y: 3, size: 9, rotate: 8, opacity: .55, font: "caveat" },
  { text: "a = v² / r", x: 4, y: 78, size: 5.5, rotate: -6, opacity: .5, font: "beanie" },
  { text: "x = −b ± √(b² − 4ac) / 2a", x: 64, y: 92, size: 3.2, rotate: -3, opacity: .45, font: "beanie" },
  { text: "every question has a way in", x: 17.6, y: 100, size: 1.9, rotate: -90, opacity: .8, font: "serif" },
  { text: "and you can find it", x: 20.2, y: 90, size: 1.9, rotate: -90, opacity: .8, font: "serif" },
  { text: "pH = −log[H⁺]", x: 71, y: 5, size: 4.6, rotate: 6, opacity: .45, font: "caveat" },
  { text: "get", x: 83, y: 78, size: 26, rotate: -90, opacity: .86, font: "caveat" },
  { text: "ΔH < 0", x: 76, y: 52, size: 5, rotate: -7, opacity: .5, font: "beanie" },
  { text: "check units!", x: 86, y: 26, size: 4, rotate: 10, opacity: .55, font: "beanie" },
  { text: "still stuck? ask again", x: 77.6, y: 110, size: 1.9, rotate: -90, opacity: .8, font: "serif" },
  { text: "that's how it clicks", x: 80.2, y: 98, size: 1.9, rotate: -90, opacity: .8, font: "serif" },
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
          <ellipse cx="9" cy="42" rx="11" ry="52" transform="rotate(14 9 42)" />
          <path d="M-2 60 C10 50 18 72 30 58 S46 40 54 50" />
          <circle className="dot" cx="3" cy="25" r="1.7" />
          <ellipse cx="93" cy="55" rx="9" ry="48" transform="rotate(-12 93 55)" />
          <path d="M62 -2 C70 20 86 10 102 34" />
          <circle className="dot" cx="97" cy="80" r="1.5" />
        </svg>
        <div className="landing-notes__ruler" style={{ left: "1.5%", top: "-3%", transform: "rotate(90deg) translateY(-100%)" }}>
          {["01", "02", "03", "04", "05", "06", "07", "08", "09", "10"].map((n) => <span key={n}>{n}</span>)}
        </div>
        <div className="landing-notes__ruler" style={{ right: "1.5%", top: "-3%", transform: "rotate(90deg) translateY(-100%)", transformOrigin: "right top" }}>
          {["11", "12", "13", "14", "15", "16", "17", "18", "19", "20"].map((n) => <span key={n}>{n}</span>)}
        </div>
        {NOTES.map((n) => (
          <span key={n.text} className={`landing-notes__note landing-notes__note--${n.font}`}
            style={{ left: `${n.x}%`, top: `${n.y}%`, fontSize: `${n.size}cqw`, opacity: n.opacity, transform: `rotate(${n.rotate}deg)` }}>{n.text}</span>
        ))}
      </div>
    </>
  );
}
