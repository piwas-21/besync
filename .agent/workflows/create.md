---
description: Wizard-style workflow for creating new features, components, or modules
---

# /create Workflow

> **Purpose**: Guided creation of new features, components, or modules  
> **Trigger**: `/create [type]`  
> **Agents**: planner, architect, backend, ux-agent

---

## Overview

This workflow provides a wizard-style guided experience for creating new project artifacts, ensuring consistency and completeness.

---

## Workflow Steps

### Step 1: Creation Type Selection

```markdown
## What would you like to create?

1. **API Endpoint** - New REST or GraphQL endpoint
2. **Database Entity** - New Prisma model and migrations
3. **Service** - Business logic service
4. **React Component** - UI component (web or mobile)
5. **Feature Module** - Complete feature (backend + frontend)
6. **Workflow** - New agent workflow
7. **Skill** - New agent skill

Selection: [user input]
```

---

## API Endpoint Creation

### Step 2a: Endpoint Definition

```markdown
## API Endpoint Details

### Basic Information

- **Resource name**: [e.g., "matches"]
- **HTTP method**: GET / POST / PUT / PATCH / DELETE
- **Path**: /api/v1/[resource]/[path]
- **Authentication**: Required / Optional / None

### Request

- **Path params**: [e.g., :id]
- **Query params**: [e.g., ?page=1&limit=20]
- **Body schema**: [describe fields]

### Response

- **Success response**: [describe structure]
- **Error responses**: [list possible errors]
```

### Step 3a: Generate Files

```markdown
## Files to Generate

### Controller

\`\`\`typescript
// src/modules/[resource]/[resource].controller.ts
@Controller('[resource]')
export class [Resource]Controller {
// Generated endpoint
}
\`\`\`

### DTO

\`\`\`typescript
// src/modules/[resource]/dto/[action]-[resource].dto.ts
export class [Action][Resource]Dto {
// Generated DTO
}
\`\`\`

### Tests

\`\`\`typescript
// src/modules/[resource]/[resource].controller.spec.ts
describe('[Resource]Controller', () => {
// Generated tests
});
\`\`\`
```

---

## Database Entity Creation

### Step 2b: Entity Definition

```markdown
## Entity Details

### Basic Information

- **Model name**: [e.g., "Match"]
- **Table name**: [e.g., "matches"]
- **Description**: [what this entity represents]

### Fields

| Name    | Type   | Required | Unique | Default   | Description |
| :------ | :----- | :------- | :----- | :-------- | :---------- |
| id      | String | Yes      | Yes    | cuid()    | Primary key |
| [field] | [type] | [req]    | [uniq] | [default] | [desc]      |

### Relations

- **belongs_to**: [related models]
- **has_many**: [related models]
- **many_to_many**: [related models]

### Indexes

- [field1]: For [use case]
- [field1, field2]: Composite for [use case]
```

### Step 3b: Generate Files

```markdown
## Files to Generate

### Prisma Schema

\`\`\`prisma
// Addition to schema.prisma
model [Model] {
id String @id @default(cuid())
// Generated fields
createdAt DateTime @default(now())
updatedAt DateTime @updatedAt
}
\`\`\`

### Migration

\`\`\`bash
pnpm prisma migrate dev --name add\_[model]
\`\`\`
```

---

## React Component Creation

### Step 2c: Component Definition

```markdown
## Component Details

### Basic Information

- **Component name**: [e.g., "MatchCard"]
- **Type**: Functional / Screen / Layout
- **Platform**: Web / Mobile / Both

### Props

| Name   | Type   | Required | Default   | Description |
| :----- | :----- | :------- | :-------- | :---------- |
| [prop] | [type] | [req]    | [default] | [desc]      |

### State

- [state variable]: [purpose]

### Events

- [event handler]: [trigger]
```

### Step 3c: Generate Files

```markdown
## Files to Generate

### Component

\`\`\`typescript
// src/components/[ComponentName]/[ComponentName].tsx
export function [ComponentName]({ ...props }: [ComponentName]Props) {
// Generated component
}
\`\`\`

### Styles

\`\`\`typescript
// src/components/[ComponentName]/[ComponentName].styles.ts
export const styles = StyleSheet.create({
// Generated styles
});
\`\`\`

### Tests

\`\`\`typescript
// src/components/[ComponentName]/[ComponentName].test.tsx
describe('[ComponentName]', () => {
// Generated tests
});
\`\`\`
```

---

## Feature Module Creation

### Step 2d: Feature Definition

```markdown
## Feature Details

### Overview

- **Feature name**: [e.g., "Photo Verification"]
- **Description**: [what this feature does]

### Backend Components

- [ ] Database models
- [ ] Services
- [ ] Controllers
- [ ] DTOs

### Frontend Components

- [ ] Screens
- [ ] Components
- [ ] API hooks

### User Stories

1. As a [user], I want to [action] so that [benefit]
2. ...
```

---

## Post-Creation Checklist

```markdown
## After Creation

### Code Quality

- [ ] TypeScript compiles
- [ ] Lint passes
- [ ] Tests added
- [ ] Documentation updated

### Integration

- [ ] Module imported in app.module.ts
- [ ] Routes registered
- [ ] Navigation updated (if UI)

### Review

- [ ] Self-reviewed code
- [ ] Ready for PR
```

---

## BeSync Creation Standards

- Follow NestJS module structure
- Include all validation decorators
- Add Swagger documentation
- Include unit tests
- Follow Anti-Dopamine UI patterns for frontend
