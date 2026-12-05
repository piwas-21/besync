---
description: Generate or update documentation
---

# /doc Command

Create comprehensive documentation for code, APIs, or modules.

## Usage

```
/doc <path>                   # Document file or directory
/doc api                      # Generate API documentation
/doc readme                   # Update README
/doc <description>            # Generate specific docs
```

## Examples

```
/doc src/modules/auth/
/doc API reference for vault endpoints
/doc Update README with current test counts
/doc Add JSDoc to chat.service.ts
```

## Process

1. **Analyze** — Read the target code/module
2. **Identify** — Determine documentation type needed
3. **Generate** — Create appropriate documentation
4. **Verify** — Ensure accuracy and completeness

## Documentation Types

| Type               | Output                      | When                           |
| :----------------- | :-------------------------- | :----------------------------- |
| **JSDoc**          | Inline code comments        | Functions, classes, interfaces |
| **API Reference**  | Swagger/OpenAPI annotations | REST endpoints                 |
| **README**         | Markdown documentation      | Module-level overview          |
| **Architecture**   | Design documents            | System design decisions        |
| **Usage Examples** | Code snippets               | Public APIs, utilities         |

## BeSync Documentation Standards

- Every complex function needs a JSDoc explaining **WHY** it exists (intent), not just WHAT
- API endpoints need `@ApiOperation`, `@ApiResponse`, `@ApiTags` decorators
- Module READMEs follow: Purpose → Architecture → API → Testing → Examples
- Use Mermaid diagrams for complex flows

## Agent

Invokes: **Doc Updater**
