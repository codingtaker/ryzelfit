-- L'auteur d'un versus fixe l'objectif de chacun ; sans choix de sa part, celui du niveau reste proposé.
-- Une quête créée depuis la liste garde le lien avec son exercice : consigne et coach visuel suivent.
-- Les anciens appels, sans les nouveaux paramètres, marchent encore.

drop function public.propose_versus(uuid, text, public.versus_mode, smallint, text);
create function public.propose_versus(
  p_opponent uuid, p_exercise text, p_mode public.versus_mode, p_days smallint, p_stake text,
  p_goal integer default null, p_rival_goal integer default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := private.require_user(); v_id uuid; v_max integer;
begin
  if p_opponent is null or not private.are_friends(v_me, p_opponent) then
    raise exception 'Tu ne peux défier qu''un allié.';
  end if;
  if (select count(*) from public.profiles where id in (v_me, p_opponent) and onboarded_at is not null) <> 2 then
    raise exception 'Ton allié n''a pas encore terminé son inscription.';
  end if;
  if not exists (select 1 from public.exercise_goals where exercise_id = p_exercise) then
    raise exception 'Cet exercice n''est pas disponible en versus.';
  end if;
  if p_days is null or p_days not in (1, 3, 7) then raise exception 'Choisis une durée : 1, 3 ou 7 jours.'; end if;
  -- Ce qu'un joueur peut faire valider : la limite d'une preuve, par jour d'effort.
  select case unit when 'reps' then 500 when 'secondes' then 3600 else 180 end * least(p_days, 5) into v_max
    from public.exercises where id = p_exercise;
  if p_goal not between 1 and v_max or p_rival_goal not between 1 and v_max then
    raise exception 'L''objectif doit être compris entre 1 et %.', v_max;
  end if;
  if char_length(trim(p_stake)) > 120 then raise exception 'Le gage doit tenir en 120 caractères.'; end if;

  -- Un seul versus ouvert par duo : c'est aussi ce qui limite l'XP à +50 par jour et par duo.
  perform pg_advisory_xact_lock(hashtextextended(least(v_me, p_opponent)::text || greatest(v_me, p_opponent)::text, 0));
  perform private.settle_versus(v_me);
  if exists (select 1 from public.challenges c where c.status in ('propose', 'en_cours')
      and private.in_challenge(c.id, v_me) and private.in_challenge(c.id, p_opponent)) then
    raise exception 'Vous avez déjà un versus ouvert ensemble. Terminez-le d''abord.';
  end if;

  insert into public.challenges (created_by, exercise_id, mode, days, stake)
    values (v_me, p_exercise, p_mode, p_days, nullif(trim(p_stake), '')) returning id into v_id;
  -- Une semaine compte cinq jours d'effort : deux jours de repos sont laissés.
  insert into public.challenge_members (challenge_id, user_id, goal)
    select v_id, p.id, coalesce(case when p.id = v_me then p_goal else p_rival_goal end, g.daily * least(p_days, 5))
    from public.profiles p join public.exercise_goals g on g.level = p.level and g.exercise_id = p_exercise
    where p.id in (v_me, p_opponent);
  return v_id;
end $$;

drop function public.create_quests(uuid[], text, smallint, smallint, public.unite, public.niveau, date[]);
create function public.create_quests(
  p_for uuid[], p_title text, p_sets smallint, p_target smallint,
  p_unit public.unite, p_level public.niveau, p_dates date[], p_exercise text default null
) returns integer
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := private.require_user(); v_user uuid; v_date date; v_count integer := 0; v_exercise public.exercises;
begin
  if p_exercise is not null then
    select * into v_exercise from public.exercises where id = p_exercise;
    if not found then raise exception 'Choisis un exercice de la liste.'; end if;
    p_title := v_exercise.name; p_unit := v_exercise.unit;
  end if;
  if coalesce(cardinality(p_for), 0) not between 1 and 30 then raise exception 'Choisis au moins un joueur.'; end if;
  if coalesce(cardinality(p_dates), 0) not between 1 and 31 then raise exception 'Choisis entre 1 et 31 dates.'; end if;
  foreach v_user in array p_for loop
    if v_user <> v_me and not private.are_friends(v_me, v_user) then
      raise exception 'Tu ne peux créer une quête que pour toi ou un ami.';
    end if;
    foreach v_date in array p_dates loop
      if v_date < private.today(v_user) or v_date > private.today(v_user) + 60 then
        raise exception 'La date doit tomber dans les 60 prochains jours.';
      end if;
      if (select count(*) from public.quests
          where user_id = v_user and quest_date = v_date and source <> 'programme') >= 5 then
        raise exception 'Cinq quêtes personnalisées au maximum par jour et par joueur.';
      end if;
      insert into public.quests (user_id, created_by, source, title, sets, target, unit, xp, quest_date, exercise_id, instruction)
        values (v_user, v_me, case when v_user = v_me then 'perso' else 'ami' end::public.quete_source,
          trim(p_title), p_sets, p_target, p_unit,
          case p_level when 'debutant' then 10 when 'intermediaire' then 20 else 30 end, v_date, v_exercise.id, v_exercise.instruction);
      v_count := v_count + 1;
    end loop;
  end loop;
  return v_count;
end $$;

revoke execute on function public.propose_versus(uuid, text, public.versus_mode, smallint, text, integer, integer),
  public.create_quests(uuid[], text, smallint, smallint, public.unite, public.niveau, date[], text) from public, anon;
grant execute on function public.propose_versus(uuid, text, public.versus_mode, smallint, text, integer, integer),
  public.create_quests(uuid[], text, smallint, smallint, public.unite, public.niveau, date[], text) to authenticated;
