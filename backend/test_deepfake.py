"""
Optimized Deepfake Detection Test Script
-----------------------------------------
Fixes:
  1. torch.no_grad() to skip gradient computation (major speedup)
  2. Explicit CPU device to avoid CUDA init overhead
  3. Image resized to 224x224 before passing to model (matches ViT input, avoids huge memory ops)
  4. Model loaded ONCE, reused for all images
  5. Per-image timing so you can see exactly how long each takes
  6. All labels printed (not just the top one) for full transparency
"""

import os
import time
import torch
from PIL import Image
from transformers import pipeline

IMAGE_DIR = r"c:\Users\Kushal\Desktop\DeepGuard_Ai\frontend\images"
MODEL_ID = "prithivMLmods/Deep-Fake-Detector-v2-Model"
IMG_EXTS = (".png", ".jpg", ".jpeg", ".webp")
TARGET_SIZE = (224, 224)  # ViT models expect 224x224

# ──────────────────────────────────────────────
# 1. Load model ONCE with torch.no_grad context
# ──────────────────────────────────────────────
print(f"\n{'='*55}")
print(f"  DeepGuard AI — Batch Image Test")
print(f"{'='*55}")
print(f"[*] Loading model: {MODEL_ID}")
t0 = time.time()

pipe = pipeline(
    "image-classification",
    model=MODEL_ID,
    framework="pt",  # force PyTorch — avoids TF/Keras import errors
    device="cpu",  # force CPU — avoids CUDA init delay on machines without GPU
)

load_time = time.time() - t0
print(f"[+] Model loaded in {load_time:.1f}s\n")

# ──────────────────────────────────────────────
# 2. Collect images
# ──────────────────────────────────────────────
images = sorted([f for f in os.listdir(IMAGE_DIR) if f.lower().endswith(IMG_EXTS)])

if not images:
    print(f"[!] No images found in {IMAGE_DIR}")
    exit(1)

print(f"[*] Found {len(images)} image(s) to test\n")
print(f"{'-'*55}")

# ──────────────────────────────────────────────
# 3. Run inference per image (inside no_grad)
# ──────────────────────────────────────────────
results_summary = []

with torch.no_grad():  # <-- KEY: skips gradient tape, ~2-3x faster
    for idx, filename in enumerate(images, 1):
        filepath = os.path.join(IMAGE_DIR, filename)
        t_img = time.time()

        try:
            # Pre-resize to model's expected input (avoids internal resize overhead)
            img = Image.open(filepath).convert("RGB").resize(TARGET_SIZE, Image.LANCZOS)

            output = pipe(img)

            elapsed = time.time() - t_img

            # ── Parse labels ──────────────────────────────
            fake_score = 0.0
            real_score = 0.0
            for r in output:
                lbl = r["label"].lower()
                sc = float(r["score"])
                if any(
                    k in lbl for k in ("fake", "synthetic", "ai", "spoof", "deepfake")
                ):
                    fake_score = max(fake_score, sc)
                elif any(k in lbl for k in ("real", "authentic", "original")):
                    real_score = max(real_score, sc)

            # Fallback: if neither keyword matched, top label drives verdict
            if fake_score == 0.0 and real_score == 0.0:
                top = output[0]
                fake_score = top["score"]

            verdict = "[FAKE]" if fake_score > real_score else "[REAL]"

            # ── Print result ──────────────────────────────
            print(f"[{idx:02d}/{len(images)}] {filename}")
            print(f"       Verdict      : {verdict}")
            print(f"       Fake Score   : {fake_score*100:.2f}%")
            print(f"       Real Score   : {real_score*100:.2f}%")
            print(f"       Time         : {elapsed:.2f}s")
            all_labels = [(r["label"], f"{r['score']*100:.1f}%") for r in output]
            print(f"       All labels   : {all_labels}")
            print(f"{'-'*55}")

            results_summary.append(
                {
                    "file": filename,
                    "verdict": verdict,
                    "fake_pct": fake_score * 100,
                    "real_pct": real_score * 100,
                    "time_s": elapsed,
                }
            )

        except Exception as e:
            print(f"[{idx:02d}/{len(images)}] {filename} -> ERROR: {e}")
            print(f"{'-'*55}")

# ──────────────────────────────────────────────
# 4. Summary table
# ──────────────────────────────────────────────
total_time = sum(r["time_s"] for r in results_summary)
print(f"\n{'='*55}")
print(f"  SUMMARY ({len(results_summary)}/{len(images)} processed)")
print(f"{'='*55}")
print(f"{'Filename':<22} {'Verdict':<10} {'Fake%':>7}  {'Real%':>7}  {'Time':>6}")
print(f"{'─'*55}")
for r in results_summary:
    name_short = r["file"][:20] + ".." if len(r["file"]) > 20 else r["file"]
    print(
        f"{name_short:<22} {r['verdict']:<10} {r['fake_pct']:>6.1f}%  {r['real_pct']:>6.1f}%  {r['time_s']:>5.2f}s"
    )
print(f"{'─'*55}")
print(f"{'Total inference time':<38}: {total_time:.2f}s")
print(
    f"{'Avg per image':<38}: {total_time/len(results_summary):.2f}s"
    if results_summary
    else ""
)
print(f"{'='*55}\n")
