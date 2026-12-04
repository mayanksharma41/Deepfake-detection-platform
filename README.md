# Deepfake Detection Platform

**AI-assisted media analysis and digital safety resources.**

Deepfake Detection Platform is a web application for analysing potentially manipulated digital media and helping users navigate related digital-safety workflows. It brings media scanning, scan-related evidence features, platform reporting guidance, and legal information into one interface.

The project is an evolving prototype. Detection results are indicative signals and should not be treated as definitive forensic conclusions.

## Features

### Media analysis

- Upload supported image, audio, and video files for analysis.
- Image analysis can use a pretrained Hugging Face classifier and computer-vision checks with OpenCV and MediaPipe.
- Audio analysis can use a pretrained audio classifier or signal-based fallback analysis.
- Video processing extracts a representative frame for image analysis and can process an audio track when available.
- View the scan verdict, confidence information, and available analysis details.

The exact analysis path depends on the media type, model availability, and fallback behaviour. Not every analysis layer is a comprehensive or independently validated forensic method.

### Digital safety workflows

- Review scan-related records and available evidence information.
- Access evidence and report-generation features where implemented.
- Explore platform-specific reporting and takedown guidance.
- Browse legal information and digital-safety resources relevant to India.
- Use the available guided workflow features to organise follow-up actions.

Feature availability may depend on backend configuration and connected services.

## Technology stack

| Area                       | Technologies                                                   |
| -------------------------- | -------------------------------------------------------------- |
| Frontend                   | React, TypeScript, Vite                                        |
| Styling and UI             | Tailwind CSS, custom CSS, Radix UI / shadcn/ui components      |
| Backend                    | Python, FastAPI                                                |
| Image and video processing | OpenCV, MediaPipe, FFmpeg (where available)                    |
| Machine learning           | Hugging Face pretrained models                                 |
| Audio processing           | Audio classification model and librosa-based fallback analysis |

Refer to the frontend `package.json` and backend `requirements.txt` for the dependencies used by the current checkout.

## Project structure

```text
deepfake-detection-platform/
├── frontend/
│   ├── src/
│   │   ├── app/
│   │   │   ├── components/
│   │   │   └── pages/
│   │   └── ...
│   ├── package.json
│   └── vite.config.ts
│
├── backend/
│   ├── app/
│   │   ├── routers/
│   │   └── services/
│   ├── main.py
│   └── requirements.txt
│
└── README.md
```

This is a simplified overview; the repository may contain additional configuration, assets, and supporting files.

## Getting started

### Prerequisites

- Node.js and npm
- Python 3.11 recommended
- Git
- FFmpeg, if using the video/audio processing paths that require it

### 1. Clone the repository

After publishing your repository, replace the URL below with its actual GitHub URL:

```bash
git clone https://github.com/<your-username>/deepfake-detection-platform.git
cd deepfake-detection-platform
```

### 2. Configure and start the backend

```bash
cd backend
python3.11 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

On Windows:

```powershell
.venv\Scripts\Activate.ps1
```

Configure the environment variables required by the backend before starting it. Keep API keys, credentials, and other secrets in local environment files or a secret manager; never commit them to Git.

Start the backend:

```bash
python main.py
```

The local backend is configured to run at `http://localhost:8000`.

### 3. Install and start the frontend

Open a second terminal from the project root:

```bash
cd frontend
npm install
npm run dev
```

Open the local URL printed by Vite. The default development URL is usually:

`http://localhost:5173`

The frontend API client uses `VITE_API_URL` when provided; otherwise, it defaults to `http://localhost:8000/api/v1`. Set this variable in the frontend's local environment configuration when your backend is hosted at a different address.

### 4. Create a production build

From the `frontend` directory:

```bash
npm run build
```

Vite writes the production output to `frontend/dist/`.

## Detection approach and limitations

The backend selects analysis methods according to the uploaded media type and the models and supporting tools available in the runtime.

- **Images:** May be evaluated with a pretrained image classifier and face-related computer-vision checks. Fallback analysis may be used when a model is unavailable.
- **Audio:** May be evaluated with a pretrained audio classifier or signal-based heuristics.
- **Video:** Currently relies on representative-frame analysis and available audio processing. It should not be described as comprehensive frame-by-frame temporal verification.
- **Additional indicators:** Some scores or analysis layers use heuristics and should not be presented as independently validated forensic measurements.

No overall detection-accuracy figure is claimed for this project. A model's published benchmark, where available, is not the same as accuracy independently measured for this application.

## Responsible use, security, and privacy

- Treat results as decision-support information, not proof that media is authentic or manipulated.
- Do not use a result as the sole basis for legal, disciplinary, or other high-impact decisions.
- Do not upload sensitive personal media to an untrusted deployment.
- A production deployment requires security testing, appropriate access controls, secure file storage, clear retention/deletion rules, and privacy safeguards.
- Evidence outputs should not automatically be described as court-admissible or legally certified.
- Legal resources are informational and do not replace advice from a qualified legal professional.
- Never expose `.env` files, API keys, tokens, passwords, or private user data in source control.

## Development notes

The frontend and backend are separate applications and should be started in separate terminals during local development. Check the relevant `package.json`, `requirements.txt`, and backend configuration for the exact scripts and environment variables in your checkout.

Before deploying, configure the frontend API URL, backend CORS settings, authentication settings, model availability, file-size limits, and secure storage for the target environment.

## Attribution

This project is based on and modifies the existing [DeepGuard AI repository](https://github.com/harnishndangi/DeepGuard_Ai). The original project and its authors retain their applicable rights. Preserve required copyright notices and attribution, and review the upstream repository's license and all third-party model/library licenses before redistributing or deploying a modified version.

Document your own changes separately from the existing project foundation. Do not imply that the original application, pretrained models, or their training data were independently created for this project.

---

**Deepfake Detection Platform** — AI-assisted media analysis and digital safety workflows.
