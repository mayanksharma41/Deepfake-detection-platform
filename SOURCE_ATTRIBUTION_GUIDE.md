# Deepfake Source Tracing & Attribution - Implementation Guide

## Overview

This guide provides detailed implementation instructions for the Deepfake Source Tracing & Attribution feature. This feature reverse-engineers GAN model fingerprints, identifies specific deepfake generation tools, and generates attribution reports for law enforcement.

---

## Architecture

```
Input Media → GAN Fingerprint Extraction → Pattern Matching → 
Database Lookup → Tool Identification → Attribution Report → Confidence Score
```

### Components

1. **GAN Fingerprint Extractor** - Extract unique fingerprints from media
2. **Artifact Detector** - Detect GAN-specific artifacts
3. **Deepfake Tool Database** - Database of known tools and their signatures
4. **Pattern Matching Service** - Match fingerprints against known tools
5. **Attribution Report Generator** - Generate comprehensive attribution reports

---

## Implementation Steps

### Step 1: GAN Fingerprint Extraction

```python
# backend/services/gan_fingerprint.py
import cv2
import numpy as np
import torch
import torch.nn as nn
from typing import Dict, List, Tuple
from PIL import Image

class GANFingerprintExtractor:
    def __init__(self):
        self.device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
        self.model = self._load_fingerprint_model()
    
    def _load_fingerprint_model):
        """Load pre-trained model for fingerprint extraction"""
        
        # Simple CNN for fingerprint extraction
        class FingerprintNet(nn.Module):
            def __init__(self):
                super(FingerprintNet, self).__init__()
                self.conv1 = nn.Conv2d(3, 64, kernel_size=3, stride=1, padding=1)
                self.conv2 = nn.Conv2d(64, 128, kernel_size=3, stride=1, padding=1)
                self.conv3 = nn.Conv2d(128, 256, kernel_size=3, stride=1, padding=1)
                self.pool = nn.MaxPool2d(2, 2)
                self.fc = nn.Linear(256 * 28 * 28, 512)
                
            def forward(self, x):
                x = self.pool(torch.relu(self.conv1(x)))
                x = self.pool(torch.relu(self.conv2(x)))
                x = self.pool(torch.relu(self.conv3(x)))
                x = x.view(x.size(0), -1)
                x = torch.relu(self.fc(x))
                return x
        
        model = FingerprintNet()
        model.load_state_dict(torch.load('backend/models/gan_fingerprint.pth'))
        model.to(self.device)
        model.eval()
        
        return model
    
    def extract_fingerprint(self, image: np.ndarray) -> np.ndarray:
        """Extract GAN fingerprint from image"""
        
        # Preprocess image
        tensor = self._preprocess_image(image)
        tensor = tensor.to(self.device)
        
        # Extract fingerprint
        with torch.no_grad():
            fingerprint = self.model(tensor)
            fingerprint = fingerprint.squeeze().cpu().numpy()
        
        return fingerprint
    
    def _preprocess_image(self, image: np.ndarray) -> torch.Tensor:
        """Preprocess image for model"""
        
        # Resize to standard size
        image = cv2.resize(image, (224, 224))
        
        # Convert to tensor
        image = Image.fromarray(image)
        image = image.convert('RGB')
        
        # Normalize
        transform = torch.nn.Sequential(
            torch.nn.Resize((224, 224)),
            torch.nn.ConvertImageDtype(torch.float32),
            torch.nn.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225])
        )
        
        tensor = transform(torch.from_numpy(np.array(image)).permute(2, 0, 1))
        tensor = tensor.unsqueeze(0)
        
        return tensor
    
    def detect_gan_artifacts(self, image: np.ndarray) -> Dict:
        """Detect GAN-specific artifacts"""
        
        artifacts = {
            "frequency_domain": self._analyze_frequency_domain(image),
            "noise_patterns": self._analyze_noise_patterns(image),
            "color_inconsistency": self._analyze_color_consistency(image),
            "edge_artifacts": self._detect_edge_artifacts(image),
            "texture_anomalies": self._detect_texture_anomalies(image)
        }
        
        return artifacts
    
    def _analyze_frequency_domain(self, image: np.ndarray) -> Dict:
        """Analyze frequency domain for GAN patterns"""
        
        gray = cv2.cvtColor(image, cv2.COLOR_RGB2GRAY)
        
        # Apply FFT
        f_transform = np.fft.fft2(gray)
        f_shift = np.fft.fftshift(f_transform)
        magnitude_spectrum = 20 * np.log(np.abs(f_shift) + 1)
        
        # GANs often have specific frequency patterns
        mean_freq = np.mean(magnitude_spectrum)
        std_freq = np.std(magnitude_spectrum)
        
        # Calculate high-frequency ratio
        rows, cols = gray.shape
        crow, ccol = rows // 2, cols // 2
        high_freq_region = magnitude_spectrum[crow-50:crow+50, ccol-50:ccol+50]
        high_freq_ratio = np.mean(high_freq_region) / mean_freq if mean_freq > 0 else 0
        
        return {
            "mean_frequency": float(mean_freq),
            "std_frequency": float(std_freq),
            "high_frequency_ratio": float(high_freq_ratio),
            "gan_likelihood": float(min(high_freq_ratio / 2.0, 1.0))  # Higher ratio suggests GAN
        }
    
    def _analyze_noise_patterns(self, image: np.ndarray) -> Dict:
        """Analyze noise patterns for GAN artifacts"""
        
        # Convert to grayscale
        gray = cv2.cvtColor(image, cv2.COLOR_RGB2GRAY)
        
        # Calculate local variance (noise estimation)
        kernel_size = 5
        local_mean = cv2.blur(gray, (kernel_size, kernel_size))
        local_variance = cv2.blur(gray**2, (kernel_size, kernel_size)) - local_mean**2
        
        # GANs often have unnaturally uniform noise
        noise_std = np.std(local_variance)
        noise_mean = np.mean(local_variance)
        
        return {
            "noise_std": float(noise_std),
            "noise_mean": float(noise_mean),
            "uniformity_score": float(1.0 / (1.0 + noise_std)),  # Higher = more uniform
            "gan_likelihood": float(min(noise_std / 50.0, 1.0))
        }
    
    def _analyze_color_consistency(self, image: np.ndarray) -> Dict:
        """Analyze color consistency across the image"""
        
        # Convert to HSV
        hsv = cv2.cvtColor(image, cv2.COLOR_RGB2HSV)
        
        # Analyze each channel
        h_std = np.std(hsv[:, :, 0])
        s_std = np.std(hsv[:, :, 1])
        v_std = np.std(hsv[:, :, 2])
        
        # GANs often have limited color variance
        color_variance = (h_std + s_std + v_std) / 3
        
        # Check for color banding
        color_banding = self._detect_color_banding(image)
        
        return {
            "hue_std": float(h_std),
            "saturation_std": float(s_std),
            "value_std": float(v_std),
            "color_variance": float(color_variance),
            "color_banding": color_banding,
            "gan_likelihood": float(min((1.0 - color_variance / 100.0), 1.0))
        }
    
    def _detect_color_banding(self, image: np.ndarray) -> float:
        """Detect color banding artifacts"""
        
        # Downsample image
        small = cv2.resize(image, (64, 64))
        
        # Calculate gradient
        gray = cv2.cvtColor(small, cv2.COLOR_RGB2GRAY)
        grad_x = cv2.Sobel(gray, cv2.CV_64F, 1, 0, ksize=3)
        grad_y = cv2.Sobel(gray, cv2.CV_64F, 0, 1, ksize=3)
        
        # Count zero gradients (banding)
        zero_grads = np.sum((np.abs(grad_x) < 1) & (np.abs(grad_y) < 1))
        total_pixels = gray.shape[0] * gray.shape[1]
        
        banding_ratio = zero_grads / total_pixels if total_pixels > 0 else 0
        
        return float(banding_ratio)
    
    def _detect_edge_artifacts(self, image: np.ndarray) -> Dict:
        """Detect edge artifacts common in GANs"""
        
        gray = cv2.cvtColor(image, cv2.COLOR_RGB2GRAY)
        
        # Canny edge detection
        edges = cv2.Canny(gray, 50, 150)
        
        # Analyze edge distribution
        edge_density = np.sum(edges > 0) / (edges.shape[0] * edges.shape[1])
        
        # Detect unnatural edge patterns
        edge_continuity = self._analyze_edge_continuity(edges)
        
        return {
            "edge_density": float(edge_density),
            "edge_continuity": float(edge_continuity),
            "gan_likelihood": float(min(edge_continuity / 0.5, 1.0))
        }
    
    def _analyze_edge_continuity(self, edges: np.ndarray) -> float:
        """Analyze edge continuity"""
        
        # Count edge pixels
        edge_pixels = np.sum(edges > 0)
        
        # Count connected edge regions
        num_labels, _ = cv2.connectedComponents(edges)
        
        # GANs often have fragmented edges
        continuity = edge_pixels / num_labels if num_labels > 0 else 0
        
        return continuity
    
    def _detect_texture_anomalies(self, image: np.ndarray) -> Dict:
        """Detect texture anomalies"""
        
        gray = cv2.cvtColor(image, cv2.COLOR_RGB2GRAY)
        
        # Calculate Local Binary Pattern (LBP) for texture analysis
        lbp = self._calculate_lbp(gray)
        
        # Analyze LBP histogram
        hist, _ = np.histogram(lbp, bins=256, range=(0, 256))
        hist = hist.astype(float)
        hist /= (hist.sum() + 1e-7)
        
        # Calculate texture uniformity
        texture_uniformity = np.sum(hist ** 2)
        
        return {
            "texture_uniformity": float(texture_uniformity),
            "gan_likelihood": float(min((1.0 - texture_uniformity) / 0.5, 1.0))
        }
    
    def _calculate_lbp(self, image: np.ndarray, radius: int = 3, n_points: int = 24) -> np.ndarray:
        """Calculate Local Binary Pattern"""
        
        from skimage.feature import local_binary_pattern
        lbp = local_binary_pattern(image, n_points, radius, method='uniform')
        return lbp
```

