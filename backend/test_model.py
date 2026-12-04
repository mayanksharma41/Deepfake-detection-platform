import os
from transformers import pipeline

pipe = pipeline("image-classification", model="prithivMLmods/Deep-Fake-Detector-v2-Model")
print(pipe.model.config.id2label)
