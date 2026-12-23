# Deepfake Detection Platform

A web app for screening images, audio, and video for signs of manipulation. Upload a sample, follow the scan, and generate a private PDF with the result and the file’s SHA-256 fingerprint.

**[Open the live demo](https://deepfake-detection-platform-opal.vercel.app/)**

[What you can try](#what-you-can-try) · [Architecture](#architecture) · [Run locally](#run-locally) · [Verification](#verification) · [Attribution](#attribution)

## What you can try

1. Open **Detect** and upload a sample image, audio clip, or video up to 20 MB.
2. Follow the scan as the browser polls for the result. The hosted demo runs lightweight screening and reports the verdict as **Inconclusive**.
3. Open **Evidence**, generate the PDF, and download it from the account or guest session that owns the case.

Use sample media in the public demo. The scores are screening signals and cannot establish whether media is authentic. Reports summarize the scan and do not certify authenticity or legal admissibility. AI chat and automated takedowns are outside the hosted demo.

## Architecture

```mermaid
flowchart LR
    Browser["Browser"]
    Web["React + TypeScript · Vercel"]
    API["FastAPI scanner · Render"]
    DB[("Neon PostgreSQL")]
    Browser -->|Loads website| Web
    Browser -->|Uploads media and polls for results| API
    API -->|Stores cases, results, and private PDFs| DB
```

Vercel serves the Vite build, including direct links to frontend routes. The browser calls FastAPI over HTTPS. FastAPI accepts a media upload, returns a scan ID, and processes the file in a background task. The frontend polls that ID for the result.

- **Screening.** The hosted scanner uses OpenCV and lightweight signal checks. Video checks use a representative frame and can sample the audio track with FFmpeg. The full local backend can also load pretrained image and audio classifiers.
- **Case ownership.** The API checks the caller’s account or guest token before returning a scan or allowing report generation and download. PDFs are stored in PostgreSQL and served through an authenticated endpoint with `Cache-Control: private, no-store`.
- **Cloud deployment.** The frontend runs on Vercel, the scanner runs in a Docker container on Render, and Neon stores cases and reports across scanner restarts. Free hosting can take time to wake after inactivity.

See the [scan API](backend/app/routers/scans.py), [evidence API](backend/app/routers/evidence.py), [scanner container](backend/Dockerfile), and [frontend routing config](frontend/vercel.json).

## Run locally

You’ll need Node.js with npm, Python 3.11, and a development PostgreSQL database. Install FFmpeg to exercise the audio and video paths used in the hosted demo.

```sh
git clone https://github.com/mayanksharma41/Deepfake-detection-platform.git
cd Deepfake-detection-platform
cd backend
python3.11 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
```

Create `backend/.env` with a development database URL and a random signing key. Generate a key with `python -c "import secrets; print(secrets.token_hex(32))"` and keep the file out of Git.

```dotenv
APP_ENV=development
DATABASE_URL=postgresql://user:password@127.0.0.1:5432/deepguard
SECRET_KEY=replace_with_your_generated_key
LIGHTWEIGHT_SCANNER=true
```

From `backend/`, start the API with `python main.py`. It initializes the database tables at startup. Set `LIGHTWEIGHT_SCANNER=false` to enable model loading and the additional local API routes.

In a second terminal, from the repository root:

```sh
cd frontend
npm ci
npm run dev
```

Open [localhost:5173](http://localhost:5173/). The frontend defaults to the real API at `http://localhost:8000/api/v1`. If you copy [the frontend environment template](frontend/.env.example), set `VITE_USE_MOCK_DATA=false` to exercise the real backend.

## Verification

- Run `npm run build` from `frontend/` to check the production bundle.
- Check [the local API health endpoint](http://localhost:8000/health), [database health endpoint](http://localhost:8000/health/db), and [interactive API docs](http://localhost:8000/docs) after startup.
- For an end-to-end check, upload a synthetic sample and generate a report. The case owner should be able to download it. An unauthenticated request should return `401`, and an authenticated request from a different user should return `403`. The public PDF path returns `404`.

## Attribution

Built on the original [DeepGuard AI project](https://github.com/harnishndangi/DeepGuard_Ai). This version adds the hosted lightweight scanner, owner-only PDF downloads, and the Vercel, Render, and Neon deployment. See [Contributors](CONTRIBUTORS.md) and [Third-party attributions](ATTRIBUTIONS.md).
