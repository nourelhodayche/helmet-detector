"""
HelmetAI — detection pipeline (two-model version)

Design:
  - Model 1: COCO YOLOv8n  -> finds motorcycles and persons (with ByteTrack IDs)
  - Model 2: helmet model  -> finds "helmet" / "no helmet" on heads
  - A person is a rider if they overlap a motorcycle
  - Each rider's helmet status = helmet detection found on their head area
  - Each unique track ID = one rider, final status by majority vote
  - If no helmet model is present, falls back to a head-colour heuristic
"""

import cv2
import os
import zipfile
import numpy as np
import torch
import torch.serialization
from ultralytics import YOLO

# ── Config ────────────────────────────────────────────────────────────────────
WEIGHTS_DIR       = os.path.join(os.path.dirname(__file__), "weights")
HELMET_MODEL_PATH = os.path.join(WEIGHTS_DIR, "helmet_model.pt")

COCO_PERSON     = 0
COCO_MOTORCYCLE = 3

CONF_COCO    = 0.25
CONF_HELMET  = 0.25
HELMET_IMGSZ = 960      # larger input = better detection of small heads
MAX_SIDE     = 1280     # frames larger than this are downscaled (faster)

SCENE_CUT_THRESHOLD = 0.42
MIN_TRACK_FRAMES    = 3
HEAD_FRACTION       = 0.38
SCREENSHOT_COOLDOWN_SEC = 1.5

# ── Models ────────────────────────────────────────────────────────────────────
_coco = None
_helmet = None
_loaded = False


def _safe_globals():
    try:
        from ultralytics.nn.tasks import DetectionModel
        torch.serialization.add_safe_globals([DetectionModel])
    except Exception:
        pass


def _helmet_kind(name):
    """Map a class name to 'helmet', 'no_helmet' or None."""
    n = str(name).lower().replace("_", " ").replace("-", " ").strip()
    if "helmet" in n or "hardhat" in n:
        if n.startswith("no ") or "without" in n or n.startswith("non"):
            return "no_helmet"
        return "helmet"
    if n in ("head", "no", "none"):
        return "no_helmet"
    if n == "yes":
        return "helmet"
    return None


def get_models():
    global _coco, _helmet, _loaded
    if _loaded:
        return _coco, _helmet
    os.makedirs(WEIGHTS_DIR, exist_ok=True)

    _coco = YOLO("yolov8n.pt")
    print("[YOLO] COCO model loaded (motorcycles + persons).")

    if os.path.exists(HELMET_MODEL_PATH) and os.path.getsize(HELMET_MODEL_PATH) > 50_000:
        try:
            _safe_globals()
            m = YOLO(HELMET_MODEL_PATH)
            kinds = {_helmet_kind(n) for n in m.names.values()}
            if "helmet" in kinds or "no_helmet" in kinds:
                _helmet = m
                print(f"[YOLO] Helmet model loaded. Classes: {m.names}")
            else:
                print(f"[YOLO] helmet_model.pt has no helmet classes: {m.names}")
        except Exception as e:
            print(f"[YOLO] Helmet model failed to load: {e}")
    else:
        print("[YOLO] No helmet_model.pt found — using head-colour fallback.")

    _loaded = True
    return _coco, _helmet


def _reset_tracker(model):
    try:
        for t in getattr(model.predictor, "trackers", []):
            t.reset()
    except Exception:
        pass


# ── Scene cut detector ────────────────────────────────────────────────────────

class SceneCutDetector:
    def __init__(self):
        self.prev_hist = None

    def is_cut(self, frame):
        gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
        hist = cv2.calcHist([gray], [0], None, [64], [0, 256])
        cv2.normalize(hist, hist)
        if self.prev_hist is None:
            self.prev_hist = hist
            return False
        diff = cv2.compareHist(self.prev_hist, hist, cv2.HISTCMP_BHATTACHARYYA)
        self.prev_hist = hist
        return diff > SCENE_CUT_THRESHOLD


# ── Geometry ──────────────────────────────────────────────────────────────────

def _iou(a, b):
    xa, ya = max(a[0], b[0]), max(a[1], b[1])
    xb, yb = min(a[2], b[2]), min(a[3], b[3])
    inter = max(0, xb - xa) * max(0, yb - ya)
    ua = (a[2] - a[0]) * (a[3] - a[1])
    ub = (b[2] - b[0]) * (b[3] - b[1])
    return inter / (ua + ub - inter) if (ua + ub - inter) > 0 else 0


def _inter(a, b):
    xa, ya = max(a[0], b[0]), max(a[1], b[1])
    xb, yb = min(a[2], b[2]), min(a[3], b[3])
    return max(0, xb - xa) * max(0, yb - ya)


def _area(b): return max(0, b[2] - b[0]) * max(0, b[3] - b[1])
def _cx(b):   return (b[0] + b[2]) / 2
def _cy(b):   return (b[1] + b[3]) / 2


