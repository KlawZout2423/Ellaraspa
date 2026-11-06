-- Elara Spa: "What to expect" for each treatment, shown in its pop-up.
-- Run in the Supabase SQL editor after 0010_therapists.sql. Safe to run twice.
-- The site reads fine before this runs (no list is shown); saving a service in the
-- dashboard needs it.

alter table public.services add column if not exists expect text[] not null default '{}';