### Step 2: Deepfake Tool Database

```python
# backend/services/deepfake_database.py
from typing import Dict, List
import numpy as np

class DeepfakeToolDatabase:
    def __init__(self):
        self.known_tools = {
            "DeepFaceLab": {
                "id": "dfl",
                "category": "video",
                "fingerprint_pattern": self._generate_mock_fingerprint("dfl"),
                "common_artifacts": [
                    "blinking_issues",
                    "mouth_movement_inconsistency",
                    "skin_texture_smoothness",
                    "lighting_inconsistency"
                ],
                "version_signatures": ["v1.0", "v2.0", "v3.0"],
                "detection_confidence": 0.85,
                "description": "Popular open-source deepfake tool for face swapping",
                "first_seen": "2018",
                "complexity": "high"
            },
            "Faceswap": {
                "id": "faceswap",
                "category": "video",
                "fingerprint_pattern": self._generate_mock_fingerprint("faceswap"),
                "common_artifacts": [
                    "skin_texture_artifacts",
                    "lighting_mismatch",
                    "edge_bleeding",
                    "color_inconsistency"
                ],
                "version_signatures": ["v1.0", "v2.0"],
                "detection_confidence": 0.80,
                "description": "Face swapping tool with auto-encoder architecture",
                "first_seen": "2017",
                "complexity": "medium"
            },
            "FirstOrderMotionModel": {
                "id": "fomm",
                "category": "video",
                "fingerprint_pattern": self._generate_mock_fingerprint("fomm"),
                "common_artifacts": [
                    "motion_blur",
                    "temporal_inconsistency",
                    "facial_distortion",
                    "background_artifacts"
                ],
                "version_signatures": ["v1.0", "v2.0"],
                "detection_confidence": 0.75,
                "description": "First-order motion model for image animation",
                "first_seen": "2019",
                "complexity": "medium"
            },
            "SimSwap": {
                "id": "simswap",
                "category": "video",
                "fingerprint_pattern": self._generate_mock_fingerprint("simswap"),
                "common_artifacts": [
                    "identity_preservation_issues",
                    "lighting_artifacts",
                    "resolution_loss",
                    "temporal_flickering"
                ],
                "version_signatures": ["v1.0"],
                "detection_confidence": 0.78,
                "description": "Simulated face swapping with GAN",
                "first_seen": "2020",
                "complexity": "high"
            },
            "ElevenLabs": {
                "id": "elevenlabs",
                "category": "audio",
                "fingerprint_pattern": self._generate_mock_fingerprint("elevenlabs"),
                "common_artifacts": [
                    "breathing_pattern_absence",
                    "pitch_variance_low",
                    "timbre_uniformity",
                    "naturalness_score_low"
                ],
                "version_signatures": ["v1.0", "v2.0"],
                "detection_confidence": 0.82,
                "description": "AI voice synthesis platform",
                "first_seen": "2022",
                "complexity": "high"
            },
            "Resemble AI": {
                "id": "resemble",
                "category": "audio",
                "fingerprint_pattern": self._generate_mock_fingerprint("resemble"),
                "common_artifacts": [
                    "timbre_consistency_high",
                    "emotional_lack",
                    "prosody_flat",
                    "background_silence"
                ],
                "version_signatures": ["v1.0"],
                "detection_confidence": 0.79,
                "description": "AI voice cloning and synthesis",
                "first_seen": "2021",
                "complexity": "medium"
            },
            "StyleGAN2": {
                "id": "stylegan2",
                "category": "image",
                "fingerprint_pattern": self._generate_mock_fingerprint("stylegan2"),
                "common_artifacts": [
                    "watermark_patterns",
                    "spectral_artifacts",
                    "texture_repetition",
                    "geometric_distortion"
                ],
                "version_signatures": ["v1.0", "v2.0"],
                "detection_confidence": 0.88,
                "description": "Style-based generator architecture",
                "first_seen": "2019",
                "complexity": "high"
            },
            "Real-ESRGAN": {
                "id": "real_esrgan",
                "category": "image",
                "fingerprint_pattern": self._generate_mock_fingerprint("real_esrgan"),
                "common_artifacts": [
                    "oversharpening",
                    "halo_artifacts",
                    "texture_enhancement",
                    "noise_reduction_patterns"
                ],
                "version_signatures": ["v1.0", "v2.0"],
                "detection_confidence": 0.72,
                "description": "Real-World Image Super-Resolution",
                "first_seen": "2021",
                "complexity": "low"
            }
        }
        
        # External databases for cross-reference
        self.external_databases = {
            "FaceForensics++": {
                "url": "https://github.com/OliverDuursma/Face-Forensics",
                "description": "Large-scale face forgery detection dataset"
            },
            "DeepFakeDetection": {
                "url": "https://github.com/polimi-ispl/icpr2020-dfd",
                "description": "DeepFake detection dataset"
            },
            "Celeb-DF": {
                "url": "https://github.com/yuezunli/celeb-deepfake-detection",
                "description": "Celeb-DF: A Large-scale Deepfake Detection Dataset"
            }
        }
    
    def _generate_mock_fingerprint(self, tool_id: str) -> np.ndarray:
        """Generate mock fingerprint pattern (in production, load from trained model)"""
        np.random.seed(hash(tool_id) % 2**32)
        return np.random.randn(512)
    
    def match_fingerprint(
        self,
        fingerprint: np.ndarray,
        artifacts: Dict
    ) -> List[Dict]:
        """Match fingerprint against known tools"""
        
        matches = []
        
        for tool_name, tool_data in self.known_tools.items():
            # Calculate fingerprint similarity
            fingerprint_similarity = self._calculate_similarity(
                fingerprint,
                tool_data["fingerprint_pattern"]
            )
            
            # Match artifacts
            artifact_match_score = self._match_artifacts(
                artifacts,
                tool_data["common_artifacts"]
            )
            
            # Calculate overall confidence
            confidence = (
                fingerprint_similarity * 0.6 +
                artifact_match_score * 0.4
            ) * tool_data["detection_confidence"]
            
            if confidence > 0.4:  # Threshold for reporting
                matches.append({
                    "tool": tool_name,
                    "tool_id": tool_data["id"],
                    "category": tool_data["category"],
                    "confidence": float(confidence),
                    "fingerprint_similarity": float(fingerprint_similarity),
                    "artifact_match": float(artifact_match_score),
                    "matched_artifacts": self._get_matched_artifacts(
                        artifacts,
                        tool_data["common_artifacts"]
                    ),
                    "description": tool_data["description"],
                    "first_seen": tool_data["first_seen"],
                    "complexity": tool_data["complexity"]
                })
        
        # Sort by confidence
        matches.sort(key=lambda x: x["confidence"], reverse=True)
        
        return matches
    
    def _calculate_similarity(self, fp1: np.ndarray, fp2: np.ndarray) -> float:
        """Calculate cosine similarity between fingerprints"""
        
        dot_product = np.dot(fp1, fp2)
        norm1 = np.linalg.norm(fp1)
        norm2 = np.linalg.norm(fp2)
        
        if norm1 == 0 or norm2 == 0:
            return 0.0
        
        similarity = dot_product / (norm1 * norm2)
        
        # Normalize to 0-1 range
        return float((similarity + 1) / 2)
    
    def _match_artifacts(self, detected_artifacts: Dict, expected_artifacts: List[str]) -> float:
        """Calculate artifact match score"""
        
        matched = 0
        total = len(expected_artifacts)
        
        for artifact in expected_artifacts:
            # Check if artifact is present in detected artifacts
            if self._artifact_present(detected_artifacts, artifact):
                matched += 1
        
        return matched / total if total > 0 else 0.0
    
    def _artifact_present(self, detected: Dict, artifact: str) -> bool:
        """Check if specific artifact is present"""
        
        # Map artifact names to detection results
        artifact_mapping = {
            "blinking_issues": "eye_blinking_anomaly",
            "mouth_movement_inconsistency": "mouth_movement_score",
            "skin_texture_smoothness": "texture_smoothness",
            "lighting_inconsistency": "lighting_inconsistency",
            "skin_texture_artifacts": "texture_anomaly",
            "lighting_mismatch": "lighting_mismatch",
            "edge_bleeding": "edge_artifacts",
            "color_inconsistency": "color_inconsistency",
            "motion_blur": "motion_blur",
            "temporal_inconsistency": "temporal_flickering",
            "facial_distortion": "face_distortion",
            "background_artifacts": "background_anomaly",
            "identity_preservation_issues": "identity_mismatch",
            "resolution_loss": "resolution_anomaly",
            "temporal_flickering": "temporal_flickering",
            "breathing_pattern_absence": "breathing_pattern",
            "pitch_variance_low": "pitch_variance",
            "timbre_uniformity": "timbre_consistency",
            "naturalness_score_low": "naturalness_score",
            "emotional_lack": "emotional_variance",
            "prosody_flat": "prosody_variation",
            "background_silence": "background_silence",
            "watermark_patterns": "watermark_detected",
            "spectral_artifacts": "spectral_anomaly",
            "texture_repetition": "texture_repetition",
            "geometric_distortion": "geometric_distortion",
            "oversharpening": "sharpening_artifact",
            "halo_artifacts": "halo_effect",
            "texture_enhancement": "texture_enhancement",
            "noise_reduction_patterns": "noise_pattern"
        }
        
        detected_key = artifact_mapping.get(artifact)
        if not detected_key:
            return False
        
        # Check if artifact is detected with high confidence
        if detected_key in detected:
            value = detected[detected_key]
            if isinstance(value, bool):
                return value
            elif isinstance(value, (int, float)):
                return value > 0.5  # Threshold
        
        return False
    
    def _get_matched_artifacts(self, detected: Dict, expected: List[str]) -> List[str]:
        """Get list of matched artifacts"""
        
        matched = []
        for artifact in expected:
            if self._artifact_present(detected, artifact):
                matched.append(artifact)
        
        return matched
    
    def get_tool_info(self, tool_name: str) -> Dict:
        """Get detailed information about a tool"""
        
        return self.known_tools.get(tool_name, {})
    
    def get_external_database_references(self, tool_name: str) -> List[Dict]:
        """Get references from external databases"""
        
        references = []
        for db_name, db_info in self.external_databases.items():
            references.append({
                "database": db_name,
                "url": db_info["url"],
                "description": db_info["description"]
            })
        
        return references
```

