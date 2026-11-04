from flask import Flask, request, jsonify, send_from_directory
from flask_cors import CORS
from flask_jwt_extended import (JWTManager, create_access_token,
                                jwt_required, get_jwt_identity)
from werkzeug.security import generate_password_hash, check_password_hash
from werkzeug.utils import secure_filename
import os, uuid, threading
from datetime import timedelta

from database.db import init_db, get_db
from yolo.detector import process_video

app = Flask(__name__)
CORS(app, origins=["http://localhost:5173"])

app.config["JWT_SECRET_KEY"] = os.environ.get("JWT_SECRET_KEY", "dev-only-change-me")
app.config["JWT_ACCESS_TOKEN_EXPIRES"]= timedelta(days=7)
app.config["UPLOAD_FOLDER"]           = "uploads"
app.config["PROCESSED_FOLDER"]        = "processed"
app.config["MAX_CONTENT_LENGTH"]      = 500 * 1024 * 1024

jwt = JWTManager(app)
os.makedirs(app.config["UPLOAD_FOLDER"],   exist_ok=True)
os.makedirs(app.config["PROCESSED_FOLDER"],exist_ok=True)

ALLOWED = {"mp4", "avi", "mov", "mkv"}

def allowed(filename):
    return "." in filename and filename.rsplit(".",1)[1].lower() in ALLOWED


# ── Auth ──────────────────────────────────────────────────────────────────────

@app.route("/api/auth/register", methods=["POST"])
def register():
    d = request.get_json()
    name     = d.get("name","").strip()
    email    = d.get("email","").strip().lower()
    password = d.get("password","")
    if not name or not email or not password:
        return jsonify({"error":"All fields are required"}), 400
    if len(password) < 6:
        return jsonify({"error":"Password must be at least 6 characters"}), 400
    db = get_db()
    if db.execute("SELECT id FROM users WHERE email=?",(email,)).fetchone():
        return jsonify({"error":"Email already registered"}), 409
    db.execute("INSERT INTO users (id,name,email,password) VALUES (?,?,?,?)",
               (str(uuid.uuid4()), name, email, generate_password_hash(password)))
    db.commit()
    return jsonify({"token": create_access_token(identity=email),
                    "user":  {"name":name,"email":email}}), 201


@app.route("/api/auth/login", methods=["POST"])
def login():
    d     = request.get_json()
    email = d.get("email","").strip().lower()
    pw    = d.get("password","")
    db    = get_db()
    user  = db.execute("SELECT * FROM users WHERE email=?",(email,)).fetchone()
    if not user or not check_password_hash(user["password"], pw):
        return jsonify({"error":"Invalid email or password"}), 401
    return jsonify({"token": create_access_token(identity=email),
                    "user":  {"name":user["name"],"email":user["email"]}}), 200


@app.route("/api/auth/me", methods=["GET"])
@jwt_required()
def me():
    email = get_jwt_identity()
    user  = get_db().execute("SELECT name,email FROM users WHERE email=?",(email,)).fetchone()
    if not user: return jsonify({"error":"Not found"}), 404
    return jsonify({"name":user["name"],"email":user["email"]}), 200


# ── Upload & Detection ────────────────────────────────────────────────────────

@app.route("/api/upload", methods=["POST"])
@jwt_required()
def upload_video():
    email = get_jwt_identity()
    if "video" not in request.files:
        return jsonify({"error":"No video file provided"}), 400
    f = request.files["video"]
    if not f.filename or not allowed(f.filename):
        return jsonify({"error":"Invalid file type. Use MP4, AVI, MOV or MKV"}), 400

    job_id   = str(uuid.uuid4())
    ext      = f.filename.rsplit(".",1)[1].lower()
    filename = f"{job_id}.{ext}"
    filepath = os.path.join(app.config["UPLOAD_FOLDER"], filename)
    f.save(filepath)

    db = get_db()
    db.execute(
        "INSERT INTO jobs (id,user_email,original_name,filename,status,progress)"
        " VALUES (?,?,?,?,'queued',0)",
        (job_id, email, secure_filename(f.filename), filename)
    )
    db.commit()

    threading.Thread(target=_run, args=(job_id, filepath,
                     app.config["PROCESSED_FOLDER"]), daemon=True).start()
    return jsonify({"job_id": job_id}), 202


