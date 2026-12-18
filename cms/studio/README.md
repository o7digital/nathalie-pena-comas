# Nathalie Studio

Interface éditoriale dédiée, hébergée dans le service Railway `studio`, environnement `dev` du projet `nathalie-cms`. Directus conserve les contenus et médias. URL : https://studio-dev-4236.up.railway.app.

## Publication automatique des contenus

Olivier a demandé le 29 novembre 2026 que chaque sauvegarde de contenu publié lance la mise à jour du site public, affiche « Espera unos minutos y luego verifica », puis confirme « Sitio publicado » après vérification. Cette autorisation concerne les contenus gérés dans le Studio. Les changements de code restent sur `dev` et nécessitent leur propre livraison ; `main`, `main2` et les sauvegardes ne sont pas modifiés par le Studio.

Activation serveur : `STUDIO_AUTO_PUBLISH=true`, `STUDIO_VERCEL_TOKEN` (jeton dédié limité au projet `prj_DiNk3jccORF52SWmNdJDkSbptX2B`) et `STUDIO_CONTENT_TOKEN`. Le jeton se configure directement dans les variables privées Railway, jamais dans Git, le navigateur ou un PDF. La connexion OAuth de la CLI peut déployer mais refuse de créer ce jeton (« Cannot create tokens for this app », HTTP 403) ; dans ce cas, le propriétaire doit le créer dans les paramètres Vercel. Sans ces variables, le Studio conserve son mode de prévisualisation.

Initialiser la collection privée additive avec `railway run --no-local --service directus --environment dev -- node cms/studio/provision-publication.mjs`. La file persistée dans `studio_publication` reprend les publications après redémarrage. Les sauvegardes rapprochées sont regroupées ; les brouillons et les données ARM, comptes et messages n'entraînent pas de déploiement.

Le serveur reconstruit exclusivement le déploiement actuellement en production via `deploymentId`, `target: production` et `withLatestCommit: false` : une sauvegarde de contenu ne publie pas le code de travail sur `dev`. La source est résolue depuis l'alias du domaine public configuré, puis ses identifiants de projet, environnement et état READY sont vérifiés. Ne pas utiliser `project.targets.production` pour choisir la source : une tentative échouée peut y remplacer la version qui reste réellement servie, et bloquer toutes les publications suivantes. Les traductions et règles SEO sont vérifiées avant de lancer le build. Le hook de preview actualise aussi l'éditeur visuel. L'alias de branche `nathalie-pena-comas-git-dev-olivier-steineur.vercel.app` doit rester géré automatiquement : une affectation manuelle le fixe à une version et empêche son suivi. Pour rétablir ce suivi, supprimer uniquement cet alias de preview, relancer le hook de `dev`, puis vérifier sa recréation et son déplacement au build suivant.

Le build expose `/site-version.json` : empreinte des seuls contenus publiés, date du build et identifiant public du déploiement, sans texte privé ni identifiant d'accès. L'avis vert n'apparaît que lorsque Vercel annonce le build prêt **et** que le domaine officiel sert ce déploiement avec l'empreinte attendue. Une modification pendant le build reste en attente jusqu'à sa propre confirmation. Un échec, un blocage, un délai dépassé ou une ancienne version encore servie ne sont jamais présentés comme une réussite ; l'utilisateur peut relancer sans ressaisir ses contenus.

Si une sauvegarde plus récente arrive pendant un build qui échoue, est annulé, bloqué ou dépasse le délai, la file reprend automatiquement les dernières corrections. Cela couvre notamment un build qui lit les traductions et leur source de part et d'autre d'une sauvegarde. Un échec de la dernière demande conserve le bouton de reprise manuelle ; il ne déclenche pas de boucle de déploiements. Les espaces et la casse participent à l'empreinte du contenu.

Avant d'activer cette automatisation, livrer une fois le code vérifié qui génère `/site-version.json` sur le site public. Vérifications : `npm --prefix cms/studio test`, `node cms/studio/publication-browser-check.mjs` (Firefox, fournisseurs simulés), puis contrôler une publication réelle et son manifeste sur le domaine officiel. Les simulations ne modifient aucun contenu client et n'envoient aucun courrier.

## Utilisation

Utiliser les identifiants Directus existants pour le mode « Studio ». L'administrateur provisoire accède aussi à l'ARM depuis cette session.

