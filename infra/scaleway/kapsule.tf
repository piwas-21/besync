resource "scaleway_k8s_cluster" "main" {
  name    = local.name
  version = var.kubernetes_version
  type    = var.k8s_cluster_type
  tags    = local.tags

  # Cilium enforces the NetworkPolicy in deploy/k8s (only core-api may call ai-service).
  cni = "cilium"

  # Public-only clusters are deprecated: the cluster joins the private network at creation. This
  # cannot be changed afterwards (changing it replaces the cluster).
  private_network_id = scaleway_vpc_private_network.main.id

  # Load balancers and volumes created by the cluster belong to Kubernetes. They are removed with
  # the cluster only when this is true; keep false so a mistaken destroy does not take them.
  delete_additional_resources = false

  auto_upgrade {
    enable                        = true
    maintenance_window_start_hour = 3
    maintenance_window_day        = "sunday"
  }

  lifecycle {
    # Kapsule upgrades the patch version on its own (auto_upgrade); do not fight it.
    ignore_changes = [version]
  }
}

# Full isolation: nodes get private IPs only (public_ip_disabled). Their outbound traffic (image
# pulls, Scaleway Secret Manager API, Expo push, SMTP, ...) leaves through the VPC Public Gateway
# declared in gateway.tf, so the gateway must exist before the nodes are created.
resource "scaleway_k8s_pool" "main" {
  cluster_id         = scaleway_k8s_cluster.main.id
  name               = "${local.name}-pool"
  node_type          = var.k8s_node_type
  size               = var.k8s_pool_size
  min_size           = var.k8s_pool_min_size
  max_size           = var.k8s_pool_max_size
  autoscaling        = var.k8s_pool_autoscaling
  autohealing        = true
  public_ip_disabled = true
  zone               = var.zone
  tags               = local.tags

  depends_on = [scaleway_vpc_gateway_network.main]
}

# Who may reach the Kubernetes API. The rules always include the gateway IP (egress of the nodes)
# plus var.k8s_api_allowed_cidrs. The default of that variable is 0.0.0.0/0, because the GitHub
# runners that deploy have no fixed addresses; every request still needs a valid IAM key. A
# narrower list also blocks GitHub-hosted runners, so only restrict it together with a self-hosted
# runner or another deploy path.
resource "scaleway_k8s_acl" "main" {
  cluster_id = scaleway_k8s_cluster.main.id

  acl_rules {
    ip          = "${scaleway_vpc_public_gateway_ip.main.address}/32"
    description = "besync ${var.environment} node egress (public gateway)"
  }

  dynamic "acl_rules" {
    for_each = toset(var.k8s_api_allowed_cidrs)

    content {
      ip          = acl_rules.value
      description = "besync ${var.environment}"
    }
  }
}
