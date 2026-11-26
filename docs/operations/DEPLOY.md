# Deploy: BeSync core API and ai-service on Scaleway

Scaleway region `nl-ams`, workloads on Kapsule (managed Kubernetes). Decision record: T-032 (hosting) and T-038 (this configuration). Related: [RUNBOOK.md](RUNBOOK.md), [ROLLBACK.md](ROLLBACK.md), [ALERTS.md](ALERTS.md), [../ENVIRONMENT.md](../ENVIRONMENT.md).

**Status: written, never applied.** No Scaleway account was reachable from the machine this was written on, and neither Terraform nor a cluster was available to validate against. Read "Verify before launch" below before trusting any step on a real account.

## What is where

| Piece | Location | What it does |
| --- | --- | --- |
| Terraform | `infra/scaleway/` | VPC and private network, public gateway (node egress), Kapsule cluster and pool, managed PostgreSQL 16, managed Redis, container registry, Secret Manager secrets (no values), two IAM applications. See its [README](../../infra/scaleway/README.md) |
| Kubernetes manifests | `deploy/k8s/base`, `deploy/k8s/overlays/{staging,production}` | core-api Deployment and LoadBalancer Service, migrate Job, ai-service Deployment and ClusterIP Service, SecretStore and ExternalSecrets, ConfigMap |
| Deploy workflow | `.github/workflows/deploy.yml` | Manual run: build and push images, run the migration Job, roll out |

Environments: `staging` (1 core-api replica, database without HA, smallest sizes) and `production` (2 core-api replicas, database and Redis with a standby, PodDisruptionBudget). Each has its own Scaleway Project, Terraform state, Kubernetes namespace (`besync-staging`, `besync-production`) and GitHub Environment.

How traffic and secrets flow:

- Internet, then a Scaleway Load Balancer (created by the Service of type `LoadBalancer`), then core-api pods on port 3000. The load balancer runs in HTTP mode (adds `X-Forwarded-For`, passes WebSocket upgrades) and terminates TLS once a certificate is attached. The tunnel and idle timeouts are raised to one hour so chat WebSockets stay open.
- No sticky sessions: Socket.IO uses the Redis adapter, so any replica can serve any client.
- core-api reaches ai-service at `http://ai-service:8001` inside the cluster. A NetworkPolicy allows only core-api to call it.
- The nodes have private IPs only. PostgreSQL and Redis have no public endpoint. Outbound traffic from the nodes (registry, Scaleway API, Expo push, SMTP, R2, Sentry) leaves through the VPC Public Gateway.
- Secret values exist only in Scaleway Secret Manager. External Secrets Operator (ESO) copies them into Kubernetes Secrets. The ConfigMap holds non-secret settings only (`NODE_ENV=production`, `TRUST_PROXY=1`, `AI_SERVICE_URL`, and so on).

## One-time setup (per environment, in this order)

### 1. Scaleway account and Projects

1. Create the Scaleway organization and two Projects, `besync-staging` and `besync-production`. Separate Projects keep API keys, secrets and the registry apart.
2. Note each Project ID (not a secret).
3. Enable billing alerts in the console. This configuration makes no claim about cost; check the current price list for the node, database, Redis, load balancer and gateway types you pick in `infra/scaleway/environments/*.tfvars`.

### 2. API keys

Create these by hand (console, IAM). Keys are never created by Terraform, because the secret would land in the state.

| Key | Used for | Where it goes |
| --- | --- | --- |
| Admin key (yours) | The first `terraform apply` | Your shell only |
| State-bucket key | Terraform S3 backend | Your shell only (`AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY`) |
| `besync-<env>-secret-reader` application key | External Secrets Operator | Kubernetes Secret, step 6 |
| `besync-<env>-deployer` application key | GitHub Actions deploy | GitHub Environment secrets, step 8 |

The two application keys can be created only after step 4, because Terraform creates the IAM applications.

### 3. State bucket

