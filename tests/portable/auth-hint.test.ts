import assert from "node:assert/strict";
import test from "node:test";

function fakeBrowser(blocked = false) {
  const store = new Map<string, string>(), attrs = new Map<string, string>();
  const storage = {
    getItem: (k: string) => { if (blocked) throw new Error("blocked"); return store.get(k) ?? null; },
    setItem: (k: string, v: string) => { if (blocked) throw new Error("blocked"); store.set(k, v); },
    removeItem: (k: string) => { if (blocked) throw new Error("blocked"); store.delete(k); },
  };
  Object.assign(globalThis, { localStorage: storage, document: { documentElement: { setAttribute: (k: string, v: string) => attrs.set(k, v), removeAttribute: (k: string) => attrs.delete(k) } } });
  return { store, attrs };
}

test("signing in leaves the hint and the page marker; signing out removes both", async () => {
  const { store, attrs } = fakeBrowser();
  const { AUTH_HINT_KEY, hasSignedInHint, markSignedIn, markSignedOut } = await import("../../src/lib/auth-hint.js");
  assert.equal(hasSignedInHint(), false);
  markSignedIn();
  assert.equal(store.get(AUTH_HINT_KEY), "1");
  assert.equal(attrs.get("data-auth"), "in");
  assert.equal(hasSignedInHint(), true);
  markSignedOut();
  assert.equal(store.has(AUTH_HINT_KEY), false);
  assert.equal(attrs.has("data-auth"), false);
  assert.equal(hasSignedInHint(), false);
});

test("blocked browser storage never throws: the visitor simply sees the visitor buttons", async () => {
  fakeBrowser(true);
  const { hasSignedInHint, markSignedIn, markSignedOut } = await import("../../src/lib/auth-hint.js");
  assert.equal(hasSignedInHint(), false);
  assert.doesNotThrow(() => { markSignedIn(); markSignedOut(); });
});
