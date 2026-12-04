# Video Deepfake Detection Model Fine-Tuning Guide

This guide explains how to fine-tune the `prithivMLmods/Deep-Fake-Detector-v2-Model` for video deepfake detection.

## Important Limitations

The `prithivMLmods/Deep-Fake-Detector-v2-Model` is designed for **image classification only**. It cannot directly process videos. To use it for video detection, we use a **frame-by-frame approach**:

1. Extract frames from videos
2. Fine-tune the ViT model on video frames
3. Aggregate predictions across frames for final video-level decision

## Dataset Preparation

### Required Dataset Structure

```
video_dataset/
├── real_videos/
│   ├── video1.mp4
│   ├── video2.mp4
│   └── ...
└── fake_videos/
    ├── deepfake1.mp4
    ├── deepfake2.mp4
    └── ...
```

### Recommended Video Datasets

1. **FaceForensics++** - Large-scale dataset with real and fake videos
   - Download: https://github.com/ondrejpeciar/FaceForensicsPlusPlus
   - Contains 1000 original videos and 4000 manipulated videos

2. **DFDC (Deepfake Detection Challenge)** - Facebook's dataset
   - Download: https://ai.facebook.com/datasets/dfdc/
   - 100,000+ clips with various manipulation techniques

3. **Celeb-DF** - High-quality deepfake dataset
   - Download: https://github.com/yuezunli/celeb-deepfake-detection
   - 590 real celebrity videos and 5,909 deepfake videos

### Dataset Requirements

- **Minimum videos**: 100 real + 100 fake (for basic fine-tuning)
- **Recommended**: 500+ real + 500+ fake (for better performance)
- **Video formats**: MP4, AVI, MOV, MKV, WEBM
- **Video quality**: 720p or higher recommended
- **Duration**: 5-30 seconds per video (optimal)

### Data Augmentation (Built-in)

The fine-tuning script includes automatic augmentation:
- Random rotation (±90 degrees)
- Random sharpness adjustment
- Random resizing and cropping
- These are applied during training to improve generalization

## Installation

### Install Required Dependencies

```bash
cd backend
pip install -r requirements.txt
```

### Additional Dependencies for Fine-Tuning

```bash
pip install datasets transformers[torch] accelerate opencv-python moviepy scikit-learn tensorboard
```

## Training Configuration

### Hyperparameters

| Parameter | Default | Description |
|-----------|---------|-------------|
| `--epochs` | 3 | Number of training epochs |
| `--batch_size` | 8 | Batch size for training (adjust based on GPU memory) |
| `--learning_rate` | 1e-5 | Learning rate for AdamW optimizer |
| `--frames_per_video` | 16 | Number of frames to extract per video |
| `--frame_stride` | 4 | Extract every Nth frame from video |
| `--warmup_steps` | 100 | Number of warmup steps for learning rate scheduler |

### Recommended Settings

**For GPU with 8GB+ VRAM:**
```bash
python fine_tune_video_detector.py \
    --real_videos_dir ./video_dataset/real_videos \
    --fake_videos_dir ./video_dataset/fake_videos \
    --output_dir ./fine_tuned_video_detector \
    --epochs 5 \
    --batch_size 16 \
    --learning_rate 2e-5 \
    --frames_per_video 32 \
    --frame_stride 8
```

**For GPU with 4GB VRAM:**
```bash
python fine_tune_video_detector.py \
    --real_videos_dir ./video_dataset/real_videos \
    --fake_videos_dir ./video_dataset/fake_videos \
    --output_dir ./fine_tuned_video_detector \
    --epochs 3 \
    --batch_size 4 \
    --learning_rate 1e-5 \
    --frames_per_video 16 \
    --frame_stride 4
```

**For CPU-only training (slow but functional):**
```bash
python fine_tune_video_detector.py \
    --real_videos_dir ./video_dataset/real_videos \
    --fake_videos_dir ./video_dataset/fake_videos \
    --output_dir ./fine_tuned_video_detector \
    --epochs 2 \
    --batch_size 2 \
    --learning_rate 5e-6 \
    --frames_per_video 8 \
    --frame_stride 4
```

## Training Process

### Step 1: Prepare Dataset

Organize your videos into the required structure:

```bash
mkdir -p video_dataset/real_videos
mkdir -p video_dataset/fake_videos

# Copy your videos to the respective directories
```

### Step 2: Run Fine-Tuning

```bash
python fine_tune_video_detector.py \
    --real_videos_dir ./video_dataset/real_videos \
    --fake_videos_dir ./video_dataset/fake_videos \
    --output_dir ./fine_tuned_video_detector
```

