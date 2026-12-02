# infra/scaleway

Terraform for one BeSync environment on Scaleway, region `nl-ams`. One root module, applied once per environment with its own state and its own variable file (`environments/staging.tfvars`, `environments/production.tfvars`). Use one Scaleway **Project per environment**.

Nothing here has been applied. `terraform fmt -check` and `terraform validate` pass (Terraform 1.9.8, provider scaleway 2.93.0); no plan or apply has ever been run, so run `terraform plan` and read it before the first apply. Full setup order, including what happens outside Terraform: [docs/operations/DEPLOY.md](../../docs/operations/DEPLOY.md).

## What it creates

| File | Resources |
| --- | --- |
| `network.tf` | VPC and one private network. Everything below attaches to it |
| `gateway.tf` | VPC Public Gateway (with a flexible IP, NAT, IPAM default route): outbound path of the nodes, which have no public IP |
| `kapsule.tf` | Kapsule cluster (Cilium, attached to the private network at creation, control plane type from `k8s_cluster_type`), one node pool with private IPs only, and the Kubernetes API ACL (`k8s_api_allowed_cidrs`, default open because GitHub runners have no fixed IP) |
| `database.tf` | Managed PostgreSQL 16, HA per environment, private endpoint only, database `besync` |
| `redis.tf` | Managed Redis on the private network (attached at creation), no public endpoint |
| `registry.tf` | Private Container Registry namespace |
| `secrets.tf` | Secret Manager secrets, **declared without any value** (one per secret env var of core-api) |
| `iam.tf` | Three IAM applications and policies: External Secrets Operator (read secrets), registry puller (read-only images; its key becomes the cluster's image pull secret), CI deployer (push images, deploy; its key stays in GitHub). No API keys: those would put secrets in the state |
| `lb.tf` | Reserved public IP for the core-api load balancer (output `api_lb_ip_id`, used in the overlay) |
| `outputs.tf` | IDs and host names. No secret, no kubeconfig |

## Apply order

Do this once per environment. Credentials stay in your shell environment, never in a file in the repository.

1. **Project and key.** Create the Scaleway Project for the environment and an API key that may manage it (an administrator key for the first apply is fine). Export it:

   ```bash
   export SCW_ACCESS_KEY=...            # Scaleway access key
   export SCW_SECRET_KEY=...            # Scaleway secret key
   ```

   Put the Project ID in `environments/<environment>.tfvars` (`project_id`, replacing the all-zero placeholder; plan refuses the placeholder). It is an ID, not a secret.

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

- **Organization ID for IAM.** The IAM applications and policies (`iam.tf`) belong to the Scaleway organization, not to a Project. The provider takes the organization from the environment, so export `SCW_DEFAULT_ORGANIZATION_ID` (an ID, not a secret; console, Organization settings) next to `SCW_ACCESS_KEY` and `SCW_SECRET_KEY` before `terraform plan` / `apply`. Without it the IAM resources fail with an organization error (the alternative is an `organization_id` argument on each IAM resource, which this module does not set so one file works for both environments).
- **Zone and the load balancer annotation.** `zone` (default `nl-ams-1`) is also the zone of the reserved load balancer IP (`lb.tf`). The Service must create its load balancer in the same zone, so the overlays in `deploy/k8s/overlays/*/service-lb-ip.patch.yaml` carry `service.beta.kubernetes.io/scw-loadbalancer-zone: nl-ams-1`. If you change `zone`, change that annotation in both overlays too.

## Things that force a replacement

The cluster, the database private network attachment and Redis are attached to the private network when created. Changing `private_network` settings later replaces them (and their data). Do not edit those blocks on a live environment without a migration plan.

## Not verified

The configuration validates against the provider schema, but it was never planned or applied and nothing was checked against a live Scaleway account. DEPLOY.md lists what to check (for example `volume_type`, `encryption_at_rest`, the IAM permission set names and whether the database really has no public endpoint after the first apply).
