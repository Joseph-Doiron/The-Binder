# Test Fixtures

Place test assets here that are used by integration tests.

## `card.jpg`

Required by `__tests__/lib/ai/gleamvision.integration.test.ts`.

Add **any physical trading card photo or scan** as `card.jpg`. The file is used to test the live GleamVision `/identify` endpoint. Any TCG card (Pokémon, Magic, Yu-Gi-Oh!) will work.

This directory is gitignored for image files (`.jpg`, `.png`, `.webp`) to avoid committing large binaries.
