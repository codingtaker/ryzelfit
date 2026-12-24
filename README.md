# RYZELFit

[![CI/CD](https://github.com/codingtaker/ryzelfit/actions/workflows/ci.yml/badge.svg)](https://github.com/codingtaker/ryzelfit/actions/workflows/ci.yml)

Application web installable (PWA) de défis de sport entre amis : quêtes du jour, coach IA, preuve vidéo, validation par un ami, versus, XP et rangs.

Next.js 16, TypeScript, Tailwind CSS 4, Supabase.

## Installation

Il faut Node.js 20.9 ou plus récent et un projet [Supabase](https://supabase.com).

1. Installe les dépendances : `npm install`
2. Crée les tables. Dans Supabase, ouvre **SQL Editor** et exécute les cinq fichiers de `supabase/migrations`, dans l'ordre. Avec la CLI : `npx supabase link` puis `npx supabase db push --remote`.
3. Copie `.env.example` vers `.env.local` et remplis les clés Supabase, puis `CRON_SECRET`.
4. Dans Supabase, **Authentication > URL Configuration** : mets `http://localhost:3000` en Site URL et ajoute `http://localhost:3000/auth/callback**` aux Redirect URLs. Fais de même avec ton domaine après la mise en ligne.
5. Lance l'application : `npm run dev`, puis ouvre http://localhost:3000

### Connexion Google

1. Dans Google Cloud Console, crée un identifiant OAuth de type « Application Web ».
2. Ajoute l'URI de redirection `https://<ton-projet>.supabase.co/auth/v1/callback`.
3. Colle l'identifiant et le secret dans Supabase, **Authentication > Providers > Google**.

### Tester sur un téléphone

Les navigateurs n'ouvrent la caméra qu'en HTTPS (ou sur `localhost`). Sur téléphone, passe donc par la version en ligne.

## Mise en ligne sur Vercel

Crée un projet Vercel et ajoute-lui les variables de `.env.example`. `vercel.json` lance chaque nuit `/api/cron/nuit`, qui valide les preuves sans réponse depuis 24 h, clôt les versus finis et efface les vidéos jugées depuis plus de 24 h et prépare les semaines du coach IA.

L'envoi d'e-mails intégré à Supabase est très limité. Avant d'ouvrir à d'autres joueurs, branche un service SMTP.

### Vérifications et déploiement automatiques

`.github/workflows/ci.yml` lance le build, les types et les tests des règles SQL (`npm test`) à chaque pull request. **Pour l'instant, c'est Vercel qui publie `main`**, sans attendre ces vérifications. Avant chaque fusion :

1. Lance `npm run build`, `npm run typecheck` et `npm test`.
2. Installe les nouvelles migrations : `npx supabase db push --remote`.

Le job `deploiement` peut prendre le relais : si tout est au vert, il installe les migrations puis publie. Pour l'activer, ajoute `"git": { "deploymentEnabled": false }` dans `vercel.json`, afin de ne pas publier deux fois. Puis, à créer dans GitHub, **Settings > Secrets and variables > Actions** :

| Nom | Type | Où le trouver |
| --- | --- | --- |
| `SUPABASE_ACCESS_TOKEN` | Secret | Supabase, Account > Access Tokens |
| `VERCEL_TOKEN` | Secret | Vercel, Account Settings > Tokens |
| `VERCEL_ORG_ID` | Variable | `.vercel/project.json`, après `npx vercel link` |
| `VERCEL_PROJECT_ID` | Variable | `.vercel/project.json`, après `npx vercel link` |
| `DEPLOIEMENT_PIPELINE` | Variable | Valeur `oui`. Sans elle, le job est ignoré |

## Coach IA

Le coach compose une semaine de quêtes avec [Rodium AI](https://www.rodiumai.io/docs), service prépayé. Pour l'activer, remplis `RODIUM_API_KEY` et `SUPABASE_SECRET_KEY`. `RODIUM_MODEL` change de modèle ; il doit accepter les réponses JSON.

- Chaque joueur l'active lui-même. Sans son accord, rien n'est envoyé. Le pseudo et l'e-mail ne le sont jamais.
- La base vérifie chaque réponse : exercices du catalogue, volume limité par niveau (`exercise_limits`), au moins un repos. Sinon, le programme type reste en place.
- Un appel par joueur et par semaine au maximum. Un appel refusé par le service, donc non facturé, peut être relancé.

## Où se trouve quoi

| Dossier | Contenu |
| --- | --- |
| `supabase/migrations` | Tables, droits et règles du jeu |
| `tests` | Tests des règles, sur une base Postgres en mémoire |
| `app/actions.ts` | Actions du joueur, appelées par les écrans |
| `app/(jeu)` | Quêtes, création, alliés, profil |
| `app/(jeu)/arene` | Versus : défis, scores, preuves à juger |
| `app/(jeu)/coach` | Semaine en cours, coach IA, douleurs signalées |
| `lib/coach.ts` | Appel à Rodium AI et consignes données au coach |
| `app/filmer` | Caméra, relecture, envoi |
| `lib/game.ts` | Rangs, niveaux, badges, textes communs |

Les joueurs n'écrivent jamais directement dans les tables : tout passe par des fonctions SQL qui vérifient les règles. Pour changer un gain d'XP ou un délai, modifie ces fonctions dans une nouvelle migration.
# ryzelfit
