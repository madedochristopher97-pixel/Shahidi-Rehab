-- Restora recovery stories: run this once in Supabase (SQL Editor > New query > paste > Run).
-- Safe to run again: everything is "if not exists" / "or replace".
--
-- Only the website's server functions (api/*.js) talk to these tables, using the secret key.
-- Row Level Security is on with no policies, so the public "anon" key can read and write nothing.

create extension if not exists pgcrypto;

create table if not exists public.stories (
  id                 uuid primary key default gen_random_uuid(),
  slug               text not null unique,
  status             text not null default 'pending'
                     check (status in ('pending', 'published', 'declined', 'removed')),
  created_at         timestamptz not null default now(),
  published_at       timestamptz,
  featured_at        timestamptz,            -- latest featured story is "Story of the week"
  verified           boolean not null default false, -- the team has spoken with this person

  -- shown on the site
  display_name       text not null,          -- built from the name choice, e.g. "Wanjiru K." or "Anonymous"
  shared_by          text not null check (shared_by in ('recovery', 'family', 'friend', 'professional')),
  recovered_from     text check (recovered_from in ('alcohol', 'drugs', 'alcohol-drugs', 'other')),
  country            text not null,
  language           text not null default 'en' check (language in ('en', 'sw')),
  milestone          text,
  headline           text not null,          -- "your story in one line", used as the pull quote
  part_before        text,                   -- Where were you?
  part_turning       text,                   -- What was the turning point?
  part_now           text,                   -- Where are you now?
  part_advice        text,                   -- What would you tell someone on day one?
  photo_path         text,                   -- object path in the story-photos bucket
  photo_alt          text,
  reactions_hope     integer not null default 0,
  reactions_metoo    integer not null default 0,
  reactions_strength integer not null default 0,

  -- private, never sent to the public site
  full_name          text,
  email              text,
  ip_hash            text
);

create index if not exists stories_status_published_idx on public.stories (status, published_at desc);
create index if not exists stories_ip_recent_idx on public.stories (ip_hash, created_at desc);

create table if not exists public.story_reactions (
  story_id   uuid not null references public.stories (id) on delete cascade,
  kind       text not null check (kind in ('hope', 'metoo', 'strength')),
  voter      text not null,                  -- salted hash, not an IP address
  created_at timestamptz not null default now(),
  primary key (story_id, kind, voter)
);

alter table public.stories enable row level security;
alter table public.story_reactions enable row level security;
-- Second lock: the public keys get no access to these tables at all
revoke all on table public.stories, public.story_reactions from anon, authenticated;

-- One reaction per visitor per kind per story; returns the new count (or the unchanged one for a repeat).
create or replace function public.add_story_reaction(p_story uuid, p_kind text, p_voter text)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  inserted integer;
  result integer;
begin
  insert into story_reactions (story_id, kind, voter)
  select p_story, p_kind, p_voter
  where exists (select 1 from stories where id = p_story and status = 'published')
  on conflict do nothing;
  get diagnostics inserted = row_count;

  if p_kind = 'hope' then
    update stories set reactions_hope = reactions_hope + inserted where id = p_story returning reactions_hope into result;
  elsif p_kind = 'metoo' then
    update stories set reactions_metoo = reactions_metoo + inserted where id = p_story returning reactions_metoo into result;
  elsif p_kind = 'strength' then
    update stories set reactions_strength = reactions_strength + inserted where id = p_story returning reactions_strength into result;
  else
    raise exception 'unknown reaction %', p_kind;
  end if;
  return result;
end;
$$;

revoke all on function public.add_story_reaction(uuid, text, text) from public, anon, authenticated;

-- Photos: public bucket so the site can show them; object names are random, uploads only via the server.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('story-photos', 'story-photos', true, 3145728, array['image/jpeg'])
on conflict (id) do nothing;
