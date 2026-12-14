
require("dotenv").config();

const fs = require("fs");
const readline = require("readline");
const bcrypt = require("bcryptjs");

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

function demander(question) {
  return new Promise(resolve => {
    rl.question(question, resolve);
  });
}

async function main() {
  console.log("\n=== CROQUIS FAST FOOD ===");
  console.log("Création du compte administrateur\n");

  const email = (await demander("Ton adresse e-mail : "))
    .trim()
    .toLowerCase();

  const telephone = (await demander("Ton numéro de téléphone : "))
    .trim();

  const motdepasse = await demander("Choisis un mot de passe fort : ");

  if (!email.includes("@") || !telephone || motdepasse.length < 12) {
    console.log("\nVérifie les informations. Le mot de passe doit avoir au moins 12 caractères.");
    rl.close();
    return;
  }

  const hash = await bcrypt.hash(motdepasse, 12);

  let env = fs.readFileSync(".env", "utf8");

  function remplacer(cle, valeur) {
    const ligne = new RegExp("^" + cle + "=.*$", "m");
    if (ligne.test(env)) {
      env = env.replace(ligne, cle + "=" + valeur);
    } else {
      env += "\n" + cle + "=" + valeur;
    }
  }

  remplacer("ADMIN_EMAIL", email);
  remplacer("ADMIN_PHONE", telephone);
  remplacer("ADMIN_PASSWORD_HASH", hash);

  env = env.replace(/^ADMIN_PASSWORD=.*\n?/m, "");

  fs.writeFileSync(".env", env);

  console.log("\nCompte administrateur créé avec succès !");
  console.log("Tes identifiants restent enregistrés localement.");

  rl.close();
}

main();
