# Antigravity AI Kit — /analyze-image Command

> **Platform**: Antigravity AI Kit  
> **Origin**: BeSync Trust-Grade AI Governance  
> **Purpose**: Analyze images for visual insights  
> **Updated**: February 4, 2026

---

## Usage

```
/analyze-image [path]
/analyze-image --url [url]
/analyze-image --type [type] [path]
/analyze-image --compare [path1] [path2]
```

---

## Arguments

| Argument              | Description                                               |
| --------------------- | --------------------------------------------------------- |
| `path`                | Local path to image file                                  |
| `--url [url]`         | Analyze image from URL                                    |
| `--type [type]`       | Specify analysis type (screenshot, diagram, photo, error) |
| `--compare [p1] [p2]` | Visual diff between two images                            |

---

## Analysis Types

| Type         | Auto-detected | Description                 |
| ------------ | ------------- | --------------------------- |
| `screenshot` | Yes           | UI screenshots, app screens |
| `error`      | Yes           | Error message screenshots   |
| `diagram`    | Yes           | Architecture, flow diagrams |
| `mockup`     | Yes           | UI design mockups           |
| `photo`      | Yes           | Profile photos (BeSync)     |

---

## Examples

### Analyze Screenshot

```
/analyze-image ./screenshots/login-error.png
```

**Output**:

```markdown
## Screenshot Analysis

### Page: Login Screen

### Issues Found:

1. [HIGH] Error message truncated
2. [MEDIUM] Button contrast low (3.2:1)

### Recommendations:

- Increase contrast to 4.5:1 for accessibility
```

### Parse Error Screenshot

```
/analyze-image --type error ./error.png
```

**Output**:

```markdown
## Error Parsed

TypeError: Cannot read 'map' of undefined
File: ProfileList.tsx:42

### Suggested Fix:

Use optional chaining: profiles?.map(...)
```

### Compare Images (Visual Diff)

```
/analyze-image --compare ./before.png ./after.png
```

**Output**:

```markdown
## Visual Comparison

### Differences Detected: 3 regions

1. Header color changed (10, 0) to (375, 60)
2. Button moved down 20px
3. New element added at (100, 400)
```

### Verify Profile Photo (BeSync)

```
/analyze-image --type photo ./profile.jpg
```

**Output**:

```markdown
## Photo Verification: ✅ APPROVED

- Resolution: 1200x1600 ✅
- Face detected: Yes ✅
- Centered: 85% ✅
- Quality: Good ✅
```

---

## Supported Formats

| Format   | Max Size | Notes                 |
| -------- | -------- | --------------------- |
| PNG      | 20MB     | Best for screenshots  |
| JPG/JPEG | 20MB     | Best for photos       |
| WebP     | 20MB     | Compressed            |
| GIF      | 10MB     | First frame analyzed  |
| SVG      | 5MB      | Rendered to PNG first |

---

## Best Practices

1. **Use high resolution** — At least 800x600 for accurate analysis
2. **Crop to relevant area** — Faster and more accurate
3. **Specify type** — When auto-detection might be wrong
4. **Provide context** — "This is the login page error"