### Step 3: Monitor Training

Training logs are saved to `./fine_tuned_video_detector/logs`. Monitor with TensorBoard:

```bash
tensorboard --logdir ./fine_tuned_video_detector/logs
```

### Step 4: Evaluate Model

After training, the script automatically evaluates on the test set and reports:
- Accuracy
- Precision
- Recall
- F1 Score

## Using the Fine-Tuned Model

### Update scan_engine.py

Replace the model ID in `backend/app/services/scan_engine.py`:

```python
# Before:
_image_pipe = hf_pipeline(
    "image-classification",
    model="prithivMLmods/Deep-Fake-Detector-v2-Model",
    framework="pt",
    device="cpu"
)

# After:
_image_pipe = hf_pipeline(
    "image-classification",
    model="./fine_tuned_video_detector",  # Path to your fine-tuned model
    framework="pt",
    device="cpu"
)
```

### Inference on New Videos

The existing `evaluate_video()` function in `scan_engine.py` will automatically use your fine-tuned model. It:
1. Extracts frames from the video
2. Applies the fine-tuned model to each frame
3. Aggregates predictions with audio analysis
4. Returns a final deepfake probability

## Advanced: Temporal Aggregation

For better video-level detection, you can implement temporal aggregation:

### Average Frame Predictions

```python
def evaluate_video_with_temporal(video_path: str) -> Dict[str, float]:
    """Evaluate video with temporal aggregation across frames"""
    clip = VideoFileClip(video_path)
    
    frame_predictions = []
    num_frames = min(32, int(clip.duration * clip.fps))
    
    for i in range(0, num_frames, 4):  # Sample every 4th frame
        frame = clip.get_frame(i / clip.fps)
        frame_img = Image.fromarray(frame).convert("RGB")
        result = _image_pipe(frame_img)
        
        # Extract fake probability
        fake_prob = 0.0
        for r in result:
            if "fake" in r["label"].lower():
                fake_prob = max(fake_prob, r["score"])
        
        frame_predictions.append(fake_prob)
    
    clip.close()
    
    # Temporal aggregation
    avg_fake_prob = np.mean(frame_predictions)
    max_fake_prob = np.max(frame_predictions)
    
    # Combine average and max for robust detection
    final_score = int((avg_fake_prob * 0.7 + max_fake_prob * 0.3) * 100)
    
    return {
        "gan_fingerprint_score": final_score,
        "face_inconsistency_score": final_score,
        "temporal_score": int(np.std(frame_predictions) * 100),
        "metadata_score": final_score
    }
```

## Performance Optimization

### GPU Acceleration

If you have a GPU, enable CUDA:

```python
_image_pipe = hf_pipeline(
    "image-classification",
    model="./fine_tuned_video_detector",
    framework="pt",
    device=0  # Use GPU
)
```

### Batch Processing

For processing multiple videos, use batch processing:

```python
from concurrent.futures import ThreadPoolExecutor

def process_video_batch(video_paths: List[str]) -> List[Dict]:
    """Process multiple videos in parallel"""
    with ThreadPoolExecutor(max_workers=4) as executor:
        results = list(executor.map(evaluate_video, video_paths))
    return results
```

## Troubleshooting

### Out of Memory Error

Reduce batch size:
```bash
--batch_size 4
```

### Slow Training

Reduce frames per video:
```bash
--frames_per_video 8
```

### Poor Performance

- Increase training epochs: `--epochs 10`
- Use more training data
- Try different learning rates: `--learning_rate 3e-5` or `--learning_rate 5e-6`
- Enable data augmentation (already enabled by default)

### Model Not Loading

Ensure the output directory contains:
- `pytorch_model.bin` or `model.safetensors`
- `config.json`
- `preprocessor_config.json`

## Evaluation Metrics

After training, evaluate your model on a held-out test set:

```python
from transformers import pipeline

# Load fine-tuned model
pipe = pipeline(
    "image-classification",
    model="./fine_tuned_video_detector",
    device="cpu"
)

# Test on sample video
result = pipe("test_frame.jpg")
print(result)
```

## Next Steps

1. **Collect more video data** - The more diverse your dataset, the better the model
2. **Experiment with temporal models** - Consider VideoMAE or X3D for native video processing
3. **Ensemble methods** - Combine multiple models for better accuracy
4. **Real-time optimization** - Use ONNX or TensorRT for faster inference

## References

- Original Model: https://huggingface.co/prithivMLmods/Deep-Fake-Detector-v2-Model
- FaceForensics++: https://github.com/ondrejpeciar/FaceForensicsPlusPlus
- Hugging Face Transformers: https://huggingface.co/docs/transformers
