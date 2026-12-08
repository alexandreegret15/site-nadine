// Utilisé par la tâche horaire « Publications programmées » : dit s'il faut republier le site,
// c'est-à-dire si un article programmé a atteint son heure mais n'est pas encore en ligne.
// Écrit "a_publier=true|false" dans $GITHUB_OUTPUT (ou l'affiche en local).
import { readFileSync, readdirSync, appendFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { lireArticle, SITE_URL } from "./build.mjs";

const dossier = join(dirname(fileURLToPath(import.meta.url)), "..", "articles");
const maintenant = new Date();
const echus = readdirSync(dossier).filter((f) => f.endsWith(".md"))
  .map((f) => lireArticle(f, readFileSync(join(dossier, f), "utf8")))
  .filter((a) => !a.brouillon && a.publication && a.publication <= maintenant);

let aPublier = false;
if (echus.length) {
  let enLigne = [];
  try { enLigne = (await (await fetch(SITE_URL + "blog/articles.json", { cache: "no-store" })).json()).articles.map((a) => a.slug); }
  catch { enLigne = []; } // site injoignable : on republie par prudence
  const manquants = echus.filter((a) => !enLigne.includes(a.slug));
  aPublier = manquants.length > 0;
  for (const a of manquants) console.log("À publier : " + a.titre + " (prévu " + a.publication.toISOString() + ")");
}
console.log("a_publier=" + aPublier);
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, "a_publier=" + aPublier + "\n");
