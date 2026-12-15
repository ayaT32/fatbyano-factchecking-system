-- The AI investigation chat was removed from the app (DECISIONS.md #36), so its table goes too.
-- This PERMANENTLY deletes every saved investigation chat in the database it runs on.
-- Nothing else references this table; claims, reports and fact-checks are untouched.
drop table if exists public.investigation_chats;
