# TrueMatch Landing Page - Development Guide

## Quick Start

This landing page uses **ES6 JavaScript modules** which require an HTTP server to function properly.

### Start Development Server

```bash
cd d:\ProfesionalDevelopment\AntigravityProjects\truematch-dating\apps\web\landing
python -m http.server 3000
```

Then open: **http://localhost:3000**

## Why an HTTP server is required

The page uses modern ES6 imports (`type="module"`) which are subject to CORS security policies:

- ❌ **file:// protocol**: Modules won't load, JavaScript fails
- ✅ **http:// protocol**: Everything works correctly

### What doesn't work via file://

When viewing directly via `file://` protocol (double-clicking index.html):

1. **ES6 modules blocked**: Browser security prevents module imports
2. **JavaScript doesn't execute**: No interactivity or animations  
3. **Section #04 is blank**: Pre-marked elements wait for JavaScript to reveal them
4. **Header navigation may not work**: Scroll effects require JavaScript
5. **Form submissions fail**: Firebase integration needs modules

## Alternative Local Servers

If you don't have Python, you can use:

### Node.js (http-server)
```bash
npx http-server -p 3000
```

### VS Code Live Server
Install the "Live Server" extension and right-click index.html → "Open with Live Server"

---

## Technical Details

### File Structure
```
landing/
├── index.html          # Main page
├── css/
│   └── style.css      # Styles
├── js/
│   ├── main.js        # Main application (ES6 module)
│   └── firebase-config.js
└── images/
```

### Dependencies
- Firebase 11.1.0 (loaded from CDN)
- Google Fonts (Space Grotesk, DM Sans)

---

**💜 TrueMatch** - Dating, Reimagined
