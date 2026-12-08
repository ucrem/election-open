-- Align the seeded public card with the verified breakdown of the 2027 proposal.
-- Leave any later editorial revision, including a draft, with the editor.
do $$
declare
  original_it constant text := 'per la manovra 2027, l’obiettivo di arrivare a 6,4 miliardi di stanziamento, accompagnato da';
  revised_it constant text := 'per la manovra 2027, un aumento dei fondi di 6,4 miliardi di euro: 2,4 già previsti dalla manovra e altri 4 proposti dal PD, insieme a';
  original_en constant text := 'it calls for a €6.4 billion allocation in the 2027 budget, alongside';
  revised_en constant text := 'it proposes a €6.4 billion funding increase in the 2027 budget: €2.4 billion already in the budget and an additional €4 billion proposed by the party, alongside';
begin
  perform pg_advisory_xact_lock(hashtextextended('program-record:pd-sanita-pubblica', 0));

  insert into editorial_programs.revisions (record_id, revision, state, record)
  select record_id, 2, 'published',
    jsonb_set(
      jsonb_set(record, '{summary,it}', to_jsonb(replace(record #>> '{summary,it}', original_it, revised_it))),
      '{summary,en}', to_jsonb(replace(record #>> '{summary,en}', original_en, revised_en))
    )
  from editorial_programs.revisions as initial
  where initial.record_id = 'pd-sanita-pubblica'
    and initial.revision = 1
    and initial.state = 'published'
    and strpos(initial.record #>> '{summary,it}', original_it) > 0
    and strpos(initial.record #>> '{summary,en}', original_en) > 0
    and not exists (
      select 1 from editorial_programs.revisions as later
      where later.record_id = initial.record_id and later.revision > initial.revision
    )
  on conflict (record_id, revision) do nothing;
end;
$$;
