# Reserved public IP for the core-api load balancer. Reserving it here lets DNS point at it before
# the first deploy, and keeps the address when the Service (and its load balancer) is recreated.
# The Service refers to it through the scw-loadbalancer-ip-ids annotation in deploy/k8s/overlays
# (put the output `api_lb_ip_id` there, see docs/operations/DEPLOY.md).
resource "scaleway_lb_ip" "api" {
  zone = var.zone
  tags = local.tags
}
