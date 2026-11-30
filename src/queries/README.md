# queries

Read-only database queries used by the website, e.g. "screenings for a date"
or "a film with its upcoming screenings".

**Rules**

- Read-only: no inserts, updates or deletes (writes belong to `ingest`).
- Return `domain` types, so pages never depend on the database's table shapes.
