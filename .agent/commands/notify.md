---
description: Multi-platform notification system for Discord, Slack, and Telegram with templated messages and delivery tracking.
agent: system
---

# /notify Command

> **Platform**: Antigravity AI Kit  
> **Origin**: BeSync Trust-Grade AI Governance  
> **Purpose**: Multi-platform notifications with templated messaging  
> **Updated**: February 4, 2026

Send notifications across multiple platforms (Discord, Slack, Telegram) with templated messages and delivery confirmation.

## Usage

```
/notify [platform] [message or template]
/notify all "Deployment complete"        # All platforms
/notify discord "Build failed: #42"      # Discord only
/notify slack --template deploy          # Use template
/notify telegram --channel alerts        # Specific channel
```

## Platforms Supported

| Platform | Webhook Type     | Features                       |
| :------- | :--------------- | :----------------------------- |
| Discord  | Webhook URL      | Rich embeds, mentions, threads |
| Slack    | Incoming Webhook | Blocks, attachments, channels  |
| Telegram | Bot API          | Markdown, buttons, replies     |

## Message Templates

### Deploy Success

```
/notify all --template deploy-success
```

```markdown
✅ **Deployment Successful**

**Environment**: Production
**Version**: v2.3.1
**Commit**: abc1234
**Deployed by**: @emredursun
**Time**: 2026-02-04 15:30 UTC

[View Release](https://github.com/...)
```

### Build Failure

```
/notify all --template build-failed
```

```markdown
❌ **Build Failed**

**Branch**: feature/auth
**Commit**: def5678
**Error**: TypeScript compilation error
**Logs**: [View Details](...)

@team Please investigate
```

### PR Ready for Review

```
/notify all --template pr-review
```

```markdown
🔍 **PR Ready for Review**

**Title**: feat(auth): add phone verification
**Author**: @emredursun
**Files Changed**: 12
**Lines**: +450 / -23

[Review PR #42](https://github.com/...)
```

## What This Command Does

1. **Parse Message** — Process message or load template
2. **Resolve Channels** — Determine target channels per platform
3. **Format for Platform** — Adapt message to platform format
4. **Send Notifications** — Deliver to all configured platforms
5. **Track Delivery** — Confirm successful delivery
6. **Log Results** — Record notification history

## Output Format

```markdown
# Notification Sent

| Platform | Channel       | Status       | Message ID |
| :------- | :------------ | :----------- | :--------- |
| Discord  | #deployments  | ✅ Delivered | 123456789  |
| Slack    | #dev-alerts   | ✅ Delivered | ts.12345   |
| Telegram | BeSync Alerts | ✅ Delivered | 987654321  |

**Message**: Deployment complete for v2.3.1
**Sent at**: 2026-02-04 15:30:45 UTC
```

## Architectural Principles

| Principle                        | Application                               |
| :------------------------------- | :---------------------------------------- |
| **Trust > Optimization**         | Confirm delivery before reporting success |
| **Safety > Growth**              | Rate limit notifications to prevent spam  |
| **Explainability > Performance** | Clear delivery status and error messages  |
| **Consistency > Speed**          | Unified message format across platforms   |

## Configuration

```json
{
  "notify": {
    "platforms": {
      "discord": {
        "webhookUrl": "${DISCORD_WEBHOOK_URL}",
        "defaultChannel": "deployments"
      },
      "slack": {
        "webhookUrl": "${SLACK_WEBHOOK_URL}",
        "defaultChannel": "dev-alerts"
      },
      "telegram": {
        "botToken": "${TELEGRAM_BOT_TOKEN}",
        "chatId": "${TELEGRAM_CHAT_ID}"
      }
    },
    "rateLimit": {
      "maxPerMinute": 10,
      "cooldownSeconds": 60
    }
  }
}
```

## Environment Variables

```env
DISCORD_WEBHOOK_URL=https://discord.com/api/webhooks/...
SLACK_WEBHOOK_URL=https://hooks.slack.com/services/...
TELEGRAM_BOT_TOKEN=123456:ABC-DEF...
TELEGRAM_CHAT_ID=-123456789
```

## Error Handling

| Error              | Action                    |
| :----------------- | :------------------------ |
| Webhook invalid    | Skip platform, alert user |
| Rate limited       | Queue for retry           |
| Network timeout    | Retry up to 3 times       |
| All platforms fail | Return error with details |

## Related

- [/deploy](./deploy.md) — Trigger deployment notifications
- [/metrics](./metrics.md) — Alert on metric thresholds
- [/status](./status.md) — Session status updates
