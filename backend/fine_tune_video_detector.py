"""
Fine-tune Deep-Fake-Detector-v2-Model for Video Detection

This script fine-tunes the prithivMLmods/Deep-Fake-Detector-v2-Model
on video frame datasets for improved video deepfake detection.

Approaches:
1. Frame-by-frame: Extract frames from videos, fine-tune on frames
2. Temporal aggregation: Average predictions across frames

Usage:
    python fine_tune_video_detector.py --data_dir ./video_dataset --output_dir ./fine_tuned_model
"""

import os
import argparse
import logging
from pathlib import Path
from typing import Dict, List, Optional
from dataclasses import dataclass

import torch
import numpy as np
from PIL import Image
from tqdm import tqdm
from sklearn.model_selection import train_test_split

# Hugging Face imports
from transformers import (
    ViTForImageClassification,
    ViTImageProcessor,
    Trainer,
    TrainingArguments,
    DataCollatorWithPadding,
)
from datasets import Dataset, DatasetDict
from torch.utils.data import DataLoader

# Video processing
import cv2
from moviepy.editor import VideoFileClip

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


@dataclass
class VideoFrameConfig:
    """Configuration for video frame extraction"""
    frames_per_video: int = 16
    frame_stride: int = 4  # Extract every Nth frame
    target_size: tuple = (224, 224)
    augment: bool = True


class VideoFrameExtractor:
    """Extract frames from videos for training"""
    
    def __init__(self, config: VideoFrameConfig):
        self.config = config
    
    def extract_frames(self, video_path: str, max_frames: Optional[int] = None) -> List[Image.Image]:
        """Extract frames from a video file"""
        frames = []
        
        try:
            # Try moviepy first (better for various formats)
            clip = VideoFileClip(video_path)
            duration = clip.duration
            fps = clip.fps if clip.fps else 30
            
            # Calculate frame indices to extract
            total_frames = int(duration * fps)
            frame_indices = list(range(0, total_frames, self.config.frame_stride))
            
            if max_frames:
                frame_indices = frame_indices[:max_frames]
            
            for frame_idx in frame_indices:
                try:
                    frame_time = frame_idx / fps
                    frame = clip.get_frame(frame_time)
                    
                    # Convert to PIL Image and resize
                    frame_img = Image.fromarray(frame).convert("RGB")
                    frame_img = frame_img.resize(self.config.target_size, Image.LANCZOS)
                    frames.append(frame_img)
                    
                    if len(frames) >= self.config.frames_per_video:
                        break
                        
                except Exception as e:
                    logger.warning(f"Failed to extract frame {frame_idx}: {e}")
                    continue
            
            clip.close()
            
        except Exception as e:
            logger.warning(f"MoviePy failed for {video_path}, trying OpenCV: {e}")
            # Fallback to OpenCV
            cap = cv2.VideoCapture(video_path)
            frame_count = 0
            extracted_count = 0
            
            while cap.isOpened() and extracted_count < self.config.frames_per_video:
                ret, frame = cap.read()
                if not ret:
                    break
                
                if frame_count % self.config.frame_stride == 0:
                    # Convert BGR to RGB
                    frame_rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
                    frame_img = Image.fromarray(frame_rgb).convert("RGB")
                    frame_img = frame_img.resize(self.config.target_size, Image.LANCZOS)
                    frames.append(frame_img)
                    extracted_count += 1
                
                frame_count += 1
            
            cap.close()
        
        return frames


