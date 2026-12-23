# RYZELFit

Application web installable (PWA) de défis de sport entre amis : quêtes du jour, preuve vidéo, validation par un ami, versus, XP et rangs.

Next.js 16, TypeScript, Tailwind CSS 4, Supabase.

## Installation

Il faut Node.js 20.9 ou plus récent et un projet [Supabase](https://supabase.com).

1. Installe les dépendances : `npm install`
2. Crée les tables. Dans Supabase, ouvre **SQL Editor** et exécute les quatre fichiers de `supabase/migrations`, dans l'ordre. Avec la CLI : `npx supabase link` puis `npx supabase db push`.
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

Importe le dépôt et ajoute les quatre variables de `.env.example`. `vercel.json` lance chaque nuit `/api/cron/nuit`, qui valide les preuves sans réponse depuis 24 h, clôt les versus finis et efface les vidéos jugées depuis plus de 24 h.

L'envoi d'e-mails intégré à Supabase est très limité. Avant d'ouvrir à d'autres joueurs, branche un service SMTP.

## Où se trouve quoi

| Dossier | Contenu |
| --- | --- |
| `supabase/migrations` | Tables, droits et règles du jeu |
| `app/actions.ts` | Actions du joueur, appelées par les écrans |
| `app/(jeu)` | Quêtes, création, alliés, profil |
| `app/(jeu)/arene` | Versus : défis, scores, preuves à juger |
| `app/filmer` | Caméra, relecture, envoi |
| `lib/game.ts` | Rangs, niveaux, badges, textes communs |

Les joueurs n'écrivent jamais directement dans les tables : tout passe par des fonctions SQL qui vérifient les règles. Pour changer un gain d'XP ou un délai, modifie ces fonctions dans une nouvelle migration.
# ryzelfit
