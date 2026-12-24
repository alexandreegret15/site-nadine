// Espace Nadine : écrit, modifie et supprime les actualités (fichiers articles/*.md du dépôt GitHub)
// via l'API GitHub, avec une clé d'accès personnelle limitée à ce dépôt, gardée sur l'appareil de Nadine.
// Chaque enregistrement republie le site tout seul (workflow « Mise à jour des annonces », ≈ 2 min).
(() => {
  "use strict";
  const DEPOT = "alexandreegret15/site-nadine";
  const BRANCHE = "main";
  const API = "https://api.github.com/repos/" + DEPOT + "/contents/";
  const CLE = "nm-espace-cle";
  const CONNUS = ["title", "date", "categorie", "image", "resume", "brouillon", "publication", "pdf", "pdf_titre"];
  const PDF_MAX = 15 * 1024 * 1024;
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

  // ---------- Clé d'accès (lien magique #cle=… envoyé par Alexandre, ou saisie) ----------
  const m = location.hash.match(/cle=([^&]+)/);
  if (m) { localStorage.setItem(CLE, decodeURIComponent(m[1])); history.replaceState(null, "", location.pathname); }
  let cle = localStorage.getItem(CLE) || "";

  async function gh(chemin, options = {}) {
    const r = await fetch(API + chemin, { ...options, headers: { Accept: "application/vnd.github+json", Authorization: "Bearer " + cle, ...(options.body ? { "Content-Type": "application/json" } : {}) }, cache: "no-store" });
    if (r.status === 401) { deconnecter("Votre clé d'accès n'est plus valable. Demandez-en une nouvelle à Alexandre."); throw new Error("cle"); }
    if (!r.ok && r.status !== 404) throw new Error("GitHub " + r.status + " " + (await r.text()).slice(0, 200));
    return r.status === 404 ? null : r.json();
  }
  async function verifierCle() {
    const r = await fetch("https://api.github.com/repos/" + DEPOT, { headers: { Authorization: "Bearer " + cle }, cache: "no-store" });
    if (!r.ok) return false;
    const d = await r.json();
    return !!(d.permissions && d.permissions.push);
  }
  function deconnecter(message) {
    localStorage.removeItem(CLE); cle = "";
    $("#ecran-app").hidden = true; $("#deconnexion").hidden = true; $("#ecran-connexion").hidden = false;
    const e = $("#erreur-cle"); e.hidden = !message; e.textContent = message || "";
  }
  function entrer() { $("#ecran-connexion").hidden = true; $("#ecran-app").hidden = false; $("#deconnexion").hidden = false; nouveau(); }

  $("#form-cle").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    cle = $("#cle").value.trim();
    sablier("Vérification…");
    const ok = await verifierCle().catch(() => false);
    sablier(false);
    if (!ok) { $("#erreur-cle").hidden = false; $("#erreur-cle").textContent = "Cette clé ne fonctionne pas. Vérifiez qu'elle est complète, ou demandez-la à Alexandre."; return; }
    localStorage.setItem(CLE, cle); entrer();
  });
  $("#deconnexion").addEventListener("click", () => { if (confirm("Se déconnecter de cet appareil ? Il faudra saisir à nouveau la clé.")) deconnecter(); });

  // ---------- Base64 UTF-8 ----------
  const versB64 = (octets) => { let s = ""; for (let i = 0; i < octets.length; i += 0x8000) s += String.fromCharCode.apply(null, octets.subarray(i, i + 0x8000)); return btoa(s); };
  const texteB64 = (t) => versB64(new TextEncoder().encode(t));
  const b64Texte = (b) => new TextDecoder().decode(Uint8Array.from(atob(b.replace(/\s/g, "")), (c) => c.charCodeAt(0)));

  // ---------- Lecture / écriture des articles (même format que Pages CMS) ----------
  const slug = (t) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 70).replace(/-+$/, "") || "actualite";
  const slugFichier = (f) => slug(f.replace(/\.md$/i, "").replace(/^\d{4}-\d{2}-\d{2}-/, ""));
  function valeurYaml(v) {
    v = v.trim();
    if (v.startsWith('"')) { try { return JSON.parse(v); } catch { return v.slice(1, -1); } }
    if (v.startsWith("'")) return v.slice(1, -1).replace(/''/g, "'");
    return v;
  }
  function lire(contenu) {
    const r = { donnees: {}, autres: [], corps: contenu };
    const mm = contenu.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
    if (!mm) return r;
    r.corps = mm[2].replace(/^\r?\n/, "");
    let cle = null, bloc = [];
    const fin = () => {
      if (!cle) return;
      if (CONNUS.includes(cle)) {
        const [premiere, ...suite] = bloc;
        const v = premiere.replace(/^[^:]+:\s*/, "");
        r.donnees[cle] = /^[>|]/.test(v) ? suite.map((l) => l.trim()).join(/^>/.test(v) ? " " : "\n").trim() : valeurYaml(v);
      } else r.autres.push(...bloc);
    };
    for (const l of mm[1].split(/\r?\n/)) {
      const k = l.match(/^([A-Za-z_][\w-]*):/);
      if (k) { fin(); cle = k[1]; bloc = [l]; } else bloc.push(l);
    }
    fin();
    return r;
  }
  function ecrire(d, autres, corps) {
    const lignes = ["---", "title: " + JSON.stringify(d.title), "date: " + d.date, "categorie: " + JSON.stringify(d.categorie)];
    if (d.image) lignes.push("image: " + JSON.stringify(d.image));
    if (d.resume) lignes.push("resume: " + JSON.stringify(d.resume));
    if (d.publication) lignes.push("publication: " + JSON.stringify(d.publication));
    if (d.pdf) lignes.push("pdf: " + JSON.stringify(d.pdf));
    if (d.pdf && d.pdf_titre) lignes.push("pdf_titre: " + JSON.stringify(d.pdf_titre));
    lignes.push("brouillon: " + (d.brouillon ? "true" : "false"), ...autres, "---", "");
    return lignes.join("\n") + corps.trim() + "\n";
  }

  // ---------- Mini rendu Markdown pour l'aperçu ----------
  function rendu(md) {
    const enLigne = (t) => esc(t).replace(/&lt;u&gt;([\s\S]+?)&lt;\/u&gt;/g, "<u>$1</u>").replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/(^|[^*])\*([^*]+)\*/g, "$1<em>$2</em>")
      .replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
    return md.trim().split(/\n\s*\n/).map((b) => {
      if (/^#{1,3} /.test(b)) return "<h2>" + enLigne(b.replace(/^#+ /, "")) + "</h2>";
      if (/^\s*[-*] /m.test(b) && b.split("\n").every((l) => /^\s*[-*] /.test(l))) return "<ul>" + b.split("\n").map((l) => "<li>" + enLigne(l.replace(/^\s*[-*] /, "")) + "</li>").join("") + "</ul>";
      return "<p>" + enLigne(b).replace(/\n/g, "<br>") + "</p>";
    }).join("");
  }
  // Programmation : "2026-12-10T09:00" (heure de l'appareil) <-> "2026-12-10T09:00:00+01:00"
  const deux = (n) => String(n).padStart(2, "0");
  const localVersIso = (v) => { const d = new Date(v); const o = -d.getTimezoneOffset(); return v.slice(0, 16) + ":00" + (o >= 0 ? "+" : "-") + deux(Math.floor(Math.abs(o) / 60)) + ":" + deux(Math.abs(o) % 60); };
  const isoVersLocal = (iso) => { const d = new Date(iso); return isNaN(d) ? "" : d.getFullYear() + "-" + deux(d.getMonth() + 1) + "-" + deux(d.getDate()) + "T" + deux(d.getHours()) + ":" + deux(d.getMinutes()); };
  const quandFR = (iso) => { const d = new Date(iso); return d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" }) + " à " + d.getHours() + " h" + (d.getMinutes() ? deux(d.getMinutes()) : ""); };
  const tailleFR = (o) => o >= 1048576 ? (o / 1048576).toFixed(1).replace(".", ",") + " Mo" : Math.max(1, Math.round(o / 1024)) + " Ko";
  const dateFR = (iso) => iso ? new Date(iso + "T12:00:00Z").toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) : "";
  const cheminImg = (src) => !src ? "" : /^(https?:|data:|blob:)/.test(src) ? src : src.replace(/^\/+/, "").replace(/^site\//, "");

  // ---------- Formulaire ----------
  const f = { titre: $("#f-titre"), resume: $("#f-resume"), texte: $("#f-texte"), date: $("#f-date"), photo: $("#f-photo"), pdf: $("#f-pdf"), pdfTitre: $("#f-pdf-titre"), programme: $("#f-programme") };
  let edition = null;      // { chemin, sha, autres, image } quand on modifie un article existant
  let photoNouvelle = null; // { blob, url }
  let photoActuelle = "";
  let pdfNouveau = null;    // File choisi
  let pdfActuel = "";       // chemin déjà enregistré, ex. /docs/x.pdf
  let categorie = "Actualité";

  function choisirCategorie(v) {
    categorie = v;
    document.querySelectorAll("#f-categorie button").forEach((b) => b.setAttribute("aria-checked", String(b.dataset.val === v)));
    majApercu();
  }
  document.querySelectorAll("#f-categorie button").forEach((b) => b.addEventListener("click", () => choisirCategorie(b.dataset.val)));

  function majPhoto() {
    const src = photoNouvelle ? photoNouvelle.url : cheminImg(photoActuelle);
    $("#photo-apercu").hidden = !src; if (src) $("#photo-apercu").src = src;
    $("#photo-vide").hidden = !!src; $("#photo-retirer").hidden = !src;
    majApercu();
  }
  // Photo de téléphone : remise à l'endroit et réduite à 1600 px avant l'envoi (rapide même en 4G)
  f.photo.addEventListener("change", async () => {
    const fichier = f.photo.files[0]; if (!fichier) return;
    try {
      const img = await createImageBitmap(fichier, { imageOrientation: "from-image" });
      const k = Math.min(1, 1600 / Math.max(img.width, img.height));
      const c = document.createElement("canvas"); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      const blob = await new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.82));
      if (photoNouvelle) URL.revokeObjectURL(photoNouvelle.url);
      photoNouvelle = { blob, url: URL.createObjectURL(blob) };
    } catch { erreur("Cette photo n'a pas pu être lue. Essayez une photo au format JPG."); }
    f.photo.value = ""; majPhoto();
  });
  $("#photo-retirer").addEventListener("click", () => { photoNouvelle = null; photoActuelle = ""; majPhoto(); });

  // ---------- PDF joint ----------
  const nomDepuisFichier = (n) => n.replace(/\.pdf$/i, "").replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim();
  function majPdf() {
    const a = !!(pdfNouveau || pdfActuel);
    $("#pdf-joint").hidden = !a; $("#pdf-titre-zone").hidden = !a; $("#pdf-choisir").hidden = a;
    if (pdfNouveau) { $("#pdf-nom").textContent = pdfNouveau.name; $("#pdf-taille").textContent = "PDF · " + tailleFR(pdfNouveau.size); }
    else if (pdfActuel) { $("#pdf-nom").textContent = pdfActuel.split("/").pop(); $("#pdf-taille").textContent = "Déjà en ligne"; }
    majApercu();
  }
  f.pdf.addEventListener("change", () => {
    const fichier = f.pdf.files[0]; f.pdf.value = ""; if (!fichier) return;
    if (!/pdf$/i.test(fichier.type) && !/\.pdf$/i.test(fichier.name)) { erreur("Ce fichier n'est pas un PDF."); return; }
    if (fichier.size > PDF_MAX) { erreur("Ce PDF est trop lourd (" + tailleFR(fichier.size) + "). Maximum : 15 Mo."); return; }
    erreur(""); pdfNouveau = fichier;
    if (!f.pdfTitre.value.trim()) f.pdfTitre.value = nomDepuisFichier(fichier.name);
    majPdf();
  });
  $("#pdf-retirer").addEventListener("click", () => { pdfNouveau = null; pdfActuel = ""; f.pdfTitre.value = ""; majPdf(); });
  f.pdfTitre.addEventListener("input", () => majApercu());

  // Boutons de mise en forme
  document.querySelectorAll("[data-outil]").forEach((b) => b.addEventListener("click", () => {
    const t = f.texte, d = t.selectionStart, fin = t.selectionEnd, sel = t.value.slice(d, fin);
    let ajout;
    if (b.dataset.outil === "gras") ajout = "**" + (sel || "texte en gras") + "**";
    else if (b.dataset.outil === "souligne") ajout = "<u>" + (sel || "texte souligné") + "</u>";
    else if (b.dataset.outil === "titre") ajout = "\n\n## " + (sel || "Intertitre") + "\n\n";
    else if (b.dataset.outil === "liste") ajout = "\n" + (sel || "premier point\ndeuxième point").split("\n").map((l) => "- " + l).join("\n") + "\n";
    else { const url = prompt("Adresse du lien (commence par https://)", "https://"); if (!url || url === "https://") return; ajout = "[" + (sel || "texte du lien") + "](" + url.trim() + ")"; }
    t.setRangeText(ajout, d, fin, "end"); t.focus(); majApercu();
  }));

  function majApercu() {
    $("#ap-titre").textContent = f.titre.value.trim() || "Votre titre";
    $("#ap-resume").textContent = f.resume.value.trim() || (f.texte.value.trim() ? f.texte.value.replace(/<[^>]+>/g, "").replace(/[#*\[\]()-]/g, "").trim().slice(0, 160) + "…" : "Votre résumé apparaîtra ici.");
    $("#ap-cat").textContent = categorie;
    $("#ap-date").textContent = dateFR(f.date.value);
    const src = photoNouvelle ? photoNouvelle.url : cheminImg(photoActuelle);
    $("#ap-img").innerHTML = src ? '<img alt="" src="' + esc(src) + '">' : "<span>“</span>";
    $("#ap-texte").innerHTML = rendu(f.texte.value);
    const avecPdf = !!(pdfNouveau || pdfActuel);
    $("#ap-pdf").hidden = !avecPdf;
    if (avecPdf) $("#ap-pdf-nom").textContent = f.pdfTitre.value.trim() || nomDepuisFichier((pdfNouveau ? pdfNouveau.name : pdfActuel.split("/").pop()));
  }
  [f.titre, f.resume, f.texte, f.date].forEach((el) => el.addEventListener("input", majApercu));
  document.querySelectorAll('input[name=pub]').forEach((r) => r.addEventListener("change", majBouton));
  const mode = () => document.querySelector("input[name=pub]:checked").value;
  function majBouton() {
    const m = mode();
    $("#bouton-envoyer").textContent = m === "publier" ? "Publier" : m === "programmer" ? "Programmer" : "Enregistrer le brouillon";
    $("#zone-programme").hidden = m !== "programmer";
    $("#zone-date").hidden = m === "programmer";
    if (m === "programmer" && !f.programme.value) { const d = new Date(Date.now() + 864e5); d.setHours(9, 0, 0, 0); f.programme.value = isoVersLocal(d.toISOString()); }
    if (m === "programmer" && f.programme.value) f.date.value = f.programme.value.slice(0, 10);
    majApercu();
  }
  f.programme.addEventListener("input", () => { if (f.programme.value) f.date.value = f.programme.value.slice(0, 10); majApercu(); });

  function erreur(msg) { const e = $("#erreur-form"); e.hidden = !msg; e.textContent = msg || ""; if (msg) e.scrollIntoView({ block: "center", behavior: "smooth" }); }
  function sablier(texte) { $("#sablier").hidden = !texte; if (texte) $("#sablier-texte").textContent = texte; }

  function nouveau() {
    edition = null; photoNouvelle = null; photoActuelle = ""; pdfNouveau = null; pdfActuel = ""; f.pdfTitre.value = ""; f.programme.value = "";
    f.titre.value = f.resume.value = f.texte.value = "";
    f.date.value = new Date().toLocaleDateString("sv-SE");
    document.querySelector('input[name=pub][value=publier]').checked = true;
    $("#titre-form").textContent = "Nouvelle actualité"; $("#bouton-annuler").hidden = true;
    choisirCategorie("Actualité"); majPhoto(); majPdf(); majBouton(); erreur(""); onglet("ecrire");
  }

  $("#form-article").addEventListener("submit", async (ev) => {
    ev.preventDefault(); erreur("");
    const titre = f.titre.value.trim();
    if (!titre) { erreur("Il manque le titre."); f.titre.focus(); return; }
    if (!f.texte.value.trim()) { erreur("Il manque le texte de l'actualité."); f.texte.focus(); return; }
    const m = mode(), brouillon = m === "brouillon";
    let publication = "";
    if (m === "programmer") {
      if (!f.programme.value) { erreur("Choisissez la date et l'heure de publication."); f.programme.focus(); return; }
      if (new Date(f.programme.value) <= new Date()) { erreur("Cette date est déjà passée. Choisissez une date à venir, ou « Maintenant »."); f.programme.focus(); return; }
      publication = localVersIso(f.programme.value);
    }
    const date = (m === "programmer" ? f.programme.value.slice(0, 10) : f.date.value) || new Date().toLocaleDateString("sv-SE");
    const chemin = edition ? edition.chemin : "articles/" + date + "-" + slug(titre) + ".md";
    $("#bouton-envoyer").disabled = true;
    try {
      let image = photoActuelle;
      if (photoNouvelle) {
        sablier("Envoi de la photo…");
        const nomPhoto = date + "-" + slug(titre).slice(0, 40).replace(/-+$/, "") + "-" + Date.now().toString(36) + ".jpg";
        const octets = new Uint8Array(await photoNouvelle.blob.arrayBuffer());
        await gh("site/img/blog/" + nomPhoto, { method: "PUT", body: JSON.stringify({ message: "Actualités : photo " + nomPhoto, content: versB64(octets), branch: BRANCHE }) });
        image = "/img/blog/" + nomPhoto;
      }
      let pdf = pdfActuel;
      if (pdfNouveau) {
        sablier("Envoi du PDF…");
        const nomPdf = date + "-" + (slug(nomDepuisFichier(pdfNouveau.name)).slice(0, 50).replace(/-+$/, "") || "document") + "-" + Date.now().toString(36) + ".pdf";
        await gh("site/docs/" + nomPdf, { method: "PUT", body: JSON.stringify({ message: "Actualités : document " + nomPdf, content: versB64(new Uint8Array(await pdfNouveau.arrayBuffer())), branch: BRANCHE }) });
        pdf = "/docs/" + nomPdf;
      }
      sablier(brouillon ? "Enregistrement du brouillon…" : publication ? "Programmation…" : "Publication…");
      let sha = edition ? edition.sha : undefined;
      if (!edition) { const existe = await gh(chemin + "?ref=" + BRANCHE); if (existe) throw new Error("existe"); }
      const contenu = ecrire({ title: titre, date, categorie, image, resume: f.resume.value.trim().replace(/\s+/g, " "), brouillon, publication, pdf, pdf_titre: f.pdfTitre.value.trim() }, edition ? edition.autres : [], f.texte.value);
      await gh(chemin, { method: "PUT", body: JSON.stringify({ message: (edition ? "Actualités : modification de " : "Actualités : nouvel article ") + chemin.split("/").pop(), content: texteB64(contenu), branch: BRANCHE, ...(sha ? { sha } : {}) }) });
      sablier(false);
      const s = slugFichier(chemin.split("/").pop());
      $("#fini-titre").textContent = brouillon ? "Brouillon enregistré" : publication ? "C'est programmé !" : "C'est publié !";
      $("#fini-texte").textContent = brouillon
        ? "Dans 2 minutes environ, vous pourrez le relire sur votre site. Il reste invisible pour vos visiteurs tant que vous ne le publiez pas."
        : publication ? "Votre actualité sera publiée " + quandFR(publication) + ". D'ici là, vous pouvez la relire (dans 2 minutes) ou la modifier dans « Mes actualités »."
        : "Votre actualité sera visible sur votre site dans 2 minutes environ.";
      $("#fini-voir").href = "blog/" + s + ".html";
      $("#fini-voir").textContent = brouillon || publication ? "Relire l'article" : "Voir sur le site";
      onglet("fini");
    } catch (e) {
      sablier(false);
      if (e.message === "cle") return;
      erreur(e.message === "existe" ? "Une actualité porte déjà ce titre à cette date. Changez légèrement le titre."
        : /409|422/.test(e.message) ? "L'article a été modifié ailleurs entre-temps. Ouvrez « Mes actualités » et recommencez."
        : "L'enregistrement n'a pas marché (connexion ?). Votre texte est toujours là : réessayez dans un instant.");
      console.error(e);
    } finally { $("#bouton-envoyer").disabled = false; }
  });
  $("#bouton-annuler").addEventListener("click", () => { nouveau(); });
  $("#fini-autre").addEventListener("click", nouveau);
  $("#bouton-nouvelle").addEventListener("click", nouveau);

  // ---------- Liste des actualités ----------
  async function charger() {
    $("#liste-etat").textContent = "Chargement…"; $("#liste").innerHTML = "";
    try {
      const fichiers = ((await gh("articles?ref=" + BRANCHE)) || []).filter((x) => x.name.endsWith(".md"));
      const articles = await Promise.all(fichiers.map(async (x) => {
        const d = await gh(x.path + "?ref=" + BRANCHE);
        const a = lire(b64Texte(d.content));
        return { chemin: x.path, sha: d.sha, nom: x.name, ...a };
      }));
      articles.sort((a, b) => String(b.donnees.date || b.nom).localeCompare(String(a.donnees.date || a.nom)));
      $("#liste-etat").textContent = articles.length ? articles.length + " actualité" + (articles.length > 1 ? "s" : "") : "Aucune actualité pour le moment.";
      $("#liste").innerHTML = articles.map((a, i) => {
        const d = a.donnees, br = d.brouillon === "true" || d.brouillon === true, img = cheminImg(d.image);
        const prog = !br && d.publication && new Date(d.publication) > new Date();
        return `<div class="ligne">
  <div class="vignette">${img ? `<img src="${esc(img)}" alt="" loading="lazy" onerror="this.remove()">` : "“"}</div>
  <div class="ligne-txt">
    <span class="etat ${br ? "brouillon" : prog ? "programme" : "en-ligne"}">${br ? "Brouillon" : prog ? "Programmé · " + esc(quandFR(d.publication)) : "En ligne"}</span>
    <strong>${esc(d.title || a.nom)}</strong>
    <small>${esc(d.categorie || "Actualité")} · ${esc(dateFR(String(d.date || "").slice(0, 10)))}${d.pdf ? " · PDF joint" : ""}</small>
    <div class="ligne-actions"><button data-modif="${i}">Modifier</button><a href="blog/${slugFichier(a.nom)}.html" target="_blank" rel="noopener">Voir</a><button class="suppr" data-suppr="${i}">Supprimer</button></div>
  </div></div>`;
      }).join("");
      $("#liste").querySelectorAll("[data-modif]").forEach((b) => b.addEventListener("click", () => modifier(articles[b.dataset.modif])));
      $("#liste").querySelectorAll("[data-suppr]").forEach((b) => b.addEventListener("click", () => supprimer(articles[b.dataset.suppr])));
    } catch (e) { if (e.message !== "cle") $("#liste-etat").textContent = "Impossible de charger vos actualités (connexion ?). Réessayez dans un instant."; console.error(e); }
  }
  function modifier(a) {
    const d = a.donnees;
    edition = { chemin: a.chemin, sha: a.sha, autres: a.autres };
    photoNouvelle = null; photoActuelle = d.image || "";
    pdfNouveau = null; pdfActuel = d.pdf || ""; f.pdfTitre.value = d.pdf_titre || "";
    const prog = d.publication && new Date(d.publication) > new Date();
    f.programme.value = prog ? isoVersLocal(d.publication) : "";
    f.titre.value = d.title || ""; f.resume.value = d.resume || ""; f.texte.value = a.corps.trim();
    f.date.value = String(d.date || "").slice(0, 10);
    document.querySelector(`input[name=pub][value=${d.brouillon === "true" || d.brouillon === true ? "brouillon" : prog ? "programmer" : "publier"}]`).checked = true;
    $("#titre-form").textContent = "Modifier l'actualité"; $("#bouton-annuler").hidden = false;
    choisirCategorie(d.categorie || "Actualité"); majPhoto(); majPdf(); majBouton(); erreur(""); onglet("ecrire");
  }
  async function supprimer(a) {
    if (!confirm("Supprimer « " + (a.donnees.title || a.nom) + " » ? Elle disparaîtra du site dans 2 minutes.\n\nAstuce : pour la retirer sans la perdre, ouvrez-la et choisissez « Garder en brouillon ».")) return;
    sablier("Suppression…");
    try { await gh(a.chemin, { method: "DELETE", body: JSON.stringify({ message: "Actualités : suppression de " + a.nom, sha: a.sha, branch: BRANCHE }) }); }
    catch (e) { if (e.message !== "cle") alert("La suppression n'a pas marché. Réessayez dans un instant."); }
    sablier(false); charger();
  }

  // ---------- Onglets ----------
  function onglet(nom) {
    ["ecrire", "liste", "fini"].forEach((n) => { $("#onglet-" + n).hidden = n !== nom; });
    document.querySelectorAll("[data-onglet]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.onglet === nom)));
    $(".onglets").hidden = nom === "fini";
    if (nom === "liste") charger();
    window.scrollTo(0, 0);
  }
  document.querySelectorAll("[data-onglet]").forEach((b) => b.addEventListener("click", () => onglet(b.dataset.onglet)));

  // ---------- Démarrage ----------
  if (cle) entrer(); else $("#ecran-connexion").hidden = false;
  // Exposé pour les tests
  window.__espace = { lire, ecrire, slug, rendu };
})();
