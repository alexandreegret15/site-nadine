# Site de Nadine Malfilatre, prototype

Site vitrine statique dont la liste des biens est reprise chaque jour depuis
sa page Propriétés Privées : https://www.proprietes-privees.com/negociateur/nadine.malfilatre

## Comment ça marche

1. Chaque matin à 6 h, GitHub Actions lance `scraper/fetch-annonces.mjs`.
   Le workflow tourne aussi à chaque modification du dépôt (ex. un nouvel article) et construit d'abord le blog.
   Si la reprise des annonces échoue, le site est quand même publié (blog à jour, annonces de la veille)
   et GitHub envoie l'e-mail d'échec.
2. Le script lit la page de Nadine, repère les références d'annonces (ex. `466586NMAL`),
   ouvre chaque fiche et en tire titre, ville, prix, surface, pièces, DPE, description et photos.
3. Le résultat est écrit dans `site/data/annonces.json` puis le dossier `site/` est publié
   sur GitHub Pages. La page affiche les biens à partir de ce fichier.
4. Garde-fous : si la page est indisponible ou ne renvoie plus aucune annonce, on garde
   les données de la veille et GitHub envoie un e-mail d'échec. Une annonce vendue
   disparaît simplement le lendemain.

Coût : 0 € (GitHub gratuit). Nom de domaine en option, environ 10 €/an (ex. nadine-malfilatre-immobilier.fr).

## Mise en route (≈ 20 min)

1. Créer un compte GitHub et un dépôt (ex. `site-nadine`), y déposer ce dossier.
2. Dépôt → Settings → Pages → Source : **GitHub Actions**.
3. Onglet Actions → « Mise à jour des annonces » → **Run workflow** pour un premier essai.
4. Le site est en ligne à `https://<compte>.github.io/site-nadine/`.
5. (Option) Settings → Pages → Custom domain pour brancher le nom de domaine.

## Écrire un article (Actualités), sans coder

### Espace Nadine (recommandé) : https://immobilier-normandie-nm.fr/espace-nadine.html

Page privée aux couleurs du site (absente des menus et de Google), pensée pour le téléphone :
écrire une actualité (titre, catégorie, photo, résumé, texte, aperçu en direct), publier ou garder
en brouillon, modifier ou supprimer ses actualités. Code : `site/espace-nadine.html`,
`site/js/espace-nadine.js`, `site/css/espace-nadine.css`. Les fichiers sont écrits dans `articles/`
(et les photos, déjà réduites à 1600 px, dans `site/img/blog/`) par l'API GitHub.

Programmer : « Quand publier ? » → Programmer, date et heure. Le fichier reçoit `publication:` (heure de
Paris avec fuseau) ; tant que l'heure n'est pas passée, l'article est traité comme un brouillon (lien seul,
liste sur /blog/apercu.html). La tâche horaire `.github/workflows/publications-programmees.yml`
(`blog/programmes.mjs`) republie le site dès qu'un article programmé est arrivé à son heure : publication
dans l'heure qui suit.

PDF joint : un PDF par article (15 Mo max), enregistré dans `site/docs/`, champs `pdf:` et `pdf_titre:` ;
l'article affiche un bouton « Télécharger le document PDF » avec sa taille.

Mise en route (Alexandre, une fois) :
1. GitHub → Settings → Developer settings → Personal access tokens → **Fine-grained tokens** →
   Generate new token. Nom « Espace Nadine », durée la plus longue proposée,
   Repository access : **Only select repositories** → `site-nadine`,
   Permissions → Repository → **Contents : Read and write**. Copier la clé.
2. Envoyer à Nadine le lien `https://immobilier-normandie-nm.fr/espace-nadine.html#cle=<la clé>`.
   À la première ouverture, la clé est gardée sur son téléphone et retirée de l'adresse.
   Elle ajoute ensuite la page à son écran d'accueil.
3. À l'expiration de la clé, l'espace affiche « clé plus valable » : en générer une nouvelle.

La clé permet d'écrire dans tout le dépôt (GitHub ne sait pas limiter à un dossier) : elle ne doit
être donnée qu'à Nadine. En cas de perte du téléphone, la supprimer sur GitHub.

### Pages CMS (solution de secours)

Les articles sont des fichiers texte dans `articles/`. On les écrit avec **Pages CMS**, un éditeur
en ligne gratuit qui se branche sur le dépôt GitHub (réglages dans `.pages.yml`).

### Mise en route (Alexandre, une seule fois, ≈ 10 min)

1. Aller sur https://app.pagescms.org, **Sign in with GitHub**, puis installer l'application
   Pages CMS sur le dépôt `site-nadine` uniquement.
2. Ouvrir le projet `site-nadine` → menu **Collaborators** → **Invite collaborator** →
   saisir l'adresse e-mail de Nadine.
3. Nadine reçoit un e-mail, clique sur le lien et se connecte avec cette même adresse
   (code reçu par e-mail). **Pas besoin de compte GitHub** ; elle ne voit que les Actualités
   et ne peut pas toucher au reste du site.

### Publier (Nadine, depuis son téléphone ou son ordinateur)

1. https://app.pagescms.org → **Actualités** → **Ajouter**.
2. Remplir : titre, date, catégorie, photo (facultative), résumé, texte. Les photos de téléphone
   sont acceptées telles quelles : le site les réduit et les remet à l'endroit tout seul.
3. **Enregistrer**. L'article est en ligne en 2 minutes environ.

**Relire avant de publier** : cocher « Brouillon » puis enregistrer. Deux minutes plus tard,
l'article est visible sur https://immobilier-normandie-nm.fr/blog/apercu.html (page non référencée,
absente des menus, de l'accueil et de Google). Décocher « Brouillon » et enregistrer pour publier.

Les articles écrits dans Pages CMS sont signés du nom de l'auteur dans l'historique GitHub.

Plan B sans Pages CMS : sur github.com, dossier `articles/`, copier un fichier existant
et modifier le texte entre les `---` (titre, date…) puis le contenu en dessous.

Le style des pages Actualités est repris automatiquement de `site/index.html`
(`blog/build.mjs`) : changer la charte de l'accueil change aussi le blog. La page d'accueil
affiche les 3 derniers articles et masque la rubrique s'il n'y en a aucun.

## Tester en local

```bash
npm install
npm test            # vérifie l'extraction et la lecture des articles
npm run blog        # construit les pages Actualités dans site/blog/
npm run annonces    # récupère les vraies annonces
npx serve site      # ouvre le site sur http://localhost:3000
```

## À savoir

- Le script dépend de la mise en page de proprietes-privees.com : si le réseau la change,
  il faudra ajuster `extraireAnnonce`. Le premier `npm run annonces` sert de validation réelle.
- Photos : avec l'accord du réseau, le script copie les photos dans `site/photos/<réf>/`
  et supprime celles des biens retirés de la vente. Si une copie échoue, le site affiche
  la photo d'origine en lien direct.
- Formulaire de contact : à relier à un service d'envoi (Formspree, Web3Forms…) à la mise en ligne.
