# LoL Skin Manager

Gère ta collection de skins League of Legends, estime sa valeur, et ouvre ton profil op.gg.
**État : toutes les étapes livrées — (a) collection + estimation, (b) historique Riot, (c) import LCU, (d) graphiques et skins jamais joués.**

## Lancer
```powershell
npm install
npm run dev        # serveur http://127.0.0.1:3001 + client http://localhost:5173
npm test           # tests unitaires (valorisation, mapping, import CSV)
npm run typecheck
```
Prérequis : Node 24+ (utilise `node:sqlite`). La base est `server/data/app.db`.

## Données
- Skins (prix RP, rareté, disponibilité, date, univers) : Meraki Analytics `champions.json`
  (visuels Community Dragon), mis en cache 24 h dans `server/data/`. Prix > 10 000 RP ignorés (valeur aberrante de la source).
- Skins possédés : marquage manuel, import CSV/texte, et (étape c) script LCU local.
- op.gg : liens profonds uniquement, aucun scraping.

## Estimation
Valeur catalogue = Σ RP × prix du RP. Valeur ajustée = majoration optionnelle (legacy / rare-limité / prestige,
non cumulés). « Revente » = part symbolique de la valeur ajustée — les skins ne sont pas revendables.

## Structure
`shared/` types · `server/` Fastify + SQLite · `client/` React + Vite + Tailwind · `scripts/` (étape c)

## Historique Riot (étape b)
1. Crée une clé de développement sur https://developer.riotgames.com (valable 24 h).
2. Copie `.env.example` en `.env` (à la racine) et renseigne `RIOT_API_KEY=` ; relance `npm run dev`.
3. Onglet **Historique** → « Actualiser depuis Riot » (résout le Riot ID, récupère les 20 dernières parties, rang).
Les parties sont mises en cache (jamais retéléchargées) ; requêtes limitées à 20/s et 100/2 min, avec retry sur 429.
Le skin joué n'est pas fourni par Riot : il est déduit quand un seul skin du champion est possédé.
Les liens op.gg par partie ne sont pas constructibles (identifiants propres à op.gg) : lien profil + page du champion.

## Import des skins depuis le client LoL (étape c)
Le serveur doit tourner (`npm run dev`) et le client League of Legends doit être lancé et connecté. Puis, à la racine :
```powershell
npm run lcu-import                  # ajoute les skins possédés au compte correspondant au Riot ID du client
npm run lcu-import -- --dry-run     # simulation, ne modifie rien
npm run lcu-import -- --replace     # aligne exactement la collection sur le client (retire le reste)
npm run lcu-import -- --account 2   # force le compte de l'appli (id affiché par le script en cas de doute)
npm run lcu-import -- --lockfile "D:\Jeux\League of Legends\lockfile"   # installation non standard
```
Le compte doit d'abord exister dans l'appli (« + Compte »). Les dates d'obtention du client sont conservées.
Le client n'est contacté que sur 127.0.0.1 (certificat auto-signé accepté pour cette seule adresse) ; rien ne sort de ta machine.
Les locations de skins sont ignorées ; les skins de base ne sont pas dans le catalogue et apparaissent comme « ignorés ».

## Graphiques et « Skins jamais joués » (étape d)
- Onglet **Valeur** : courbe d'évolution (un point par jour, enregistré à chaque changement de collection ou de réglage),
  anneau de répartition par rareté, top 10 des champions et des skins. Graphiques en SVG, sans dépendance.
- Onglet **Jamais joués** : skins possédés dont le champion n'apparaît dans aucune partie en cache — l'« argent dormant ».
  Fiable seulement sur les parties synchronisées (onglet Historique).
- Multi-comptes et exports CSV/JSON : disponibles depuis l'étape (a).

## Vue par champion, noms français, images
- **Collection** : une carte par champion (skins possédés / total, valeur) ; un clic ouvre ses skins avec filtres (rareté,
  disponibilité, possédés) et tris. L'adresse `#champion/<id>` permet d'utiliser le bouton « retour » du navigateur.
