# Sauvegarde Nathalie — 5 décembre 2026

La racine de cette branche conserve le projet au commit 31e79d9d9f7f7a9b31c19bac1ab8122d391a56f8, avec les correctifs du calendrier et du Studio actuellement déployés. L'ancien historique de backup est conservé.

La source web publiée a été construite depuis la version déjà en ligne, puis corrigée sans publier les autres développements de dev. Le fichier production/source.patch permet de reconstruire exactement ses 362 fichiers source depuis le commit de référence. La reconstruction a été vérifiée : arbre Git f0f41b2f6165738ec08ed251b331cf9aea65a8ff. Les identifiants des déploiements et les résultats des contrôles figurent dans production/manifest.json.

## Restaurer la source web publiée

Depuis un clone de ce dépôt, exporter le commit de référence dans un dossier vide, puis appliquer le patch :

```sh
mkdir /chemin/restauration-site
git archive 31e79d9d9f7f7a9b31c19bac1ab8122d391a56f8 | tar -x -C /chemin/restauration-site
git -C /chemin/restauration-site apply --binary /chemin/clone-backup/backups/production/source.patch
```

Le projet ainsi reconstitué se construit avec les variables privées CMS appropriées. Ne pas déployer cette restauration sans autorisation explicite. Pour restaurer le service Studio, utiliser les fichiers cms/studio de la racine de la branche backup, qui incluent les correctifs récents de connexion et de publication, plutôt que leur ancienne copie dans la source web reconstituée.

## Périmètre et contrôles

Cette sauvegarde Git contient le code, la provenance des déploiements et un patch de restauration. Elle ne contient pas la base Directus, les volumes de médias Railway, les mots de passe ou les variables privées. Les contenus et médias nécessitent leurs sauvegardes distinctes.

Contrôles réels : connexion artiste, création/modification/rechargement d'un concert en brouillon, date bissextile, ajout/remplacement d'une photo en brouillon, persistance du crédit, aperçu privé, mobile, guide et déconnexion. Les seules fiches et images créées étaient synthétiques et ont été supprimées ; aucune publication de contenu client n'a été déclenchée.

Contrôles isolés : publication, calendrier Firefox et syntaxe Studio réussis. La suite Studio contient 141 tests réussis sur 142 ; le contrôle de catalogue éditorial signale encore le libellé technique « OFF » du bouton sonore du hero. Cet échec est conservé dans le bilan, sans annoncer que toute la suite est verte.
