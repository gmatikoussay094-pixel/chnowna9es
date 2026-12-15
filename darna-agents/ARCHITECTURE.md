# DARNA CAPITAL AI Agents — état des lieux vérifié (2026-12-15)

## Application existante (lue dans chnia9es-v7.zip, non modifiée)
- Site statique / PWA : index.html (~150 Ko), features.js, lang.js, sw.js, styles.css. Aucun framework, aucun build.
- Backend : Appwrite Cloud (fra.cloud.appwrite.io), auth email/mot de passe, 1 collection (1 document par utilisateur : userId, budget, items, customTemplates, priceHistory, updatedAt).
- Mode invité : IndexedDB uniquement, sans synchronisation.
- Hébergement : Vercel, projet `chnia9es.tn`, domaine chnia9estn.vercel.app. SSO protection active sur les URLs de déploiement.
- Dépôt GitHub : ne contient que deux archives zip, pas le code éclaté.

## Conséquences pour le plan
- Aucun serveur existant : les agents vivent dans un backend séparé (nouveau projet Vercel + Postgres).
- L'app existante n'est pas modifiée. Les agents Support/QA décrivent ses fonctions à partir de ce document, pas de l'imagination.
- L'agent Analytics/Marketing ne lit que Meta Insights, jamais les données utilisateurs d'Appwrite.

## Livré et testé
- qa-agent/run.mjs : tests Playwright en mode invité (8/8 réussis sur une copie locale servie par http.server).

## Non testé / à faire
- Tout ce qui touche Appwrite (inscription, connexion, sync) : l'environnement de test n'a pas accès à fra.cloud.appwrite.io.
- Meta Graph API : aucun token ni app Meta disponibles.
