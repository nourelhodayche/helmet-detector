# HelmetAI — AI Helmet Detection System

### YOLOv8 · React · Tailwind CSS · Flask · SQLite

Application web qui analyse des vidéos de trafic, détecte les motards avec ou sans casque, compte les conducteurs uniques (suivi ByteTrack) et calcule le taux de conformité. Les captures des infractions sont exportées dans une archive ZIP.

---

## Fonctionnalités

- Upload d'une vidéo (MP4, AVI, MOV, MKV) et analyse automatique
- Détection des motos et des personnes, puis casque / sans casque sur la tête de chaque motard
- Chaque conducteur est compté une seule fois (ByteTrack + vote majoritaire sur toutes les images)
- Détection des changements de scène
- Statistiques : total de motards, avec casque, infractions, taux de conformité
- Vidéo annotée et export ZIP des captures d'infractions
- Historique des analyses par utilisateur
- Authentification JWT

---

## Fonctionnement

1. YOLOv8n (COCO) détecte les motos et les personnes, avec suivi ByteTrack.
2. Un modèle de détection de casques repère « casque » / « sans casque » sur la tête.
3. Une personne qui chevauche une moto est considérée comme motard.
4. Le statut final de chaque motard est décidé par vote majoritaire.
5. L'application produit la vidéo annotée, les statistiques et les captures d'infractions.

---

## Installation

Prérequis : Python 3.10 ou plus récent, Node.js (LTS) et Git.

### Étape 1 — Modèle casque (obligatoire)

Sans ce modèle, l'application ne peut pas distinguer casque / sans casque.

1. Ouvre la page du modèle : https://huggingface.co/FatimaNoorAI/helmet-detection
2. Onglet **Files and versions** → télécharge `best.pt`.
3. Renomme-le `helmet_model.pt` et place-le dans :
   ```
   backend/yolo/weights/helmet_model.pt
   ```
   (crée le dossier `weights/` s'il n'existe pas)
4. Au lancement, le terminal du backend doit afficher :
   ```
   [YOLO] Helmet model loaded. Classes: {...}
   ```

Le modèle COCO `yolov8n.pt` est téléchargé automatiquement au premier lancement (connexion internet nécessaire).

### Étape 2 — Backend

```bash
cd backend
python -m venv venv
venv\Scripts\activate          # Windows
# source venv/bin/activate     # macOS / Linux
pip install -r requirements.txt
python app.py
```

Le backend tourne sur http://localhost:5000

Variables d'environnement facultatives :

| Variable         | Rôle                           |
| ---------------- | ------------------------------ |
| `JWT_SECRET_KEY` | Clé secrète des jetons JWT     |
| `FLASK_DEBUG`    | `1` pour activer le mode debug |

### Étape 3 — Frontend (nouveau terminal)

```bash
cd frontend
npm install
npm run dev
```

L'application s'ouvre sur http://localhost:5173

---

## Structure du projet

```
helmet-detection/
├── backend/
│   ├── app.py              API Flask
│   ├── requirements.txt
│   ├── database/db.py      SQLite
│   ├── yolo/
│   │   ├── detector.py     Pipeline de détection
│   │   └── weights/        ← placer helmet_model.pt ici
│   ├── uploads/
│   └── processed/
└── frontend/
    └── src/
        ├── pages/
        │   ├── Login.jsx
        │   ├── Dashboard.jsx
        │   └── History.jsx
        ├── components/Layout.jsx
        └── services/api.js
```

---

## API

| Méthode | Endpoint           | Description                              |
| ------- | ------------------ | ---------------------------------------- |
| POST    | /api/auth/register | Inscription                              |
| POST    | /api/auth/login    | Connexion → JWT                          |
| GET     | /api/auth/me       | Utilisateur courant                      |
| POST    | /api/upload        | Envoyer une vidéo et lancer la détection |
| GET     | /api/job/:id       | Statut de l'analyse                      |
| GET     | /api/history       | Historique des analyses                  |
| DELETE  | /api/history/:id   | Supprimer une analyse                    |
| GET     | /api/video/:file   | Vidéo traitée                            |
| GET     | /api/zip/:file     | Captures des infractions (ZIP)           |
| GET     | /api/stats         | Statistiques globales                    |

---

## Modèles utilisés

- **YOLOv8n (COCO)** : motos et personnes (Ultralytics).
- **Modèle casque / sans casque** : pré-entraîné par un tiers et publié sur Hugging Face
  ([FatimaNoorAI/helmet-detection](https://huggingface.co/FatimaNoorAI/helmet-detection)).
  Il n'a pas été entraîné par l'auteur du projet. Consulte la page du modèle pour sa licence.

---

## Limites connues

- Les performances dépendent de la vidéo : faible lumière, motards très petits ou cachés réduisent la détection.
- Le suivi peut changer d'identifiant quand un motard est masqué, ce qui peut fausser légèrement le comptage.
- L'analyse est lente sans carte graphique.
- Les vidéos et ZIP sont servis sans authentification (noms aléatoires).
- Projet académique : pas de tests automatisés ni de déploiement en production.
