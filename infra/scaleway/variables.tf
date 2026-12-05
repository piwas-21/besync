variable "environment" {
  description = "Environment name. Used in resource names and tags."
  type        = string

  validation {
    condition     = contains(["staging", "production"], var.environment)
    error_message = "environment must be \"staging\" or \"production\"."
  }
}

variable "region" {
  description = "Scaleway region for every resource."
  type        = string
  default     = "nl-ams"
}

variable "zone" {
  description = "Availability zone for zonal resources (Kapsule pool, database, Redis)."
  type        = string
  default     = "nl-ams-1"
}

variable "project_id" {
  description = "Scaleway Project ID of this environment (one Project per environment). Set in environments/<env>.tfvars; it is an ID, not a secret."
  type        = string

  validation {
    condition     = can(regex("^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$", var.project_id)) && var.project_id != "00000000-0000-0000-0000-000000000000"
    error_message = "project_id must be the UUID of the Scaleway Project (not empty and not the all-zero placeholder from environments/*.tfvars)."
  }
}

# ---------------------------------------------------------------------------------------------
# Kubernetes (Kapsule)
# ---------------------------------------------------------------------------------------------

variable "kubernetes_version" {
  description = "Kapsule Kubernetes version. Pick a supported one: `scw k8s version list`."
  type        = string
}

variable "k8s_cluster_type" {
  description = "Kapsule control plane type. \"kapsule\" is the mutualized control plane (no extra cost, no SLA). Production can move to a dedicated one later, for example \"kapsule-dedicated-4\" (paid, with an SLA): check the current offer and terms before switching. Changing the type may need a cluster migration, see the Scaleway docs."
  type        = string
  default     = "kapsule"
}

variable "public_gateway_type" {
  description = "VPC Public Gateway type used for node egress (nodes have no public IP). List: `scw vpc-gw gateway-type list`."
  type        = string
  default     = "VPC-GW-S"
}

variable "k8s_api_allowed_cidrs" {
  description = "CIDRs allowed to reach the Kubernetes API (cluster ACL). The default allows everyone: the GitHub-hosted runners that run the deploy workflow have no fixed addresses, and access still needs a valid Scaleway IAM key. Restrict it (office/VPN ranges) if deploys move to a runner with a fixed IP. The public gateway IP is always added."
  type        = list(string)
  default     = ["0.0.0.0/0"]
}

variable "k8s_node_type" {
  description = "Instance type of the worker nodes. Check availability in the zone first: `scw instance server-type list zone=nl-ams-1`."
  type        = string
}

variable "k8s_pool_size" {
  description = "Initial number of worker nodes."
  type        = number
}

variable "k8s_pool_min_size" {
  description = "Minimum number of nodes when autoscaling is on."
  type        = number
}

variable "k8s_pool_max_size" {
  description = "Maximum number of nodes when autoscaling is on."
  type        = number
}

variable "k8s_pool_autoscaling" {
  description = "Let Kapsule add and remove nodes between min and max size."
  type        = bool
  default     = false
}

# ---------------------------------------------------------------------------------------------
# Managed PostgreSQL 16
# ---------------------------------------------------------------------------------------------

variable "db_node_type" {
  description = "Managed database node type. High availability needs a non-development type. List: `scw rdb node-type list`."
  type        = string
}

variable "db_high_availability" {
  description = "Run a standby replica (is_ha_cluster). On for production, off for staging."
  type        = bool
}

variable "db_volume_type" {
  description = "Volume type: lssd (local, development node types) or a block type such as bssd / sbs_5k. Check what the node type supports."
  type        = string
}

variable "db_volume_size_gb" {
  description = "Volume size in GB. Only used for block volume types; null for local storage."
  type        = number
  default     = null
}

variable "db_backup_retention_days" {
  description = "Days of automatic backups to keep."
  type        = number
  default     = 7
}

variable "db_name" {
  description = "Name of the application database."
  type        = string
  default     = "besync"
}

variable "db_admin_user" {
  description = "Name of the first (administrator) database user. The migrations need it to create the postgis and uuid-ossp extensions."
  type        = string
  default     = "besync_admin"
}

variable "db_admin_password" {
  description = "Password of the first database user. Pass it with TF_VAR_db_admin_password, never in a file. It is stored in the Terraform state."
  type        = string
  sensitive   = true
}

# ---------------------------------------------------------------------------------------------
# Managed Redis
# ---------------------------------------------------------------------------------------------

variable "redis_node_type" {
  description = "Managed Redis node type. List: `scw redis node-type list`."
  type        = string
}

variable "redis_version" {
  description = "Redis version. List: `scw redis version list`."
  type        = string
}

variable "redis_cluster_size" {
  description = "1 = single node, 2 = primary with standby (high availability). Do not use 3 or more: that is Redis Cluster mode, which the API client does not use."
  type        = number
}

variable "redis_tls_enabled" {
  description = "Encrypt Redis connections. Off by default because the API builds its Redis client from REDIS_URL only and cannot load the cluster's private CA; see docs/operations/DEPLOY.md."
  type        = bool
  default     = false
}

variable "redis_user" {
  description = "Name of the Redis user."
  type        = string
  default     = "besync"
}

variable "redis_password" {
  description = "Password of the Redis user. Pass it with TF_VAR_redis_password, never in a file. It is stored in the Terraform state."
  type        = string
  sensitive   = true
}

# ---------------------------------------------------------------------------------------------
# Container Registry and IAM
# ---------------------------------------------------------------------------------------------

variable "registry_namespace_name" {
  description = "Container Registry namespace. Names are unique per region across all Scaleway customers. Null means besync-<environment>."
  type        = string
  default     = null
}

variable "secret_reader_permission_sets" {
  description = "IAM permission sets for the External Secrets Operator application (read secret values). Verify the names: `scw iam permission-set list`."
  type        = list(string)
  default     = ["SecretManagerReadOnly", "SecretManagerSecretAccess"]
}

variable "deployer_permission_sets" {
  description = "IAM permission sets for the CI deploy application (push images, fetch kubeconfig and deploy). This key stays in GitHub and is never written into the cluster. Verify the names: `scw iam permission-set list`."
  type        = list(string)
  default     = ["ContainerRegistryFullAccess", "KubernetesFullAccess"]
}

variable "registry_pull_permission_sets" {
  description = "IAM permission sets for the image pull application. Its key is stored in Secret Manager and becomes the cluster's image pull secret, so it must only be able to read images. Verify the names: `scw iam permission-set list`."
  type        = list(string)
  default     = ["ContainerRegistryReadOnly"]
}
