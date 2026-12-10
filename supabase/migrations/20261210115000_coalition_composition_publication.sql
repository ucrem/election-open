create table poll_data.coalition_list_reviews (
  document_id integer not null check (document_id <> 0),
  published_at date not null,
  ballot_hash text check (ballot_hash ~ '^[0-9a-f]{64}$'),
  source text not null check (source like 'https://%'),
  centre_left text[] not null check (cardinality(centre_left) > 0),
  centre_right text[] not null check (cardinality(centre_right) > 0),
  primary key (document_id, published_at),
  check (not (centre_left && centre_right))
);

alter table poll_data.coalition_list_reviews enable row level security;

insert into poll_data.coalition_list_reviews
  (document_id, published_at, source, centre_left, centre_right)
values
  (14464, '2026-11-25', 'https://www.ilriformista.it/sondaggi-elezioni-politiche-premiati-calenda-e-il-centro-le-piazze-fanno-crescere-i-populisti-ma-le-due-coalizioni-sono-separate-da-pochi-decimi-539991/', array['Partito Democratico', 'Movimento 5 Stelle', 'Alleanza Verdi Sinistra', 'Italia Viva', 'Progetto Civico Italia', 'Più Europa'], array['Fratelli d’Italia', 'Forza Italia', 'Lega Italia Federale', 'Sud Chiama Nord - Sindaci d''Italia', 'Partito Liberaldemocratico', 'Noi Moderati']),
  (14477, '2026-11-30', 'https://tg.la7.it/sondaggi/sondaggio-politico-30-novembre-voto-30-11-2026-266694', array['P. DEMOCRATICO', 'MOV. 5 STELLE', 'VERDI-SINISTRA', 'ITALIA VIVA–C.RIF.', '+EUROPA', 'AVANTI-PSI', 'ALTRI CSX'], array['FRATELLI D''ITALIA', 'FORZA ITALIA', 'LEGA', 'NOI MODERATI', 'SINDACI D''IT.-SCN']),
  (14480, '2026-12-01', 'https://www.adnkronos.com/politica/sondaggio-politico-porta-a-porta-1-dicembre-2026_3hoW5QjjwREIsSJwLW9G9L', array['PARTITO DEMOCRATICO-PSE-SOCIALISTI & DEMOCRATICI', 'MOVIMENTO 5 STELLE-2050-#PACE', 'ALLEANZA VERDI E SINISTRA-EUROPA VERDE-SINISTRA ITALIANA', 'CASA RIFORMISTA-ITALIA VIVA-RENZI', '+EUROPA', 'PROGETTO CIVICO', 'PIU'' UNO'], array['FRATELLI D''ITALIA-GIORGIA MELONI', 'FORZA ITALIA-BERLUSCONI PRESIDENTE-PPE', 'LEGA-ITALIA FEDERALE', 'NOI MODERATI', 'SUD CHIAMA NORD']),
  (-8, '2026-12-02', 'https://www.ilriformista.it/sondaggi-il-pd-di-schlein-scende-sotto-il-20-terzo-calo-consecutivo-al-nazareno-cresce-la-sfiducia-verso-la-segretaria-540825/', array['Partito Democratico', 'Movimento 5 Stelle', 'Alleanza Verdi e Sinistra', 'Italia Viva', 'Progetto Civico Italia', '+Europa'], array['Fratelli d’Italia', 'Forza Italia', 'Lega Italia Federale', 'Sud Chiama Nord – Sindaci d’Italia', 'Partito Liberaldemocratico', 'Noi Moderati']),
  (14482, '2026-12-02', 'https://tg24.sky.it/politica/2026/12/02/sondaggio-primarie-centrosinistra-schlein-conte', array['Partito Democratico', 'Movimento 5 Stelle', 'Alleanza Verdi e Sinistra', 'Italia Viva', '+Europa', 'Altri centrosinistra'], array['Fratelli d''Italia', 'Forza Italia', 'Lega', 'Altri centrodestra']),
  (-9, '2026-12-04', 'https://www.termometropolitico.it/1635458_sondaggi-politici-tp-04-12-2026.html', array['Partito Democratico', 'Movimento 5 Stelle', 'Alleanza Verdi e Sinistra', 'Italia Viva', '+Europa', 'Rifondazione Comunista', 'Altri centrosinistra'], array['Fratelli d’Italia', 'Forza Italia', 'Lega', 'Noi Moderati', 'Altri centrodestra']),
  (-10, '2026-12-07', 'https://tg.la7.it/sondaggi/sondaggio-politico-7-dicembre-voto-07-12-2026-267023', array['Partito Democratico', 'Movimento 5 Stelle', 'Alleanza Verdi e Sinistra', 'Italia Viva – Casa Riformista', '+Europa', 'Avanti PSI', 'Altri centrosinistra'], array['Fratelli d’Italia', 'Forza Italia', 'Lega', 'Noi Moderati', 'Sindaci d’Italia – Sud chiama Nord']),
  (-7, '2026-12-08', 'https://sondaggibidimedia.com/sondaggio-emg-2-dicembre-2026/', array['Partito Democratico', 'Movimento 5 Stelle', 'Alleanza Verdi e Sinistra', 'Italia Viva', '+Europa', 'Altri centrosinistra'], array['Fratelli d’Italia', 'Forza Italia', 'Lega', 'Noi Moderati', 'Sud chiama Nord – Sindaci d’Italia', 'UDC']);

create function public.save_coalition_list_review(
  p_document_id integer,
  p_published_at date,
  p_ballot_hash text,
  p_source text,
  p_centre_left text[],
  p_centre_right text[]
)
returns void language sql security definer set search_path = ''
as $$
  insert into poll_data.coalition_list_reviews
    (document_id, published_at, ballot_hash, source, centre_left, centre_right)
  values (p_document_id, p_published_at, p_ballot_hash, p_source, p_centre_left, p_centre_right)
  on conflict (document_id, published_at) do update set
    ballot_hash = excluded.ballot_hash,
    source = excluded.source,
    centre_left = excluded.centre_left,
    centre_right = excluded.centre_right;
$$;

create function public.site_publication_candidate_with_coalitions()
returns jsonb language sql stable security definer set search_path = ''
as $$
  select public.site_publication_candidate() || jsonb_build_object(
    'coalitionReviews',
    coalesce((
      select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
        'documentId', document_id,
        'publishedAt', published_at,
        'ballotHash', ballot_hash,
        'composition', jsonb_build_object(
          'source', source,
          'centreLeft', centre_left,
          'centreRight', centre_right
        )
      )) order by document_id, published_at)
      from poll_data.coalition_list_reviews
    ), '[]'::jsonb)
  );
$$;

revoke all on function public.save_coalition_list_review(integer, date, text, text, text[], text[]),
  public.site_publication_candidate_with_coalitions() from public, anon, authenticated;
grant execute on function public.save_coalition_list_review(integer, date, text, text, text[], text[]),
  public.site_publication_candidate_with_coalitions() to service_role;
