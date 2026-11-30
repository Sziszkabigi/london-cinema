# domain

The core types and pure helpers of the app: `Venue`, `Film`, `Screening`, and
helpers such as converting times to London time.

- `london-time.ts`: converting between London wall-clock times ("19:30") and
  exact instants, handling GMT and BST correctly. Use it whenever a time is
  shown to users or read from a source.

**Rules**

- No imports from any other `src/` module, and no framework or database code.
- Only pure functions (same input → same output, no network or I/O), so
  everything here is easy to unit test.
