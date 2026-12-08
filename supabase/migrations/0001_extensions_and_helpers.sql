-- =============================================================================
-- MIGRATION 0001: Extensions & Core Helper Functions
-- Status: PROPOSAL ONLY — Do not execute until reviewed and approved.
-- =============================================================================

create extension if not exists "pgcrypto";
create extension if not exists "pg_trgm";

-- Counts meaningful alphanumeric words cleanly (used for optional identity/title checks)
create or replace function public.syntonia_word_count(input_text text)
returns integer
language sql
immutable
set search_path = public
as $$
  select case
    when trim(coalesce(input_text, '')) = '' then 0
    else coalesce(
      array_length(
        regexp_split_to_array(
          trim(regexp_replace(input_text, '[^\w\s]+', ' ', 'g')),
          '\s+'
        ),
        1
      ),
      0
    )
  end;
$$;

-- Standard updated_at timestamp trigger helper
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Append-only guard for immutable ledger and audit tables
create or replace function public.reject_mutation_append_only()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  raise exception 'Rows in % are immutable and cannot be updated or deleted', tg_table_name;
end;
$$;
