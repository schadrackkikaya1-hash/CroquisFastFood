
require("dotenv").config();

const express = require("express");
const session = require("express-session");
const bcrypt = require("bcryptjs");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const path = require("path");
const fs = require("fs");

const app = express();
const PORT = process.env.PORT || 3000;

const fichierCommandes = path.join(__dirname, "commandes.json");
const fichierPlats = path.join(__dirname, "plats.json");

app.use(helmet({
  contentSecurityPolicy: false
}));

app.use(express.json({ limit: "20kb" }));
app.use(express.urlencoded({ extended: true }));

app.use(session({
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: "strict",
    secure: false,
    maxAge: 30 * 60 * 1000
  }
}));

const limiteConnexion = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  message: {
    message: "Trop de tentatives. Réessaie dans 15 minutes."
  }
});

app.use(express.static(path.join(__dirname)));

// LIRE LES COMMANDES

function lireCommandes() {
  try {
    if (!fs.existsSync(fichierCommandes)) {
      fs.writeFileSync(fichierCommandes, "[]");
    }

    return JSON.parse(
      fs.readFileSync(fichierCommandes, "utf8")
    );
  } catch (erreur) {
    return [];
  }
}

// LIRE LES PLATS

function lirePlats() {
  try {
    return JSON.parse(
      fs.readFileSync(fichierPlats, "utf8")
    );
  } catch (erreur) {
    return [];
  }
}

// ENREGISTRER LES COMMANDES

function enregistrerCommandes(commandes) {
  fs.writeFileSync(
    fichierCommandes,
    JSON.stringify(commandes, null, 2)
  );
}

// CONNEXION ADMINISTRATEUR

app.post("/api/login", limiteConnexion, async (req, res) => {
  try {
    const { identifiant, motdepasse } = req.body;

    if (!identifiant || !motdepasse) {
      return res.status(400).json({
        message: "Remplis tous les champs."
      });
    }

    const compte = identifiant.trim().toLowerCase();
    const email = (process.env.ADMIN_EMAIL || "").toLowerCase();
    const telephone = process.env.ADMIN_PHONE || "";
    const hash = process.env.ADMIN_PASSWORD_HASH || "";

    if (!hash || !process.env.SESSION_SECRET) {
      return res.status(503).json({
        message: "Compte administrateur non configuré."
      });
    }

    if (compte !== email && compte !== telephone) {
      return res.status(401).json({
        message: "Identifiants incorrects."
      });
    }

    const valide = await bcrypt.compare(motdepasse, hash);

    if (!valide) {
      return res.status(401).json({
        message: "Identifiants incorrects."
      });
    }

    req.session.admin = true;

    res.json({
      success: true,
      message: "Connexion réussie."
    });

  } catch (erreur) {
    res.status(500).json({
      message: "Une erreur est survenue."
    });
  }
});

// AFFICHER LES PLATS

app.get("/api/plats", (req, res) => {
  res.json(lirePlats());
});

// MODIFIER LES PLATS (ADMIN)

app.put("/api/plats", (req, res) => {
  if (!req.session.admin) {
    return res.status(401).json({
      message: "Accès refusé."
    });
  }

  const plats = req.body;

  if (
    !Array.isArray(plats) ||
    plats.length !== 6 ||
    plats.some(p =>
      !p ||
      typeof p.nom !== "string" ||
      !p.nom.trim() ||
      !Number.isInteger(p.prix) ||
      p.prix < 500 ||
      p.prix > 100000
    )
  ) {
    return res.status(400).json({
      message: "Données des plats invalides."
    });
  }

  try {
    fs.writeFileSync(
      fichierPlats,
      JSON.stringify(plats, null, 2)
    );

    res.json({ success: true });

  } catch (erreur) {
    res.status(500).json({
      message: "Erreur d'enregistrement."
    });
  }
});

// VÉRIFICATION ADMINISTRATEUR

app.get("/api/admin", (req, res) => {
  if (!req.session.admin) {
    return res.status(401).json({
      message: "Accès refusé."
    });
  }

  res.json({
    success: true,
    message: "Bienvenue dans l'administration Croquis Fast Food."
  });
});

// ENREGISTRER UNE COMMANDE CLIENT

app.post("/api/orders", (req, res) => {
  try {
    if (
      !req.body ||
      typeof req.body !== "object" ||
      Array.isArray(req.body) ||
      Object.keys(req.body).length === 0
    ) {
      return res.status(400).json({
        message: "Commande invalide."
      });
    }

    const commandes = lireCommandes();

    const nouvelleCommande = {
      id: Date.now().toString(),
      date: new Date().toISOString(),
      statut: "Nouvelle",
      details: req.body
    };

    commandes.push(nouvelleCommande);
    enregistrerCommandes(commandes);

    res.status(201).json({
      success: true,
      message: "Commande enregistrée.",
      id: nouvelleCommande.id
    });

  } catch (erreur) {
    res.status(500).json({
      message: "Impossible d'enregistrer la commande."
    });
  }
});

// CONSULTER LES COMMANDES (ADMIN SEULEMENT)

app.get("/api/orders", (req, res) => {
  if (!req.session.admin) {
    return res.status(401).json({
      message: "Accès refusé."
    });
  }

  res.json({
    success: true,
    commandes: lireCommandes()
  });
});

// MODIFIER LE STATUT D'UNE COMMANDE

app.patch("/api/orders/:id/status", (req, res) => {
  try {
    if (!req.session.admin) {
      return res.status(401).json({
        message: "Accès refusé."
      });
    }

    const statutsAutorises = [
      "Nouvelle",
      "En préparation",
      "En livraison",
      "Livrée",
      "Annulée"
    ];

    const { statut } = req.body;

    if (!statutsAutorises.includes(statut)) {
      return res.status(400).json({
        message: "Statut invalide."
      });
    }

    const commandes = lireCommandes();

    const index = commandes.findIndex(
      commande => commande.id === req.params.id
    );

    if (index === -1) {
      return res.status(404).json({
        message: "Commande introuvable."
      });
    }

    commandes[index].statut = statut;

    enregistrerCommandes(commandes);

    res.json({
      success: true,
      message: "Statut modifié avec succès."
    });

  } catch (erreur) {
    res.status(500).json({
      message: "Impossible de modifier le statut."
    });
  }
});

// DÉCONNEXION

app.post("/api/logout", (req, res) => {
  req.session.destroy(() => {
    res.json({ success: true });
  });
});

// DÉMARRAGE

app.listen(PORT, "0.0.0.0", () => {
  console.log(
    "Serveur Croquis Fast Food actif sur le port " + PORT
  );
});
