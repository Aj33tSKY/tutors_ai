import assert from "node:assert/strict";
import test from "node:test";
import { ANALYTICS_ENABLED, SITES, beaconFor } from "../../src/lib/web-analytics.js";

const token = "0123456789abcdef0123456789abcdef";
test("nothing is measured until a site token is configured", () => {
  assert.equal(ANALYTICS_ENABLED, Object.keys(SITES).length > 0);
  assert.equal(beaconFor("hybridtutors.co.uk", {}, {}), null);
});
test("a configured host is measured, unless the visitor opted out", () => {
  const sites = { "hybridtutors.co.uk": token };
  assert.equal(beaconFor("hybridtutors.co.uk", {}, sites), token);
  assert.equal(beaconFor("WWW.hybridtutors.co.uk", {}, sites), token, "host matching ignores case and a leading www.");
  assert.equal(beaconFor("staging.hybridtutors.co.uk", {}, sites), null, "other hosts (staging) are not measured");
  assert.equal(beaconFor("hybridtutors.co.uk", { doNotTrack: "1" }, sites), null, "Do Not Track is respected");
  assert.equal(beaconFor("hybridtutors.co.uk", { globalPrivacyControl: true }, sites), null, "Global Privacy Control is respected");
});
test("a malformed token is ignored rather than injected into the page", () => {
  assert.equal(beaconFor("hybridtutors.co.uk", {}, { "hybridtutors.co.uk": '"><script>alert(1)</script>' }), null);
});