### Step 3: Source Attribution Service

```python
# backend/services/source_attribution.py
from typing import Dict, Optional
from backend.services.gan_fingerprint import GANFingerprintExtractor
from backend.services.deepfake_database import DeepfakeToolDatabase

class SourceAttributionService:
    def __init__(self):
        self.fingerprint_extractor = GANFingerprintExtractor()
        self.tool_database = DeepfakeToolDatabase()
    
    async def attribute_source(
        self,
        case_id: str,
        media_type: str = "video"
    ) -> Dict:
        """Attribute deepfake to generation source"""
        
        # Get case details (would normally fetch from database)
        case_data = await self._get_case_data(case_id)
        
        if media_type == "video":
            return await self._attribute_video(case_data)
        elif media_type == "audio":
            return await self._attribute_audio(case_data)
        elif media_type == "image":
            return await self._attribute_image(case_data)
        else:
            raise ValueError(f"Unsupported media type: {media_type}")
    
    async def _attribute_video(self, case_data: Dict) -> Dict:
        """Attribute video deepfake"""
        
        # Extract frame from video
        frame = await self._extract_frame(case_data["file_url"])
        
        # Extract fingerprint
        fingerprint = self.fingerprint_extractor.extract_fingerprint(frame)
        
        # Detect artifacts
        artifacts = self.fingerprint_extractor.detect_gan_artifacts(frame)
        
        # Match against database
        matches = self.tool_database.match_fingerprint(fingerprint, artifacts)
        
        # Generate attribution report
        report = self._generate_attribution_report(matches, artifacts, "video")
        
        return report
    
    async def _attribute_audio(self, case_data: Dict) -> Dict:
        """Attribute audio deepfake"""
        
        # Extract audio features (simplified for now)
        # In production, use audio-specific fingerprint extraction
        fingerprint = self._extract_audio_fingerprint(case_data["file_url"])
        artifacts = await self._detect_audio_artifacts(case_data["file_url"])
        
        # Match against database
        matches = self.tool_database.match_fingerprint(fingerprint, artifacts)
        
        # Generate attribution report
        report = self._generate_attribution_report(matches, artifacts, "audio")
        
        return report
    
    async def _attribute_image(self, case_data: Dict) -> Dict:
        """Attribute image deepfake"""
        
        # Load image
        image = await self._load_image(case_data["file_url"])
        
        # Extract fingerprint
        fingerprint = self.fingerprint_extractor.extract_fingerprint(image)
        
        # Detect artifacts
        artifacts = self.fingerprint_extractor.detect_gan_artifacts(image)
        
        # Match against database
        matches = self.tool_database.match_fingerprint(fingerprint, artifacts)
        
        # Generate attribution report
        report = self._generate_attribution_report(matches, artifacts, "image")
        
        return report
    
    def _generate_attribution_report(
        self,
        matches: list,
        artifacts: Dict,
        media_type: str
    ) -> Dict:
        """Generate comprehensive attribution report"""
        
        if not matches:
            return {
                "most_likely_tool": "Unknown",
                "confidence": 0.0,
                "alternative_tools": [],
                "matched_artifacts": [],
                "database_references": [],
                "attribution_timestamp": datetime.now().isoformat(),
                "media_type": media_type,
                "notes": "No matching tools found in database"
            }
        
        # Get top match
        top_match = matches[0]
        
        # Get tool info
        tool_info = self.tool_database.get_tool_info(top_match["tool"])
        
        # Get external database references
        db_references = self.tool_database.get_external_database_references(top_match["tool"])
        
        return {
            "most_likely_tool": top_match["tool"],
            "tool_id": top_match["tool_id"],
            "category": top_match["category"],
            "confidence": top_match["confidence"],
            "fingerprint_similarity": top_match["fingerprint_similarity"],
            "artifact_match_score": top_match["artifact_match"],
            "alternative_tools": matches[1:3] if len(matches) > 1 else [],
            "matched_artifacts": top_match["matched_artifacts"],
            "tool_description": tool_info.get("description", ""),
            "first_seen": tool_info.get("first_seen", "Unknown"),
            "complexity": tool_info.get("complexity", "Unknown"),
            "database_references": db_references,
            "detected_artifacts": artifacts,
            "attribution_timestamp": datetime.now().isoformat(),
            "media_type": media_type,
            "notes": self._generate_notes(top_match, artifacts)
        }
    
    def _generate_notes(self, match: Dict, artifacts: Dict) -> str:
        """Generate explanatory notes"""
        
        notes = []
        
        if match["confidence"] > 0.8:
            notes.append("High confidence attribution based on fingerprint and artifact analysis.")
        elif match["confidence"] > 0.6:
            notes.append("Moderate confidence attribution. Additional verification recommended.")
        else:
            notes.append("Low confidence attribution. Results should be treated as preliminary.")
        
        if len(match["matched_artifacts"]) > 3:
            notes.append(f"Multiple artifacts match the tool's signature ({len(match['matched_artifacts'])} matched).")
        
        if match["category"] == "audio":
            notes.append("Audio attribution relies on spectral and biometric analysis.")
        
        return " ".join(notes)
    
    async def _get_case_data(self, case_id: str) -> Dict:
        """Get case data from database"""
        # Mock implementation
        return {
            "case_id": case_id,
            "file_url": "s3://deepguard-evidence/sample.mp4",
            "media_type": "video"
        }
    
    async def _extract_frame(self, video_url: str):
        """Extract frame from video"""
        # Mock implementation
        import numpy as np
        return np.random.randint(0, 255, (224, 224, 3), dtype=np.uint8)
    
    async def _extract_audio_fingerprint(self, audio_url: str) -> np.ndarray:
        """Extract audio fingerprint"""
        # Mock implementation
        import numpy as np
        np.random.seed(42)
        return np.random.randn(512)
    
    async def _detect_audio_artifacts(self, audio_url: str) -> Dict:
        """Detect audio artifacts"""
        # Mock implementation
        return {
            "breathing_pattern": 0.2,
            "pitch_variance": 10.5,
            "timbre_consistency": 0.9,
            "naturalness_score": 0.3
        }
    
    async def _load_image(self, image_url: str):
        """Load image"""
        # Mock implementation
        import numpy as np
        return np.random.randint(0, 255, (224, 224, 3), dtype=np.uint8)
```