- Noms de champions, de skins et d'univers en **français** (Community Dragon `fr_fr`) ; images issues de la même source
  (les liens d'images de Meraki étaient cassés pour ~10 % des skins). Une image introuvable affiche l'initiale au lieu d'une icône brisée.
- Import par nom : « Champion;Nom du skin » avec le nom français affiché (ex. `Ahri;Ahri dynastique`) ; l'identifiant reste le plus sûr.

## Version en ligne (GitHub Pages)

Le site est reconstruit à chaque push sur `main` (`.github/workflows/pages.yml`, build avec `VITE_STATIC=1`).
Pas de serveur : le catalogue vient de `client/public/catalog.json` (régénéré avec `npm run export-catalog`),
et ta collection / tes souhaits / tes réglages restent dans le navigateur (localStorage, propres à chaque appareil).
Pas d'historique Riot ni d'onglet « Jamais joués » en ligne : la clé API ne doit jamais être dans un site public.
Pour transférer ta collection : « Export CSV » sur le PC, puis « Importer » sur le site.

### Importer ses skins depuis le client LoL vers le site en ligne

Lance le client League of Legends (connecté), puis sur ce PC : `npm run lcu-site`.
Le script lit ton inventaire en local (127.0.0.1) et ouvre le site avec un lien `#import=…` : le contenu après `#`
n'est jamais envoyé à un serveur, le site crée le compte (Riot ID du client) et ajoute tes skins dans le navigateur.

Sans Node ni rien d'installé (ex. PC perso Windows) : ouvre PowerShell et lance
`irm https://franck-rigault.github.io/Lol-skin-manager/import-lol.ps1 | iex` (script : `client/public/import-lol.ps1`).

### Mise à jour automatique du catalogue

`.github/workflows/refresh-catalog.yml` s'exécute chaque lundi (et à la demande : onglet **Actions → Mettre à jour le catalogue de skins → Run workflow**).
Il télécharge Meraki Analytics + Community Dragon, régénère `client/public/catalog.json` et, **seulement si quelque chose a changé**, le commite et redéploie le site.
Garde-fous : mise à jour annulée si les données françaises manquent ou si le total semble tronqué (moins de 150 champions / 1 500 skins).
En local : `npm run refresh-catalog` (n'utilise pas ta base, tout se passe dans un dossier temporaire).

### Application installable (PWA)

Le site est installable (bouton « Installer l'appli » dans l'en-tête sous Chrome / Edge / Android ; sous iPhone : Partager → « Sur l'écran d'accueil ») et s'ouvre sans réseau grâce à `client/public/sw.js` :
le code de l'appli et le catalogue sont gardés en cache (le catalogue se rafraîchit à la visite suivante). Les images des skins viennent de Community Dragon et ne sont pas gardées : hors-ligne, elles peuvent manquer.
Ta collection n'est jamais mise en cache par le service worker : elle reste dans le navigateur.

## Autres onglets

- **Duel** : compare deux champions (skins, valeur, raretés, coût pour tout acheter).
- **Simulateur** : « et si j'achète ? » — effet d'un panier de skins sur ta collection, tes succès et tes lignes (rien n'est modifié).
- **Raretés** : skins legacy / limités / rares, possédés ou manquants.
- **Sorties** : nouveautés du catalogue depuis ta dernière visite et dernières sorties. Il n'existe pas de calendrier officiel : la page se base sur le catalogue communautaire.
- **Partage** : export CSV pour Excel (séparateur `;`) et lien de consultation en lecture seule (`#view=…`, instantané, rien n'est écrit chez le destinataire).
- **Thème clair / sombre** : bouton dans l'en-tête (suit aussi la préférence du système).
- **Historique** : carte « avec / sans skin, par champion ». Riot ne fournit pas le skin joué : il est déduit quand un seul skin est possédé pour le champion.
