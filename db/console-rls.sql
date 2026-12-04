-- Enable browser (anon key) read/write of console lead state on Vercel.
-- Run once in Supabase → SQL Editor. Safe for this fictional MVP demo.
-- Do NOT use the service_role key in the browser.

alter table leads enable row level security;

drop policy if exists "console anon select leads" on leads;
drop policy if exists "console anon insert leads" on leads;
drop policy if exists "console anon update leads" on leads;

create policy "console anon select leads"
  on leads for select to anon
  using (true);

create policy "console anon insert leads"
  on leads for insert to anon
  with check (true);

create policy "console anon update leads"
  on leads for update to anon
  using (true)
  with check (true);
