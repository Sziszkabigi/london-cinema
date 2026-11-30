# domain

The core types and pure helpers of the app: `Venue`, `Film`, `Screening`, and
helpers such as converting times to London time.

**Rules**

- No imports from any other `src/` module, and no framework or database code.
- Only pure functions (same input → same output, no network or I/O), so
  everything here is easy to unit test.
