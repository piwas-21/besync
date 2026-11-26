terraform {
  required_version = ">= 1.6.0"

  required_providers {
    scaleway = {
      source  = "scaleway/scaleway"
      version = "~> 2.0"
    }
  }

  # Remote state in a Scaleway Object Storage bucket, through the S3 backend. Every setting comes
  # from a backend config file that is NOT committed: copy backend.hcl.example to
  # backend.<environment>.hcl and run
  #   terraform init -backend-config=backend.<environment>.hcl
  backend "s3" {}
}
