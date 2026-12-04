"""
Fine-tune Deep-Fake-Detector-v2-Model on Image Dataset

This script fine-tunes the prithivMLmods/Deep-Fake-Detector-v2-Model
on your local image dataset for improved deepfake detection.

Dataset Structure:
    vedio_datasets/
    ├── fake_videos/training_fake/  (960 images)
    └── real_videos/training_real/  (1081 images)

Usage:
    python fine_tune_image_detector.py
"""

import os
import argparse
import logging
from pathlib import Path
from typing import List, Dict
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
    DefaultDataCollator,
)
import datasets
from datasets import Dataset, DatasetDict
from torch.utils.data import DataLoader

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


@dataclass
class ImageDatasetConfig:
    """Configuration for image dataset"""
    real_images_dir: str = "vedio_datasets/real_videos/training_real"
    fake_images_dir: str = "vedio_datasets/fake_videos/training_fake"
    target_size: tuple = (224, 224)
    test_size: float = 0.2
    val_size: float = 0.1


class ImageDatasetLoader:
    """Load and prepare image dataset for fine-tuning"""
    
    def __init__(self, config: ImageDatasetConfig):
        self.config = config
    
    def collect_image_paths(self) -> Dict[str, List[str]]:
        """Collect all image paths with labels"""
        image_extensions = ['.jpg', '.jpeg', '.png', '.webp']
        
        real_images = []
        fake_images = []
        
        # Collect real images
        if os.path.exists(self.config.real_images_dir):
            for ext in image_extensions:
                real_images.extend(
                    [str(p) for p in Path(self.config.real_images_dir).glob(f'*{ext}')]
                )
                real_images.extend(
                    [str(p) for p in Path(self.config.real_images_dir).glob(f'*{ext.upper()}')]
                )
        
        # Collect fake images
        if os.path.exists(self.config.fake_images_dir):
            for ext in image_extensions:
                fake_images.extend(
                    [str(p) for p in Path(self.config.fake_images_dir).glob(f'*{ext}')]
                )
                fake_images.extend(
                    [str(p) for p in Path(self.config.fake_images_dir).glob(f'*{ext.upper()}')]
                )
        
        logger.info(f"Found {len(real_images)} real images, {len(fake_images)} fake images")
        
        return {"real": real_images, "fake": fake_images}
    
    def prepare_dataset(self) -> DatasetDict:
        """Prepare Hugging Face dataset from images"""
        image_paths = self.collect_image_paths()
        
        # Combine and label
        all_samples = []
        
        # Process real images (label = 0)
        for img_path in tqdm(image_paths["real"], desc="Loading real images"):
            try:
                img = Image.open(img_path).convert("RGB")
                img = img.resize(self.config.target_size, Image.LANCZOS)
                all_samples.append({
                    "image": img,
                    "label": 0,  # 0 = real
                    "path": img_path
                })
            except Exception as e:
                logger.warning(f"Failed to load {img_path}: {e}")
        
        # Process fake images (label = 1)
        for img_path in tqdm(image_paths["fake"], desc="Loading fake images"):
            try:
                img = Image.open(img_path).convert("RGB")
                img = img.resize(self.config.target_size, Image.LANCZOS)
                all_samples.append({
                    "image": img,
                    "label": 1,  # 1 = fake
                    "path": img_path
                })
            except Exception as e:
                logger.warning(f"Failed to load {img_path}: {e}")
        
        if not all_samples:
            raise ValueError("No valid images loaded from dataset")
        
        logger.info(f"Total samples loaded: {len(all_samples)}")
        
        # Convert to Hugging Face Dataset
        dataset = Dataset.from_list(all_samples)
        
        # Cast label to ClassLabel feature for stratification
        dataset = dataset.cast_column("label", datasets.features.ClassLabel(names=["real", "fake"]))
        
        # Split dataset
        train_test = dataset.train_test_split(
            test_size=self.config.test_size, 
            stratify_by_column="label",
            seed=42
        )
        test_val = train_test["test"].train_test_split(
            test_size=self.config.val_size / self.config.test_size, 
            stratify_by_column="label",
            seed=42
        )
        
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
    
    # processor returns batched tensors correctly; do NOT squeeze
    inputs = processor(images=images, return_tensors="pt")
    
    return {"pixel_values": inputs["pixel_values"]}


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
    batch_size: int = 16,
    learning_rate: float = 2e-5,
    warmup_steps: int = 100,
    logging_steps: int = 10,
    eval_steps: int = 50,
    save_steps: int = 100
):
    """Fine-tune the model on image dataset"""
    
    logger.info(f"Loading model: {model_id}")
    
    # Load model and processor
    model = ViTForImageClassification.from_pretrained(model_id)
    processor = ViTImageProcessor.from_pretrained(model_id)
    
    # Update label mappings
    # The original model uses "Realism" and "Deepfake" labels
    # We'll keep the binary classification (0=real, 1=fake)
    
    # Preprocess dataset
    logger.info("Preprocessing dataset...")
    processed_dataset = dataset.map(
        lambda x: preprocess_function(x, processor),
        batched=True,
        remove_columns=["image", "path"],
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
        eval_strategy="steps",
        eval_steps=eval_steps,
        save_strategy="steps",
        save_steps=save_steps,
        load_best_model_at_end=True,
        metric_for_best_model="f1",
        greater_is_better=True,
        report_to=["tensorboard"],
        fp16=torch.cuda.is_available(),
        dataloader_num_workers=0,  # Windows multiprocessing fix
        save_total_limit=2,
    )
    
    # Initialize Trainer
    trainer = Trainer(
        model=model,
        args=training_args,
        train_dataset=processed_dataset["train"],
        eval_dataset=processed_dataset["validation"],
        compute_metrics=compute_metrics,
        data_collator=DefaultDataCollator(),
    )
    
    # Train
    logger.info("Starting training...")
    logger.info(f"Training samples: {len(processed_dataset['train'])}")
    logger.info(f"Validation samples: {len(processed_dataset['validation'])}")
    logger.info(f"Test samples: {len(processed_dataset['test'])}")
    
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
    parser = argparse.ArgumentParser(description="Fine-tune Deep-Fake-Detector on image dataset")
    parser.add_argument("--real_dir", type=str, default="vedio_datasets/real_videos/training_real", help="Directory containing real images")
    parser.add_argument("--fake_dir", type=str, default="vedio_datasets/fake_videos/training_fake", help="Directory containing fake images")
    parser.add_argument("--output_dir", type=str, default="./fine_tuned_image_detector", help="Output directory for fine-tuned model")
    parser.add_argument("--model_id", type=str, default="prithivMLmods/Deep-Fake-Detector-v2-Model", help="Hugging Face model ID")
    parser.add_argument("--epochs", type=int, default=3, help="Number of training epochs")
    parser.add_argument("--batch_size", type=int, default=16, help="Batch size for training")
    parser.add_argument("--learning_rate", type=float, default=2e-5, help="Learning rate")
    
    args = parser.parse_args()
    
    # Create output directory
    os.makedirs(args.output_dir, exist_ok=True)
    
    # Initialize dataset loader
    config = ImageDatasetConfig(
        real_images_dir=args.real_dir,
        fake_images_dir=args.fake_dir,
        target_size=(224, 224),
    )
    
    dataset_loader = ImageDatasetLoader(config)
    
    # Prepare dataset
    dataset = dataset_loader.prepare_dataset()
    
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
    
    # Print summary
    print("\n" + "="*60)
    print("FINE-TUNING SUMMARY")
    print("="*60)
    print(f"Test Accuracy:  {test_results.get('test_accuracy', 0):.4f}")
    print(f"Test Precision: {test_results.get('test_precision', 0):.4f}")
    print(f"Test Recall:    {test_results.get('test_recall', 0):.4f}")
    print(f"Test F1 Score:  {test_results.get('test_f1', 0):.4f}")
    print(f"\nModel saved to: {args.output_dir}")
    print("="*60)


if __name__ == "__main__":
    main()
