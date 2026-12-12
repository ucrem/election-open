create function public.publish_admin_poll_extraction(
  p_document_id bigint,
  p_pdf_digest text,
  p_data_version text,
  p_expected text,
  p_manifest jsonb,
  p_payload jsonb,
  p_coalition_review jsonb default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  previous text;
  previous_payload jsonb;
  extraction jsonb;
  selected jsonb;
  result jsonb;
begin
  lock table poll_data.datasets in share row exclusive mode;

  select publication_id into previous
  from poll_data.site_publication_pointer
  where country = 'IT' and bundle_id = p_manifest ->> 'staticBundleId'
  for update;
  if previous is null or previous is distinct from p_expected then
    return jsonb_build_object('status', 'pointer-changed');
  end if;

  select payload into previous_payload
  from poll_data.site_publications where publication_id = previous;

  select candidate into extraction
  from jsonb_array_elements(public.admin_poll_workspace() -> 'extractions') candidate
  where candidate ->> 'documentId' = p_document_id::text
    and candidate ->> 'pdfSha256' = p_pdf_digest
    and candidate ->> 'dataVersion' = p_data_version
    and candidate ->> 'status' = 'ready';
  if not found then
    return jsonb_build_object('status', 'not-ready');
  end if;

  select poll into strict selected
  from jsonb_array_elements(p_payload #> '{history,polls}') poll
  where poll ->> 'documentId' = p_document_id::text;

  if selected - 'coalitionComposition' - 'averagePolicy'
      is distinct from (extraction -> 'poll') - 'coalitionComposition' - 'averagePolicy'
    or selected -> 'averagePolicy' is distinct from extraction -> 'averagePolicy'
    or p_payload -> 'programs' is distinct from previous_payload -> 'programs'
    or (
      select jsonb_agg(poll order by poll ->> 'documentId')
      from jsonb_array_elements(p_payload #> '{history,polls}') poll
      where poll ->> 'documentId' <> p_document_id::text
    ) is distinct from (
      select jsonb_agg(poll order by poll ->> 'documentId')
      from jsonb_array_elements(previous_payload #> '{history,polls}') poll
    )
    or (
      select jsonb_agg(id order by id)
      from jsonb_array_elements_text(p_payload -> 'currentIds') id
      where id <> p_document_id::text
    ) is distinct from (
      select jsonb_agg(id order by id)
      from jsonb_array_elements_text(previous_payload -> 'currentIds') id
    )
    or ((p_payload -> 'currentIds') @> jsonb_build_array(p_document_id))
      is distinct from (extraction ->> 'averagePolicy' = 'eligible')
  then
    raise exception 'The publication must contain only the selected poll and the active data';
  end if;

  result := public.review_and_archive_admin_national_vote_extraction(
    p_document_id, p_pdf_digest, p_data_version, true
  );
  if result ->> 'status' not in ('archived', 'already-archived') then
    return result;
  end if;

  if p_coalition_review is not null then
    if p_coalition_review -> 'composition' is distinct from selected -> 'coalitionComposition' then
      raise exception 'The verified coalition composition differs from the selected ballot';
    end if;
    perform public.save_coalition_list_review(
      p_document_id::integer,
      (selected ->> 'publishedAt')::date,
      p_coalition_review ->> 'ballotHash',
      p_coalition_review #>> '{composition,source}',
      array(select jsonb_array_elements_text(p_coalition_review #> '{composition,centreLeft}')),
      array(select jsonb_array_elements_text(p_coalition_review #> '{composition,centreRight}'))
    );
  end if;

  if not public.activate_site_publication(p_expected, p_manifest, p_payload) then
    raise exception 'The active publication changed' using errcode = '40001';
  end if;

  return jsonb_build_object('status', 'published');
end;
$$;

revoke all on function public.publish_admin_poll_extraction(bigint, text, text, text, jsonb, jsonb, jsonb)
  from public, anon, authenticated;
grant execute on function public.publish_admin_poll_extraction(bigint, text, text, text, jsonb, jsonb, jsonb)
  to service_role;
