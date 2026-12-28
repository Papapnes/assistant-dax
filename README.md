# Assistant DAX

Application statique pour décrire un modèle Power BI et obtenir des propositions de relations, KPI, mesures DAX, visuels et export TMDL.

**Application : https://papapnes.github.io/assistant-dax/**

## Utilisation

Ouvrir la page, décrire les tables (nom, rôle, colonnes), puis cliquer sur **Analyser mon modèle**. **Essayer un exemple** charge trois tables fictives et montre le parcours complet. Les catégories de résultats sont accessibles au clavier. Les mesures cochées et leurs dépendances alimentent le script TMDL.

Les règles reposent sur les noms des colonnes. Elles ne vérifient ni les types, ni les données, ni les relations effectives et n’exécutent pas le DAX. Tester les propositions dans une copie du rapport Power BI avant usage.

## Hébergement

GitHub Pages sert directement `index.html`, `styles.css`, `app.js` et `ui.js` depuis la branche publiée. Aucun build ni serveur applicatif requis. Pour une exécution locale, servir ce dossier avec `python -m http.server 8080`.

## Confidentialité

Le modèle et les résultats restent en mémoire dans le navigateur. Aucune API d’IA ni télémétrie n’est utilisée. Le rechargement efface le modèle. Seule la préférence de thème est éventuellement mémorisée dans `localStorage`. Les liens de documentation externes ne sont ouverts qu’à la demande.

## Structure

- `app.js` : moteur de règles DAX/TMDL original, conservé sans modification lors de la refonte.
- `ui.js` : aperçu interactif, thème, validation des champs et présentation des résultats.
- `styles.css` : mise en page responsive et thèmes clair/sombre.
- `DESIGN.md` : décisions visuelles.

## Vérification

Les dépendances sont réservées aux tests et ne sont pas chargées dans le site :

```sh
npm install
npm test
```

Les tests DOM couvrent l’aperçu, les champs invalides, les résultats et onglets clavier, la copie, le TMDL, l’invalidation d’un export après modification, le retrait de tables, le thème et l’échappement du contenu fourni. Ils ne remplacent pas une vérification dans Power BI ni un contrôle visuel dans un navigateur.
