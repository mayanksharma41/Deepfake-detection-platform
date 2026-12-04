# Audio Deepfake Detection Engine - Implementation Guide

## Overview

This guide provides detailed implementation instructions for the Voice/Audio Deepfake Detection Engine feature. This feature analyzes audio files to detect AI-generated voices using spectral analysis, voice biometrics, and artifact detection.

---

## Architecture

```
Audio Upload → Preprocessing → Feature Extraction → Classification → Visualization → Report
```

### Components

1. **Audio Preprocessing Service** - Normalization, noise removal, segmentation
2. **Feature Extraction Service** - MFCC, mel-spectrogram, spectral contrast
3. **Voice Biometrics Analyzer** - Pitch, timbre, breathing patterns
4. **Deepfake Classifier** - Wav2Vec 2.0 model for classification
5. **Waveform Visualizer** - Generate waveform/spectrogram images

---

## Implementation Steps

### Step 1: Project Structure

Create the following directory structure:

```
backend/
├── services/
│   ├── audio_preprocessing.py
│   ├── audio_features.py
│   ├── voice_biometrics.py
│   └── visualization.py
├── models/
│   └── audio_deepfake_classifier.py
├── api/
│   └── endpoints/
│       └── audio_detection.py
└── utils/
    └── audio_utils.py
```

### Step 2: Audio Preprocessing Service

```python
# backend/services/audio_preprocessing.py
import librosa
import numpy as np
from typing import List

class AudioPreprocessor:
    def __init__(self, sample_rate: int = 16000, duration: int = 30):
        self.sample_rate = sample_rate
        self.duration = duration
    
    def load_audio(self, file_path: str) -> np.ndarray:
        """Load and normalize audio file"""
        audio, sr = librosa.load(file_path, sr=self.sample_rate)
        return librosa.util.normalize(audio)
    
    def remove_noise(self, audio: np.ndarray) -> np.ndarray:
        """Remove background noise using pre-emphasis"""
        return librosa.effects.preemphasis(audio)
    
    def segment_audio(self, audio: np.ndarray, segment_length: int = 5) -> List[np.ndarray]:
        """Segment audio into chunks for analysis"""
        chunks = []
        samples_per_segment = self.sample_rate * segment_length
        
        for i in range(0, len(audio), samples_per_segment):
            chunk = audio[i:i + samples_per_segment]
            if len(chunk) == samples_per_segment:
                chunks.append(chunk)
        
        return chunks
    
    def trim_silence(self, audio: np.ndarray) -> np.ndarray:
        """Remove leading/trailing silence"""
        trimmed, _ = librosa.effects.trim(audio, top_db=20)
        return trimmed
```

### Step 3: Feature Extraction Service

