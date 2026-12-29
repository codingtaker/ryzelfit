-- Vidéos de deux minutes, pauses non comptées : environ 6 Mo à 400 kbit/s.
-- La marge couvre les téléphones qui dépassent le débit demandé ; l'application s'arrête à 13 Mo.
update storage.buckets set file_size_limit = 15728640 where id = 'preuves';