class VideoDeepfakeDataset:
    """Prepare video dataset for fine-tuning"""
    
    def __init__(
        self,
        real_videos_dir: str,
        fake_videos_dir: str,
        extractor: VideoFrameExtractor,
        test_size: float = 0.2,
        val_size: float = 0.1
    ):
        self.real_videos_dir = real_videos_dir
        self.fake_videos_dir = fake_videos_dir
        self.extractor = extractor
        self.test_size = test_size
        self.val_size = val_size
    
    def collect_video_paths(self) -> Dict[str, List[str]]:
        """Collect all video paths with labels"""
        video_extensions = ['.mp4', '.avi', '.mov', '.mkv', '.webm']
        
        real_videos = []
        fake_videos = []
        
        # Collect real videos
        if os.path.exists(self.real_videos_dir):
            for ext in video_extensions:
                real_videos.extend(
                    [str(p) for p in Path(self.real_videos_dir).glob(f'*{ext}')]
                )
                real_videos.extend(
                    [str(p) for p in Path(self.real_videos_dir).glob(f'*{ext.upper()}')]
                )
        
        # Collect fake videos
        if os.path.exists(self.fake_videos_dir):
            for ext in video_extensions:
                fake_videos.extend(
                    [str(p) for p in Path(self.fake_videos_dir).glob(f'*{ext}')]
                )
                fake_videos.extend(
                    [str(p) for p in Path(self.fake_videos_dir).glob(f'*{ext.upper()}')]
                )
        
        logger.info(f"Found {len(real_videos)} real videos, {len(fake_videos)} fake videos")
        
        return {"real": real_videos, "fake": fake_videos}
    
    def prepare_dataset(self) -> DatasetDict:
        """Prepare Hugging Face dataset from videos"""
        video_paths = self.collect_video_paths()
        
        # Combine and label
        all_samples = []
        
        # Process real videos
        for video_path in tqdm(video_paths["real"], desc="Processing real videos"):
            frames = self.extractor.extract_frames(video_path)
            if frames:
                all_samples.append({
                    "image": frames[0],  # Use first frame for training
                    "label": 0,  # 0 = real
                    "video_path": video_path
                })
        
        # Process fake videos
        for video_path in tqdm(video_paths["fake"], desc="Processing fake videos"):
            frames = self.extractor.extract_frames(video_path)
            if frames:
                all_samples.append({
                    "image": frames[0],  # Use first frame for training
                    "label": 1,  # 1 = fake
                    "video_path": video_path
                })
        
        if not all_samples:
            raise ValueError("No valid frames extracted from videos")
        
        logger.info(f"Total samples: {len(all_samples)}")
        
        # Convert to Hugging Face Dataset
        dataset = Dataset.from_list(all_samples)
        
        # Split dataset
        train_test = dataset.train_test_split(test_size=self.test_size, stratify_by_column="label")
        test_val = train_test["test"].train_test_split(test_size=self.val_size / self.test_size, stratify_by_column="label")
        
        return DatasetDict({
            "train": train_test["train"],
            "validation": test_val["train"],
            "test": test_val["test"]
        })


def preprocess_function(examples, processor: ViTImageProcessor):
    """Preprocess images for the model"""
    images = examples["image"]
    
    # Ensure images are PIL Images
    if isinstance(images[0], str):
        images = [Image.open(img).convert("RGB") for img in images]
    
    inputs = processor(images=images, return_tensors="pt")
    
    # Remove batch dimension added by processor
    inputs["pixel_values"] = inputs["pixel_values"].squeeze(0)
    
    return inputs


def compute_metrics(eval_pred):
    """Compute evaluation metrics"""
    predictions, labels = eval_pred
    preds = np.argmax(predictions, axis=1)
    
    accuracy = (preds == labels).mean()
    
    # Calculate precision, recall, F1
    from sklearn.metrics import precision_recall_fscore_support
    
    precision, recall, f1, _ = precision_recall_fscore_support(
        labels, preds, average='binary'
    )
    
    return {
        "accuracy": accuracy,
        "precision": precision,
        "recall": recall,
        "f1": f1
    }