```python
# backend/services/audio_features.py
import librosa
import numpy as np
from typing import Dict, List

class AudioFeatureExtractor:
    def __init__(self, sample_rate: int = 16000):
        self.sample_rate = sample_rate
    
    def extract_mfcc(self, audio: np.ndarray, n_mfcc: int = 13) -> np.ndarray:
        """Extract MFCC features"""
        mfcc = librosa.feature.mfcc(y=audio, sr=self.sample_rate, n_mfcc=n_mfcc)
        return mfcc
    
    def extract_mel_spectrogram(self, audio: np.ndarray) -> np.ndarray:
        """Extract mel-spectrogram"""
        mel_spec = librosa.feature.melspectrogram(y=audio, sr=self.sample_rate)
        return librosa.power_to_db(mel_spec, ref=np.max)
    
    def extract_spectral_contrast(self, audio: np.ndarray) -> np.ndarray:
        """Extract spectral contrast for artifact detection"""
        spectral_contrast = librosa.feature.spectral_contrast(
            y=audio, 
            sr=self.sample_rate
        )
        return spectral_contrast
    
    def extract_chroma(self, audio: np.ndarray) -> np.ndarray:
        """Extract chroma features"""
        chroma = librosa.feature.chroma_stft(y=audio, sr=self.sample_rate)
        return chroma
    
    def detect_spectral_artifacts(self, audio: np.ndarray) -> Dict:
        """Detect AI-generated spectral artifacts"""
        spectral = self.extract_spectral_contrast(audio)
        
        # Statistical analysis
        mean_contrast = np.mean(spectral, axis=1)
        std_contrast = np.std(spectral, axis=1)
        
        # Detect anomalies (unusual patterns common in AI-generated audio)
        anomaly_score = np.mean(np.abs(mean_contrast - np.mean(mean_contrast)))
        
        return {
            "artifact_score": float(anomaly_score),
            "mean_spectral": mean_contrast.tolist(),
            "std_spectral": std_contrast.tolist(),
            "anomaly_regions": self._detect_anomaly_regions(spectral)
        }
    
    def _detect_anomaly_regions(self, spectral: np.ndarray) -> List[Dict]:
        """Detect regions with unusual spectral patterns"""
        anomalies = []
        threshold = np.mean(spectral) + 2 * np.std(spectral)
        
        for i in range(spectral.shape[1]):
            frame = spectral[:, i]
            if np.any(frame > threshold):
                anomalies.append({
                    "frame": i,
                    "timestamp": i / (self.sample_rate / 512),
                    "intensity": float(np.max(frame))
                })
        
        return anomalies[:10]  # Return top 10 anomalies
```

### Step 4: Voice Biometrics Analyzer

```python
# backend/services/voice_biometrics.py
import librosa
import numpy as np
from typing import Dict
import torch
from transformers import Wav2Vec2ForSequenceClassification, Wav2Vec2Processor

class VoiceBiometricsAnalyzer:
    def __init__(self):
        self.sample_rate = 16000
        self.device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
        # Load pre-trained model (will be fine-tuned for deepfake detection)
        self.model = None
        self.processor = None
    
    def _load_model(self):
        """Load Wav2Vec2 model"""
        if self.model is None:
            self.processor = Wav2Vec2Processor.from_pretrained(
                "facebook/wav2vec2-base-960h"
            )
            self.model = Wav2Vec2ForSequenceClassification.from_pretrained(
                "facebook/wav2vec2-base-960h"
            )
            self.model.to(self.device)
            self.model.eval()
    
    def analyze_voice_characteristics(self, audio: np.ndarray) -> Dict:
        """Analyze voice biometrics for AI generation"""
        
        # Extract pitch
        pitches, magnitudes = librosa.piptrack(y=audio, sr=self.sample_rate)
        pitch_values = []
        for t in range(pitches.shape[1]):
            index = magnitudes[:, t].argmax()
            pitch = pitches[index, t]
            if pitch > 0:
                pitch_values.append(pitch)
        
        # Calculate statistics
        if pitch_values:
            pitch_variance = np.var(pitch_values)
            mean_pitch = np.mean(pitch_values)
        else:
            pitch_variance = 0
            mean_pitch = 0
        
        # Extract timbre (MFCC deltas)
        mfcc = librosa.feature.mfcc(y=audio, sr=self.sample_rate, n_mfcc=13)
        mfcc_delta = librosa.feature.delta(mfcc)
        timbre_consistency = 1.0 / (1.0 + np.std(mfcc_delta))
        
        # Detect breathing patterns
        zero_crossings = librosa.feature.zero_crossing_rate(audio)
        breathing_pattern = np.mean(zero_crossings)
        
        # Calculate naturalness score
        naturalness = self._calculate_naturalness(
            pitch_variance, 
            timbre_consistency, 
            breathing_pattern
        )
        
        return {
            "pitch_variance": float(pitch_variance),
            "mean_pitch": float(mean_pitch),
            "timbre_consistency": float(timbre_consistency),
            "breathing_pattern": float(breathing_pattern),
            "naturalness_score": float(naturalness)
        }
    
    def _calculate_naturalness(self, pitch_var: float, timbre: float, breathing: float) -> float:
        """Calculate overall naturalness score (0-1)"""
        # Natural voices have moderate pitch variance, high timbre consistency, and natural breathing
        pitch_score = 1.0 - min(abs(pitch_var - 50) / 100, 1.0)  # Optimal around 50
        timbre_score = timbre
        breathing_score = 1.0 - min(abs(breathing - 0.1) / 0.2, 1.0)  # Optimal around 0.1
        
        return (pitch_score * 0.4 + timbre_score * 0.4 + breathing_score * 0.2)
    
    def detect_voice_cloning(self, audio: np.ndarray) -> Dict:
        """Detect voice cloning artifacts"""
        self._load_model()
        
        # Prepare input
        inputs = self.processor(audio, sampling_rate=self.sample_rate, return_tensors="pt")
        inputs = inputs.to(self.device)
        
        # Extract features
        with torch.no_grad():
            outputs = self.model(**inputs)
            hidden_states = outputs.hidden_states[-1]  # Last hidden layer
        
        # Analyze feature distribution for cloning patterns
        features = hidden_states.mean(dim=1).cpu().numpy()[0]
        
        # Cloned voices often have more uniform feature distributions
        feature_std = np.std(features)
        cloning_confidence = 1.0 - min(feature_std / 10.0, 1.0)
        
        return {
            "is_cloned": cloning_confidence > 0.6,
            "confidence": float(cloning_confidence),
            "feature_std": float(feature_std)
        }
```

