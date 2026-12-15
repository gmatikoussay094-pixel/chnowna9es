# DARNA CAPITAL AI Agents

Plateforme séparée de l'app « شنية نقص اليوم؟ » (non modifiée). Voir ARCHITECTURE.md.

## État réel
| Élément | État |
|---|---|
| Agent QA (Playwright, mode invité) | testé sur copie locale |
| Agents Contenu / Community / Support / Marketing / Analytics | logique testée avec un faux LLM ; jamais appelés avec OpenAI réel |
| API + tableau de bord (login, rôles, approbation, publication, audit, coûts) | testé (17 tests + E2E Playwright) avec stockage mémoire et faux Meta |
| Client Meta Graph API | testé avec faux `fetch` uniquement |
| Store PostgreSQL + schéma `db/001_init.sql` | **non testé** (pas de serveur Postgres disponible) |
| Connexion de la Page (Facebook Login, token chiffré, statut, déconnexion) | testé avec un faux Graph API ; **jamais essayé avec une vraie app Meta** |
| Groupe Facebook | **non supporté** : Meta a supprimé l'API Groups (v19, 2024). Workflow manuel prévu, pas encore codé |
| Exécution planifiée | partielle : POST /api/cron/tick (secret CRON_SECRET) fait produire des brouillons à l’agent Contenu s’il est « running » ; autres agents pas encore planifiés. Testé avec faux LLM |
| Simulation : génération de personas déterministes | testée ; pas d'interface ni de moteur d'interactions |

## Lancer en local
    cd backend
    SESSION_SECRET=<32+ caractères> ADMIN_EMAIL=... ADMIN_PASSWORD=... node src/main.js
    npm test            # tests unitaires et API
    NODE_PATH=<node_modules avec playwright> node test/dashboard.e2e.mjs

## Variables d'environnement (jamais dans le code ni côté navigateur)
SESSION_SECRET, CRON_SECRET (>=32 car.), DATABASE_URL, TOKEN_ENC_KEY (32 octets base64), OPENAI_API_KEY, OPENAI_MODEL,
OPENAI_PRICE_IN_PER_M / OPENAI_PRICE_OUT_PER_M (optionnels, pour le coût), META_GRAPH_VERSION, META_APP_ID, META_APP_SECRET, META_REDIRECT_URI (=https://<hôte>/api/fb/callback, à déclarer dans l'app Meta), META_PAGE_ID, META_SCOPES (optionnel),
ADMIN_EMAIL / ADMIN_PASSWORD (premier admin), PGSSL=disable (dev local uniquement).

## Déploiement
Le serveur est un Node HTTP classique : à héberger sur un hébergeur Node (Render, Railway, Fly…).
Un adaptateur Vercel (fonctions serverless) n'a pas été écrit. Appliquer `db/001_init.sql` sur une base vide, puis `npm i pg`.

## À faire avant tout usage réel
1. Tester le schéma et `store.pg.js` sur une base de test.
2. App Meta : permissions pages_manage_posts, pages_manage_engagement, pages_read_engagement, pages_show_list (+ messagerie si besoin) ; implémenter OAuth ; tester sur la vraie Page.
3. Test réel OpenAI avec un plafond de dépense.
4. Ajouter le cron d'exécution des agents.
