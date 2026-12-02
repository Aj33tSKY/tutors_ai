import assert from "node:assert/strict";
import test from "node:test";
import { cleanBlock, cleanLine, plainBlock, plainLine } from "../../packages/contracts/src/text.js";
import { tutorProfileInput } from "../../packages/contracts/src/tutors.js";
import { inspectImage, stripJpegMetadata } from "../../packages/domain/src/tutors.js";

test("single-line text loses control, invisible and direction-override characters and collapses spacing", () => {
  assert.equal(cleanLine("  Maya​   ‮Patel\u0000 "), "Maya Patel");
  assert.equal(cleanLine("é"), "é", "normalised to NFC");
  assert.equal(plainLine(20, 1).safeParse("a<b").success, false, "angle brackets are refused");
  assert.equal(plainLine(20, 1).safeParse("   ").success, false, "blank is refused when a value is required");
  assert.equal(plainLine(5).safeParse("abcdefg").success, false, "the length applies to the cleaned text");
  assert.equal(plainLine(5).safeParse("a​​​b").data, "ab", "invisible padding cannot be used to dodge or fill the limit");
});
test("multi-line text keeps its line breaks but not blank-line runs or trailing spaces", () => {
  assert.equal(cleanBlock("hi \r\n\r\n\r\n\r\nthere   \n x"), "hi\n\nthere\n x");
  assert.equal(plainBlock(10).safeParse("x".repeat(11)).success, false);
});
test("the tutor profile schema is strict, bounded and cleans what it accepts", () => {
  const valid = { fullName: " Maya  Patel ", headline: "", bio: "", location: "Leeds", qualifications: "", yearsExperience: 3, subjects: ["Physics", "Physics"], boards: ["AQA"], hourlyRatePence: 4500, acceptingEnquiries: true };
  const parsed = tutorProfileInput.safeParse(valid);
  assert.equal(parsed.success && parsed.data.fullName, "Maya Patel");
  assert.deepEqual(parsed.success && parsed.data.subjects, ["Physics"]);
  for (const bad of [{ dbsVerified: true }, { hourlyRatePence: 999 }, { hourlyRatePence: 25001 }, { hourlyRatePence: 4500.5 }, { yearsExperience: 61 }, { fullName: "A" }, { subjects: ["Astrology"] }, { confirmSensitiveChange: "yes" }, { acceptingEnquiries: "yes" }])
    assert.equal(tutorProfileInput.safeParse({ ...valid, ...bad }).success, false, JSON.stringify(bad));
});

const png = (w: number, h: number) => { const b = new Uint8Array(40); b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]); b.set([0x49, 0x48, 0x44, 0x52], 12); const v = new DataView(b.buffer); v.setUint32(16, w); v.setUint32(20, h); return b; };
test("images are identified from their bytes, with their size", () => {
  assert.deepEqual(inspectImage(png(256, 128)), { type: "image/png", width: 256, height: 128 });
  assert.equal(inspectImage(new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'/>")), null, "SVG is not an accepted image");
  assert.equal(inspectImage(new Uint8Array(64)), null);
  // WebP lossless: signature, then a VP8L chunk whose 14-bit fields hold width-1 and height-1.
  const webp = new Uint8Array(40); webp.set([..."RIFF"].map((c) => c.charCodeAt(0))); webp.set([..."WEBP"].map((c) => c.charCodeAt(0)), 8); webp.set([..."VP8L"].map((c) => c.charCodeAt(0)), 12);
  const w = 511, h = 300; webp[21] = w & 0xff; webp[22] = ((w >> 8) & 0x3f) | ((h & 0x3) << 6); webp[23] = (h >> 2) & 0xff; webp[24] = (h >> 10) & 0xf;
  assert.deepEqual(inspectImage(webp), { type: "image/webp", width: w + 1, height: h + 1 });
});
test("JPEG metadata (EXIF location, comments) is removed and the picture is kept", () => {
  const exif = [0xff, 0xe1, 0x00, 0x08, 0x45, 0x78, 0x69, 0x66, 0x00, 0x00], comment = [0xff, 0xfe, 0x00, 0x04, 0x68, 0x69];
  const sof = [0xff, 0xc0, 0x00, 0x0b, 0x08, 0x01, 0x00, 0x01, 0x00, 0x01, 0x01, 0x11, 0x00], scan = [0xff, 0xda, 0x00, 0x02, 0x12, 0x34, 0xff, 0xd9];
  const jpeg = Uint8Array.from([0xff, 0xd8, ...exif, ...comment, ...sof, ...scan]);
  const stripped = stripJpegMetadata(jpeg);
  assert.deepEqual([...stripped], [0xff, 0xd8, ...sof, ...scan]);
  assert.deepEqual(inspectImage(stripped), { type: "image/jpeg", width: 256, height: 256 });
  assert.deepEqual([...stripJpegMetadata(png(1, 1))], [...png(1, 1)], "other formats are left alone");
});
