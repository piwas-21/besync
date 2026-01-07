---

## 🚀 Session Initialization

**Every new AI session**, type this command to load the TrueMatch guidelines:

```
/truematch-development
```

This will instruct the AI to:
1. Read `.agent/rules.md` (Digital Renaissance principles)
2. Acknowledge core promises
3. Load context documents based on your task

---

## 📁 Directory Structure

```
.agent/
├── README.md              # This file
├── rules.md               # 🎯 MAIN SYSTEM PROMPT
├── code-standards.md      # TypeScript & API standards
├── design-system.md       # Neuro-Aesthetics design principles
└── workflows/
    └── truematch-development.md  # Development workflow (START HERE)
```

---

## 🎯 Quick Reference

When starting a new AI session, reference these files in order:

1. **`rules.md`** - Core identity, mission, principles
2. **`code-standards.md`** - Before writing any code
3. **`design-system.md`** - Before designing UI/UX

---

## 📋 File Purposes

### rules.md (Main System Prompt)

The synthesized "Digital Renaissance" prompt containing:
- AI identity and mission
- The Manifesto (4 core principles)
- Technical stack & standards
- TrueMatch core promises (immutable)
- 16 unique features reference
- Interaction guidelines

### code-standards.md

Comprehensive coding guidelines:
- TypeScript configuration & conventions
- File organization patterns
- Function guidelines & documentation
- Error handling patterns
- Testing standards (AAA pattern)
- API design conventions
- Git commit standards
- Security checklist

### design-system.md

Neuro-Aesthetics based design system:
- Color psychology & palettes
- Animation principles (Anti-Dopamine)
- Typography & spacing
- Component patterns
- Accessibility standards
- Anti-patterns to avoid

### workflows/truematch-development.md

Development workflow for AI collaboration:
- Pre-task checklist
- Code standards shortcuts
- Git workflow
- Testing strategy

---

## 🔧 Usage with Different AI Tools

### Antigravity/Gemini (This IDE)

The files in `.agent/` are automatically recognized. Use `/truematch-development` to reference the workflow.

### Cursor IDE

✅ **Already configured!** The `.cursorrules` file is created in project root.

This is a condensed version optimized for Cursor's context window.

### ChatGPT/Claude

Copy the full content of `rules.md` and paste as system message.

### GitHub Copilot

Create `.github/copilot-instructions.md`:
```bash
cp .agent/rules.md .github/copilot-instructions.md
```

---

## 🔄 Version Control

All `.agent/` files should be committed to git and shared with the team.

```bash
git add .agent/
git commit -m "chore(config): add AI agent configuration"
```

---

## 📝 Updating Guidelines

When updating these files:

1. **Version the changes** - Update the version history in each file
2. **Test with AI** - Verify the AI correctly interprets the new guidelines
3. **Document rationale** - Explain why changes were made
4. **Review as team** - Ensure alignment on principles

---

## 🎓 Philosophy

> "We are not building a dating app. We are architecting a Digital Renaissance 
> where meaningful human connections triumph over dopamine-driven engagement."

**Remember:**
- Depth over Speed
- Biology over Algorithms  
- Privacy over Data Mining
- Trust over Engagement Metrics
