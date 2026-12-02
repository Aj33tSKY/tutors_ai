import { z } from "zod";

/**
 * One place that decides what user-written text may contain, so every form and endpoint treats it the same way.
 *
 * Removed everywhere: control characters, zero-width characters, byte-order marks and the bidirectional overrides used to make text read
 * differently from what it is (spoofing a name or a link). Text is normalised to NFC so look-alike forms compare equal.
 * Single-line text (names, titles, locations) also has whitespace collapsed to single spaces. Multi-line text (bio, messages, notes) keeps
 * its line breaks but not runs of blank lines or trailing spaces.
 *
 * Output is escaped by React (and JSON-LD is serialised safely), so this is defence in depth and tidiness, not the XSS defence.
 */
// eslint-disable-next-line no-control-regex
const INVISIBLE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u200B-\u200F\u2028\u2029\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]/g;
const strip = (value: string) => value.normalize("NFC").replace(/\r\n?/g, "\n").replace(INVISIBLE, "");
export const cleanLine = (value: string) => strip(value).replace(/\s+/g, " ").trim();
export const cleanBlock = (value: string) => strip(value).replace(/[^\S\n]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();

/** Names, titles and locations: one line, no angle brackets (they have no place in a name and would be dangerous in an email or an HTML template). */
export const plainLine = (max: number, min = 0) => z.string().overwrite(cleanLine).min(min).max(max).refine((value) => !/[<>]/.test(value), "Remove < and > characters");
/** Free text with line breaks (bios, messages, qualifications). */
export const plainBlock = (max: number, min = 0) => z.string().overwrite(cleanBlock).min(min).max(max);
