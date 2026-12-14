
require("dotenv").config();

const express = require("express");
const session = require("express-session");
const bcrypt = require("bcryptjs");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(helmet({
  contentSecurityPolicy: false
}));

app.use(express.json());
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
        message: "Le compte administrateur n'est pas encore configuré."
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

app.post("/api/logout", (req, res) => {
  req.session.destroy(() => {
    res.json({ success: true });
  });
});

app.listen(PORT, "0.0.0.0", () => {
  console.log("Serveur Croquis Fast Food actif sur le port " + PORT);
});