### Step 5: Deepfake Classification Model

```python
# backend/models/audio_deepfake_classifier.py
import torch
import numpy as np
from transformers import Wav2Vec2ForSequenceClassification, Wav2Vec2Processor
from typing import Dict

class AudioDeepfakeClassifier:
    def __init__(self, model_name: str = "microsoft/wav2vec2-large-960h"):
        self.device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
        self.model_name = model_name
        self.processor = None
        self.model = None
        self._load_model()
    
    def _load_model(self):
        """Load pre-trained Wav2Vec2 model"""
        # For production, use a model fine-tuned on deepfake detection datasets
        # like ASVspoof or FakeAudioDetection
        self.processor = Wav2Vec2Processor.from_pretrained(self.model_name)
        self.model = Wav2Vec2ForSequenceClassification.from_pretrained(
            self.model_name,
            num_labels=2  # binary: authentic vs deepfake
        )
        self.model.to(self.device)
        self.model.eval()
    
    def predict(self, audio: np.ndarray) -> Dict:
        """Predict if audio is deepfake"""
        # Prepare input
        inputs = self.processor(
            audio, 
            sampling_rate=16000, 
            return_tensors="pt",
            padding="max_length",
            max_length=160000,  # ~10 seconds
            truncation=True
        )
        inputs = inputs.to(self.device)
        
        # Predict
        with torch.no_grad():
            outputs = self.model(**inputs)
            logits = outputs.logits
            probabilities = torch.softmax(logits, dim=-1)
        
        # Get prediction
        predicted_class = torch.argmax(probabilities, dim=-1).item()
        confidence = probabilities[0][predicted_class].item()
        
        # Map class to label (0: authentic, 1: deepfake)
        verdict = "deepfake" if predicted_class == 1 else "authentic"
        
        return {
            "verdict": verdict,
            "confidence": float(confidence),
            "probabilities": {
                "authentic": float(probabilities[0][0]),
                "deepfake": float(probabilities[0][1])
            }
        }
    
    def predict_with_segments(self, audio: np.ndarray, segment_length: int = 5) -> Dict:
        """Predict on audio segments for more robust analysis"""
        from backend.services.audio_preprocessing import AudioPreprocessor
        
        preprocessor = AudioPreprocessor()
        segments = preprocessor.segment_audio(audio, segment_length)
        
        predictions = []
        for segment in segments:
            pred = self.predict(segment)
            predictions.append(pred)
        
        # Aggregate predictions
        deepfake_count = sum(1 for p in predictions if p["verdict"] == "deepfake")
        avg_confidence = np.mean([p["confidence"] for p in predictions])
        
        final_verdict = "deepfake" if deepfake_count > len(predictions) / 2 else "authentic"
        
        return {
            "verdict": final_verdict,
            "confidence": float(avg_confidence),
            "segment_predictions": predictions,
            "deepfake_segments": deepfake_count,
            "total_segments": len(predictions)
        }
```