Create one private Object Storage bucket in `nl-ams` with versioning enabled. It holds both Terraform states under different keys. The state contains the database and Redis passwords, so keep the bucket private and limit who has the key. Then follow `infra/scaleway/README.md` for the backend file (never committed; only `backend.hcl.example` is).

### 4. Terraform apply

Follow the apply order in `infra/scaleway/README.md` (init, fmt, validate, plan, apply) for staging first, then production. Afterwards:

1. Check in the console that the PostgreSQL instance and the Redis cluster list **only a private endpoint**. If a public endpoint exists, remove it and fix `database.tf` / `redis.tf`.
2. Create the API keys of the two IAM applications (step 2). Application IDs are in `terraform output`.
3. Record from `terraform output`: `k8s_cluster_id`, `registry_namespace`, `database_private_host`, `database_private_port`, `redis_private_network`, `public_gateway_ip`.

### 5. Cluster access and External Secrets Operator

```bash
scw k8s kubeconfig get <k8s_cluster_id> > kubeconfig-<env>   # contains a credential: do not commit
export KUBECONFIG=$PWD/kubeconfig-<env>
kubectl get nodes
```

Install External Secrets Operator (once per cluster) with Helm from the official chart. Use a version that serves the `external-secrets.io/v1` API (the manifests use `v1`); if the chart you install only serves `v1beta1`, change `apiVersion` in `deploy/k8s/base/secretstore.yaml` and `externalsecrets.yaml`.

```bash
helm repo add external-secrets https://charts.external-secrets.io
helm install external-secrets external-secrets/external-secrets \
  --namespace external-secrets --create-namespace --set installCRDs=true
kubectl --namespace external-secrets rollout status deployment/external-secrets
```

### 6. Credentials for ESO (once per namespace)

Create the namespace and the Secret the SecretStore reads. The values are the access and secret key of the `secret-reader` application. Type them in your shell session; do not put them in a file in the repository.

```bash
kubectl create namespace besync-<env>
kubectl --namespace besync-<env> create secret generic scaleway-eso-credentials \
  --from-literal=access-key="$ESO_ACCESS_KEY" \
  --from-literal=secret-key="$ESO_SECRET_KEY"
```

Then edit the overlay once and commit it (a Project ID and hostnames are not secrets):

- `deploy/k8s/overlays/<env>/kustomization.yaml`: replace the all-zero `projectId` with the Project ID of that environment, and replace the placeholder hostnames in the config (`CORS_ORIGINS`, `EMAIL_VERIFICATION_URL`, `PASSWORD_RESET_URL`).

### 7. Fill Secret Manager

Terraform created the secrets without values (`terraform output secret_names`). Add a first version to each secret you need, in the console or with `scw secret version create` (check `--help` for how to pass the data so it does not stay in your shell history). Names are `core-api-<ENV_VAR in lower case, _ as ->`, for example `core-api-jwt-secret`.

Required (the API refuses to start without them):

| Secret | Value |
| --- | --- |
| `core-api-jwt-secret` | 48 random bytes as hex: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `core-api-vault-encryption-secret` | 32 random bytes as hex. Never change it later without the rotation procedure in ENVIRONMENT.md |
| `core-api-database-url` | `postgresql://<user>:<URL-encoded password>@<database_private_host>:<port>/besync?schema=public` plus the TLS option, see "Verify before launch" |
| `core-api-redis-url` | `redis://<user>:<URL-encoded password>@<redis private address>:6379` |

Optional features (each group is one ExternalSecret and is synced only when every secret in it has a value; until then the feature stays off and the group shows `SecretSyncedError`, which is expected):