def _run(job_id, filepath, processed_folder):
    db = get_db()
    try:
        db.execute("UPDATE jobs SET status='processing',progress=5 WHERE id=?", (job_id,))
        db.commit()

        def progress(pct):
            db.execute("UPDATE jobs SET progress=? WHERE id=?", (pct, job_id))
            db.commit()

        r = process_video(filepath, processed_folder, job_id, progress)
        db.execute("""UPDATE jobs SET
            status='done', progress=100,
            total_riders=?,  with_helmet=?,   without_helmet=?,
            compliance_rate=?, processed_filename=?,
            zip_filename=?,    violation_shots=?
            WHERE id=?""",
            (r["total_riders"], r["with_helmet"], r["without_helmet"],
             r["compliance_rate"], r["output_filename"],
             r.get("zip_filename"), r.get("violation_shots",0),
             job_id))
        db.commit()
    except Exception as e:
        import traceback; traceback.print_exc()
        db.execute("UPDATE jobs SET status='error',error_msg=? WHERE id=?",
                   (str(e), job_id))
        db.commit()


@app.route("/api/job/<job_id>", methods=["GET"])
@jwt_required()
def get_job(job_id):
    email = get_jwt_identity()
    job   = get_db().execute(
        "SELECT * FROM jobs WHERE id=? AND user_email=?", (job_id, email)
    ).fetchone()
    if not job: return jsonify({"error":"Not found"}), 404
    return jsonify(dict(job)), 200


# ── History ───────────────────────────────────────────────────────────────────

@app.route("/api/history", methods=["GET"])
@jwt_required()
def get_history():
    email = get_jwt_identity()
    jobs  = get_db().execute(
        "SELECT * FROM jobs WHERE user_email=? ORDER BY created_at DESC", (email,)
    ).fetchall()
    return jsonify([dict(j) for j in jobs]), 200


@app.route("/api/history/<job_id>", methods=["DELETE"])
@jwt_required()
def delete_job(job_id):
    email = get_jwt_identity()
    db    = get_db()
    job   = db.execute("SELECT * FROM jobs WHERE id=? AND user_email=?",
                       (job_id, email)).fetchone()
    if not job: return jsonify({"error":"Not found"}), 404
    for folder in [app.config["UPLOAD_FOLDER"], app.config["PROCESSED_FOLDER"]]:
        for fname in [job["filename"], job["processed_filename"], job["zip_filename"]]:
            if fname:
                p = os.path.join(folder, fname)
                if os.path.exists(p): os.remove(p)
    db.execute("DELETE FROM jobs WHERE id=?", (job_id,))
    db.commit()
    return jsonify({"message":"Deleted"}), 200


# ── File serving ──────────────────────────────────────────────────────────────

@app.route("/api/video/<filename>", methods=["GET"])
def serve_video(filename):
    return send_from_directory(
        os.path.abspath(app.config["PROCESSED_FOLDER"]),
        os.path.basename(filename), mimetype="video/mp4"
    )


@app.route("/api/zip/<filename>", methods=["GET"])
def serve_zip(filename):
    safe = os.path.basename(filename)
    return send_from_directory(
        os.path.abspath(app.config["PROCESSED_FOLDER"]),
        safe, mimetype="application/zip",
        as_attachment=True, download_name="violations.zip"
    )


# ── Stats ─────────────────────────────────────────────────────────────────────

@app.route("/api/stats", methods=["GET"])
@jwt_required()
def get_stats():
    email = get_jwt_identity()
    row = get_db().execute("""
        SELECT
            COUNT(*)                          AS total_scans,
            COALESCE(SUM(total_riders),   0)  AS total_riders,
            COALESCE(SUM(with_helmet),    0)  AS total_with_helmet,
            COALESCE(SUM(without_helmet), 0)  AS total_violations,
            COALESCE(AVG(CASE WHEN total_riders > 0 THEN compliance_rate END), 0)
                                              AS avg_compliance
        FROM jobs WHERE user_email=? AND status='done'
    """, (email,)).fetchone()
    data = dict(row)
    data["avg_compliance"] = round(float(data["avg_compliance"] or 0), 1)
    return jsonify(data), 200


if __name__ == "__main__":
    init_db()
    app.run(debug=os.environ.get("FLASK_DEBUG") == "1", port=5000)