### Step 6: Waveform Visualizer

```python
# backend/services/visualization.py
import librosa
import matplotlib.pyplot as plt
import numpy as np
from io import BytesIO
from typing import Optional
import boto3
from botocore.client import Config

class WaveformVisualizer:
    def __init__(self, s3_client=None):
        self.s3_client = s3_client
        self.sample_rate = 16000
    
    def generate_waveform(self, audio: np.ndarray, filename: str) -> str:
        """Generate waveform image and upload to S3"""
        plt.figure(figsize=(12, 4))
        librosa.display.waveshow(audio, sr=self.sample_rate)
        plt.axis('off')
        plt.tight_layout()
        
        # Save to buffer
        buffer = BytesIO()
        plt.savefig(buffer, format='png', bbox_inches='tight', dpi=150, facecolor='black')
        buffer.seek(0)
        plt.close()
        
        # Upload to S3
        url = self._upload_to_s3(buffer, f'waveforms/{filename}.png')
        return url
    
    def generate_spectrogram(self, audio: np.ndarray, filename: str) -> str:
        """Generate spectrogram image and upload to S3"""
        plt.figure(figsize=(12, 6))
        mel_spec = librosa.feature.melspectrogram(y=audio, sr=self.sample_rate)
        librosa.display.specshow(
            librosa.power_to_db(mel_spec, ref=np.max),
            y_axis='mel',
            x_axis='time',
            cmap='viridis'
        )
        plt.axis('off')
        plt.tight_layout()
        
        buffer = BytesIO()
        plt.savefig(buffer, format='png', bbox_inches='tight', dpi=150, facecolor='black')
        buffer.seek(0)
        plt.close()
        
        url = self._upload_to_s3(buffer, f'spectrograms/{filename}.png')
        return url
    
    def generate_mfcc_heatmap(self, audio: np.ndarray, filename: str) -> str:
        """Generate MFCC heatmap and upload to S3"""
        plt.figure(figsize=(12, 6))
        mfcc = librosa.feature.mfcc(y=audio, sr=self.sample_rate, n_mfcc=13)
        librosa.display.specshow(mfcc, sr=self.sample_rate, x_axis='time', cmap='coolwarm')
        plt.colorbar(label='MFCC Coefficients')
        plt.axis('off')
        plt.tight_layout()
        
        buffer = BytesIO()
        plt.savefig(buffer, format='png', bbox_inches='tight', dpi=150, facecolor='black')
        buffer.seek(0)
        plt.close()
        
        url = self._upload_to_s3(buffer, f'mfcc/{filename}.png')
        return url
    
    def _upload_to_s3(self, buffer: BytesIO, key: str) -> str:
        """Upload image to S3"""
        if self.s3_client:
            self.s3_client.put_object(
                Bucket='deepguard-evidence',
                Key=key,
                Body=buffer.getvalue(),
                ContentType='image/png'
            )
            return f"https://deepguard-evidence.s3.amazonaws.com/{key}"
        else:
            # Fallback: save locally
            import os
            os.makedirs('temp/visualizations', exist_ok=True)
            local_path = f'temp/visualizations/{key.split("/")[-1]}'
            with open(local_path, 'wb') as f:
                f.write(buffer.getvalue())
            return f"/{local_path}"
```

### Step 7: API Endpoint

