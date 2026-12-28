# Fiche Play Store de RYZELFit

À copier dans la [Play Console](https://play.google.com/console). Les intitulés exacts des menus peuvent varier un peu.

## 1. Créer l'application

| Champ | Réponse |
| --- | --- |
| Nom de l'application | RYZELFit |
| Langue par défaut | Français (France), fr-FR |
| Application ou jeu | Application |
| Gratuite ou payante | Gratuite |

## 2. Fiche principale

**Nom** (30 caractères au maximum)

```text
RYZELFit : défis entre amis
```

**Description courte** (80 caractères au maximum)

```text
Fais tes quêtes de sport, filme-toi et fais valider tes efforts par tes amis.
```

**Description complète** (4 000 caractères au maximum)

```text
Seul, on remet à demain. Avec RYZELFit, tes amis t'attendent.

Chaque jour, tu reçois des quêtes de sport adaptées à ton niveau : squats, pompes, gainage, marche rapide et bien d'autres. Tu te filmes, un ami regarde ta vidéo et la valide. Pas de triche : un geste du jour à faire au début prouve que la vidéo est récente.

TES QUÊTES
• Un programme pour chaque jour de la semaine, avec des jours de repos
• Trois niveaux : débutant, intermédiaire et avancé
• Tes propres quêtes, pour toi ou pour un ami
• Un exercice te fait mal ? Signale-le, il est retiré de ton programme

DÉFIE TES AMIS
• Versus : un exercice, une durée, et un gage pour le perdant
• Mode équitable : chacun vise l'objectif de son niveau, un débutant peut battre un avancé
• Raids : à plusieurs, vos répétitions font tomber un boss
• Classement de la semaine entre amis

GARDE LE RYTHME
• Une flamme qui grandit avec tes jours actifs, et une flamme de duo avec chaque ami
• Des rangs de E à S, des badges, et un coffre pour cinq jours actifs dans la semaine
• Un coup de coude pour réveiller un ami qui n'a pas encore bougé
• Un retour en douceur après une pause

TES VIDÉOS RESTENT ENTRE VOUS
• Une vidéo n'est visible que par l'ami à qui tu l'envoies, et elle est enregistrée sans le son
• Elle est effacée automatiquement, au plus tard quatre jours après l'envoi
• Tu peux bloquer ou signaler un joueur, et effacer ton compte à tout moment

Il n'y a ni publicité, ni abonnement.

RYZELFit est réservée aux personnes de 16 ans et plus. Elle ne remplace pas l'avis d'un médecin et n'est pas un dispositif médical. En cas de douleur ou de problème de santé, demande conseil à un professionnel avant de t'entraîner.
```

**Images**, dans le dossier `images`

| Champ | Fichier |
| --- | --- |
| Icône de l'application | `icone-512.png` |
| Image de présentation | `banniere.png` |
| Captures d'écran de téléphone, dans l'ordre | `1-quetes.png` à `6-profil.png` |

**Vidéo** (facultative)

Le fichier `ryzelfit-promo.mp4` dure 38 secondes. Le mettre en ligne sur YouTube, puis coller son adresse `https://www.youtube.com/watch?v=…` dans le champ Vidéo.

| Réglage YouTube | Réponse |
| --- | --- |
| Titre | RYZELFit : défis de sport entre amis |
| Description | Fais tes quêtes de sport, filme-toi et fais valider tes efforts par tes amis. https://ryzelfit.vercel.app |
| Conçue pour les enfants | Non |
| Limite d'âge | Non, ne pas limiter aux plus de 18 ans |
| Visibilité | Non répertoriée, ou publique. Jamais privée |
| Autoriser l'intégration | Oui |
| Monétisation | Désactivée |

La musique est originale, calculée par `video/musique.js` : aucun droit à déclarer. Pour refaire la vidéo après un changement : `node play-store/video/creer.mjs` (il faut Chrome). Le fichier n'est pas dans Git, à cause de son poids.

**Coordonnées et catégorie**

| Champ | Réponse |
| --- | --- |
| Catégorie | Santé et remise en forme |
| Adresse e-mail | benicioallaglo@gmail.com |
| Site web | https://ryzelfit.vercel.app |
| Téléphone | Laisser vide |

## 3. Contenu de l'application

| Formulaire | Réponse |
| --- | --- |
| Règles de confidentialité | https://ryzelfit.vercel.app/politique |
| Annonces | Non, pas d'annonces |
| Public cible | 16-17 ans et 18 ans et plus. Ne cocher aucune tranche plus jeune |
| Application d'actualités | Non |
| Application gouvernementale | Non |
| Fonctionnalités financières | Aucune |
| Identifiant publicitaire | Non, l'application ne l'utilise pas |

### Accès à l'application

Choisir « une partie des fonctionnalités est limitée », car il faut un compte. Google a besoin d'un compte qui marche :

1. Créer sur le site **deux comptes de démonstration** par e-mail, pas avec Google, et confirmer chaque adresse.
2. Les rendre alliés, puis envoyer une vidéo de l'un à l'autre peu avant l'examen, pour qu'il y ait quelque chose à voir.
3. Donner l'e-mail et le mot de passe du premier compte dans la Play Console seulement. Ne pas réutiliser un vrai mot de passe.

Consigne à coller, en anglais pour l'équipe de Google :

```text
Choose the email and password sign-in, not Google. No code is needed.
The home screen shows the daily workout quests. "Me filmer" opens the camera and records a short video without sound. A friend then approves it under "Alliés".
To report a video or a player: "Alliés", then "Signaler cette vidéo" or "Gérer". To delete the account: "Profil", then "Vie privée".
```

### Applications de santé

Cocher **Activité et remise en forme** seulement. L'application n'utilise pas Health Connect et ne mesure ni rythme cardiaque, ni poids. Elle n'est pas un dispositif médical.

### Classification du contenu

Le résultat dépend des réponses suivantes :

| Question | Réponse |
| --- | --- |
| Type d'application | Réseau social ou communication si proposé, sinon « toutes les autres applications » |
| Violence, sexualité, drogues, langage grossier dans l'application | Non |
| Les utilisateurs peuvent-ils échanger ou partager du contenu ? | Oui : vidéos et petits textes, entre alliés seulement |
| Peuvent-ils bloquer ou signaler un autre utilisateur ? | Oui, les deux |
| Partage de la position | Non |
| Achats numériques, jeux d'argent | Non |

Le « gage du perdant » est un texte libre entre amis. Il n'y a ni argent, ni paiement dans l'application.

## 4. Sécurité des données

| Question générale | Réponse |
| --- | --- |
| L'application collecte-t-elle des données ? | Oui |
| Sont-elles chiffrées pendant le transfert ? | Oui |
| Création de compte | E-mail et mot de passe, et connexion Google (OAuth) |
| Page de suppression du compte | https://ryzelfit.vercel.app/effacer-compte |

Cocher ces types de données. Pour chacun : **collectée**, **non partagée**, **non éphémère**.

| Donnée | Ce que c'est | Obligatoire ? | Finalités |
| --- | --- | --- | --- |
| Nom | Nom du compte Google, si le joueur passe par Google | Facultative | Gestion du compte |
| Adresse e-mail | Compte | Obligatoire | Gestion du compte |
| Identifiants utilisateur | Pseudo et identifiant de compte | Obligatoire | Fonctionnement, gestion du compte |
| Informations de santé | Gênes physiques signalées | Facultative | Fonctionnement, personnalisation |
| Informations de remise en forme | Quêtes, résultats, niveau, objectif | Obligatoire | Fonctionnement, personnalisation |
| Photos | Photo du compte Google, reçue mais jamais affichée | Facultative | Gestion du compte |
| Vidéos | Preuves filmées, sans le son | Facultative | Fonctionnement |
| Autres contenus générés par l'utilisateur | Gages, quêtes créées, messages de signalement | Facultative | Fonctionnement, prévention des abus |
| Identifiants de l'appareil ou autres | Identifiant des notifications | Facultative | Fonctionnement |

Ne pas cocher : position, contacts, données financières, messages, fichiers audio, historique de navigation.

**Pourquoi « non partagée » :** Google ne compte pas comme un partage l'envoi à un prestataire qui traite les données pour vous (Supabase, Vercel, Rodium AI), ni l'envoi d'une vidéo à un ami par le joueur lui-même. Vérifiez dans les conditions de Rodium AI que vos données ne servent pas à ses propres besoins, par exemple à entraîner des modèles. Si c'est le cas, déclarez comme **partagées** les informations de santé et de remise en forme.

## 5. Premier envoi et test fermé

1. Dans **Tests > Test fermé**, créer une version et y déposer `RYZELFit-1.0.0.aab` (dossier `Documents\RYZELFit`). Accepter la signature d'application par Google Play.
2. Notes de version :

```text
Première version de RYZELFit : quêtes du jour, preuves en vidéo, versus, raids et flammes entre amis.
```

3. Dans la page **Signature d'application**, copier l'empreinte SHA-256 du **certificat de clé de signature d'application**. Elle est publique : il faut l'ajouter au site avant que les testeurs installent l'application, sinon une barre d'adresse s'affiche et les notifications risquent de ne pas passer par l'application.
4. Ajouter les pays des testeurs et la liste de leurs adresses Gmail.
5. Envoyer le lien d'inscription. Pour un compte personnel récent, il faut au moins 12 testeurs inscrits pendant 14 jours d'affilée avant de demander la publication.

## Sources

- [Images de la fiche](https://support.google.com/googleplay/android-developer/answer/9866151?hl=en)
- [Création de l'application et longueurs des textes](https://support.google.com/googleplay/android-developer/answer/9859152?hl=en)
- [Sécurité des données](https://support.google.com/googleplay/android-developer/answer/10787469?hl=en)
- [Déclaration des applications de santé](https://support.google.com/googleplay/android-developer/answer/14738291?hl=en)
- [Test fermé obligatoire](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en)
