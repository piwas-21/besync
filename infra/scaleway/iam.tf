# Two IAM applications, each limited to this environment's Project. Terraform creates the
# applications and their policies only. It does NOT create API keys: a key's secret would end up in
# the Terraform state. Create the keys by hand (console or `scw iam api-key create
# application-id=<id>`) and store them as described in docs/operations/DEPLOY.md.
#
# The permission set names come from variables; verify them with `scw iam permission-set list`
# before the first apply, because a wrong name makes the apply fail.

# Used by External Secrets Operator in the cluster: read secret values, nothing else.
resource "scaleway_iam_application" "secret_reader" {
  name        = "${local.name}-secret-reader"
  description = "External Secrets Operator reads Secret Manager values (${var.environment})"
  tags        = local.tags
}

resource "scaleway_iam_policy" "secret_reader" {
  name           = "${local.name}-secret-reader"
  description    = "Read Secret Manager values in the ${var.environment} Project"
  application_id = scaleway_iam_application.secret_reader.id

  rule {
    project_ids          = [scaleway_registry_namespace.main.project_id]
    permission_set_names = var.secret_reader_permission_sets
  }
}

# Used by the GitHub Actions deploy workflow: push images and deploy to the cluster.
resource "scaleway_iam_application" "deployer" {
  name        = "${local.name}-deployer"
  description = "GitHub Actions deploys images to the ${var.environment} cluster"
  tags        = local.tags
}

resource "scaleway_iam_policy" "deployer" {
  name           = "${local.name}-deployer"
  description    = "Push images and deploy in the ${var.environment} Project"
  application_id = scaleway_iam_application.deployer.id

  rule {
    project_ids          = [scaleway_registry_namespace.main.project_id]
    permission_set_names = var.deployer_permission_sets
  }
}
