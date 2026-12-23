-- Catalogue d'exercices et programmes types (jours 3 et 7 : repos).
insert into public.exercises (id, name, unit, instruction) values
  ('squats', 'Squats', 'reps', 'Pieds largeur d''épaules, descends comme pour t''asseoir, talons au sol.'),
  ('squats_sautes', 'Squats sautés', 'reps', 'Descends en squat, saute, et amortis en pliant les genoux.'),
  ('pompes_genoux', 'Pompes sur les genoux', 'reps', 'Genoux au sol, dos droit, poitrine près du sol.'),
  ('pompes', 'Pompes', 'reps', 'Corps gainé de la tête aux pieds, coudes près du corps.'),
  ('pompes_declinees', 'Pompes déclinées', 'reps', 'Pieds surélevés sur une marche stable, dos droit.'),
  ('gainage', 'Gainage', 'secondes', 'Sur les avant-bras, bassin aligné, respire sans bloquer.'),
  ('gainage_lateral', 'Gainage latéral', 'secondes', 'Sur un avant-bras, change de côté à chaque série.'),
  ('fentes', 'Fentes', 'reps', 'Un grand pas, genou arrière vers le sol. Compte les deux jambes.'),
  ('montees_genoux', 'Montées de genoux', 'reps', 'Sur place, genoux à hauteur de hanches, appuis légers.'),
  ('mountain_climbers', 'Mountain climbers', 'reps', 'En position de pompe, ramène un genou puis l''autre.'),
  ('burpees', 'Burpees', 'reps', 'Squat, planche, retour, saut. Garde un rythme régulier.'),
  ('marche', 'Marche rapide', 'minutes', 'Marche assez vite pour être légèrement essoufflé.'),
  ('course', 'Course', 'minutes', 'Une allure où tu peux encore parler.'),
  ('etirements', 'Étirements', 'minutes', 'Tiens chaque position 30 secondes, sans douleur.');

insert into public.program_templates (level, day, position, exercise_id, sets, target) values
  ('debutant', 1, 1, 'squats', 2, 8), ('debutant', 1, 2, 'pompes_genoux', 2, 5), ('debutant', 1, 3, 'gainage', 2, 15),
  ('debutant', 2, 1, 'marche', 1, 15), ('debutant', 2, 2, 'montees_genoux', 2, 10), ('debutant', 2, 3, 'etirements', 1, 5),
  ('debutant', 4, 1, 'squats', 2, 10), ('debutant', 4, 2, 'pompes_genoux', 2, 6), ('debutant', 4, 3, 'gainage', 2, 20),
  ('debutant', 5, 1, 'marche', 1, 20), ('debutant', 5, 2, 'fentes', 2, 8), ('debutant', 5, 3, 'etirements', 1, 5),
  ('debutant', 6, 1, 'squats', 3, 8), ('debutant', 6, 2, 'pompes_genoux', 3, 5), ('debutant', 6, 3, 'gainage', 2, 20),

  ('intermediaire', 1, 1, 'squats', 3, 15), ('intermediaire', 1, 2, 'pompes', 3, 10), ('intermediaire', 1, 3, 'gainage', 3, 30),
  ('intermediaire', 2, 1, 'course', 1, 15), ('intermediaire', 2, 2, 'mountain_climbers', 3, 20), ('intermediaire', 2, 3, 'etirements', 1, 8),
  ('intermediaire', 4, 1, 'fentes', 3, 12), ('intermediaire', 4, 2, 'pompes', 3, 12), ('intermediaire', 4, 3, 'gainage_lateral', 2, 25),
  ('intermediaire', 5, 1, 'course', 1, 20), ('intermediaire', 5, 2, 'montees_genoux', 3, 30), ('intermediaire', 5, 3, 'etirements', 1, 8),
  ('intermediaire', 6, 1, 'squats_sautes', 3, 10), ('intermediaire', 6, 2, 'burpees', 3, 6), ('intermediaire', 6, 3, 'gainage', 3, 40),

  ('avance', 1, 1, 'squats_sautes', 4, 15), ('avance', 1, 2, 'pompes', 4, 20), ('avance', 1, 3, 'gainage', 3, 60),
  ('avance', 2, 1, 'course', 1, 30), ('avance', 2, 2, 'mountain_climbers', 4, 40), ('avance', 2, 3, 'etirements', 1, 10),
  ('avance', 4, 1, 'fentes', 4, 20), ('avance', 4, 2, 'pompes_declinees', 4, 15), ('avance', 4, 3, 'gainage_lateral', 4, 40),
  ('avance', 5, 1, 'course', 1, 35), ('avance', 5, 2, 'burpees', 4, 12), ('avance', 5, 3, 'etirements', 1, 10),
  ('avance', 6, 1, 'squats', 4, 25), ('avance', 6, 2, 'pompes', 5, 18), ('avance', 6, 3, 'gainage', 4, 60);