| Group | Secrets | Without it |
| --- | --- | --- |
| `core-api-vault-salt` | `core-api-vault-encryption-salt` | Built-in default salt. Set it before the first encrypted row; changing it later breaks existing data |
| `core-api-vault-rotation` | `core-api-vault-encryption-secret-previous`, `core-api-vault-encryption-salt-previous` | Only while rotating the Vault secret |
| `core-api-smtp` | `core-api-smtp-host`, `-port`, `-user`, `-pass` | No email is sent (verification and password reset do not work) |
| `core-api-photos` | `core-api-r2-account-id`, `-r2-access-key-id`, `-r2-secret-access-key` | Photo upload disabled. Also set `R2_BUCKET_NAME` and `R2_PUBLIC_URL` in the overlay ConfigMap |
| `core-api-phone` | `core-api-messagebird-api-key` | Phone verification answers 503 |
| `core-api-selfie` | `core-api-aws-access-key-id`, `-aws-secret-access-key` | Selfie verification fails closed |
| `core-api-premium` | `core-api-revenuecat-webhook-auth`, `-revenuecat-secret-api-key` | Webhook answers 401; sync returns stored status only |
| `core-api-push` | `core-api-expo-access-token` | Fine unless enhanced push security is on |
| `core-api-sentry` | `core-api-sentry-dsn` | Error monitoring off |

Non-secret settings that are not in the ConfigMap yet and may be needed later (add them to the overlay ConfigMap, and to `.env.example` / ENVIRONMENT.md only if they are new variables): `GOOGLE_CLIENT_IDS`, `APPLE_CLIENT_IDS`, `ADMIN_USER_IDS`, `R2_BUCKET_NAME`, `R2_PUBLIC_URL`, `ACCOUNT_PURGE_AFTER_DAYS`, `DEVICE_TOKEN_TTL_DAYS`, `JWT_*` lifetimes, `REDIS_COMMAND_TIMEOUT_MS`.

PostHog is configured in the mobile app only (`EXPO_PUBLIC_POSTHOG_KEY`); core-api reads no PostHog variable.

### 8. GitHub Environments

In the repository settings create the Environments `staging` and `production`. On `production` turn on **Required reviewers** so a deploy waits for approval.

For each Environment:

| Kind | Name | Value |
| --- | --- | --- |
| Secret | `SCW_ACCESS_KEY` | Access key of the `deployer` application of that environment |
| Secret | `SCW_SECRET_KEY` | Its secret key |
| Variable | `SCW_K8S_CLUSTER_ID` | `terraform output k8s_cluster_id` (the plain UUID; if the output has a region prefix, remove it) |
| Variable | `SCW_REGISTRY_NAMESPACE` | `terraform output registry_namespace` |
| Variable | `API_BASE_URL` | Optional, for example `https://api.example.com`. When set, the last step checks `/api/v1/health/ready` |

### 9. DNS and TLS

1. Do the first deploy (below) so the load balancer exists. Get its address: `kubectl --namespace besync-<env> get service core-api` (EXTERNAL-IP).
2. Create the DNS record for the API hostname (A record to that IP). Hostnames are your decision; the mobile app's API base URL setting (see `apps/mobile/src/api`) must point at it.
3. Find the load balancer ID (`scw lb lb list`) and create a Let's Encrypt certificate on it for the hostname (`scw lb certificate create ...`; check `--help`). Wait until it is ready.
4. In `deploy/k8s/overlays/<env>/service-tls.patch.yaml` replace `REPLACE_WITH_LB_CERTIFICATE_ID` with the certificate ID, uncomment the `service-tls.patch.yaml` line in the overlay's `kustomization.yaml`, commit, and deploy again.
5. Check `https://<hostname>/api/v1/health` and a WebSocket connection from the app.
6. Redirecting port 80 to HTTPS is a load balancer frontend setting; configure it in the console or with an ACL after checking that the cloud controller does not reset it on the next reconcile.

The mobile app must only use the HTTPS URL; the plain HTTP port exists for the first deploy and certificate validation.

## First deploy