```python
# backend/api/endpoints/audio_detection.py
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from sqlalchemy.ext.asyncio import AsyncSession
from typing import Dict
import uuid
import aiofiles
import os

from backend.services.audio_preprocessing import AudioPreprocessor
from backend.services.audio_features import AudioFeatureExtractor
from backend.services.voice_biometrics import VoiceBiometricsAnalyzer
from backend.models.audio_deepfake_classifier import AudioDeepfakeClassifier
from backend.services.visualization import WaveformVisualizer
from backend.database import get_db
from backend.core.auth import get_current_user
from backend.models.user import User

router = APIRouter(prefix="/detect/audio", tags=["audio-detection"])

@router.post("/analyze")
async def analyze_audio(
    case_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Analyze audio for deepfake detection"""
    
    # Get case from database
    from backend.crud import get_case_by_id
    case = await get_case_by_id(db, case_id)
    if not case:
        raise HTTPException(404, "Case not found")
    
    # Download audio file
    audio_path = await _download_audio(case.file_url)
    
    # Initialize services
    preprocessor = AudioPreprocessor()
    feature_extractor = AudioFeatureExtractor()
    biometrics = VoiceBiometricsAnalyzer()
    classifier = AudioDeepfakeClassifier()
    visualizer = WaveformVisualizer()
    
    # Preprocess
    audio = preprocessor.load_audio(audio_path)
    audio = preprocessor.remove_noise(audio)
    audio = preprocessor.trim_silence(audio)
    
    # Extract features
    spectral_artifacts = feature_extractor.detect_spectral_artifacts(audio)
    
    # Voice biometrics
    voice_analysis = biometrics.analyze_voice_characteristics(audio)
    cloning_detection = biometrics.detect_voice_cloning(audio)
    
    # Classify
    prediction = classifier.predict_with_segments(audio)
    
    # Generate visualizations
    filename = str(uuid.uuid4())
    waveform_url = visualizer.generate_waveform(audio, filename)
    spectrogram_url = visualizer.generate_spectrogram(audio, filename)
    mfcc_url = visualizer.generate_mfcc_heatmap(audio, filename)
    
    # Compile result
    result = {
        "verdict": prediction["verdict"],
        "confidence": prediction["confidence"],
        "spectral_score": spectral_artifacts["artifact_score"],
        "biometric_score": voice_analysis["naturalness_score"],
        "voice_cloning_detected": cloning_detection["is_cloned"],
        "voice_cloning_confidence": cloning_detection["confidence"],
        "waveform_url": waveform_url,
        "spectrogram_url": spectrogram_url,
        "mfcc_url": mfcc_url,
        "artifacts": spectral_artifacts["anomaly_regions"],
        "voice_characteristics": {
            "pitch_variance": voice_analysis["pitch_variance"],
            "timbre_consistency": voice_analysis["timbre_consistency"],
            "breathing_pattern": voice_analysis["breathing_pattern"]
        },
        "segment_analysis": {
            "deepfake_segments": prediction["deepfake_segments"],
            "total_segments": prediction["total_segments"]
        }
    }
    
    # Save result to database
    from backend.crud import save_detection_result
    await save_detection_result(db, case_id, result)
    
    # Cleanup
    os.remove(audio_path)
    
    return result

async def _download_audio(url: str) -> str:
    """Download audio file from URL"""
    import httpx
    async with httpx.AsyncClient() as client:
        response = await client.get(url)
        filename = f"temp/audio_{uuid.uuid4()}.wav"
        os.makedirs("temp", exist_ok=True)
        async with aiofiles.open(filename, 'wb') as f:
            await f.write(response.content)
        return filename
```

### Step 8: Database Integration

Add audio-specific fields to detection results:

