-- Run against the project used by the production Vercel environment.
-- Read-only. Replace the bundle and digest literals when auditing later snapshots.
select version, name
from supabase_migrations.schema_migrations
order by version;

select p.publication_id, p.bundle_id,
       s.manifest->>'commit' as snapshot_commit,
       s.manifest->>'generatedAt' as generated_at,
       jsonb_array_length(s.payload->'currentIds') as current_polls,
       jsonb_array_length(s.payload#>'{history,polls}') as historical_polls,
       jsonb_array_length(s.payload#>'{programs,records}') as programs,
       s.manifest#>>'{sha256,national-polls.json}' as current_sha256,
       s.manifest#>>'{sha256,national-polls-history.json}' as history_sha256,
       s.manifest#>>'{sha256,programs.json}' as programs_sha256,
       has_function_privilege('anon', 'public.read_site_publication(text,text)', 'execute') as anon_read,
       has_function_privilege('anon', 'public.activate_site_publication(text,jsonb,jsonb)', 'execute') as anon_write
from poll_data.site_publication_pointer p
join poll_data.site_publications s using (publication_id)
where p.country = 'IT'
  and p.bundle_id = '00cdabc33c879863c7ca9ff02578ea2434d509869dc6c3b75123ffbcdc1ee5be';

-- Match these two columns by deposit with poll-rectifications.json.
with active as (
  select s.payload
  from poll_data.site_publication_pointer p
  join poll_data.site_publications s using (publication_id)
  where p.country = 'IT'
    and p.bundle_id = '00cdabc33c879863c7ca9ff02578ea2434d509869dc6c3b75123ffbcdc1ee5be'
), published as (
  select q->>'documentId' as id, q->>'fieldworkEnd' as fieldwork_end
  from active cross join lateral jsonb_array_elements(payload#>'{history,polls}') q
), original as (
  select q->>'documentId' as id, q->>'fieldworkEnd' as fieldwork_end
  from jsonb_array_elements(public.site_polling_data()#>'{history,polls}') q
)
select published.id, published.fieldwork_end as published_date,
       original.fieldwork_end as legacy_date
from published
left join original using (id)
order by published.id::integer;
