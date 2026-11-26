# infra/scaleway

Terraform for one BeSync environment on Scaleway, region `nl-ams`. One root module, applied once per environment with its own state and its own variable file (`environments/staging.tfvars`, `environments/production.tfvars`). Use one Scaleway **Project per environment**.

Nothing here has been applied. `terraform fmt` and `terraform validate` were not run when this was written (no Terraform binary was available); run both before the first apply. Full setup order, including what happens outside Terraform: [docs/operations/DEPLOY.md](../../docs/operations/DEPLOY.md).

## What it creates

| File | Resources |
| --- | --- |
| `network.tf` | VPC and one private network. Everything below attaches to it |
| `gateway.tf` | VPC Public Gateway (with a flexible IP, NAT, IPAM default route): outbound path of the nodes, which have no public IP |
| `kapsule.tf` | Kapsule cluster (Cilium, attached to the private network at creation, control plane type from `k8s_cluster_type`) and one node pool with private IPs only |
| `database.tf` | Managed PostgreSQL 16, HA per environment, private endpoint only, database `besync` |
| `redis.tf` | Managed Redis on the private network (attached at creation), no public endpoint |
| `registry.tf` | Private Container Registry namespace |
| `secrets.tf` | Secret Manager secrets, **declared without any value** (one per secret env var of core-api) |
| `iam.tf` | IAM applications and policies for External Secrets Operator (read secrets) and for the CI deploy. No API keys: those would put secrets in the state |
| `outputs.tf` | IDs and host names. No secret, no kubeconfig |

## Apply order

Do this once per environment. Credentials stay in your shell environment, never in a file in the repository.

1. **Project and key.** Create the Scaleway Project for the environment and an API key that may manage it (an administrator key for the first apply is fine). Export it:

   ```bash
   export SCW_ACCESS_KEY=...            # Scaleway access key
   export SCW_SECRET_KEY=...            # Scaleway secret key
   export SCW_DEFAULT_PROJECT_ID=...    # Project of this environment
   ```

2. **State bucket.** In the Scaleway console create a private Object Storage bucket in `nl-ams` with versioning on (the same bucket can hold both environment states under different keys). Create an API key for it and export it as the AWS-style variables the S3 backend reads:

   ```bash
   export AWS_ACCESS_KEY_ID="$SCW_ACCESS_KEY"
   export AWS_SECRET_ACCESS_KEY="$SCW_SECRET_KEY"
   ```

3. **Backend file.** Copy `backend.hcl.example` to `backend.<environment>.hcl` (ignored by git), set `bucket`, and set `key` to `besync/<environment>/terraform.tfstate`.

4. **Passwords.** Generate the two passwords and pass them as environment variables. They end up in the Terraform state (a limitation of the provider), which is why the bucket must stay private:

   ```bash
   export TF_VAR_db_admin_password="$(openssl rand -hex 24)"
   export TF_VAR_redis_password="$(openssl rand -hex 24)"
   ```

   Keep both values: they are also needed for the `DATABASE_URL` and `REDIS_URL` secrets. Reuse the same values on later runs (or the database user password changes).

5. **Init, plan, apply.**

   ```bash
   cd infra/scaleway
   terraform init -backend-config=backend.<environment>.hcl
   terraform fmt -check && terraform validate
   terraform plan  -var-file=environments/<environment>.tfvars -out=tfplan
   terraform apply tfplan
   ```

   Commit the generated `.terraform.lock.hcl` after the first `init`.

6. **Read the outputs** (`terraform output`) and continue with DEPLOY.md: kubeconfig, External Secrets Operator, secret values, GitHub Environments, DNS and TLS.

Terraform orders everything itself: the private network and gateway first, then the cluster, pool, database, Redis, registry and secrets. The first apply takes a while because the managed database and the cluster are slow to create.

## Variables worth knowing

- `kubernetes_version`, `k8s_node_type`, `db_node_type`, `redis_node_type` and the other sizes live in `environments/*.tfvars` with comments. They are starting points: check availability in `nl-ams` and the current price list yourself.
- `k8s_cluster_type` defaults to `kapsule` (mutualized control plane, no SLA) for both environments; production can move to a dedicated type later.
- `db_high_availability` is on in production and off in staging. HA needs a non-development node type.
- `redis_tls_enabled` is off by default: the API cannot load a private CA for Redis (see DEPLOY.md, follow-ups).

## Things that force a replacement

The cluster, the database private network attachment and Redis are attached to the private network when created. Changing `private_network` settings later replaces them (and their data). Do not edit those blocks on a live environment without a migration plan.

## Not verified

The Scaleway provider arguments were written from the provider documentation as remembered, without a Terraform binary or Scaleway access. DEPLOY.md lists what to check (for example `volume_type`, `encryption_at_rest`, the IAM permission set names and whether the database really has no public endpoint after the first apply).
