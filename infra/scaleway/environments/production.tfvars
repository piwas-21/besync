# Production: database and Redis with a standby, two nodes (core-api runs 2 replicas, spread over
# the nodes). No secrets in this file (passwords come from TF_VAR_db_admin_password and
# TF_VAR_redis_password).
# Sizes and types are starting points: confirm availability in nl-ams and check the current price
# list before applying. Nothing here is a price statement.
environment = "production"

# PLACEHOLDER: replace with the ID of the production Scaleway Project (an ID, not a secret). Plan
# and apply refuse the all-zero value.
project_id = "00000000-0000-0000-0000-000000000000"

# `scw k8s version list`: pick a supported version.
kubernetes_version = "1.31"

# Mutualized control plane (no SLA). Later production can move to a dedicated control plane, for
# example "kapsule-dedicated-4", if an SLA is needed: check the current offer first.
k8s_cluster_type = "kapsule"

# `scw instance server-type list zone=nl-ams-1`
k8s_node_type        = "PRO2-XXS"
k8s_pool_size        = 2
k8s_pool_min_size    = 2
k8s_pool_max_size    = 4
k8s_pool_autoscaling = true

# High availability needs a non-development node type and a block volume. Confirm the node type
# supports HA and which volume types it offers (`scw rdb node-type list`).
db_node_type             = "DB-GP-XS"
db_high_availability     = true
db_volume_type           = "bssd"
db_volume_size_gb        = 20
db_backup_retention_days = 14

# Size 2 = primary + standby. Not 3 or more (that is Redis Cluster mode).
redis_node_type    = "RED1-XS"
redis_version      = "7.2.11"
redis_cluster_size = 2
redis_tls_enabled  = false
