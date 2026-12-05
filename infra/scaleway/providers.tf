# Credentials are read from the environment, never from files in this repository:
#   SCW_ACCESS_KEY and SCW_SECRET_KEY. The Project comes from the project_id variable.
provider "scaleway" {
  region     = var.region
  zone       = var.zone
  project_id = var.project_id
}
