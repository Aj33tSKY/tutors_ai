/**
 * Large, faint, overlapping handwriting behind a section (a prototype of the "notes across the page" look). Purely decorative:
 * everything is positioned in container-width units (cqw) so the whole sheet scales with the card it sits in, and drawn in the
 * text colour at a few percent opacity so it works on light and dark. Content is real lesson working: equations, a margin note.
 */
type Note = { text: string; x: number; y: number; size: number; rotate: number; opacity: number; font?: "caveat" | "beanie"; strike?: boolean; circle?: boolean };
const NOTES: Note[] = [
  { text: "F = ma", x: -4, y: -2, size: 17, rotate: -9, opacity: .1, font: "caveat" },
  { text: "a = v² / r", x: 33, y: 52, size: 11, rotate: 5, opacity: .08, font: "caveat" },
  { text: "x = −b ± √(b² − 4ac)", x: 2, y: 62, size: 6.4, rotate: -4, opacity: .09, font: "beanie" },
  { text: "2a", x: 36, y: 83, size: 6.4, rotate: -4, opacity: .09, font: "beanie" },
  { text: "pH = −log[H⁺]", x: 44, y: -6, size: 9.5, rotate: 7, opacity: .08, font: "caveat" },
  { text: "ΔH < 0", x: 62, y: 70, size: 10, rotate: -6, opacity: .08, font: "beanie" },
  { text: "oh!!", x: 34, y: 22, size: 9, rotate: -14, opacity: .07, font: "beanie", circle: true },
    { text: "check units!", x: 70, y: 22, size: 6, rotate: 9, opacity: .09, font: "beanie" },
  { text: "∫ x² dx", x: 74, y: 44, size: 9, rotate: -3, opacity: .08, font: "caveat" },
  { text: "ω = 2π / T", x: 54, y: 84, size: 6, rotate: 4, opacity: .08, font: "caveat" },
  { text: "Q.E.D.", x: 82, y: 6, size: 5, rotate: -8, opacity: .09, font: "beanie" },
];

export function NotesBackdrop() {
  return (
    <div className="landing-notes" aria-hidden="true">
      <svg className="landing-notes__rules" viewBox="0 0 100 40" preserveAspectRatio="none">
        <path d="M-2 9 L102 20" /><path d="M-2 31 L102 14" /><path d="M20 -2 L58 42" />
      </svg>
      {NOTES.map((n) => (
        <span key={n.text} className={`landing-notes__note landing-notes__note--${n.font ?? "caveat"}${n.circle ? " is-circled" : ""}`}
          style={{ left: `${n.x}%`, top: `${n.y}%`, fontSize: `${n.size}cqw`, opacity: n.opacity, transform: `rotate(${n.rotate}deg)` }}>{n.text}</span>
      ))}
    </div>
  );
}