### Step 4: API Endpoint

```python
# backend/api/endpoints/source_attribution.py
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from typing import Optional

from backend.services.source_attribution import SourceAttributionService
from backend.core.auth import get_current_user
from backend.models.user import User
from backend.database import get_db
from sqlalchemy.ext.asyncio import AsyncSession

router = APIRouter(prefix="/detect/source", tags=["source-attribution"])

# Pydantic models
class AttributionRequest(BaseModel):
    case_id: str
    media_type: Optional[str] = "video"

# Initialize service
attribution_service = SourceAttributionService()

@router.post("/attribution")
async def attribute_deepfake_source(
    request: AttributionRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    """Attribute deepfake to generation source"""
    
    try:
        report = await attribution_service.attribute_source(
            case_id=request.case_id,
            media_type=request.media_type
        )
        
        # Save attribution to database
        from backend.crud import save_source_attribution
        await save_source_attribution(
            db=db,
            case_id=request.case_id,
            attribution_report=report
        )
        
        return report
        
    except Exception as e:
        raise HTTPException(500, f"Source attribution failed: {str(e)}")

@router.get("/tool-info/{tool_name}")
async def get_tool_information(tool_name: str):
    """Get information about a specific deepfake tool"""
    
    info = attribution_service.tool_database.get_tool_info(tool_name)
    
    if not info:
        raise HTTPException(404, "Tool not found")
    
    return info

@router.get("/known-tools")
async def get_known_tools():
    """Get list of known deepfake tools"""
    
    tools = []
    for tool_name, tool_data in attribution_service.tool_database.known_tools.items():
        tools.append({
            "name": tool_name,
            "id": tool_data["id"],
            "category": tool_data["category"],
            "description": tool_data["description"],
            "first_seen": tool_data["first_seen"],
            "complexity": tool_data["complexity"]
        })
    
    return {"tools": tools}

@router.get("/external-databases")
async def get_external_databases():
    """Get external database references"""
    
    return attribution_service.tool_database.external_databases
```