La **[Guía de uso](https://studio-dev-4236.up.railway.app/#guide)** est intégrée au menu et au bas de la barre latérale, après connexion. Elle propose cinq parcours interactifs (photos, textes, SEO, agenda et preview), avec navigation, zones surlignées, étapes Précédent/Suivant, fermeture clavier et progression enregistrée par compte dans le navigateur. Ces parcours ne sauvegardent aucun contenu et ne déclenchent aucune publication. La recherche filtre les dix rubriques du manuel en ligne.

**Descargar manual PDF con capturas** ouvre le [manuel complet espagnol](docs/Guia-Nathalie-Studio-ES.pdf) de 41 pages, 34 chapitres et 33 figures, avec index et signets cliquables. `/api/guide.pdf` exige la session Studio et renvoie un PDF privé non indexable ; les captures et fichiers sources ne sont pas servis publiquement. Le document couvre toutes les rubriques éditoriales, photos/vidéos, langues, agenda, SEO, contacts/CSV/propositions/tâches, Olivia One, réseaux, reporting, souscription, mobile et dépannage. Les formulaires de contacts et de courriels sont vides ; aucun mot de passe ne figure dans le PDF. **Imprimir o guardar en PDF** imprime séparément le texte d'aide en ligne. Les deux guides distinguent sauvegarde CMS, mise à jour de la preview et publication ultérieure du domaine officiel par l'équipe.

Sources et génération : `docs/manual-es.json`, `docs/capture-guide.mjs` (Firefox, compte autorisé, captures en lecture seule avec refus des écritures hors authentification), `docs/build-guide.py` et `docs/requirements.txt`. `docs/capture-contact-guide.mjs` complète les captures de Mi cuenta et des formulaires web, avec le Studio dev et une prévisualisation locale sur le port 4322 ; aucun code ni message n'est envoyé. La date de révision du PDF vient du champ `updatedAt` du manuel. Installer les dépendances Python dans un environnement virtuel, puis exécuter `python docs/build-guide.py` depuis ce dossier, ou `python cms/studio/docs/build-guide.py` depuis la racine. Relire les captures et le PDF avant de remplacer la version distribuée.

## Mot de passe personnel et vérification par e-mail

`Mi cuenta` permet à Nathalie de remplacer son mot de passe provisoire ou personnel après revérification du mot de passe actuel et saisie d’un code à six chiffres envoyé à son adresse configurée. La connexion habituelle reste inchangée. Les codes sont liés à son utilisateur, à sa session et à leur demande, stockés uniquement comme HMAC en mémoire, valables dix minutes, limités à cinq essais et consommés avant l’écriture pour empêcher leur réutilisation concurrente. Le mot de passe personnel doit être différent de l’ancien et comporter 12 à 128 caractères. Un redémarrage annule les demandes en cours. La modification ferme la session courante.

Le service `nathalie-studio-mail` utilise le relais Mailcow O7 déjà employé par egg-order, avec un endpoint, un jeton et un destinataire propres à Nathalie. Le relais ne reçoit que le code et l’identifiant de demande ; il ne permet pas de choisir un autre destinataire ou un texte libre. Son code, sa route Nginx dédiée et son déploiement sont dans `ops/`. Il ne change pas le service ou les données d’egg-order. Les variables privées `STUDIO_ACCOUNT_MAIL_URL`, `STUDIO_ACCOUNT_MAIL_TOKEN` et `STUDIO_ACCOUNT_UPDATE_TOKEN` restent exclusivement sur Railway Studio dev. Le mail de remise des accès et les secrets ne sont jamais ajoutés à Git ou au PDF.

Le changement du mot de passe passe par une extension API Directus dédiée, dont le code figure dans `../directus-extension-studio-account`. Elle n’accepte ni ID d’utilisateur, ni e-mail, ni rôle depuis le client : l’unique artiste est épinglée côté serveur et son identité active est vérifiée avant l’écriture du seul champ `password`. Un secret propre à cet endpoint reste exclusivement entre Studio et Directus. Aucun jeton administrateur n’est ajouté au Studio, et aucun changement de permissions des comptes éditoriaux n’est nécessaire. L’extension est placée dans le volume existant sous `/directus/uploads/.studio-extensions` et chargée avec `EXTENSIONS_PATH` ; la version de l’image Directus reste inchangée. Les requêtes de mise à jour sont à usage unique pendant dix minutes.

Contrôles : tests Node `account-security.test.mjs`, `account-mail.test.mjs` et routes serveur ; `node account-browser-check.mjs` pour Firefox ; `python3 ops/account-mail.test.py` pour le relais SMTP isolé. Les tests isolés n’envoient pas de messages réels. Une réception en boîte Gmail ne peut être confirmée que par la destinataire ; l’acceptation SMTP est vérifiée séparément.

## Accès de superutilisateur SEO

Les textes du site, y compris les titres, noms et listes du répertoire, sont modifiables en vert avec les permissions éditoriales du compte Studio. Le mot de passe SEO **distinct** est réservé aux règles SEO et au déverrouillage des sections explicitement fixées. Seuls le compte artiste correspondant à `STUDIO_ARTIST_USER_ID` et l'administrateur désigné peuvent l'activer, avec une revérification de l'identité Directus. L'accès dure 15 minutes et reste lié à la session courante ; **Volver a proteger**, la déconnexion, l'expiration ou un redémarrage du service le révoquent. Les brouillons restent en mémoire. L'API contrôle les permissions éditoriales, les sections fixées et la conservation des mots protégés pour chaque sauvegarde ; modifier les règles SEO exige toujours l'élévation. Les permissions Directus et les contrôles de mots protégés restent appliqués. Les sections **Fijadas** se déverrouillent explicitement dans leurs règles après authentification SEO.

`node cms/studio/provision-seo-access.mjs --apply` provisionne uniquement `STUDIO_SEO_PASSWORD_HASH` sur le service Studio **dev**, sans déployer et sans modifier les comptes existants. Il crée une clé aléatoire séparée et écrit sa remise dans un fichier local 0600, par défaut `~/.local/share/nathalie-studio/seo-superuser-access.json`. Il conserve une configuration existante et refuse d'écraser une clé différente. Aucun secret n'est imprimé ni enregistré dans Git. Seule l'empreinte scrypt salée est configurée sur Railway. Après cinq erreurs, l'accès est temporairement limité ; une configuration absente reste fermée. Références : [Node — scrypt](https://nodejs.org/api/crypto.html#cryptoscryptpassword-salt-keylen-options-callback), [OWASP — réauthentification](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html).

Validation : `npm test` dans ce dossier et `node cms/studio/seo-access-browser-check.mjs` depuis la racine vérifient notamment mot de passe erroné/correct, expiration serveur, révocation d'un ancien cookie, refus d'un autre compte, permissions, origine, maintien des brouillons, parcours sans écritures et progression locale.

Les photos acceptées sont JPG, PNG, WebP et AVIF, jusqu'à 25 Mo chacune, par lots de 30 maximum. HEIC/HEIF demande une conversion réelle en JPG. Le navigateur valide tout le lot avant son envoi et refuse un second transfert pendant une charge en cours. Le serveur vérifie la session, l'origine, le droit de création de fichiers, le type, la taille non nulle et la signature du format avant stockage. Les métadonnées Directus précèdent le fichier multipart. Une interruption conserve les brouillons déjà confirmés et invite à sélectionner uniquement les photos manquantes. Le remplacement d'une image n'est appliqué à sa fiche qu'après enregistrement.

Contrôles Firefox : `node cms/studio/guide-browser-check.mjs` vérifie le guide, l'impression, le mobile, les lots invalides et la prévention des doubles transferts. `node cms/studio/photo-live-check.mjs` teste le vrai compte artiste avec `STUDIO_TEST_USERNAME` (par défaut `nathalie`), `STUDIO_TEST_PASSWORD`, `PUBLIC_URL` et `ADMIN_TOKEN` dev fournis uniquement dans l'environnement privé. `STUDIO_CHECK_GUIDE=1` inclut le guide déployé. Il crée uniquement des photos synthétiques en brouillon, vérifie upload/remplacement/crédit/rechargement/aperçu privé/mobile/déconnexion, puis supprime ses propres fiches, traductions et fichiers dans un bloc de nettoyage. Aucun build ni publication n'est déclenché. Le contrôle réel du 28 novembre 2026 est réussi.

Les rubriques s'ouvrent sur un **éditeur visuel WYSIWYG**, comme Etapel Studio : la vraie page du site, avec ses polices, sa mise en page et ses photographies. Cliquer sur un texte pour écrire directement dans le rendu ou dans l'inspecteur à droite ; cliquer sur une photo pour la remplacer et voir immédiatement le résultat. « Contenido » retrouve aussi les libellés et contenus dépliables. Les vues Ordinateur / Tablette / Mobile, le mode « Vista previa » en lecture seule et l'agrandissement permettent de vérifier le rendu avant de sauvegarder. L'Agenda conserve son calendrier au-dessus de l'éditeur visuel.

Les liens de langues des pages dédiées, notamment **Concierto · Santo Domingo**, ouvrent leur vraie page dans l'aperçu privé du Studio. Ils ne renvoient ni à une ancre absente de l'accueil ni à une connexion Vercel. Le mode authentifié `/api/preview?page=…&view=1` charge les images directement pour une consultation autonome, avec la même suppression des scripts et protection de session que l'éditeur. L'iframe d'édition conserve son chargement différé des images.

`node cms/studio/content-live-check.mjs` contrôle en lecture seule les 16 rubriques, les 527 clés de texte, les valeurs enregistrées, leurs droits d'édition, les aperçus et les liens des onze langues. Fournir uniquement `STUDIO_TEST_USERNAME` (par défaut `nathalie`) et `STUDIO_TEST_PASSWORD` dans l'environnement privé ; `STUDIO_AUDIT_OUTPUT` permet de conserver le bilan JSON sans valeurs de contenu ni identifiants d'accès. Le navigateur bloque les écritures de contenu ; seules la connexion et la déconnexion sont explicites. Le test serveur complémentaire sauvegarde puis recharge tous les champs et leurs dix traductions dans un CMS isolé, sans publication. Les contrôles Firefox du guide, des médias, du contenu, de la protection SEO et de l'éditeur visuel restent complémentaires.

« Guardar y traducir » conserve les textes et images dans Directus et prépare les dix traductions. Les changements restent en mémoire pendant la navigation entre rubriques et en cas d'échec de traduction ou d'enregistrement. Le rendu du Studio reprend immédiatement les dernières valeurs enregistrées, même avant la reconstruction du site. « Actualizar vista previa » lance ensuite uniquement le déploiement Vercel de `dev`. Les formulaires et liens de langues restent disponibles sous « Campos de texto, idiomas y traducciones ».

Le build génère 22 documents compagnons sous `/_studio/pages/`, annotés avec les identités CMS stables sans modifier le HTML public. Le service Studio les charge uniquement depuis sa preview configurée, après authentification. Tous les textes annotés de la page restent actifs pendant le défilement, même hors de la section sélectionnée dans le menu. Le bouton visuel sauvegarde les textes modifiés de plusieurs sections via `/api/texts`, avec traduction et validation des champs autorisés. Les noms, rôles et œuvres du répertoire ainsi que les listes de la biographie sont reliés aux mêmes surcharges CMS que le site. Le document est nettoyé et chargé dans une iframe sandbox sans scripts : ses CSS, polices et photos restent celles du site, ses animations, lecteurs externes et formulaires actifs sont désactivés. Le proxy authentifié `/api/preview-asset` ne permet que les CSS, polices et images du site configuré ; les liens des CSS passent aussi par ce proxy. `VERCEL_AUTOMATION_BYPASS_SECRET` réutilise un accès d'automatisation Vercel existant pour cet aperçu protégé et reste exclusivement sur Railway dev. Aucun jeton CMS ou Vercel n'est transmis au navigateur ni à l'iframe. Le snapshot de construction intermédiaire est supprimé du résultat du build.

## SEO des sections

Le menu **SEO · Secciones** donne une vue des quinze rubriques : sections figées, expressions protégées et mots-clés encore à incorporer. Le panneau **SEO · Palabras clave y protección** de chaque rubrique permet de régler ces mêmes consignes, avec une expression par ligne et jusqu'à trente expressions par liste.

**Palabras o expresiones que deben conservarse** protège les expressions déjà présentes dans les textes espagnols enregistrés de la section. La sauvegarde refuse d'en supprimer la dernière apparition. La comparaison respecte les accents, ignore la casse et tient compte des limites des mots et du texte à l'intérieur des balises ; « opera » ne correspond pas à « operario ». Les champs partagés entre rubriques et les textes des fiches médias sont aussi contrôlés.

**Palabras o expresiones por incorporar** constitue une liste de travail : le statut s'actualise pendant la saisie et passe à « Incorporada » quand l'expression apparaît. L'utilisateur choisit où écrire l'expression, puis sauvegarde le texte et ses traductions. La demande « Actualizar vista previa » est refusée tant qu'une expression obligatoire est absente des textes espagnols publiés ; une fiche média en brouillon ne la satisfait pas. Aucune expression n'est ajoutée automatiquement aux textes. Les dix traductions suivent leur langue ; une expression espagnole n'y est pas imposée littéralement.

**Fijar esta sección** fige ses textes, traductions, photos, fiches médias et leur ordre. Sauvegarder d'abord les changements de contenu et incorporer les expressions demandées, puis enregistrer le verrouillage. Décocher cette option et enregistrer pour réautoriser les changements. L'éditeur visuel, l'inspecteur et les formulaires indiquent la lecture seule. Le serveur vérifie aussi les API de sauvegarde, d'archivage, de création, de réordonnancement et de traduction forcée, y compris depuis une autre rubrique partageant le même contenu. Une empreinte du contenu figé est contrôlée avant la publication : un changement externe au Studio impose une révision et un déverrouillage explicite. Les révisions des règles empêchent l'écrasement d'une configuration modifiée dans une autre session.

Les réglages sont persistés dans la collection privée `studio_seo`, sans accès anonyme ni accès du compte Website build. Initialisation additive sur le seul Directus dev : `node cms/studio/provision-seo.mjs` avec `DIRECTUS_URL`/`PUBLIC_URL` et `ADMIN_TOKEN` du projet Nathalie. Ce script réutilise la politique existante « Nathalie Studio » ; il ne crée aucune règle et ne modifie aucun texte. Les règles s'éditent via les endpoints authentifiés `GET /api/seo/:section` et `POST /api/seo/:section`.

Le menu suit le site : **Inicio, Agenda, La artista, Trayectoria, Discografía, Repertorio, Vídeos, Prensa y noticias, Spirituosi, Galería, Newsletter, Contacto**. « Resumen » présente l'ensemble et « Idiomas y ajustes » regroupe les textes généraux, la navigation et les messages de Nath AI. « Privacidad » donne accès aux textes de la page de confidentialité. Les images sont éditables dans leur section ; les albums, concerts, vidéos et photos restent visibles dans les rubriques correspondantes. Les textes des rubriques contenant une collection sont ouverts sous « Textos de… » et peuvent être repliés.

Le catalogue couvre les **190 textes fixes** actuellement utilisés dans le site et ses contrôles, en complément des textes des collections médias. Les textes existants sont préremplis. Une légende rappelle le code couleur dans chaque rubrique et le résumé : **rouge « SEO · No tocar »** pour les titres et antetitres structurants, les textes contenant une expression protégée et les champs figés ; **vert « Texto · Puedes editar »** pour les autres textes ; **bleu « Fotos y vídeos · Subir archivos »** pour les photos, portadas et vidéos. Les mêmes repères apparaissent dans les formulaires, les fiches médias, l’inspecteur et le rendu visuel. Les règles SEO et leurs avertissements sont rouges. Une expression reste signalée à partir du texte enregistré, même si on l’efface dans un brouillon. Les avertissements rouges sont des consignes éditoriales ; les blocages et contrôles serveur SEO existants continuent de s’appliquer. Les traductions en relecture restent neutres et le mode « Vista previa » masque les repères sur la page.

Chaque rubrique et le tableau de bord affichent onze liens vers les pages du site : espagnol et dix traductions. Les liens de rubrique conservent la bonne ancre ; ceux de confidentialité ouvrent `/<lang>/privacy/`. La relecture propose aussi « Ver página » pour la langue sélectionnée. Ces liens visent exclusivement la prévisualisation configurée du site.

L'**espagnol est la source éditoriale**. Modifier les textes puis choisir « Guardar y traducir » : le serveur prépare et valide les versions anglaise, allemande, française, italienne, suédoise, hongroise, croate, russe, chinoise traditionnelle (Taïwan) et japonaise, puis les enregistre dans Directus. « Ver las traducciones » permet une relecture sans changer la langue d'édition ; Le bouton visible « Traducir a 10 idiomas » enregistre l’espagnol actuellement saisi, y compris les changements encore non enregistrés, puis régénère les dix traductions de la rubrique. Une traduction complète est préparée en plusieurs groupes si nécessaire ; aucune nouvelle source n’est écrite si un groupe échoue. Les formulaires médias appliquent le même processus à leurs textes ; les titres d'œuvres et noms propres sont conservés par les consignes de traduction.

Les nouvelles fiches médias sont des brouillons par défaut. L'archivage remplace la suppression définitive. Les textes saisis restent dans le formulaire si le service de traduction échoue. Les brouillons de saisie sont conservés en mémoire pendant la navigation entre rubriques, jusqu'à l'enregistrement ou à la déconnexion ; quitter la page avec des modifications non enregistrées déclenche le rappel du navigateur.

Les boutons **Subir fotos** et **Subir vídeo** permettent d'envoyer des fichiers depuis l'appareil du client. Les photos JPG, PNG, WebP et AVIF sont acceptées jusqu'à 25 Mo par fichier, dans la galerie et dans les autres champs photo. L'inspecteur visuel propose aussi le remplacement d'une photo et l'ouverture de la fiche d'une vidéo.

Une fiche vidéo propose **Subir un archivo de vídeo** ou le lien YouTube existant. L'envoi accepte les MP4 et WebM lisibles par le navigateur jusqu'à 250 Mo, par sélection ou glisser-déposer, avec aperçu, progression, annulation et reprise après erreur. Le premier photogramme devient une couverture modifiable. Les textes du formulaire sont conservés en cas d'échec ; enregistrer crée un brouillon par défaut. Aucun encodage externe n'est effectué. Sur le site, le fichier se lit dans le même dialogue que les vidéos YouTube, après confirmation du visiteur.

Initialisation additive sur Directus **dev uniquement** : `node cms/studio/provision-site-media.mjs` avec `DIRECTUS_URL`/`PUBLIC_URL` et `ADMIN_TOKEN`. Ce script ajoute `videos.source_type`, la relation `videos.video_file` et un dossier réservé aux vidéos du site, sans modifier les fiches existantes ni les permissions publiques des fichiers. Les nouvelles vidéos restent privées en brouillon : `/api/video/:file` exige la session Studio. Le lecteur public utilise `/site-videos/:record/:file` sur le Studio configuré par `PUBLIC_STUDIO_URL` et vérifie à chaque requête que la fiche est publiée et liée à ce fichier du dossier dédié. L'archivage révoque cet accès. Les flux prennent en charge les requêtes Range ; les fichiers vidéo ne sont pas copiés dans le build Vercel. Les règles SEO s'appliquent aussi au remplacement des fichiers vidéo.

Validation : `PLAYWRIGHT_BROWSER=firefox node cms/studio/media-browser-check.mjs` vérifie le formulaire avec des médias générés pour le test ; `npm test --prefix cms/studio` vérifie les envois, permissions, formats, plages de lecture et transitions brouillon/publication/archivage. Les tests du site couvrent la lecture native sur ordinateur et mobile et le maintien des vidéos YouTube.

Après les modifications, choisir « Actualizar vista previa » : le hook lance exclusivement la branche Vercel `dev`. Le message confirme la demande, pas la réussite du build. Attendre la fin du déploiement avant de vérifier le site. Garder `dev` sur un commit vérifié GitHub pour permettre ce déploiement.

## Traduction et cohérence de publication

`OPENAI_API_KEY` et `TRANSLATION_MODEL` sont uniquement sur le service Railway `studio`. Le modèle configuré est `gpt-5.4-mini`. Le service utilise l'API Responses et un schéma JSON strict, conformément à la [documentation officielle OpenAI](https://developers.openai.com/api/docs/guides/structured-outputs?api-mode=responses), puis valide les dix langues et restaure localement les balises, liens et adresses protégés. Les données envoyées sont les textes du site à traduire, sans données ARM ni secrets d'accès. `store: false` est demandé à l'API.

Les traductions sont calculées **à l'enregistrement**, jamais lors d'une visite du site. Elles sont conservées dans `site_texts`, avec `source_hash`, `auto_translated` et `translated_at`. Les textes des collections utilisent des clés `content:<collection>:<id>:<champ>` ; les textes fixes gardent leurs clés existantes. Les anciennes traductions restent disponibles et sont remplacées lorsqu'on modifie leur original espagnol dans le Studio ou qu’on utilise le bouton de traduction.

Une erreur de traduction empêche l'enregistrement de la nouvelle source. Les écritures de contenu et la publication sont mises en file. Le bouton de publication et le build Astro vérifient que chaque texte déjà suivi possède ses dix traductions correspondant à la source espagnole actuelle. Une écriture interrompue ne doit donc pas produire une preview mêlant plusieurs versions. La réédition depuis Directus technique ne déclenche pas ce processus ; passer par le Studio pour les changements éditoriaux.

Le plan des rubriques et champs est généré depuis les composants réellement utilisés :

```sh
npm run cms:map
```

`npm run check` et `npm run build` refusent un `site-map.json` périmé. Après l'ajout de nouveaux champs de texte dans le site, le script suivant ajoute les métadonnées et les libellés manquants, sans écraser les contenus existants :

```sh
railway run --no-local --service directus --environment dev -- node cms/studio/prepare-editor.mjs
```

`normalize-spanish.mjs` a normalisé uniquement les libellés anglais hérités des quatre concerts initiaux, en reprenant les valeurs espagnoles que le site affichait déjà. Il ignore les valeurs éditées et les noms originaux non concernés, et utilise l'API Studio pour générer les autres langues.

## Accès ARM

Le connecteur parle aux API réelles de https://api.crm.o7digitalgroup.com/api : contacts (`clients`), propositions (`deals`), tâches et pipelines. Les formulaires proposent la création de contacts, propositions et tâches ; les listes reprennent les données du CRM. Les propositions changent d’étape et les tâches de statut directement depuis le Studio. La gestion complète reste accessible dans O7 Pulse. Aucun compte ni abonnement CRM n'est créé par le déploiement Studio.

L'espace Nathalie est activé. Les identifiants non sensibles de la souscription et du tenant sont dans `../deployment.json`. Le compte Directus désigné par `ARM_ADMIN_EMAIL` dispose d'un accès ARM délégué depuis le mode « Studio », avec son e-mail et son mot de passe Directus habituels. Son compte CRM personnel et ses autres espaces restent inchangés.

La souscription utilise l'offre existante `PULSE_TEAM`, avec 12 mois inclus à partir de sa création. Elle appartient à l'espace CRM existant de l'administrateur provisoire ; aucun compte personnel n'a été déplacé. `currentPeriodEnd` enregistre l'échéance et `STUDIO_INCLUDED_UNTIL` l'affiche dans le Studio. Le renouvellement reste manuel et à configurer : aucun checkout, mandat Stripe, invitation e-mail ni suspension automatique à l'échéance n'a été créé. Aucun quota de contacts, propositions ou contenus n'est ajouté. Le CRM actuel impose encore un plafond technique de **30 utilisateurs par souscription**, distinct des limites techniques d'upload photo.

Le contact client est conservé dans la souscription et dans `STUDIO_CUSTOMER_EMAIL`. Son compte humain sera créé lorsque le propriétaire décidera de lui donner accès. Pour connecter ultérieurement ce compte directement, utiliser le mode « ARM » ou le formulaire de connexion de l'espace ARM. Le tenant doit correspondre exactement à `ARM_TENANT_ID`.

Le connecteur d'administration utilise une identité technique `ADMIN` appartenant uniquement au tenant Nathalie. Ses identifiants sont dans `ARM_SERVICE_EMAIL` et `ARM_SERVICE_PASSWORD`, uniquement côté serveur. La délégation est réservée à l'e-mail administrateur explicitement configuré ; le backend revérifie l'identité Directus actuelle puis `/auth/me` côté CRM pour chaque requête ARM. Les jetons sont mis en cache côté serveur cinq minutes et l'appartenance au tenant reste vérifiée à chaque accès. Un autre éditeur CMS ne reçoit pas cet accès.

Le pipeline « Agenda artística » comporte cinq étapes : nouvelle proposition, conversation, proposition envoyée, confirmée et non concrétisée. Les données de contacts, propositions et tâches sont celles du CRM réel.

Relaciones ARM fournit une base de contacts avec recherche sur les coordonnées, organisations, adresses et notes, filtres par type/état/organisation, tri et pagination de 25 lignes. Chaque fiche peut être créée, ouverte et modifiée : prénom, nom professionnel, organisation, fonction, type de relation (`companySector`), état (`clientStatus`), e-mail, téléphone, web, adresse et notes privées. Propositions et tâches sont liées par l'identifiant CRM du contact ; leurs fiches sont modifiables, leurs étapes/statuts restent éditables, et les tâches conservent date et priorité. Les dates de création/modification affichées viennent du CRM. « Inactivo » utilise l'état CRM `LOST` et conserve la fiche et ses relations, sans suppression.

L'import CSV accepte les en-têtes espagnols, français et anglais, les séparateurs virgule/point-virgule, les accents et les notes multiligne : prévisualisation, validation, maximum 500 contacts/2 Mo, puis groupes de 50. Le serveur revalide chaque groupe avant toute écriture. Les doublons par e-mail ou nom complet + organisation sont ignorés, y compris entre groupes/reprises, sans écraser les fiches existantes. Chaque ligne reçoit un résultat créé/doublon/échec ; une erreur partielle conserve les résultats pour reprise. La file d'écriture sérialise les créations/imports de cette instance Studio. L'export reprend toute la sélection filtrée, au-delà de la page visible, avec protection des formules CSV. Aucune donnée ARM n'est publiée dans le site ou ajoutée aux connaissances de Nath AI.

L’identité, les coordonnées, les notes, les propositions et les tâches restent dans O7 Pulse. Les classifications multiples et les brouillons e-mail sont conservés dans les collections privées `studio_contact_profiles` et `studio_mail_drafts` du Directus existant de Nathalie. Le serveur fixe le tenant et le propriétaire de chaque brouillon ; ces données ne sont accessibles ni au public ni au compte Website build. Aucune migration du CRM partagé. Le connecteur n'autorise que les champs pris en charge par son API et vérifie les contacts et étapes liés avant écriture. Limite existante du CRM vérifiée : ses DTO ignorent les chaînes optionnelles vides, même `null`. Le Studio refuse donc explicitement de vider un champ de contact déjà rempli, avant toute modification, plutôt que d'afficher un faux succès. Remplacer une valeur fonctionne. Ce comportement est signalé dans l'éditeur ; la suppression de la valeur nécessitera une évolution distincte de l'API CRM.

Validation ARM : `node cms/studio/arm-browser-check.mjs` utilise des fixtures isolées. `arm-live-check.mjs` vérifie la persistance réelle après rechargement, édition, propositions/tâches liées et import CSV ; il supprime uniquement ses propres enregistrements QA en fin de parcours.


## Configuration et sécurité

Variables serveur : `DIRECTUS_URL`, `STUDIO_SESSION_SECRET` (minimum 32 caractères aléatoires), `STUDIO_ORIGIN`, `STUDIO_CONTENT_TOKEN`, `VERCEL_PREVIEW_DEPLOY_HOOK`, `STUDIO_PREVIEW_URL`, `VERCEL_AUTOMATION_BYPASS_SECRET`, `ARM_API_URL`, `ARM_TENANT_ID`, `ARM_SUBSCRIPTION_ID`, `ARM_ADMIN_EMAIL`, `STUDIO_ARTIST_EMAIL`, `STUDIO_ARTIST_USER_ID`, `ARM_SERVICE_EMAIL`, `ARM_SERVICE_PASSWORD`, `STUDIO_INCLUDED_UNTIL`, `STUDIO_CUSTOMER_EMAIL`, `OPENAI_API_KEY` et `TRANSLATION_MODEL`. Aucun secret ne doit être ajouté à Git ni aux variables publiques du site.

Les sessions sont chiffrées et authentifiées dans un cookie HttpOnly, Secure en déploiement, SameSite Strict. Les jetons Directus/Pulse restent côté serveur. Les écritures exigent l'origine configurée ; seuls les chemins et champs autorisés sont transmis. Les médias nécessitent une session et sont servis avec un cache privé. Le Studio ne sert aucun fichier serveur ni accès arbitraire aux API d'administration.

En mode Studio, Directus applique les permissions du compte connecté. En mode ARM, le connecteur utilise une identité Directus technique avec lecture/création/modification sur les six collections et lecture/création sur les fichiers ; aucun accès au panneau Directus, ni aux comptes, ni à la suppression. Le tenant ARM est lié à ce CMS Nathalie unique. Pour un autre client, créer un déploiement et des identités séparés.

`provision.mjs` configure uniquement les permissions techniques Directus et les variables du service Railway existant, sans créer d'utilisateur humain CRM. Exécuter avec les variables du Directus Nathalie dev :

```sh
railway run --no-local --service directus --environment dev -- node cms/studio/provision.mjs
```

`provision-arm.cjs` a provisionné le tenant via les services métier déjà déployés du CRM, puis attribué cette seule souscription à l'espace de l'administrateur désigné et enregistré sa période incluse. Il ne modifie pas le code du CRM central. Ce script doit s'exécuter dans le conteneur API CRM avec une configuration client explicite. **Sa sortie contient les identifiants techniques : la capturer dans un processus privé et l'envoyer aux variables Railway par stdin, sans l'afficher ni la sauvegarder dans Git.** Une réexécution retrouve la même souscription et conserve son échéance, mais renouvelle le mot de passe du seul connecteur ; mettre à jour Railway et redéployer immédiatement. Ne pas réexécuter pour prolonger un abonnement.

Le service utilise `cms/studio/Dockerfile` avec le dépôt comme contexte. L'image installe `parse5` depuis le fichier verrouillé pendant sa construction ; le démarrage ne nécessite aucune installation. Déploiement :

```sh
railway up --service studio --environment dev --detach
```

Les sessions sont sans stockage local. Tous les contenus restent dans les volumes Directus/PostgreSQL déjà sauvegardés. Préserver `STUDIO_SESSION_SECRET` entre déploiements ; une rotation déconnecte les sessions existantes.

## Vérification

### Historique des modifications du site

Le menu **Historial de cambios** (`#history`) est réservé au compte artiste vérifié et à l'administrateur configuré. Il montre les activités Directus existantes et futures des textes, traductions, concerts, albums, photos, vidéos, fichiers et protections SEO : compte auteur, date, création/modification/suppression et valeurs avant/après. La pagination utilise un curseur stable ; les filtres portent sur le type de contenu et l'origine. Une ancienne valeur absente est signalée, jamais reconstruite arbitrairement.

Les journaux et révisions natifs sont écrits par Directus avec les sauvegardes, dans PostgreSQL, et survivent aux redémarrages du Studio. Le connecteur `STUDIO_HISTORY_TOKEN` a uniquement des permissions de lecture sur les collections du site, les activités et les révisions ; aucun accès aux comptes. La correspondance des identifiants auteurs avec leurs noms/e-mails est conservée séparément dans `STUDIO_HISTORY_ACTORS`, actualisée lors du provisionnement. Une identité absente est affichée sans attribution supposée. Aucun endpoint Studio ne permet de modifier ou supprimer le journal. Les mots de passe, sessions, jetons et données privées ARM ne font pas partie de cette vue. Les changements de code restent dans Git ; les opérations des services CRM externes restent dans leur propre historique.

Les nouvelles écritures Studio incluent un identifiant de requête dans `user_agent`, commun aux originaux et aux traductions automatiques. L'identité native Directus reste l'autorité ; en mode ARM délégué, la vue conserve le compte technique et précise le compte ARM de la session. Les anciennes activités sans cette marque sont présentées comme origine non enregistrée, sans les attribuer faussement au Studio.

Provisionnement additif sur le Directus **dev uniquement**, sans modifier les contenus ni les anciennes traces :

```sh
railway run --no-local --service directus --environment dev -- node cms/studio/provision-history.mjs
```

Le script vérifie `accountability: all`, crée un connecteur de lecture séparé, transmet son jeton au service Studio par stdin sans l'afficher, et fixe `ACTIVITY_RETENTION=false` et `REVISIONS_RETENTION=false` dans la configuration Directus. La rétention était déjà désactivée par défaut ; ces valeurs empêchent une purge future lors d'une activation de la rétention des autres journaux. Ne jamais effacer les activités/révisions pour nettoyer des tests. La vue ne modifie aucun contenu et ne déclenche aucune publication.

### Commandes de vérification

```sh
npm --prefix cms/studio run check
npm --prefix cms/studio test
node cms/studio/visual-browser-check.mjs
node cms/studio/seo-browser-check.mjs
node cms/studio/content-browser-check.mjs
node cms/studio/arm-browser-check.mjs
railway run --no-local --service directus --environment dev -- node cms/studio/editor-browser-check.mjs
railway run --no-local --service directus --environment dev -- node cms/studio/arm-live-check.mjs
railway run --no-local --service directus --environment dev -- node cms/studio/browser-check.mjs
```

Le dernier test attend un Studio local sur le port 4380 ; définir `STUDIO_TEST_URL` pour viser le service déployé. Il vérifie une connexion réelle, les images privées, la création/modification d'un brouillon d'agenda, l'état du connecteur ARM, le mobile et la déconnexion. Son brouillon de test est supprimé en fin de parcours avec le compte administrateur. Les tests unitaires isolent les services et vérifient les frontières de permissions et de tenant.

`visual-browser-check.mjs` utilise le vrai design issu de `npm run build` avec des données CMS isolées. Il vérifie l'édition directe, l'inspecteur, l'enregistrement, les erreurs et brouillons conservés, le remplacement de photo, les trois tailles, la lecture seule, la reprise après une erreur de chargement, la confidentialité et le mobile. Il n'écrit aucun contenu client.

`seo-browser-check.mjs` contrôle la vue des sections, les listes de mots-clés, les brouillons et erreurs conservés, le contrôle pendant la saisie, le verrouillage/déverrouillage du rendu et des photos, le retour d'erreur d'un texte protégé et le mobile. Les tests `seo.test.mjs` et `seo-server.test.mjs` vérifient aussi les limites de mots, les permissions, les révisions, les champs partagés, les fiches médias, l'ordre, les changements externes et le blocage de publication. Les fixtures sont isolées.

`arm-browser-check.mjs` utilise uniquement des données de test isolées pour vérifier les formulaires, les étapes des propositions et les statuts des tâches. Il ne se connecte à aucun compte CRM réel.

`arm-live-check.mjs` vérifie la délégation de l’administrateur et crée un contact, une proposition et une tâche temporaires dans le seul tenant Nathalie. Il vérifie leurs mises à jour puis les supprime via les API CRM. Il lit les identifiants techniques depuis Railway sans les afficher. Il refuse toute autre configuration de projet/API/tenant.

`editor-browser-check.mjs` vérifie le menu dans l’ordre du site, une édition espagnole, les dix traductions réelles, la relecture française et l’édition d’image sur ordinateur/mobile. Il restaure exactement le texte espagnol et ses traductions en fin de test, sans lancer de publication. Définir `STUDIO_TEST_URL` pour viser le service déployé.
# Analytics & Reporting

Le Studio expose `#analytics` et `#subscription`, uniquement après authentification. Les graphiques distinguent les visites GA4 venant des réseaux des visites de profils, impressions et interactions déclarées par les plateformes. Aucune série de démonstration n'est injectée dans les données du client.

GA4 utilise la Data API en lecture, avec `GA4_PROPERTY_ID` (identifiant numérique, distinct du Measurement ID `G-…`) et `GA4_SERVICE_ACCOUNT_JSON`. Activer la Data API et donner à l'adresse du compte de service le rôle Lecteur sur la propriété. La collecte du site doit également être configurée, avec son consentement ; le connecteur ne crée pas de propriété et ne collecte pas rétroactivement.

Shopify utilise `SHOPIFY_STORE_DOMAIN` (`nom.myshopify.com`) et `SHOPIFY_ADMIN_TOKEN`, avec `read_orders`. L'historique au-delà de 60 jours demande `read_all_orders`. Le connecteur ne lit aucune donnée personnelle de client. Il pagine tous les résultats (maximum 5000 commandes, sinon demande un intervalle plus court). Les encaissements sont le net reçu moins remboursé, à la date de consultation, pour les commandes créées dans la période UTC ; ce n'est pas un journal comptable des transactions du mois.

Les réseaux Instagram, Facebook, YouTube, TikTok, LinkedIn et X disposent de l'import quotidien CSV. Leur connexion API/OAuth directe reste à réaliser après autorisation des comptes ; Buffer reste géré dans le module central O7 Pulse. Apple Music utilise les exports d'écoutes et les relevés de royalties du distributeur : MusicKit et les clics vers Apple Music ne constituent pas une preuve de revenu.

Exécuter `node cms/studio/provision-reporting.mjs` avec les variables administrateur Directus **dev** pour créer la collection privée `studio_reporting`. Elle est exclue des permissions publiques et du compte Website build. Les imports sont réservés à l'identité Directus correspondant à `ARM_ADMIN_EMAIL`. Leurs identifiants stables remplacent les valeurs du même jour/canal/métrique/devise. Un nouvel import corrige les lignes présentes ; il n'efface pas les lignes absentes. En cas d'échec partiel, réimporter le fichier est sans double comptage.

CSV UTF-8, virgules, maximum 240 Ko/2000 lignes, en-tête exact : `date,channel,metric,value,currency`. Dates ISO quotidiennes. Métriques sociales : `reach`, `impressions`, `profile_visits`, `link_clicks`, `engagements`, `video_views`, `new_followers`. Apple : `streams`, `downloads`, `royalties`. La devise est obligatoire pour les royalties et vide pour les comptes. Ne pas importer à la fois des totaux et leurs sous-totaux dans la même métrique. Les jours sans import restent vides dans les courbes ; le tableau et l'export permettent de vérifier la provenance. Les sommes monétaires restent séparées par devise.

Le tarif est une **proposition mensuelle** configurée dans O7 CRM → Abonnements → Analytics & Reporting. Le Studio lit uniquement `/tenant/reporting-plan`, lié au tenant authentifié. Le montant reste à définir initialement ; aucune facturation Stripe n'est créée et les 12 mois de hosting restent indépendants. Le forfait Social indépendant est de 89 USD/an.

Les secrets GA4/Shopify se configurent dans Railway → nathalie-cms → **dev** → **studio** → Variables. Si le service HF utilisé est Hugging Face, sa variable privée est `HF_TOKEN` dans ce même service, uniquement lorsqu'un usage serveur HF sera défini. Aucun token HF n'est requis par ce module ni envoyé au navigateur. Aucun secret dans les variables `PUBLIC_*`, dans Git ou dans le chat.

Validation : `npm --prefix cms/studio test`, `npm --prefix cms/studio run check`, `node cms/studio/reporting-browser-check.mjs`. Les tests de navigateur utilisent des fixtures isolées ; ils ne créent ni statistiques ni factures chez Nathalie.

## O7 Pulse Social natif

La route `#social` contient le module natif O7 pour les réseaux trouvés sur le site d’origine : Instagram, Facebook, YouTube et X/Twitter. Il comprend les connexions OAuth avec choix explicite des comptes, les brouillons, une photo ou vidéo par publication, la prévisualisation, une confirmation avant envoi, la programmation avec fuseau horaire, le calendrier et le journal par destination. Le moteur et ses jetons chiffrés sont centralisés dans l’API O7 ; Buffer n’intervient pas dans cette chaîne.

Spotify reste un canal musical : lien du profil et imports d’écoutes / royalties dans Analytics & Reporting. La distribution des titres passe par le distributeur. L’import Spotify conserve sa propre source et ses devises.

L’accès technique Social et son forfait annuel (89 USD/an par défaut, référence 9 USD/mois) sont pilotés dans O7 CRM → Abonnements. Le Studio reflète le tarif configuré. Aucun prélèvement n’est créé en activant le module ou en connectant un compte. Une souscription active et l’option Social activée sont nécessaires pour autoriser ou programmer des envois ; les brouillons restent disponibles.

Les applications développeur Meta, Google/YouTube et X ne sont pas encore configurées. La connexion est donc indiquée comme en préparation. Leurs identifiants sont à conserver sur le **backend central CRM**, pas dans Vercel ni dans ce dépôt. L’URL de retour à enregistrer est `https://studio-dev-4236.up.railway.app/social-callback.html`. Le guide complet est dans le dépôt CRM : `docs/social-applications-setup.md`. Le token Hugging Face n’est pas utilisé pour publier sur les réseaux.

Les médias sont transférés en flux vers Directus (photo 25 Mo maximum, MP4 250 Mo), dans le dossier privé O7 Social créé par `node cms/studio/provision-social.mjs`. Les photos sont optimisées dans une nouvelle version JPEG carrée de 1440 px ; les originaux sont conservés. Les métadonnées du formulaire multipart précèdent le fichier, comme l’exige le transfert Directus. Les URL publiques signées ne fonctionnent que dans une fenêtre courte autour de l’envoi approuvé ; elles sont liées à la version du fichier, et supportent les lectures vidéo par plages d’octets. Le chargement en édition reste authentifié.

Directus Core limite les permissions aux collections : les filtres conditionnels de dossier sont réservés à une autre offre. Le compte Website build conserve donc son accès serveur à `directus_files`, sans exposer son jeton au navigateur ; le chargeur du site n’utilise que les fichiers référencés par les collections de contenu public, jamais le dossier Social. Les fichiers Directus restent inaccessibles anonymement.

Un redémarrage pendant un envoi ou une réponse ambiguë donne un état « Por verificar ». Aucun renvoi automatique susceptible de doubler une publication. Une vérification distante peut confirmer un objet déjà créé ; elle ne crée pas de nouveau post. L’annulation est possible tant qu’aucune destination n’a commencé son envoi.

Contrôles : `npm --prefix cms/studio test`, `npm --prefix cms/studio run check`, `node cms/studio/social-browser-check.mjs`, ainsi que les vérifications contenu / ARM / reporting existantes. Les fournisseurs sociaux sont simulés dans les tests : aucune publication réelle. Après chaque modification, livraison uniquement sur `dev`, Railway dev et aperçu Vercel ; ne pas toucher main, main2 ou la production du site.

## O7 Social annual subscription

The subscription view and Social account view share `public/social-billing.js`. The annual offer is **89 USD/year**, 12 months renewable annually, compared with 9 USD/month (19 USD saved). Client consent is explicit before Stripe Checkout; saving content, connecting accounts, and saving the manager’s quote never charge the client. Hosting remains included for its existing 12-month period.

The BFF forwards only authenticated `POST /api/social/billing/checkout` and `/portal`, fixing the Studio return origin and discarding client-supplied amounts/customer/tenant IDs. Stripe webhooks go directly to the central API and cannot be proxied through Studio. Prices, subscription state and payment mode come from central `/tenant/reporting-plan`. Test payment is clearly labeled; no real payment is available until the existing O7 live key is configured privately on the central backend. Keys never belong in Studio, Vercel or browser code.

Run `node social-billing-browser-check.mjs` for isolated annual-price, consent, cancellation, network-error, handoff and mobile checks.

## Agenda et archive des prestations

Le champ facultatif `concerts.end_date` indique le dernier jour inclus. Le site et la liste du Studio prennent comme référence la date civile de Mexico (`America/Mexico_City`). Dès le lendemain de `end_date`, ou de `date` si la fin est vide, la même fiche apparaît dans l’archive, y compris sans lien. Son état reste `published`. Le statut manuel `archived` retire la fiche du site. Pour reporter une prestation, modifier la fiche dans **Agenda → Lista → Historial** ou **Todas**.

La commande `railway run --no-local --service directus --environment dev -- node cms/studio/provision-calendar.mjs` ajoute uniquement le champ nullable à une installation existante. Les permissions de la collection couvrent déjà ses champs. Le passage en archive ne déclenche aucune écriture ni publication.

Astro prépare les textes localisés et les variantes d’affichage au build. Sur Vercel, `api/agenda.js` sert les onze accueils et leurs aperçus WYSIWYG à partir de ces données. Le serveur recalcule les rubriques au premier accès de chaque journée, sans appel Directus. Le cache mémoire est limité à la journée en cours et les réponses HTML et JSON concernées portent `no-store`. Un onglet public ouvert se met à jour à minuit et au retour de veille. Les autres pages restent statiques. En local, `astro preview` sert le rendu initial du build avec actualisation côté navigateur. Après `npm run build`, `node --test tests/unit/agenda.unit.mjs` vérifie aussi la fonction Vercel et les aperçus sans scripts.

Pour vérifier le calendrier après une livraison sur `dev`, contrôler l’adresse de branche utilisée par le Studio en plus de la preview individuelle. Les routes `/es/` et `/_studio/pages/es.json` doivent servir les mêmes identifiants `data-concert-id`, une seule fois par concert publié. Dans la seconde route, chaque titre porte la cible Directus de sa propre fiche, y compris pour un programme joué à plusieurs dates. Si Vercel exige des commits vérifiés, la branche doit pointer sur un commit signé et vérifié par GitHub. Conserver le suivi automatique de l’adresse de branche.

### Import officiel du 8 novembre 2026

La source https://www.nathaliepenacomas.net/schedule a été transcrite dans `cms/schedule-official-2026-11-08.json` : 26 événements, dont 13 à venir à la date de l’import, jusqu’au 16 juillet 2027. Les quatre identifiants existants sont conservés ; aucun événement client n’est supprimé. L’espagnol reste la source, avec dix traductions suivies par hash. Le frontend sans CMS utilise le même contenu et ses traductions locales.

L’agenda apparaît immédiatement après le hero, avant la biographie avec la robe bleue. Les quatre prochaines dates sont ouvertes ; les suivantes se déplient sans JavaScript. Les réservations reprennent les liens officiels ; les entrées libres et les billets prochainement disponibles restent des mentions distinctes.

Dans le Studio, Agenda suit Inicio et s’ouvre sur un vrai calendrier mensuel, avant les outils de textes et de langues. Les flèches, le choix du mois, l’année saisie et « Hoy » permettent de parcourir les dates. Cliquer sur le jour ou son « + » ouvre une nouvelle prestation préremplie à cette date ; cliquer sur une prestation ouvre sa modification. Le formulaire sépare **Día / Mes / Año**, affiche le jour de la semaine et permet de saisir manuellement titre, programme/ensemble, lieu, ville, billetterie et visibilité. Le choix exact est enregistré en date ISO sans conversion de fuseau horaire. Les dates absentes ou impossibles sont refusées dans le navigateur et par le serveur ; une erreur d’enregistrement conserve les champs saisis.

« Lista » conserve les filtres Próximas / Historial / Todas, indépendamment du filtre de publication. Les événements passés sont triés du plus récent au plus ancien. L’éditeur permet de modifier `url` et `ticket_status` (available / soon / free / none), avec validation HTTPS. Les nouvelles prestations restent des brouillons par défaut ; Nathalie décide de leur visibilité et lance ensuite la mise à jour de la preview. Les traductions du texte restent préparées à l’enregistrement, mais aucun calendrier externe, flux iCal ou import automatique ne fournit ni ne remplace les dates. Les 26 événements existants sont conservés.

`node cms/import-official-schedule.mjs` prépare un bilan sans écrire ; `--apply` sauvegarde les contenus concernés hors Git dans un dossier privé puis importe uniquement dans Directus dev. Variables privées : `DIRECTUS_URL`, `ADMIN_TOKEN`, `OPENAI_API_KEY` et éventuellement `TRANSLATION_MODEL`. Il préserve les identifiants existants et refuse de publier implicitement un événement auparavant en brouillon/archivé. Il ne déploie jamais en production. Une republication de l’aperçu est nécessaire après les modifications du CMS.

Les fiches CMS publiées font autorité, y compris pour le concert du 7 avril : un lien effacé ou modifié et les états de billetterie ne sont jamais remplacés par les anciennes valeurs locales. Le bouton de réservation du menu et du concert mis en avant apparaît seulement lorsque les entrées sont disponibles et qu'un lien est renseigné.

Validation : `tests/schedule.spec.ts`, `node cms/studio/calendar-browser-check.mjs` (création et modification isolées, changement d’année, année bissextile, erreur conservée, clavier et mobile), `node cms/studio/calendar-cms-build-check.mjs` (vrais builds avec CMS isolé, dates/textes/liens édités et quatre états de billetterie, espagnol/anglais), tests Studio et vérification Astro.

## Provisionnement de l’accès personnel

`node cms/studio/provision-artist.mjs` vérifie la cible sans écriture ; `--apply` crée uniquement le compte personnel de l’artiste avec un mot de passe initial aléatoire, vérifie sa connexion et ses droits éditoriaux, puis configure son ID et son e-mail sur le service Studio dev sans redéploiement automatique. Le compte administrateur et son mot de passe restent inchangés. Les nouveaux accès sont écrits dans un fichier local mode 0600 (`STUDIO_ARTIST_CREDENTIAL_FILE`, par défaut `/tmp/nathalie-studio-artist-access.json`) pour remise au propriétaire ; ils ne sont ni imprimés par le script, ni ajoutés au dépôt, ni envoyés par e-mail. Le script refuse de réinitialiser un compte existant sans son fichier de provisionnement correspondant. Redéployer ensuite Studio dev et vérifier la connexion `nathalie`, le nom affiché, l’édition des contenus et son ARM. Ce mot de passe initial n’a pas d’expiration automatique configurée.

## Filtres multiples et Olivia One

Une fiche accepte plusieurs groupes, pays de résidence, nationalités/pays d’origine, langues, fonctions, genres musicaux, types de concerts, espaces, pays d’activité et étiquettes de campagne. Le genre reste facultatif et explicite. Les classifications sont effaçables, même si les chaînes natives du CRM gardent la limite décrite plus haut. Les filtres combinent les options d’une même catégorie avec OU, puis les catégories avec ET. Les critères peuvent être retirés individuellement ou tous ensemble. Le CSV utilise ` | ` entre valeurs d’une classification et conserve toute la sélection filtrée.

« Escribir con Olivia One » dans la fiche et « Escribir a esta selección » dans la base ouvrent l’éditeur intégré : destinataires révisables, sujet, mise en forme et brouillons persistants, accessibles aussi après rechargement via « Borradores · Olivia One ». La rédaction et la sauvegarde fonctionnent avant connexion du buzón. Les contacts sans adresse et les adresses dupliquées sont exclus de la sélection e-mail, sans modifier les fiches.

La connexion du buzón a été différée par Olivier. Le formulaire de connexion utilise le gateway Olivia One existant (`https://one.o7digitalgroup.com/api`) ; seul son cookie opaque et son jeton CSRF restent dans la session chiffrée du Studio. Le mot de passe est transmis au gateway pour l’authentification et n’est pas conservé par le Studio. L’envoi nécessite une connexion et une confirmation explicite de l’utilisateur. Le serveur résout les destinataires depuis les contacts autorisés et envoie individuellement. Une tentative est persistée avant chaque envoi ; un résultat ambigu bloque sa répétition et demande une vérification dans Olivia One. Aucun e-mail réel n’est envoyé par les tests.

Provisionnement dev additif : `railway run --no-local --service directus --environment dev -- node cms/studio/provision-contacts.mjs`. Le script réutilise la politique privée Studio existante et refuse l’accès Public / Website build. Les tests `contact-classification.test.mjs`, `olivia-mail.test.mjs`, `server.test.mjs` et le parcours Firefox `arm-browser-check.mjs` couvrent validation, persistance, filtrage, CSV, brouillons, autorisation, isolation des cookies et reprise après incident.

## Mapa mental · Temas

Le menu ouvre le moteur O7 commun, avec les thèmes initiaux propres au client. Créer des idées et sous-thèmes, déplacer les bulles, relier deux idées, dessiner, annoter et sauvegarder une ou plusieurs cartes. **Guardar mapa** conserve la carte pour le même espace client. Une révision périmée est refusée et **Guardar copia** permet de conserver un travail concurrent.

Les idées préparent des brouillons éditoriaux privés, distincts du journal et des campagnes publiques. Le bouton de copie et le téléchargement Markdown permettent de poursuivre dans les éditeurs de contenu, mailing ou réseaux sociaux proposés. Les brouillons retravaillés sont conservés lors de la réouverture depuis une idée. Aucun envoi, facturation ou publication n’est déclenché par cette bibliothèque.

La passerelle `/api/editorial/…` réutilise l’identité O7 déjà liée au Studio, après une nouvelle vérification du propriétaire ou de l’identité déléguée. Le navigateur ne peut pas choisir le tenant. Le stockage est dans la table additive `EditorialDocument` de l’API O7 ; ce module ne crée aucune collection CMS publique. Activer d’abord cette migration et l’API O7. Le moteur et ses instructions de reconstruction se trouvent dans `mindmap-source/`.
