locals {
  name = "besync-${var.environment}"
  tags = ["besync", "env-${var.environment}", "managed-by-terraform"]
}

# One VPC and one private network per environment. Kapsule nodes, the managed database and the
# managed Redis all attach to this private network, so the database and Redis have no public
# endpoint.
resource "scaleway_vpc" "main" {
  name = local.name
  tags = local.tags
}

resource "scaleway_vpc_private_network" "main" {
  name   = "${local.name}-private"
  vpc_id = scaleway_vpc.main.id
  tags   = local.tags
}