### Step 5: Database Integration

```python
# backend/models/source_attribution.py
from sqlalchemy import Column, String, DateTime, ForeignKey, JSON, Float
from sqlalchemy.dialects.postgresql import UUID
import uuid
from datetime import datetime

class SourceAttribution(Base):
    __tablename__ = "source_attributions"
    
    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    case_id = Column(UUID(as_uuid=True), ForeignKey("cases.id"), nullable=False)
    most_likely_tool = Column(String(100))
    tool_id = Column(String(50))
    category = Column(String(20))
    confidence = Column(Float)
    fingerprint_similarity = Column(Float)
    artifact_match_score = Column(Float)
    matched_artifacts = Column(JSON)
    alternative_tools = Column(JSON)
    database_references = Column(JSON)
    detected_artifacts = Column(JSON)
    attribution_report = Column(JSON)
    created_at = Column(DateTime, default=datetime.utcnow)
```

---

## Testing

```python
# tests/test_source_attribution.py
import pytest
import numpy as np
from backend.services.gan_fingerprint import GANFingerprintExtractor
from backend.services.deepfake_database import DeepfakeToolDatabase

def test_fingerprint_extraction():
    extractor = GANFingerprintExtractor()
    
    # Mock image
    image = np.random.randint(0, 255, (224, 224, 3), dtype=np.uint8)
    
    fingerprint = extractor.extract_fingerprint(image)
    
    assert fingerprint is not None
    assert len(fingerprint) == 512

def test_artifact_detection():
    extractor = GANFingerprintExtractor()
    
    image = np.random.randint(0, 255, (224, 224, 3), dtype=np.uint8)
    
    artifacts = extractor.detect_gan_artifacts(image)
    
    assert "frequency_domain" in artifacts
    assert "noise_patterns" in artifacts
    assert "color_inconsistency" in artifacts

def test_tool_matching():
    db = DeepfakeToolDatabase()
    
    fingerprint = np.random.randn(512)
    artifacts = {
        "texture_smoothness": 0.8,
        "lighting_inconsistency": 0.7
    }
    
    matches = db.match_fingerprint(fingerprint, artifacts)
    
    assert isinstance(matches, list)
```

