Mock profile photos for the seeded demo tutors on staging (square, 512 px, shown round). Cropped from the licensed footage listed in
`scripts/demo/footage/credits.json` (the same clips the landing page uses). They are fake-tutor placeholders: never use them on production.
There is deliberately no photo for Daniel Osei, so the initial-letter fallback stays visible on staging. Apply with
`npx tsx scripts/staging/seed-tutor-photos.mts` (see that script).
