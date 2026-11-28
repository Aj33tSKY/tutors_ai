import assert from "node:assert/strict";
import test from "node:test";
import worker from "../../apps/edge/src/worker.js";

test("www redirects permanently to the bare domain, keeping the path and query", async () => {
  const response = await worker.fetch(new Request("https://www.hybridtutors.co.uk/tutors/abc?subject=Physics"), {} as never, {} as never);
  assert.equal(response.status, 301);
  assert.equal(response.headers.get("location"), "https://hybridtutors.co.uk/tutors/abc?subject=Physics");
});