def fine_tune_model(
    dataset: DatasetDict,
    output_dir: str,
    model_id: str = "prithivMLmods/Deep-Fake-Detector-v2-Model",
    epochs: int = 3,
    batch_size: int = 8,
    learning_rate: float = 1e-5,
    warmup_steps: int = 100,
    logging_steps: int = 10,
    eval_steps: int = 50,
    save_steps: int = 100
):
    """Fine-tune the model on video frame dataset"""
    
    logger.info(f"Loading model: {model_id}")
    
    # Load model and processor
    model = ViTForImageClassification.from_pretrained(model_id)
    processor = ViTImageProcessor.from_pretrained(model_id)
    
    # Update label mappings if needed
    # The original model uses "Realism" and "Deepfake" labels
    # We'll keep 0=real, 1=fake for binary classification
    
    # Preprocess dataset
    logger.info("Preprocessing dataset...")
    processed_dataset = dataset.map(
        lambda x: preprocess_function(x, processor),
        batched=True,
        remove_columns=["image", "video_path"],
        desc="Preprocessing"
    )
    
    # Set format for PyTorch
    processed_dataset.set_format("torch")
    
    # Training arguments
    training_args = TrainingArguments(
        output_dir=output_dir,
        num_train_epochs=epochs,
        per_device_train_batch_size=batch_size,
        per_device_eval_batch_size=batch_size,
        learning_rate=learning_rate,
        warmup_steps=warmup_steps,
        logging_dir=f"{output_dir}/logs",
        logging_steps=logging_steps,
        evaluation_strategy="steps",
        eval_steps=eval_steps,
        save_strategy="steps",
        save_steps=save_steps,
        load_best_model_at_end=True,
        metric_for_best_model="f1",
        greater_is_better=True,
        report_to=["tensorboard"],
        fp16=torch.cuda.is_available(),
        dataloader_num_workers=4,
    )
    
    # Initialize Trainer
    trainer = Trainer(
        model=model,
        args=training_args,
        train_dataset=processed_dataset["train"],
        eval_dataset=processed_dataset["validation"],
        compute_metrics=compute_metrics,
        data_collator=DataCollatorWithPadding(processor),
    )
    
    # Train
    logger.info("Starting training...")
    trainer.train()
    
    # Evaluate
    logger.info("Evaluating on test set...")
    test_results = trainer.evaluate(processed_dataset["test"])
    logger.info(f"Test results: {test_results}")
    
    # Save final model
    trainer.save_model(output_dir)
    processor.save_pretrained(output_dir)
    
    logger.info(f"Model saved to {output_dir}")
    
    return trainer, test_results


def main():
    parser = argparse.ArgumentParser(description="Fine-tune Deep-Fake-Detector for videos")
    parser.add_argument("--real_videos_dir", type=str, required=True, help="Directory containing real videos")
    parser.add_argument("--fake_videos_dir", type=str, required=True, help="Directory containing fake videos")
    parser.add_argument("--output_dir", type=str, default="./fine_tuned_video_detector", help="Output directory for fine-tuned model")
    parser.add_argument("--model_id", type=str, default="prithivMLmods/Deep-Fake-Detector-v2-Model", help="Hugging Face model ID")
    parser.add_argument("--epochs", type=int, default=3, help="Number of training epochs")
    parser.add_argument("--batch_size", type=int, default=8, help="Batch size for training")
    parser.add_argument("--learning_rate", type=float, default=1e-5, help="Learning rate")
    parser.add_argument("--frames_per_video", type=int, default=16, help="Number of frames to extract per video")
    parser.add_argument("--frame_stride", type=int, default=4, help="Stride for frame extraction")
    
    args = parser.parse_args()
    
    # Create output directory
    os.makedirs(args.output_dir, exist_ok=True)
    
    # Initialize frame extractor
    config = VideoFrameConfig(
        frames_per_video=args.frames_per_video,
        frame_stride=args.frame_stride,
        target_size=(224, 224),
        augment=True
    )
    extractor = VideoFrameExtractor(config)
    
    # Prepare dataset
    dataset_prep = VideoDeepfakeDataset(
        real_videos_dir=args.real_videos_dir,
        fake_videos_dir=args.fake_videos_dir,
        extractor=extractor
    )
    
    dataset = dataset_prep.prepare_dataset()
    
    # Fine-tune model
    trainer, test_results = fine_tune_model(
        dataset=dataset,
        output_dir=args.output_dir,
        model_id=args.model_id,
        epochs=args.epochs,
        batch_size=args.batch_size,
        learning_rate=args.learning_rate
    )
    
    logger.info("Fine-tuning complete!")
    logger.info(f"Final test results: {test_results}")


if __name__ == "__main__":
    main()