---

## Training the Fingerprint Model (Optional for v2)

```python
# backend/models/train_gan_fingerprint.py
import torch
import torch.nn as nn
from torch.utils.data import Dataset, DataLoader
import numpy as np

class DeepfakeDataset(Dataset):
    def __init__(self, data_dir):
        self.data_dir = data_dir
        # Load dataset with known tool labels
    
    def __len__(self):
        # Return dataset size
        pass
    
    def __getitem__(self, idx):
        # Return image and tool label
        pass

def train_fingerprint_model():
    # Load dataset
    dataset = DeepfakeDataset("data/deepfake_dataset")
    dataloader = DataLoader(dataset, batch_size=32, shuffle=True)
    
    # Initialize model
    model = GANFingerprintExtractor().model
    
    # Training loop
    criterion = nn.CrossEntropyLoss()
    optimizer = torch.optim.Adam(model.parameters(), lr=0.001)
    
    for epoch in range(10):
        for images, labels in dataloader:
            optimizer.zero_grad()
            outputs = model(images)
            loss = criterion(outputs, labels)
            loss.backward()
            optimizer.step()
    
    # Save model
    torch.save(model.state_dict(), 'backend/models/gan_fingerprint.pth')
```

---

## Performance Optimization

1. **Batch Processing**: Process multiple images/videos in parallel
2. **Model Quantization**: Use quantized models for faster inference
3. **Caching**: Cache fingerprints for known media
4. **GPU Acceleration**: Ensure CUDA is available for PyTorch

---

## Limitations & Future Improvements

### Current Limitations

1. **Mock Fingerprints**: Currently using mock fingerprints, need trained model
2. **Limited Database**: Database contains only major tools
3. **Audio Attribution**: Simplified audio analysis
4. **False Positives**: May misattribute similar tools

### Future Improvements

1. **Train on Real Data**: Train fingerprint extractor on real deepfake datasets
2. **Expand Database**: Add more tools and versions
3. **Cross-Modal Attribution**: Combine video and audio attribution
4. **Confidence Calibration**: Improve confidence scoring
5. **Real-time Updates**: Update database with new tools automatically

---

## Deployment Considerations

1. **GPU Instance**: Use GPU instances for fingerprint extraction
2. **Model Storage**: Store trained models in S3 or similar
3. **Database Updates**: Regularly update tool database
4. **Monitoring**: Track attribution accuracy over time

---

**Estimated Implementation Time**: 2 hours
**Dependencies**: opencv-python, torch, scikit-image, scikit-learn, numpy, pillow