def _is_rider_on_moto(person, moto):
    """Person is a rider if their body overlaps the motorcycle."""
    px1, py1, px2, py2 = person
    mx1, my1, mx2, my2 = moto
    ph = py2 - py1
    mh = my2 - my1
    mw = mx2 - mx1

    if _iou(person, moto) > 0.08:
        return True

    lower = (px1, py1 + int(ph * 0.45), px2, py2)
    if _area(lower) > 0 and _inter(lower, moto) / _area(lower) > 0.12:
        return True

    pcx = _cx(person)
    if mx1 - mw * 0.35 <= pcx <= mx2 + mw * 0.35:
        if py2 >= my1 - ph * 0.6 and py1 <= my2 + mh * 0.3:
            return True

    if _area(moto) > 0 and _inter(person, moto) / _area(moto) > 0.45:
        return True

    return False


def _helmet_from_dets(person, dets):
    """
    Look for a helmet / no-helmet detection on the head area of a person.
    Returns True (helmet), False (no helmet) or None (nothing found).
    """
    x1, y1, x2, y2 = person
    h = y2 - y1
    w = x2 - x1
    head_bottom = y1 + h * 0.5
    best = None
    for kind, conf, b in dets:
        cx, cy = _cx(b), _cy(b)
        if (x1 - w * 0.15 <= cx <= x2 + w * 0.15
                and y1 - h * 0.15 <= cy <= head_bottom):
            if best is None or conf > best[1]:
                best = (kind, conf)
    if best is None:
        return None
    return best[0] == "helmet"


# ── Rider registry ────────────────────────────────────────────────────────────

class RiderRegistry:
    """One entry per unique (scene, track_id). Final status by majority vote."""

    def __init__(self):
        self.entries = {}
        self.scene_id = 0

    def new_scene(self):
        self.scene_id += 1
        print(f"[Tracker] Scene cut -> scene {self.scene_id}")

    def update(self, track_id, has_helmet):
        key = (self.scene_id, track_id)
        if key not in self.entries:
            self.entries[key] = {"frames": 0, "vh": 0, "vn": 0, "final": None}
        e = self.entries[key]
        e["frames"] += 1
        if has_helmet:
            e["vh"] += 1
        else:
            e["vn"] += 1

    def finalize(self):
        for e in self.entries.values():
            if e["frames"] >= MIN_TRACK_FRAMES:
                e["final"] = e["vh"] >= e["vn"]

    def counts(self):
        with_h = sum(1 for e in self.entries.values() if e["final"] is True)
        without_h = sum(1 for e in self.entries.values() if e["final"] is False)
        return with_h, without_h


# ── Main processing ───────────────────────────────────────────────────────────

