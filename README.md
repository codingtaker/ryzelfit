# RYZELFit

[![CI/CD](https://github.com/codingtaker/ryzelfit/actions/workflows/ci.yml/badge.svg)](https://github.com/codingtaker/ryzelfit/actions/workflows/ci.yml)

Application web installable (PWA) de défis de sport entre amis : quêtes du jour, coach IA, preuve vidéo, validation par un ami, versus, raids, XP et rangs.

Next.js 16, TypeScript, Tailwind CSS 4, Supabase.

## Installation

Il faut Node.js 20.9 ou plus récent et un projet [Supabase](https://supabase.com).

1. Installe les dépendances : `npm install`
2. Crée les tables. Dans Supabase, ouvre **SQL Editor** et exécute les douze fichiers de `supabase/migrations`, dans l'ordre. Avec la CLI : `npx supabase link` puis `npx supabase db push --remote`.
3. Copie `.env.example` vers `.env.local` et remplis les clés Supabase, puis `CRON_SECRET`.
4. Dans Supabase, **Authentication > URL Configuration** : mets `http://localhost:3000` en Site URL et ajoute `http://localhost:3000/auth/callback**` aux Redirect URLs. Après la mise en ligne, mets l'adresse publique en Site URL (`https://ryzelfit.vercel.app`) et ajoute `https://ryzelfit.vercel.app/auth/callback**` aux Redirect URLs. Sans cela, Supabase remplace l'adresse de retour et casse les liens des e-mails.
5. Lance l'application : `npm run dev`, puis ouvre http://localhost:3000

### Connexion Google

1. Dans Google Cloud Console, crée un identifiant OAuth de type « Application Web ».
2. Ajoute l'URI de redirection `https://<ton-projet>.supabase.co/auth/v1/callback`.
3. Colle l'identifiant et le secret dans Supabase, **Authentication > Providers > Google**.

### Tester sur un téléphone

Les navigateurs n'ouvrent la caméra qu'en HTTPS (ou sur `localhost`). Sur téléphone, passe donc par la version en ligne.

## Mise en ligne sur Vercel

Crée un projet Vercel et ajoute-lui les variables de `.env.example`. `vercel.json` lance chaque nuit `/api/cron/nuit`, qui valide les preuves sans réponse depuis 24 h, clôt les versus finis et efface les vidéos jugées depuis plus de 24 h et prépare les semaines du coach IA.

### E-mails, sans nom de domaine

L'envoi intégré à Supabase n'écrit qu'aux membres de ton organisation, deux fois par heure. Une adresse Gmail le remplace gratuitement.

1. Crée une adresse Gmail réservée à l'application : les joueurs la verront. Active la validation en deux étapes, puis crée un mot de passe d'application sur https://myaccount.google.com/apppasswords
2. Dans Supabase, **Authentication > Email > SMTP Settings**, active le SMTP : hôte `smtp.gmail.com`, port `465`, utilisateur et expéditeur : l'adresse Gmail, nom `RYZELFit`, mot de passe : celui de l'application, sans espaces.
3. Une fois ce code en ligne, dans **Authentication > Email > Templates**, colle `supabase/templates/confirmation.html` dans « Confirm signup » (objet : « Confirme ton adresse RYZELFit ») et `recovery.html` dans « Reset password » (objet : « Nouveau mot de passe RYZELFit »).

Ces liens passent par `/auth/callback`, qui doit figurer dans les Redirect URLs. Le mot de passe d'application reste dans Supabase : ni le code ni Vercel n'en ont besoin.

Avec un nom de domaine, Resend prend le relais : vérifie le domaine chez eux, puis mets hôte `smtp.resend.com`, port `465`, utilisateur `resend`, mot de passe : la clé Resend. Le reste ne change pas.

### Vérifications et déploiement automatiques

`.github/workflows/ci.yml` lance le build, les types et les tests des règles SQL (`npm test`) à chaque pull request. Sur `main`, si tout est au vert, il installe les nouvelles migrations puis publie sur Vercel. Le déploiement Git de Vercel est coupé dans `vercel.json`, pour ne jamais publier avant les migrations.

À créer dans GitHub, **Settings > Secrets and variables > Actions** :

| Nom | Type | Où le trouver |
| --- | --- | --- |
| `SUPABASE_ACCESS_TOKEN` | Secret | Supabase, Account > Access Tokens |
| `VERCEL_TOKEN` | Secret | Vercel, Account Settings > Tokens |
| `VERCEL_ORG_ID` | Variable | `.vercel/project.json`, après `npx vercel link` |
| `VERCEL_PROJECT_ID` | Variable | `.vercel/project.json`, après `npx vercel link` |

Sans `VERCEL_PROJECT_ID`, le déploiement est ignoré.

## Raids

De deux à cinq joueurs affrontent un boss pendant 3, 5 ou 7 jours. Chaque preuve validée, quête ou versus, lui retire des points de vie. Points par jour et par niveau : table `raid_levels`. Difficulté des boss : table `raid_bosses`, colonne `factor`.

## Invitations

Envoyer son lien vaut accord : la personne qui l'ouvre et appuie sur « Accepter l'invitation » devient un allié aussitôt. Un joueur refusé, retiré ou bloqué par l'hôte ne revient pas avec un ancien lien : il envoie une demande, à accepter sur la page Alliés. Un refus n'est pas annoncé et tient sept jours. Table `friend_requests`, lisible seulement par `friend_requests()`, pour ne pas révéler les refus.

## Application Android

Le dossier `android` ouvre le site en plein écran (Trusted Web Activity, généré par Bubblewrap). Une mise à jour du site n'oblige pas à renvoyer l'application sur le Play Store.

1. `powershell -ExecutionPolicy Bypass -File android\construire.ps1` crée la clé d'envoi la première fois, puis le `.aab` signé, dans `Documents\RYZELFit`. La clé et son mot de passe ne vont jamais dans Git.
2. Copier les empreintes SHA-256 dans `ANDROID_KEYS` (`lib/site.ts`) : celle de la clé d'envoi, et celle de Google (Play Console, signature d'application). Sans elles, une barre d'adresse s'affiche.
3. Avant chaque nouvel envoi, augmenter `versionCode` et `versionName` dans `android/app/build.gradle`.

Le projet a été adapté après génération (Gradle, signature, images) : ne pas lancer `bubblewrap update` sans relire les différences.

## Signalements

Le bouton « Signaler » se trouve sous chaque vidéo reçue et dans « Gérer », sur la page Alliés. À lire régulièrement : Supabase, table `reports` ; la copie de la vidéo est dans le stockage `preuves`, dossier `signalements`, pendant trente jours. Une fois traité, remplir `closed_at`. Pages publiques : `/politique`, `/conditions`, `/effacer-compte`. Adresse de contact : `lib/site.ts`.

## Vie privée

Page `/confidentialite` : joueurs bloqués et effacement du compte. Les preuves se retirent depuis le profil. La base décide (`block_player`, `withdraw_proof`, déclencheur `close_account`), le site efface les vidéos avec `SUPABASE_SECRET_KEY`, et la tâche de nuit rattrape les échecs.

## Accueil des nouveaux joueurs

- **Présentation :** quatre écrans avant la page de connexion, une seule fois par appareil (cookie `ryzelfit-intro`). Textes dans `components/intro.tsx`. On la revoit sur `/decouvrir`, ou depuis le profil.
- **En solo :** sans allié, le joueur déclare sa quête du jour faite, sans vidéo (`complete_solo`). Il gagne la moitié de l'XP, sa flamme et ses badges. Quatre quêtes par jour au maximum. Dès qu'il a un allié, il doit se filmer.
- **Premier allié :** 50 XP pour chacun des deux joueurs dont c'est le premier, une seule fois.

## Motivation

- **Coup de coude :** une fois par jour et par allié, seulement s'il n'a rien fait et que ce n'est pas son jour de repos.
- **Quête surprise :** une par semaine, à une heure tirée au sort entre 10 h et 18 h, ouverte deux heures, double XP. L'heure reste dans la table `surprises`, illisible par les joueurs. Un jour de repos la repousse au lendemain.
- **Coffre de la semaine :** cinq jours validés, du lundi au dimanche, donnent un titre ou un cadre d'emblème. Quand tout est gagné, il donne 50 XP. Pour en ajouter : table `rewards`, et un dessin dans `components/avatar.tsx` pour un cadre.
- **Retour en douceur :** après sept jours sans quête, une série légère et 30 XP de bonus.

## Hors ligne et envois coupés

- Chaque vidéo est gardée sur le téléphone (IndexedDB, `lib/outbox.ts`) jusqu'à ce que la preuve soit enregistrée. L'envoi reprend quand l'application est ouverte et que le réseau revient. La base reconnaît une vidéo déjà reçue : jamais de doublon.
- `public/sw.js` garde la page `/hors-ligne`. Elle montre les quêtes du jour déjà chargées et permet de se filmer. Aucune page de joueur n'est mise en cache.
- La règle du jour ne change pas : une vidéo envoyée après minuit est refusée, sauf second essai.
- La déconnexion efface tout cela du téléphone, après un avertissement s'il reste une vidéo.

## Preuve envoyée à plusieurs

Le joueur choisit un ou plusieurs alliés, ou tous d'un coup. Les juges et leurs réponses sont dans `proof_judges`.

- Tous doivent valider ; un seul refus refuse la preuve. Sans réponse sous 24 heures, elle est acceptée.
- « Les défier » envoie aussi la même quête aux juges, pour le jour même (cinq quêtes ajoutées au maximum par joueur).

## Guide des exercices

`/guide` explique chaque exercice : à quoi il sert, les étapes en images, les erreurs à éviter et une version plus facile. Les textes et les positions sont dans `lib/guide.ts`. Les images sont dessinées à partir d'angles (`lib/figure.ts`, `components/figure.tsx`) : aucun fichier à télécharger, aucun droit d'auteur. Un exercice ajouté au catalogue doit recevoir son guide, un test le vérifie.

## Défi du mois

`/evenement` propose un défi de calisthénie par mois, ouvert à tous. Une ou deux séances validées (`sessions`) ouvrent l'étape suivante, avec un jour de repos entre deux séances. Le classement montre le pseudo, l'emblème, l'XP et l'étape de chaque participant, jamais les vidéos. Une séance faite sans allié rapporte la moitié de l'XP et s'affiche comme non vérifiée.

Janvier à avril 2027 sont prêts. Pour en ajouter un, insère une ligne dans `events` et ses étapes dans `event_steps`, dans une nouvelle migration (modèle : `20270102000022_evenements.sql`). Deux défis ne doivent pas se chevaucher, un test le vérifie.

## Objectifs des versus

L'auteur du défi fixe l'objectif : le même pour les deux, ou un chacun. L'application propose celui du niveau (table `exercise_goals`). L'adversaire le voit avant d'accepter.

## Saisons

Un classement par mois entre alliés, remis à zéro le 1er. Première saison : janvier 2027 (`private.first_season()`).

- Le mois se compte en UTC pour tous. L'XP compte le jour où la preuve est validée.
- À la fin du mois, le résultat est figé dans `season_results`, à la première visite ou par la tâche de nuit : podium, et badge de régularité à partir de 12 jours actifs.
- L'XP totale et le rang ne bougent pas.
- Une notification annonce la place ou le badge dans les trois jours, si le joueur ne les a pas encore vus.

## Coach visuel (essai)

Pendant le film, un squelette vert ou rouge juge les squats, les fentes, les pompes et le gainage. Il est actif par défaut, sauf refus du joueur ou économiseur de données. Il conseille ; l'allié garde le dernier mot.

- L'analyse se fait sur le téléphone avec MediaPipe : aucune image ne part ailleurs, et rien n'est gravé dans la vidéo.
- Règles et seuils : `lib/pose.ts`. Affichage : `components/coach-overlay.tsx`.
- Moteur : `public/pose/v1`, gardé un an par le téléphone. Pour le changer ou mettre MediaPipe à jour, crée un dossier `v2` et remplace `v1` dans le code. `scripts/pose.mjs` y copie la bibliothèque avant chaque build.
- Un bip clair salue une bonne répétition, un bip grave signale une faute. Le film est muet : ils ne s'y entendent pas.
- Téléphone lent : le coach prévient et continue. Trop lent, moteur absent ou caméra illisible : il le dit et se coupe, la vidéo continue.

## Coach IA

Le coach compose une semaine de quêtes avec [Rodium AI](https://www.rodiumai.io/docs), service prépayé. Pour l'activer, remplis `RODIUM_API_KEY` et `SUPABASE_SECRET_KEY`. `RODIUM_MODEL` change de modèle ; il doit accepter les réponses JSON.

- Chaque joueur l'active lui-même. Sans son accord, rien n'est envoyé. Le pseudo et l'e-mail ne le sont jamais.
- La base vérifie chaque réponse : exercices du catalogue, volume limité par niveau (`exercise_limits`), au moins un repos. Sinon, le programme type reste en place.
- Un appel par joueur et par semaine au maximum. Un appel refusé par le service, donc non facturé, peut être relancé.

## Notifications

La base choisit qui prévenir : preuve à valider, défi reçu, et des rappels tant que la journée n'est pas faite. Cinq messages par jour et par joueur au maximum, dont deux gardés pour le soir, et rien pendant les heures calmes.

| Moment | Rappel |
| --- | --- |
| Matin | Quêtes prêtes, ou flamme éteinte la veille, ou joker utilisé |
| Heure habituelle du joueur (17 h par défaut) | « C'est l'heure de ta quête », ou les alliés qui ont déjà joué |
| 19 h | Flamme en danger, ou invitation à en allumer une |
| Dernière heure avant les heures calmes | Dernière alerte pour la flamme |
| 4, 6, 9, 14, 21 et 30 jours d'absence | Relance, puis silence |

La page Notifications affiche l'heure du dernier passage des rappels. Si elle date de plus d'une heure, regarde `cron.job_run_details` et `net._http_response` dans Supabase.

1. Crée les deux clés : `npx web-push generate-vapid-keys`.
2. Mets-les dans `VAPID_PUBLIC_KEY` et `VAPID_PRIVATE_KEY`, avec `SUPABASE_SECRET_KEY`. Sans elles, les notifications restent coupées.

À la première entrée dans le jeu, une fenêtre propose de les activer (`PushInvite`) ; après « Plus tard », elle revient trois jours après, trois fois au maximum.

Les preuves, les défis et les quêtes d'un allié partent tout de suite. Pour le reste, la base réveille `/api/cron/notifications` toutes les 15 minutes (extensions `pg_cron` et `pg_net`, activées par la migration). Si le domaine change, corrige l'adresse dans **SQL Editor** : `update private.scheduler set url = 'https://…/api/cron/notifications';`

Sur iPhone, il faut iOS 16.4 et l'application installée sur l'écran d'accueil.

## Où se trouve quoi

| Dossier | Contenu |
| --- | --- |
| `supabase/migrations` | Tables, droits et règles du jeu |
| `tests` | Tests des règles, sur une base Postgres en mémoire |
| `app/actions.ts` | Actions du joueur, appelées par les écrans |
| `app/(jeu)` | Quêtes, création, alliés, profil |
| `app/(jeu)/arene` | Versus (défis, scores, preuves à juger) et raids (équipe, boss) |
| `app/(jeu)/coach` | Semaine en cours, coach IA, douleurs signalées |
| `lib/coach.ts` | Appel à Rodium AI et consignes données au coach |
| `lib/push.ts`, `public/sw.js` | Textes et envoi des notifications, affichage sur l'appareil |
| `app/filmer` | Caméra, relecture, envoi |
| `lib/game.ts` | Rangs, niveaux, badges, textes communs |

Les joueurs n'écrivent jamais directement dans les tables : tout passe par des fonctions SQL qui vérifient les règles. Pour changer un gain d'XP ou un délai, modifie ces fonctions dans une nouvelle migration.
# ryzelfit
