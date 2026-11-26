# Private Container Registry namespace for the core-api, core-api-migrate and ai-service images.
# The deploy workflow pushes images tagged with the git commit SHA.
resource "scaleway_registry_namespace" "main" {
  name        = coalesce(var.registry_namespace_name, local.name)
  description = "BeSync ${var.environment} images"
  is_public   = false
}