def process_video(input_path, output_dir, job_id, on_progress=None):
    coco, helmet = get_models()
    registry = RiderRegistry()
    scene_detector = SceneCutDetector()

    cap = cv2.VideoCapture(input_path)
    if not cap.isOpened():
        raise RuntimeError(f"Cannot open: {input_path}")

    total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
    fps = cap.get(cv2.CAP_PROP_FPS) or 30
    src_w = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    src_h = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))

    scale = min(1.0, MAX_SIDE / max(src_w, src_h))
    width = int(src_w * scale) // 2 * 2
    height = int(src_h * scale) // 2 * 2

    out_name = f"{job_id}_processed.mp4"
    out_path = os.path.join(output_dir, out_name)

    out = cv2.VideoWriter(out_path, cv2.VideoWriter_fourcc(*"avc1"), fps, (width, height))
    if not out.isOpened():
        out = cv2.VideoWriter(out_path, cv2.VideoWriter_fourcc(*"mp4v"), fps, (width, height))

    shots_dir = os.path.join(output_dir, f"{job_id}_shots")
    os.makedirs(shots_dir, exist_ok=True)

    cool = int(fps * SCREENSHOT_COOLDOWN_SEC)
    shot_count = 0
    last_shot = -cool
    frame_idx = 0

    while True:
        ret, frame = cap.read()
        if not ret:
            break
        if scale < 1.0:
            frame = cv2.resize(frame, (width, height))

        if scene_detector.is_cut(frame):
            registry.new_scene()
            _reset_tracker(coco)

        # 1) motorcycles + persons with track IDs
        res = coco.track(
            frame, persist=True, tracker="bytetrack.yaml",
            classes=[COCO_PERSON, COCO_MOTORCYCLE],
            conf=CONF_COCO, verbose=False
        )[0]

        motos, persons = [], []
        for box in res.boxes:
            cls_id = int(box.cls[0])
            b = tuple(map(int, box.xyxy[0]))
            if cls_id == COCO_MOTORCYCLE:
                motos.append(b)
            elif cls_id == COCO_PERSON and box.id is not None:
                persons.append((int(box.id[0]), b))

        # 2) helmet / no-helmet detections
        helmet_dets = []
        if helmet is not None:
            hr = helmet.predict(frame, conf=CONF_HELMET,
                                imgsz=HELMET_IMGSZ, verbose=False)[0]
            for box in hr.boxes:
                kind = _helmet_kind(hr.names[int(box.cls[0])])
                if kind:
                    helmet_dets.append(
                        (kind, float(box.conf[0]), tuple(map(int, box.xyxy[0]))))

        ann = frame.copy()
        frame_violations = 0

        for b in motos:
            _draw(ann, "Motorcycle", b, (247, 184, 79))

        # 3) riders = persons overlapping a motorcycle
        if motos:
            for track_id, pb in persons:
                if not any(_is_rider_on_moto(pb, m) for m in motos):
                    continue

                if helmet is not None:
                    has_helmet = _helmet_from_dets(pb, helmet_dets)
                else:
                    has_helmet = _head_has_helmet(frame, pb)

                if has_helmet is None:
                    _draw(ann, f"Rider #{track_id}", pb, (160, 160, 160))
                    continue

                registry.update(track_id, has_helmet)
                color = (34, 201, 122) if has_helmet else (247, 86, 79)
                status = "Helmet" if has_helmet else "No Helmet"
                _draw(ann, f"{status} #{track_id}", pb, color)
                if not has_helmet:
                    frame_violations += 1

        # Screenshot on violation
        if frame_violations > 0 and frame_idx - last_shot >= cool:
            ts = frame_idx / fps
            mins, secs = int(ts // 60), int(ts % 60)
            shot_count += 1
            sf = ann.copy()
            banner = (f"  Violation #{shot_count}  |  {mins:02d}:{secs:02d}  |  "
                      f"{frame_violations} rider(s) without helmet  ")
            cv2.rectangle(sf, (0, 0), (width, 38), (30, 10, 10), -1)
            cv2.putText(sf, banner, (8, 26), cv2.FONT_HERSHEY_SIMPLEX,
                        0.65, (247, 86, 79), 2, cv2.LINE_AA)
            cv2.imwrite(os.path.join(
                shots_dir, f"violation_{shot_count:03d}__{mins:02d}m{secs:02d}s.jpg"),
                sf, [cv2.IMWRITE_JPEG_QUALITY, 92])
            last_shot = frame_idx

        out.write(ann)
        frame_idx += 1
        if on_progress and frame_idx % 30 == 0:
            on_progress(min(int(10 + frame_idx / max(total_frames, 1) * 85), 95))

    cap.release()
    out.release()

    registry.finalize()
    with_helmet, without_helmet = registry.counts()
    total = with_helmet + without_helmet
    compliance = round(with_helmet / total * 100, 1) if total > 0 else 0.0

    print(f"[YOLO] Final — With helmet: {with_helmet} | "
          f"No helmet: {without_helmet} | Total: {total} | "
          f"Compliance: {compliance}%")

    zip_filename = None
    if shot_count > 0:
        zip_filename = f"{job_id}_violations.zip"
        with zipfile.ZipFile(os.path.join(output_dir, zip_filename),
                             "w", zipfile.ZIP_DEFLATED) as zf:
            for f in sorted(os.listdir(shots_dir)):
                zf.write(os.path.join(shots_dir, f), f)
    for f in os.listdir(shots_dir):
        os.remove(os.path.join(shots_dir, f))
    os.rmdir(shots_dir)

    return {
        "total_riders":    total,
        "with_helmet":     with_helmet,
        "without_helmet":  without_helmet,
        "compliance_rate": compliance,
        "output_filename": out_name,
        "zip_filename":    zip_filename,
        "violation_shots": shot_count,
    }


# ── Fallback: head-region colour analysis (only without helmet model) ─────────

def _head_has_helmet(frame, box):
    x1, y1, x2, y2 = box
    h = y2 - y1
    w = x2 - x1
    if h < 15 or w < 8:
        return False

    hy2 = y1 + int(h * HEAD_FRACTION)
    roi = frame[max(y1, 0):max(hy2, 0), max(x1, 0):max(x2, 0)]
    if roi.size == 0:
        return False

    rh, rw = roi.shape[:2]
    margin = max(1, rw // 6)
    roi = roi[:, margin:rw - margin]
    if roi.size == 0:
        return False

    hsv = cv2.cvtColor(roi, cv2.COLOR_BGR2HSV)
    H, S, V = hsv[:, :, 0], hsv[:, :, 1], hsv[:, :, 2]
    total = roi.shape[0] * roi.shape[1]
    if total < 4:
        return False

    dark = (V < 85) & (S < 90)
    if np.sum(dark) > 2 and np.sum(dark) / total > 0.42 and np.std(V[dark]) < 38:
        return True

    white = (V > 155) & (S < 65)
    if np.sum(white) / total > 0.38:
        return True

    skin = (H >= 4) & (H <= 22) & (S > 28)
    colored = (S > 32) & (V > 72) & ~skin & (V > 60)
    if np.sum(colored) / total > 0.28 and np.std(S) < 68:
        return True

    return False


def _draw(frame, text, box, color):
    x1, y1, x2, y2 = box
    cv2.rectangle(frame, (x1, y1), (x2, y2), color, 2)
    bg_y = max(y1 - 24, 0)
    cv2.rectangle(frame, (x1, bg_y), (x1 + len(text) * 8 + 10, y1), color, -1)
    cv2.putText(frame, text, (x1 + 4, y1 - 6),
                cv2.FONT_HERSHEY_SIMPLEX, 0.45, (0, 0, 0), 1, cv2.LINE_AA)