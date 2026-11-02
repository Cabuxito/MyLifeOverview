# Database tests

`db_logic.sql` exercises the XP triggers and RLS policies with two throwaway users inside one
`DO` block, then raises `ALL_DB_TESTS_PASSED (rolled back)` so nothing is persisted.
Any failed assertion raises its own message instead.

Run it in the Supabase SQL editor (or via the Supabase MCP `execute_sql`) after each migration.
