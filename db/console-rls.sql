-- Enable browser (anon key) read/write of console lead state on GitHub Pages.
-- Run in Supabase → SQL Editor. Safe for this fictional MVP demo.
-- Do NOT put the service_role key in the browser.

-- Table privileges (required in addition to RLS)
grant usage on schema public to anon, authenticated;
grant select, insert, update on table public.leads to anon, authenticated;

alter table public.leads enable row level security;

drop policy if exists "console anon select leads" on public.leads;
drop policy if exists "console anon insert leads" on public.leads;
drop policy if exists "console anon update leads" on public.leads;

create policy "console anon select leads"
  on public.leads for select to anon
  using (true);

create policy "console anon insert leads"
  on public.leads for insert to anon
  with check (true);

create policy "console anon update leads"
  on public.leads for update to anon
  using (true)
  with check (true);
