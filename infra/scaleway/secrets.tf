# Scaleway Secret Manager: the secrets are DECLARED here and never given a value. Terraform creates
# no `scaleway_secret_version`, so no secret value can reach the code or the state. Operators add
# the first version of each secret in the console or with `scw secret version create` (see
# docs/operations/DEPLOY.md). External Secrets Operator then copies them into the cluster.
#
# Each secret is named core-api-<env var in lower case, "_" replaced by "-">. The same names are
# referenced in deploy/k8s/base/externalsecrets.yaml; keep the two in sync. Use one Scaleway
# Project per environment (the SecretStore selects the Project), so names need no environment
# suffix.
locals {
  core_api_secret_env_vars = {
    JWT_SECRET              = "Signs access tokens. At least 32 bytes."
    VAULT_ENCRYPTION_SECRET = "AES-256-GCM key material for the Vault. At least 32 characters."
    DATABASE_URL            = "PostgreSQL connection URL (private endpoint). Includes the password."
    REDIS_URL               = "Redis connection URL (private endpoint). Includes the password."

    VAULT_ENCRYPTION_SALT            = "Deployment-specific Vault salt. Set before the first encrypted row."
    VAULT_ENCRYPTION_SECRET_PREVIOUS = "Previous Vault secret, only during a key rotation."
    VAULT_ENCRYPTION_SALT_PREVIOUS   = "Previous Vault salt, only during a key rotation."
    SMTP_HOST                        = "SMTP server host."
    SMTP_PORT                        = "SMTP server port."
    SMTP_USER                        = "SMTP user."
    SMTP_PASS                        = "SMTP password or API key."
    R2_ACCOUNT_ID                    = "Cloudflare R2 account id."
    R2_ACCESS_KEY_ID                 = "Cloudflare R2 access key id."
    R2_SECRET_ACCESS_KEY             = "Cloudflare R2 secret access key."
    MESSAGEBIRD_API_KEY              = "MessageBird Verify API key."
    AWS_ACCESS_KEY_ID                = "AWS access key id for Rekognition."
    AWS_SECRET_ACCESS_KEY            = "AWS secret access key for Rekognition."
    REVENUECAT_WEBHOOK_AUTH          = "Shared secret of the RevenueCat webhook."
    REVENUECAT_SECRET_API_KEY        = "RevenueCat secret API key."
    EXPO_ACCESS_TOKEN                = "Expo access token (enhanced push security)."
    SENTRY_DSN                       = "Sentry DSN (EU project)."
  }
}

resource "scaleway_secret" "core_api" {
  for_each = local.core_api_secret_env_vars

  name        = "core-api-${lower(replace(each.key, "_", "-"))}"
  description = each.value
  tags        = local.tags
}

# API key (secret key) of the read-only registry-puller IAM application. External Secrets Operator
# builds the `scw-registry` image pull secret from it (deploy/k8s/base/externalsecrets.yaml).
resource "scaleway_secret" "registry_pull" {
  name        = "registry-pull-secret-key"
  description = "Secret key of the read-only registry puller application (image pull secret)."
  tags        = local.tags
}
