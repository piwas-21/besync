# No output carries a secret: no password, key, token or kubeconfig. Get the kubeconfig with
# `scw k8s kubeconfig get <cluster id>` instead of a Terraform output (it contains a credential).
# Host names and IDs are not secret, so none of these outputs is marked sensitive.

output "private_network_id" {
  description = "ID of the VPC private network."
  value       = scaleway_vpc_private_network.main.id
}

output "k8s_cluster_id" {
  description = "Kapsule cluster ID (GitHub variable SCW_K8S_CLUSTER_ID)."
  value       = scaleway_k8s_cluster.main.id
}

output "public_gateway_ip" {
  description = "Public IP that all node egress traffic leaves from. Allow-list it at third parties that filter by IP."
  value       = scaleway_vpc_public_gateway_ip.main.address
}

output "api_lb_ip_id" {
  description = "ID of the reserved load balancer IP. Use the UUID part (after the zone prefix) in the scw-loadbalancer-ip-ids annotation of the overlay. An ID, not a secret."
  value       = scaleway_lb_ip.api.id
}

output "api_lb_ip_address" {
  description = "Public address of the reserved load balancer IP. Point the API DNS record at it."
  value       = scaleway_lb_ip.api.ip_address
}

output "registry_namespace" {
  description = "Container Registry namespace name (GitHub variable SCW_REGISTRY_NAMESPACE)."
  value       = scaleway_registry_namespace.main.name
}

output "registry_endpoint" {
  description = "Registry endpoint including the namespace, for example rg.nl-ams.scw.cloud/<namespace>."
  value       = scaleway_registry_namespace.main.endpoint
}

output "database_instance_id" {
  description = "Managed PostgreSQL instance ID."
  value       = scaleway_rdb_instance.main.id
}

output "database_private_host" {
  description = "Private address of PostgreSQL (null until the instance reports it; read it from the console then)."
  value       = try(scaleway_rdb_instance.main.private_network[0].ip, null)
}

output "database_private_port" {
  description = "Port of the private PostgreSQL endpoint."
  value       = try(scaleway_rdb_instance.main.private_network[0].port, null)
}

output "database_url_template" {
  description = "Shape of the DATABASE_URL secret. Fill the placeholders by hand; the real value goes only into Secret Manager."
  value       = "postgresql://${var.db_admin_user}:<URL-ENCODED-PASSWORD>@<database_private_host>:<database_private_port>/${var.db_name}?schema=public"
}

output "redis_cluster_id" {
  description = "Managed Redis cluster ID."
  value       = scaleway_redis_cluster.main.id
}

output "redis_private_network" {
  description = "Private network attachment of Redis (ID, service IPs, endpoint ID). Take the private address for REDIS_URL from here or from the console."
  value       = scaleway_redis_cluster.main.private_network
}

output "secret_names" {
  description = "Secret Manager secrets created without values. Add a first version to each one you use."
  value       = sort(concat([for secret in scaleway_secret.core_api : secret.name], [scaleway_secret.registry_pull.name]))
}

output "secret_reader_application_id" {
  description = "IAM application for External Secrets Operator. Create its API key by hand."
  value       = scaleway_iam_application.secret_reader.id
}

output "registry_puller_application_id" {
  description = "IAM application with read-only registry access. Create its API key by hand and store the secret key in the Secret Manager secret registry-pull-secret-key."
  value       = scaleway_iam_application.registry_puller.id
}

output "deployer_application_id" {
  description = "IAM application for the GitHub Actions deploy. Create its API key by hand."
  value       = scaleway_iam_application.deployer.id
}
