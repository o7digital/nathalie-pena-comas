# Nathalie Peña-Comas — El arte de sentir

Site artistique en 11 langues, réalisée à partir du prototype fourni. Astro 5, TypeScript, CSS et JavaScript natifs ; rendu statique avec [classement quotidien de l’agenda sur Vercel](cms/studio/README.md#agenda-et-archive-des-prestations). Aucun portrait généré, aucune adresse de contact inventée.

## Installation et prévisualisation

Node.js 22.12+ recommandé (validé avec Node 24).

```sh
npm ci
npm run dev
```

Ouvrir `http://localhost:4321/es/` ou `/en/`. La racine redirige vers l’espagnol. Les langues sont rendues au build et fonctionnent sans JavaScript.

```sh
npm run check
npm run build
npm run preview
npm test
```

Les tests utilisent Google Chrome installé sur le Mac. Sans Chrome : `npx playwright install chromium` puis `PLAYWRIGHT_CHANNEL=chromium npm test`. Pour tester une URL déployée : `TEST_BASE_URL=https://votre-domaine npm test`.

## Organisation

- `src/components/` : header, hero, musique, biographie, vidéos, plateformes, contact, footer et dialogues.
- `src/data/translations.ts` : textes des 11 langues, rendus côté serveur ; HTML limité aux textes éditoriaux internes.
- `src/data/music.ts` : métadonnées vérifiées pour les données structurées.
- `src/layouts/Base.astro` : SEO localisé, canonical, hreflang, Open Graph, MusicGroup et MusicRecording.
- `src/scripts/interactions.ts` : menu mobile, header au scroll, animations, lecteur vidéo et consentement.
- `src/styles/global.css` : direction artistique du prototype et améliorations responsive/accessibilité.
- `src/assets/` : captures vidéo et pochettes officielles, optimisées en WebP par Astro.
- `public/fonts/` : polices Italiana et Manrope servies localement (Google Fonts, licences SIL Open Font License dans ce dossier).

## Contenus vérifiés le 13 octobre 2026

- **Quinto Elemento: Tierra** : titre confirmé par les métadonnées de la [playlist fournie](https://www.youtube.com/playlist?list=OLAK5uy_mHA1R3O-jgMZLvy-NHTHpQBcDJ70HBQHk). Le projet est présenté sans nombre de pistes, durée ou autres informations non confirmées. Le lancement du 13 octobre est annoncé dans [cette publication](https://www.10noticias.com.do/cultura/el-quinto-elemento-de-nathalie-pena-comas-esta-en-su-voz/), mais la page n’affiche pas de date non confirmée par la plateforme.
- **Sombras Nada Más** : single, 4 septembre 2026, 3:51, confirmé sur [Apple Music](https://music.apple.com/us/album/sombras-nada-m%C3%A1s-single/6808254287).
- **Esclavo y Amo** : single, 19 juin 2026, 3:32, confirmé sur [Apple Music](https://music.apple.com/us/album/esclavo-y-amo/6781307613?i=6781307624). L’oEmbed Spotify confirme que le [lien fourni](https://open.spotify.com/track/4BE0KqF21ot4HCBzuWR6aA) correspond à ce titre.
- Biographie : [site officiel](https://www.nathaliepenacomas.net/bio), formation à Vienne, nomination Latin Grammy pour Alta Gracia, Musikverein, théâtre à Los Angeles, ambassadrice culturelle depuis 2019.
- Contact professionnel : [page officielle](https://www.nathaliepenacomas.net/contact). Presse : [URL officielle réelle](https://www.nathaliepenacomas.net/about-3).
- Hero et biographie : images issues des deux vidéos fournies, pas de portrait de presse présenté comme autorisé. Cartes musicales : véritables pochettes Apple Music et Spotify. Les images restent la propriété de leurs ayants droit.

## Déploiement Vercel

Le dépôt est connecté au projet Vercel `nathalie-pena-comas`, scope `olivier-steineur`.

```sh
vercel link --project nathalie-pena-comas --scope olivier-steineur
vercel --yes
```

`vercel.json` définit le build Astro, la sortie `dist`, la redirection ES et des en-têtes de sécurité. En cas de domaine personnalisé, définir `PUBLIC_SITE_URL` dans Vercel puis redéployer pour actualiser canonical, Open Graph, robots et sitemap. Aucune configuration DNS du domaine existant de l’artiste n’est modifiée.

Le travail courant reste sur `dev` et ses previews. Toute publication en production demande une instruction explicite ; voir `AGENTS.md`.

## Domaine officiel et référencement

Le domaine principal configuré dans Vercel est **https://www.nathaliepenacomas.net** ; `nathaliepenacomas.net` y redirige en HTTPS avec un statut 308. Cette origine est la valeur par défaut du build et de `.env.example`. Une éventuelle variable `PUBLIC_SITE_URL` doit rester cohérente avec ce domaine. Les canonicals, les 11 variantes `hreflang` et `x-default`, le sitemap, robots.txt, les liens source des CV et les aperçus sociaux utilisent cette origine.

Les anciennes routes Wix (`/bio`, `/schedule`, `/contact`, `/latest`, `/recordings`, `/about-3`, etc., avec ou sans slash final) redirigent définitivement vers leurs sections équivalentes en anglais, langue des anciennes pages. L'ancien alias public `nathalie-pena-comas.vercel.app` redirige vers le domaine officiel ; cette règle cible exactement cet hôte et laisse les previews accessibles. Ces règles nécessitent un déploiement Vercel : le serveur Astro local ne les applique pas.

Les pages publiques décrivent l'artiste, le site et la page avec les types JSON-LD Person, WebSite et WebPage. Les deux singles conservent leurs MusicRecording. L'image de partage JPEG est fournie en 1200 × 630. Les pages de confidentialité ont une description distincte de l'accueil. Les CV imprimables restent `noindex`, et les ressources JSON de travail reçoivent un en-tête `X-Robots-Tag: noindex, nofollow`.

Contrôle initial du **28 novembre 2026** : les 33 pages localisées (accueil, confidentialité et CV), 37 ressources/cibles internes, le HTTPS et la redirection vers `www` répondent correctement. Les deux défauts relevés en production sont l'ancienne origine Vercel dans les métadonnées/sitemap et les anciennes routes Wix en 404. Les corrections sont préparées sur `dev` ; elles ne prennent effet sur le domaine officiel qu'après publication explicitement autorisée. Les previews Vercel doivent conserver leur en-tête `noindex`.

Vérification : `PLAYWRIGHT_BROWSER=firefox npm test` (y compris `tests/seo.spec.ts`). Pour une preview déployée, définir `TEST_BASE_URL`. Le contrôle des liens de redirection doit aussi porter sur les réponses HTTP 308 de la preview. Les métriques de classement, l'indexation réelle et les Core Web Vitals terrain ne sont pas déduits de ces tests. L'accès GSC Wizard était bloqué par l'absence d'abonnement actif lors du contrôle ; après mise en production, vérifier la propriété Search Console du domaine et y soumettre `https://www.nathaliepenacomas.net/sitemap.xml`.

Références : [Google — versions localisées](https://developers.google.com/search/docs/specialty/international/localized-versions), [Google — migration et correspondance des anciennes URL](https://developers.google.com/search/docs/crawling-indexing/site-move-with-url-changes).

## Nathalie Studio et Directus

Le Studio propose une [aide interactive en espagnol](https://studio-dev-4236.up.railway.app/#guide) et un [manuel PDF illustré complet](cms/studio/docs/Guia-Nathalie-Studio-ES.pdf). Les champs SEO rouges se déverrouillent pendant 15 minutes avec une clé SEO distincte, réservée à Nathalie et à l'administrateur désigné. Configuration, remise privée de la clé et validation : [guide technique Studio](cms/studio/README.md).

Le CMS de développement fonctionne sur Railway, avec PostgreSQL et un volume persistant pour les médias. La preview Vercel de `dev` lit les fiches publiées lors du build et conserve les images sur Vercel. La production reste indépendante du CMS. Accès, édition, bouton de mise à jour de la preview, sauvegardes et migration future vers VPS3 : [guide CMS](cms/README.md).

Les photos du CMS sont téléchargées une seule fois par image au build, puis déclinées localement en WebP de 160 à 2 560 pixels, sans agrandir les originaux plus petits. Le navigateur choisit la taille selon l’écran et sa densité grâce à `srcset` et `sizes`. Le portrait d’accueil et son préchargement utilisent les mêmes tailles ; la galerie conserve la grande version pour l’ouverture plein écran. Vérification des fichiers générés : `npm run test:images`.

Le pied de page présente quinze expressions en texte simple, séparées par des points médians et centrées sous le copyright, selon la présentation de Jean Louis David. Les trois paragraphes compacts sont visibles sans JavaScript, sans liens ni titres supplémentaires. `src/data/footer-discovery.ts` définit leur regroupement ; `src/data/footer-discovery-copy.json` contient les onze adaptations linguistiques, conservées dans les champs `footer:*` du Studio. Les expressions portent sur Quinto Elemento: Tierra, le concert du 7 avril 2027, les chansons de l’EP, la soprano dominicaine, la musique sacrée et Spirituosi ; les informations datées doivent évoluer avec la programmation. Cette présentation ne garantit aucune position Google. Les tests `footer-discovery.spec.ts` vérifient les 33 pages avec pied de page (accueil, concert et confidentialité), le texte sans liens, les langues, le rendu mobile et les annotations du Studio. Les anciennes valeurs et révisions des quatre titres retirés restent dans Directus ; cette modification ne supprime aucune donnée du CMS.

[Nathalie Studio](https://studio-dev-4236.up.railway.app) fournit l'interface éditoriale dans l'ordre des sections du site, avec leurs textes et médias, ainsi que la confidentialité. Les 190 textes fixes sont préremplis et les champs éditables sont signalés en vert. Chaque rubrique propose un bouton de traduction et les liens vers les onze versions du site. L'espagnol est la source : les modifications sont traduites automatiquement dans les dix autres langues à l'enregistrement, puis stockées dans Directus. La route `/admin/` de la preview y conduit via `PUBLIC_STUDIO_URL`. L'espace ARM est relié au tenant Nathalie dans O7 Pulse ; l'administrateur provisoire y accède depuis sa session Studio. La souscription inclut 12 mois et son renouvellement reste à configurer. Le service est documenté dans [le guide Studio](cms/studio/README.md).

## Mesure et confidentialité

Le conteneur **Google Tag Manager `GTM-WDLCXMQF`** est configuré par défaut sur les 11 accueils et leurs pages de confidentialité. `PUBLIC_GTM_CONTAINER_ID` permet de le remplacer ou de le désactiver avec une valeur vide. Son script asynchrone `https://www.googletagmanager.com/gtm.js?id=GTM-WDLCXMQF` est chargé une seule fois par page, après accord à la mesure d'audience. La file `window.dataLayer` existante est conservée ; l'initialisation `gtag('js', …)` et l'événement `gtm.js` avec `gtm.start` sont ajoutés dans l'ordre. Aucun script ni iframe Google n'est chargé avant consentement, après refus, ou avec le seul accord publicitaire.

Les quatre états Google Consent Mode v2 (`analytics_storage`, `ad_storage`, `ad_user_data`, `ad_personalization`) sont refusés par défaut puis reflètent séparément les deux choix du visiteur. `site_consent_update` expose ces états au conteneur. Les modèles de consentement dans GTM doivent utiliser les API de consentement Tag Manager ; les balises tierces doivent avoir leurs contrôles supplémentaires adaptés à leur catégorie. L'installation du conteneur ne crée pas de propriété GA4, ne publie pas ses balises et ne vérifie pas leur configuration interne. Références : [Google — initialisation de la data layer](https://developers.google.com/tag-platform/tag-manager/datalayer), [Google — consentement](https://developers.google.com/tag-platform/security/guides/consent).

`PUBLIC_GA_MEASUREMENT_ID` reste un chemin direct de repli lorsque GTM est désactivé ; il n'est pas chargé en parallèle de GTM. `PUBLIC_META_PIXEL_ID` reste soumis à l'accord publicitaire : laisser cette variable vide si le même Pixel est déjà déployé dans GTM. Aucun consentement n'est précoché. Accepter, refuser et personnaliser sont disponibles ; retrait via le footer ou les pages de confidentialité. Le retrait supprime les cookies de la catégorie révoquée et recharge la page avec le choix enregistré. Choix conservé 180 jours dans le navigateur ; stockage bloqué géré sans casser le site.

GTM reçoit l'événement `music_platform_click` dans la data layer, avec `platform`, `destination`, `language`, `section`, uniquement après accord analytique. Configurer dans GTM le déclencheur d'événement personnalisé et sa balise GA4 correspondante pour le transmettre à la propriété voulue. Le chemin GA4 direct utilise le même nom et les mêmes paramètres. Meta reçoit `MusicPlatformClick` uniquement avec consentement publicitaire. Les paramètres UTM entrants restent disponibles pour la mesure de campagne des fournisseurs. Les pixels ne sont jamais utilisés comme prérequis aux liens musicaux.

Validation ciblée : `PLAYWRIGHT_BROWSER=firefox npx playwright test tests/gtm.spec.ts`. Les requêtes Google sont simulées pour vérifier refus/accord/retrait, chargement unique, reprise des préférences, absence de double installation GA4 et événements musicaux. Le DNS local renvoyait `0.0.0.0` pour `www.googletagmanager.com` lors de l'intégration du 28 novembre 2026 : la réception réelle par Google et l'état de publication du conteneur restent à vérifier dans Tag Assistant depuis une connexion qui autorise ce domaine.

L’accueil lance la vidéo YouTube « Sombras Nada Más » (`HbRmwVkSP8Q`) sans son, à partir de 0:15, pour quarante-cinq secondes de lecture effective (jusqu’à 1:00 dans la vidéo). Les pauses, le chargement et la mise en mémoire tampon ne sont pas décomptés. Après ces quarante-cinq secondes, le portrait et l’album alternent toutes les cinq secondes. Le lecteur utilise `youtube-nocookie.com`, `start=15`, `end=60`, `mute=1` et `playsinline=1`. Le bouton « Activar sonido / Silenciar » affiche explicitement OFF/ON et permet de contrôler le son pendant la vidéo ; chaque nouvelle lecture commence sans son. La vidéo conserve son cadrage sur ordinateur et mobile. Les commandes permettent de passer aux photos, revoir la vidéo ou suspendre la séquence ; elle se met aussi en pause hors écran, dans un onglet masqué ou pendant un dialogue. En cas de blocage du chargement ou de la mise en mémoire tampon de YouTube pendant huit secondes, le diaporama prend le relais. Ce délai est suspendu quand la lecture est en pause, hors écran, dans un onglet masqué ou derrière une fenêtre de dialogue, notamment les préférences de confidentialité de la première visite. L’intro automatique est désactivée avec `prefers-reduced-motion`, l’économie de données signalée par le navigateur ou un lien vers une autre section. Sans JavaScript, le portrait reste affiché.

Le bouton « Ver el vídeo completo » ouvre la vidéo complète de « Sombras Nada Más » avec son dans le dialogue existant. Les vidéos complètes ne se chargent qu’après confirmation de lecture. Un lien direct YouTube reste disponible si l’intégration est bloquée. Escape ferme le dialogue et rétablit le focus ; la fermeture supprime le lecteur. Les dialogues natifs confinent le focus clavier.

Avant d’activer de vrais identifiants publicitaires, compléter la politique avec l’identité du responsable, les contacts et les informations de conservation propres aux comptes utilisés. Les pages actuelles décrivent les fonctions livrées.

## Sécurité et limites de validation

Astro 5 est conservé conformément au brief. L’audit npm signale encore des avis concernant Astro nécessitant une migration majeure pour disparaître. La publication est statique : aucun serveur Astro, server island, View Transition ou entrée HTML non fiable ; seules des images JPEG vérifiées et locales sont optimisées au build. Les dépendances sharp/esbuild sont mises à jour par overrides. Ne pas ajouter d’optimisation distante ou de rendu serveur sans réexaminer ces avis et envisager une migration Astro.

Les tests vérifient les routes, le responsive, les images, le menu, le clavier, les embeds, le consentement, l’introduction vidéo et son repli. Hors introduction YouTube, les services tiers restent désactivés sans interaction ou consentement. Les tests simulent le lecteur pour vérifier les transitions et ses erreurs ; la lecture effective dépend de YouTube et des restrictions du navigateur. Aucun score Core Web Vitals terrain n’est revendiqué : il nécessite des mesures sur le trafic réel.

## Versions internationales

Routes : `/es/`, `/en/`, `/de/` (Autriche et Allemagne), `/fr/`, `/it/`, `/sv/`, `/hu/`, `/hr/`, `/ru/`, `/zh-TW/` (chinois traditionnel) et `/ja/`. Chaque langue dispose aussi de `/privacy/`, de métadonnées traduites et de liens hreflang dans le HTML et le sitemap. Le menu conserve la section consultée, y compris sur mobile, et fonctionne sans JavaScript.

Les traductions de démonstration sont issues d’une base automatique avec révision éditoriale ; une validation par des locuteurs natifs est recommandée avant une communication officielle. Les titres des œuvres, albums, noms propres et crédits restent dans leur forme officielle. Les textes additionnels se trouvent dans `src/data/localized.json` et le registre des langues dans `src/data/locales.ts`. Le référencement de chaque marché nécessite un travail de localisation complémentaire.

La section « À propos » présente le parcours dans un seul dossier avec six onglets accessibles au clavier et des liens directs vers les rubriques. Sans JavaScript, toutes les rubriques restent lisibles à la suite. Le bouton « Enregistrer le CV en PDF » ouvre `/{lang}/cv/?print`, une version complète qui lance l’impression du navigateur : choisir l’enregistrement en PDF. Le document A4 reprend les mêmes contenus et la même image du CMS que le site, sans navigation ni assistant. Les onze versions `/cv/` sont aussi consultables et imprimables directement, et sont exclues de l’indexation.

## Nath AI

Nath AI est le nom affiché de l’assistante. Les clés éditoriales `olivia:*`, le stockage de session et le service Olivia restent compatibles ; les anciens textes du CMS sont adaptés au nom Nath AI lors du build.

Le widget artistique est disponible sur les 11 versions et leurs pages de confidentialité. Son interface et la langue de chaque requête suivent la route actuelle. L’historique et l’identifiant visiteur sont conservés dans `sessionStorage` entre les langues ; les messages déjà reçus gardent leur langue d’origine. Une nouvelle conversation efface l’historique local et crée un nouvel identifiant, sans prétendre supprimer les données du service.

Le bouton Nath AI et le panneau flottent avec une ombre et une pastille de disponibilité. Le style reprend le thème partagé de `suitesmine-bot`. La pastille verte dépend du contrôle de santé réel du moteur ; une panne affiche l’indisponibilité. La préférence de réduction des animations est respectée.

La production, activée sur autorisation explicite le 14 novembre 2026, et la preview `dev` appellent un relais serveur sur Vercel puis la même instance **Olivia 3.6.0 dédiée à Nathalie sur le VPS**, avec les contenus complets du site et une base PostgreSQL/pgvector isolée des autres clients. Aucune clé privée n’est exposée au navigateur. Les deux cibles Vercel disposent des paramètres serveur `NATH_AI_GATEWAY_URL` et `NATH_AI_GATEWAY_KEY` ; la clé est sensible. Un changement de ces paramètres nécessite un nouveau déploiement pour être pris en compte. Tout nouveau déploiement en production reste soumis à un ordre explicite.

Les messages sont transmis uniquement après accord ; le contrôle de disponibilité ne transmet aucun message. L’historique de session et le changement de langue sont conservés. Les conversations de cette instance sont isolées de l’ancienne inbox Suitesmine ; les contacts de représentation restent accessibles. Le raccordement d’un tableau opérateur à cette nouvelle base n’est pas effectué par le widget.

Nath AI consulte les 22 pages dans les 11 langues ainsi que le calendrier complet, les 18 rôles d’opéra, les 40 œuvres de concert, les quatre albums et les deux singles. Chaque build produit une base versionnée, synchronisée automatiquement avec le VPS. Les anciennes previews ne peuvent pas rétablir un contenu dépassé ; les conversations des visiteurs ne deviennent pas des informations officielles.

Récupération du cœur 3.6, déploiement VPS, configuration Vercel, contrôles et retour arrière : [guide Nath AI](services/nath-ai/README.md).

## Écoute des albums et singles

Les liens « Écouter » de l’accueil, de la discographie, du répertoire, de la section contemporaine et de Spirituosi ouvrent le même sélecteur de plateformes. « Écouter sa voix » et Spotify dans le pied de page donnent aussi accès à l’ensemble des enregistrements. Les liens de réservation et les vidéos de performances conservent leur parcours.

Le catalogue `src/data/listening-catalog.json` réunit les destinations vérifiées, les titres et les durées des quatre albums et des deux singles. Chaque entrée garde ses sources officielles et la date de vérification : smart link Quinto Elemento, catalogues Spotify, Apple Music et Deezer. Les plateformes absentes du catalogue ne sont pas déduites. Les pochettes restent celles des albums publiés dans le CMS. Un lien d’album non reconnu conserve son ouverture externe.

La fenêtre affiche les plateformes et la liste des titres avant toute connexion aux lecteurs externes. Choisir Spotify, Apple Music, Deezer ou une vidéo/playlist YouTube charge un seul lecteur officiel ; changer de lecteur ou fermer la fenêtre retire l’iframe précédente. Amazon Music, TIDAL et iTunes restent des liens directs. La lecture, les aperçus et l’accès au catalogue sont gérés par la plateforme choisie. Les adresses d’intégration passent par une liste de domaines et de formats autorisés.

Les liens `/{lang}/#listen-quinto-elemento-tierra`, `#listen-alta-gracia`, `#listen-una-mujer`, `#listen-souvenir-latino`, `#listen-sombras-nada-mas`, `#listen-esclavo-y-amo` et `#listen-nathalie` ouvrent directement le sélecteur correspondant, sans charger de lecteur. Fermeture, Échap, retour du focus, Précédent/Suivant et affichage mobile sont couverts par `tests/listening.spec.ts`. Les boutons conservent leur destination officielle sans JavaScript. Les libellés sont localisés dans les onze langues et disponibles sous Discografía dans le Studio.
