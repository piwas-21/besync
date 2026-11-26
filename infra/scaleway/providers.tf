# Credentials are read from the environment, never from files in this repository:
#   SCW_ACCESS_KEY, SCW_SECRET_KEY and (or the project_id variable) SCW_DEFAULT_PROJECT_ID.
provider "scaleway" {
  region     = var.region
  zone       = var.zone
  project_id = var.project_id
}