```python
# backend/models/detection_result.py
from sqlalchemy import Column, String, Float, JSON, DateTime, ForeignKey
from sqlalchemy.dialects.postgresql import UUID
import uuid

class DetectionResult(Base):
    __tablename__ = "detection_results"
    
    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    case_id = Column(UUID(as_uuid=True), ForeignKey("cases.id"))
    
    # Existing fields
    verdict = Column(String(20))
    confidence = Column(Float)
    
    # Audio-specific fields
    audio_spectral_score = Column(Float)
    voice_biometric_score = Column(Float)
    voice_cloning_detected = Column(Boolean)
    voice_cloning_confidence = Column(Float)
    waveform_url = Column(String(500))
    spectrogram_url = Column(String(500))
    mfcc_url = Column(String(500))
    voice_characteristics = Column(JSON)
    audio_artifacts = Column(JSON)
    
    created_at = Column(DateTime, default=datetime.utcnow)
```

---

## Testing

### Unit Tests

```python
# tests/test_audio_detection.py
import pytest
import numpy as np
from backend.services.audio_preprocessing import AudioPreprocessor
from backend.services.audio_features import AudioFeatureExtractor

def test_audio_preprocessing():
    preprocessor = AudioPreprocessor()
    # Generate test audio
    audio = np.random.randn(16000 * 5)  # 5 seconds
    
    normalized = preprocessor.load_audio("test.wav")
    assert normalized is not None
    
    segments = preprocessor.segment_audio(normalized, 5)
    assert len(segments) >= 1

def test_feature_extraction():
    extractor = AudioFeatureExtractor()
    audio = np.random.randn(16000 * 5)
    
    mfcc = extractor.extract_mfcc(audio)
    assert mfcc.shape[0] == 13  # 13 MFCC coefficients
    
    spectral = extractor.extract_spectral_contrast(audio)
    assert spectral is not None
```

### Integration Tests

```python
# tests/test_audio_api.py
import pytest
from fastapi.testclient import TestClient
from backend.main import app

client = TestClient(app)

def test_audio_analysis_endpoint():
    # Upload test file
    with open("test_audio.wav", "rb") as f:
        response = client.post(
            "/api/v1/detect/upload",
            files={"file": ("test.wav", f, "audio/wav")}
        )
    
    case_id = response.json()["case_id"]
    
    # Analyze
    response = client.post(
        f"/api/v1/detect/audio/analyze",
        json={"case_id": case_id},
        headers={"Authorization": "Bearer test_token"}
    )
    
    assert response.status_code == 200
    assert "verdict" in response.json()
    assert "confidence" in response.json()
```

---

## Model Training (Optional for v2)

To improve accuracy, fine-tune the Wav2Vec2 model on deepfake datasets:

```python
# backend/models/train_audio_classifier.py
from transformers import Wav2Vec2ForSequenceClassification, Trainer, TrainingArguments
from datasets import load_dataset

def train_classifier():
    # Load dataset (ASVspoof, FakeAudioDetection, etc.)
    dataset = load_dataset("your_deepfake_dataset")
    
    # Load model
    model = Wav2Vec2ForSequenceClassification.from_pretrained(
        "facebook/wav2vec2-base-960h",
        num_labels=2
    )
    
    # Training arguments
    training_args = TrainingArguments(
        output_dir="./results",
        per_device_train_batch_size=8,
        num_train_epochs=3,
        learning_rate=2e-5,
    )
    
    # Train
    trainer = Trainer(
        model=model,
        args=training_args,
        train_dataset=dataset["train"],
        eval_dataset=dataset["validation"],
    )
    
    trainer.train()
    
    # Save
    model.save_pretrained("./models/audio_deepfake_classifier")
```

---

## Performance Optimization

1. **GPU Acceleration**: Ensure CUDA is available for PyTorch
2. **Batch Processing**: Process multiple audio files in parallel
3. **Caching**: Cache preprocessed audio segments
4. **Model Quantization**: Use quantized models for faster inference

---

## Deployment Considerations

1. **GPU Instance**: Use AWS g4dn or p3 instances for ML inference
2. **Model Loading**: Load models at startup to avoid cold starts
3. **Queue System**: Use Celery/Redis for long-running audio analysis
4. **Auto-scaling**: Scale based on queue length

---

**Estimated Implementation Time**: 2 hours
**Dependencies**: librosa, torch, transformers, matplotlib, boto3
