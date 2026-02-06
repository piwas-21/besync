---
name: image-processing
description: Skill for processing and analyzing images. Handles screenshot analysis, visual regression detection, and BeSync-specific photo verification.
version: 1.0.0
---

# Image Processing Skill

> **Platform**: Antigravity AI Kit  
> **Origin**: BeSync Trust-Grade AI Governance  
> **Purpose**: Multi-modal image processing and visual analysis  
> **Updated**: February 5, 2026

---

## Overview

Provides comprehensive image analysis capabilities including screenshot analysis, error parsing, visual regression detection, and BeSync-specific photo verification. Uses vision models to extract structured information from images while maintaining privacy safeguards.

---

## 🎯 When to Activate

- `/analyze-image` command invoked
- Error screenshot shared
- UI bug report with images
- Photo verification request
- Visual regression in E2E tests

---

## 🔄 Processing Pipeline

### Step 1: Image Validation

```python
def validate_image(image_path: str) -> ImageInfo:
    # Check file exists
    if not os.path.exists(image_path):
        raise FileNotFoundError(f"Image not found: {image_path}")

    # Check format
    format = get_image_format(image_path)
    if format not in SUPPORTED_FORMATS:
        raise UnsupportedFormat(f"Format not supported: {format}")

    # Check size
    size = os.path.getsize(image_path)
    if size > MAX_SIZE:
        raise FileTooLarge(f"Image exceeds {MAX_SIZE_MB}MB limit")

    return ImageInfo(path=image_path, format=format, size=size)
```

### Step 2: Image Preprocessing

```python
def preprocess(image: Image) -> ProcessedImage:
    # Resize if needed (max 2048px on longest side)
    if max(image.size) > 2048:
        image = resize_proportionally(image, max_dim=2048)

    # Convert to RGB if needed
    if image.mode != 'RGB':
        image = image.convert('RGB')

    # Encode for API
    base64_data = encode_base64(image)

    return ProcessedImage(data=base64_data, original_size=image.size)
```

### Step 3: Context Detection

```python
def detect_context(image: ProcessedImage) -> ImageContext:
    # Use vision model to classify image type
    prompt = """
    Classify this image into one of:
    - screenshot: UI screenshot from app or web
    - error: Error message or stack trace
    - diagram: Architecture or flow diagram
    - mockup: UI design mockup
    - photo: Profile or personal photo

    Also identify:
    - Any text visible
    - UI framework if recognizable
    - Key elements
    """

    response = vision_model.analyze(image, prompt)
    return ImageContext.parse(response)
```

### Step 4: Specialized Analysis

Based on context, apply specialized analysis:

#### Screenshot Analysis

```python
def analyze_screenshot(image: ProcessedImage, context: ImageContext):
    prompt = """
    Analyze this UI screenshot:
    1. Identify all visible UI elements
    2. Check for visual issues (alignment, contrast, overflow)
    3. Verify accessibility (contrast ratios, text size)
    4. Note any error states or warnings

    Format as structured report with severity levels.
    """
    return vision_model.analyze(image, prompt)
```

#### Error Parsing

```python
def parse_error(image: ProcessedImage, context: ImageContext):
    prompt = """
    Extract error information from this image:
    1. Error type and message
    2. Stack trace if visible
    3. File names and line numbers
    4. Suggested fix based on error pattern

    Format as structured error report.
    """
    return vision_model.analyze(image, prompt)
```

#### Photo Verification (BeSync)

```python
def verify_photo(image: ProcessedImage, context: ImageContext):
    prompt = """
    Verify this profile photo for BeSync:
    1. Is a face clearly visible?
    2. Is the face reasonably centered?
    3. Is the image quality acceptable (not blurry)?
    4. Is the lighting adequate?

    Do NOT identify the person or match to anyone.
    Report only quality metrics.
    """
    return vision_model.analyze(image, prompt)
```

---

## 📊 Output Formats

### Screenshot Report

```json
{
  "type": "screenshot",
  "page": "Login Screen",
  "framework": "React Native",
  "resolution": [375, 812],
  "issues": [
    {
      "severity": "HIGH",
      "type": "overflow",
      "element": "error_message",
      "location": { "x": 20, "y": 750, "w": 335, "h": 40 },
      "description": "Text truncated at bottom edge",
      "fix": "Add bottom padding or scrollable container"
    }
  ]
}
```

### Error Report

```json
{
  "type": "error",
  "error_type": "TypeError",
  "message": "Cannot read properties of undefined (reading 'map')",
  "file": "ProfileList.tsx",
  "line": 42,
  "suggested_fix": "Use optional chaining: profiles?.map(...)"
}
```

### Photo Verification

```json
{
  "type": "photo_verification",
  "result": "APPROVED",
  "metrics": {
    "resolution": { "width": 1200, "height": 1600, "pass": true },
    "face_detected": true,
    "face_centered": 0.85,
    "quality": "good",
    "brightness": "adequate"
  }
}
```

---

## ⚖️ Privacy Safeguards

| Safeguard         | Implementation                      |
| ----------------- | ----------------------------------- |
| No storage        | Images deleted after analysis       |
| No identification | No facial recognition or matching   |
| No PII extraction | Ignore visible personal information |
| Escalation        | Flag inappropriate content          |

---

## 🔗 Integration

| Integration  | Purpose            |
| ------------ | ------------------ |
| Vision Agent | Primary consumer   |
| E2E Runner   | Visual regression  |
| UX Agent     | Design compliance  |
| Safety Agent | Content moderation |

---

## Quick Reference

| Context    | Analysis Type         |
| :--------- | :-------------------- |
| Screenshot | UI element detection  |
| Error      | Stack trace parsing   |
| Photo      | Quality verification  |
| Diagram    | Architecture analysis |

### Output Format

```json
{
  "type": "screenshot|error|photo",
  "result": "PASS|FAIL",
  "details": { ... }
}
```

### Code Example

```typescript
// Image analysis response type
interface ImageAnalysisResult {
  type: 'screenshot' | 'error' | 'photo' | 'diagram' | 'mockup';
  result: 'PASS' | 'FAIL' | 'APPROVED' | 'REJECTED';
  details: Record<string, unknown>;
}
```
