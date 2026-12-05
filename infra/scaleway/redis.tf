# Managed Redis, private network only. Used by core-api for rate limits, OTP and selfie state, the
# access-token blacklist, login lockout and the Socket.IO Redis adapter.
#
# Redis can only join a private network when it is created, so the private_network block is part of
# this resource and must not be removed or changed later (that would replace the cluster and lose
# its data).
#
# With a private_network block and no public network the cluster has no public endpoint. The
# private address is assigned from the private network; read it from the console or from the
# `redis_private_network` output and put it in the REDIS_URL secret.
resource "scaleway_redis_cluster" "main" {
  name         = "${local.name}-redis"
  version      = var.redis_version
  node_type    = var.redis_node_type
  cluster_size = var.redis_cluster_size
  tls_enabled  = var.redis_tls_enabled
  user_name    = var.redis_user
  password     = var.redis_password
  zone         = var.zone
  tags         = local.tags

  private_network {
    id = scaleway_vpc_private_network.main.id
  }
}
