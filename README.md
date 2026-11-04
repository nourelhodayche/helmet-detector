# AI Helmet Detection System
### YOLOv8 · React · Tailwind CSS · Flask · SQLite

---

## Quick Start

### Step 1 — Backend
```bash
cd backend
python -m venv venv
venv\Scripts\activate          # Windows
pip install -r requirements.txt
python app.py
```
Backend runs at http://localhost:5000

### Step 2 — Frontend (new terminal)
```bash
cd frontend
npm install
npm run dev
```
App opens at http://localhost:5173

---

## ⚠️  IMPORTANT — Helmet Model Setup

Without this step, the app detects riders but CANNOT tell
helmet vs no-helmet. "With Helmet" will always be 0.

**Download the helmet model (one time only):**

1. Open this URL in your browser:
   https://huggingface.co/arnabdhar/YOLOv8-nano-helmet/resolve/main/model.pt

2. Save the downloaded file as:
   backend/yolo/weights/helmet_model.pt
   (create the weights/ folder if it doesn't exist)

3. Restart Flask — you should see in the terminal:
   [YOLO] Custom helmet model loaded.
   [YOLO] Classes: {0: 'helmet', 1: 'no_helmet'}

The app will also try to download this automatically on first run,
but manual download is more reliable.

---

## Project Structure

```
helmet-detection/
├── backend/
│   ├── app.py              Flask API
│   ├── requirements.txt
│   ├── database/db.py      SQLite
│   ├── yolo/
│   │   ├── detector.py     YOLOv8 processing
│   │   └── weights/        ← place helmet_model.pt here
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

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | /api/auth/register | Register |
| POST | /api/auth/login | Login → JWT |
| POST | /api/upload | Upload video, start detection |
| GET | /api/job/:id | Poll job status |
| GET | /api/history | All past jobs |
| DELETE | /api/history/:id | Delete job |
| GET | /api/video/:file | Stream processed video |
| GET | /api/zip/:file | Download violation screenshots |
| GET | /api/stats | Aggregate stats |
