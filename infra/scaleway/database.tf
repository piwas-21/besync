# Managed PostgreSQL 16, private network only.
#
# No `load_balancer` block is declared. With a private_network block present and no
# load_balancer block the provider creates no public endpoint, so the database is reachable only
# from the private network (Kapsule pods). After the first apply, check in the Scaleway console
# (Managed Database for PostgreSQL, Overview, Endpoints) that only a private endpoint is listed.
#
# PostGIS and uuid-ossp are created by the first Prisma migration (CREATE EXTENSION IF NOT EXISTS),
# which is why the application user below is the administrator created with the instance.
resource "scaleway_rdb_instance" "main" {
  name              = "${local.name}-postgres"
  engine            = "PostgreSQL-16"
  node_type         = var.db_node_type
  is_ha_cluster     = var.db_high_availability
  volume_type       = var.db_volume_type
  volume_size_in_gb = var.db_volume_size_gb
  user_name         = var.db_admin_user
  password          = var.db_admin_password
  tags              = local.tags

  disable_backup            = false
  backup_schedule_frequency = 24
  backup_schedule_retention = var.db_backup_retention_days
  encryption_at_rest        = true

  private_network {
    pn_id       = scaleway_vpc_private_network.main.id
    enable_ipam = true
  }
}

resource "scaleway_rdb_database" "main" {
  instance_id = scaleway_rdb_instance.main.id
  name        = var.db_name
}

resource "scaleway_rdb_privilege" "admin" {
  instance_id   = scaleway_rdb_instance.main.id
  user_name     = var.db_admin_user
  database_name = scaleway_rdb_database.main.name
  permission    = "all"
}
