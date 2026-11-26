# Staging: one node, no high availability, the smallest sizes that make sense. No secrets in this
# file (passwords come from TF_VAR_db_admin_password and TF_VAR_redis_password).
# Sizes and types are starting points: confirm availability in nl-ams and check the current price
# list before applying. Nothing here is a price statement.
environment = "staging"

# PLACEHOLDER: replace with the ID of the staging Scaleway Project (an ID, not a secret). Plan and
# apply refuse the all-zero value.
project_id = "00000000-0000-0000-0000-000000000000"

# `scw k8s version list`: pick a supported version.
kubernetes_version = "1.31"
k8s_cluster_type   = "kapsule"

# `scw instance server-type list zone=nl-ams-1`
k8s_node_type        = "PRO2-XXS"
k8s_pool_size        = 1
k8s_pool_min_size    = 1
k8s_pool_max_size    = 2
k8s_pool_autoscaling = false

# Development database node: local storage, no high availability.
db_node_type             = "DB-DEV-S"
db_high_availability     = false
db_volume_type           = "lssd"
db_volume_size_gb        = null
db_backup_retention_days = 7

redis_node_type    = "RED1-XS"
redis_version      = "7.2.11"
redis_cluster_size = 1
redis_tls_enabled  = false