1. Terraform applied, ESO installed, `scaleway-eso-credentials` created, secrets filled (steps 1 to 7), overlays edited and merged, GitHub Environment configured.
2. GitHub, Actions, **Deploy**, Run workflow, pick the branch or tag to deploy and the environment. (The workflow deploys the commit you select; `github.sha` is the image tag.)
3. For production, a reviewer approves the run.
4. The workflow: builds and pushes `core-api`, `core-api-migrate` and `ai-service` tagged with the commit SHA, gets the kubeconfig, applies the namespace, ConfigMap, SecretStore and ExternalSecrets, creates the registry pull secret, waits for `core-api-core` to sync, runs the migration Job and waits for it (the run fails if the Job fails or takes over 15 minutes, and the API is not rolled out), then applies the Deployments and Services and waits for `kubectl rollout status`.
5. The first migration creates the `postgis` and `uuid-ossp` extensions; the database user from Terraform is the administrator and may do so. Check the Job logs in the workflow output.
6. Complete "DNS and TLS", then run the checks in RUNBOOK.md (health, readiness, a login, a chat WebSocket).

If `core-api-core` never becomes Ready, check `kubectl --namespace besync-<env> describe externalsecret core-api-core`: usually a missing secret version, a wrong Project ID in the SecretStore, or wrong ESO credentials.

## Routine deploy

Run the **Deploy** workflow for the commit you want, staging first, then production. Each run takes a fresh migration Job (deleted and created again because Jobs are immutable), then a rolling update with `maxUnavailable: 0`, so there is no downtime for core-api; with two production replicas a pod is replaced only after a new one is ready. WebSocket clients on a replaced pod reconnect (the app does this).

Changing a secret in Secret Manager updates the Kubernetes Secret within an hour (`refreshInterval`), but running pods keep the old environment values: restart them with `kubectl --namespace besync-<env> rollout restart deployment/core-api`. Changing the ConfigMap rolls the pods by itself (the name carries a content hash).

## Rollback

Fast rollback, no rebuild (images of every deploy stay in the registry, tagged with their commit SHA):

```bash
# previous revision of the Deployment
kubectl --namespace besync-<env> rollout undo deployment/core-api
# or a specific commit
kubectl --namespace besync-<env> set image deployment/core-api \
  core-api=rg.nl-ams.scw.cloud/<registry namespace>/core-api:<old commit sha>
kubectl --namespace besync-<env> rollout status deployment/core-api
```

Or run the Deploy workflow again from the old commit; it rebuilds and re-runs `prisma migrate deploy`, which is harmless for an older release when nothing is pending.

**Migrations are forward-only.** Rolling back an image does not roll back the database. It is safe only while the old image works with the current schema; read [ROLLBACK.md](ROLLBACK.md) (migration policy and bad migrations) before rolling back across a release that added a migration. Keep at least the last five images in the registry.

Terraform changes are rolled back by reverting the commit and applying again; never destroy the database or Redis by hand.

## Verify before launch

Things this configuration assumes but could not confirm (no Scaleway account, no Terraform, no cluster). Check each on staging first:

