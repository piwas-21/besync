# VPC Public Gateway: the egress path for Kapsule nodes that have no public IP. It masquerades
# (NAT) private traffic to the internet and pushes a default route to the private network through
# IPAM. Nothing from the internet reaches the nodes through it; inbound traffic arrives only
# through the Kubernetes LoadBalancer Service (a Scaleway Load Balancer attached to the private
# network).
#
# One gateway serves the single zone of this environment. For production resilience across zones
# (a second pool in another zone) a second gateway would be needed: a follow-up, see DEPLOY.md.
resource "scaleway_vpc_public_gateway_ip" "main" {
  zone = var.zone
  tags = local.tags
}

resource "scaleway_vpc_public_gateway" "main" {
  name            = "${local.name}-gateway"
  type            = var.public_gateway_type
  ip_id           = scaleway_vpc_public_gateway_ip.main.id
  zone            = var.zone
  bastion_enabled = false
  tags            = local.tags
}

resource "scaleway_vpc_gateway_network" "main" {
  gateway_id         = scaleway_vpc_public_gateway.main.id
  private_network_id = scaleway_vpc_private_network.main.id
  enable_masquerade  = true
  zone               = var.zone

  ipam_config {
    push_default_route = true
  }
}
