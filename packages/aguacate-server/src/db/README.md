# db

**Owner:** WS4 (Luca).

`openDatabase(path)` opens SQLite in WAL mode. Add the schema and the queries here. Other streams read and write through functions exported from this folder, never through raw SQL in their own folders.

The file path comes from `env.DATABASE_PATH`. Database files are ignored by git.