1. **Terraform arguments.** Run `terraform fmt -check` and `terraform validate`, then read the plan. In particular: `scaleway_rdb_instance` (`volume_type` for the node type, `encryption_at_rest`, whether omitting the `load_balancer` block really gives no public endpoint), `scaleway_redis_cluster` (`private_network` without `service_ips`, versions and node types), `scaleway_vpc_public_gateway` / `scaleway_vpc_gateway_network` (IPAM `push_default_route`), `scaleway_k8s_pool.public_ip_disabled`, the node, database and Redis type names, and the IAM permission set names (`scw iam permission-set list`).
2. **Load balancer annotations.** The `scw-loadbalancer-*` names and value formats in `core-api-service.yaml` are from the Scaleway cloud controller documentation as remembered. The tunnel timeout default is 15 minutes (900000 ms); the manifest asks for one hour with Go-style durations (`1h`), and the controller may expect milliseconds instead. After the first deploy inspect the load balancer in the console: frontend and backend timeouts, HTTP mode, health check path, and that the backends are the nodes' private IPs (the nodes have no public IP, so the load balancer must reach them over the private network). Test a WebSocket idle for 20 minutes.
3. **`TRUST_PROXY=1`.** Intended: the load balancer appends the client IP to `X-Forwarded-For` and the app trusts that one hop. Confirm by calling an endpoint with a forged `X-Forwarded-For` header and checking the logged client address and the rate limit key are the real client IP, not the forged one and not the load balancer. If they are not, switch to a CIDR list of the private network, which is the stricter option.
4. **ESO.** The `external-secrets.io/v1` API, the `scaleway` provider fields (`region`, `projectId`, `accessKey`, `secretKey` with `secretRef`) and the `name:<secret name>` lookup with `version: latest_enabled` come from the ESO documentation as remembered. Check `kubectl describe secretstore scaleway` and `externalsecret` status.
5. **Database TLS.** Managed PostgreSQL offers TLS on the private endpoint. Prisma with the `pg` adapter may reject the Scaleway certificate chain when `sslmode=require` is used. Test the exact `DATABASE_URL` from a pod on staging before production; do not fall back to an unencrypted connection without a conscious decision.
6. **Redis TLS** is off by default (`redis_tls_enabled = false`): the Redis client is built from `REDIS_URL` alone and cannot load the cluster's CA, so `rediss://` would fail certificate validation. Traffic stays inside the private network. See follow-ups.
7. **Registry pull.** The Deployments use an image pull secret `scw-registry` that the workflow creates from the deploy key. Whether Kapsule nodes could pull from a private registry in the same Project without it was not confirmed; the secret is harmless if redundant.
8. **Kubeconfig download.** The workflow fetches the kubeconfig from the Scaleway API (`GET /k8s/v1/regions/nl-ams/clusters/<id>/kubeconfig`) with `curl` and accepts either a JSON `content` field (base64) or a raw file. Confirm on the first run.
9. **`kubectl apply -l`.** The workflow applies the three phases (config, migrate, app) from one rendered file with a label selector. This relies on `kubectl apply -f` filtering objects by label; the render step fails if any resource lacks the label. If your kubectl version applies everything, split the render per phase.
10. **Action pins.** `actions/checkout` uses the same commit pin as `ci.yml` and was not re-verified. The other steps use plain `docker`, `kubectl`, `curl` and `jq` from the runner image on purpose, so there are no other third-party actions to pin.
11. **Kubernetes version and PodSecurity.** The migrate Job runs as root inside its container (the image has no non-root user) with all capabilities dropped. If you later enforce the `restricted` Pod Security level on the namespace, the migrate image needs a Dockerfile change first.

## Follow-ups

- **Cron jobs: move the two `@Cron` jobs (account purge 03:00, device-token cleanup 04:00) to a Kubernetes CronJob or add a leader lock before running more than one replica.** Today they are in-process, so with 2 production replicas they run twice per day (idempotent but wasteful and noisy). Needs application changes, out of scope here.
- Redis TLS: let the app trust a configured CA (code change in `services/core-api/src/common/redis`), then set `redis_tls_enabled = true`.
- Database users: use a non-administrator application user for `DATABASE_URL` and keep the administrator only for migrations (create the extensions once by hand).
- Restart pods automatically when a secret changes (for example Reloader) instead of manual `rollout restart`.
- Separate registry credentials: a read-only key for the pull secret; keep the deploy key for pushes only.
- Build once, promote: today each environment builds its own images from the commit. Promote the staging image to production instead.
- Second zone: a second node pool, gateway and database replica zone for zone failure; autoscaling (HPA) for core-api.
- Default-deny NetworkPolicy for the namespace; Pod Security admission labels.
- Monitoring and alerts: map ALERTS.md onto Scaleway Cockpit and the load balancer metrics; the ALERTS.md "hosting not chosen" notes can then be updated.
- Terraform in CI (plan on pull request) and a restore drill for the database backups.
- Pin every GitHub Action to a verified commit SHA; add Dependabot for them.
- Dedicated Kapsule control plane (`k8s_cluster_type`) for production if an SLA is needed.
- Deploying the mobile app (EAS) is not covered here.
