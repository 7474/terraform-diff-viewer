terraform {
  required_providers {
    cloudinit = { source = "hashicorp/cloudinit" }
    random    = { source = "hashicorp/random" }
  }
}
variable "v2" {
  type    = bool
  default = true
}
locals {
  script = var.v2 ? "#!/bin/bash\nset -eu\nyum install -y nginx\nsystemctl enable --now nginx\necho ok > /tmp/ready\n" : "#!/bin/bash\nset -eu\nyum install -y httpd\necho ok > /tmp/ready\n"
  policy = {
    Version = "2012-10-17"
    Statement = [{ Effect = "Allow", Action = var.v2 ? ["s3:GetObject", "s3:PutObject"] : ["s3:GetObject"], Resource = "arn:aws:s3:::example/*" }]
  }
}
resource "terraform_data" "app" {
  input = {
    name      = "web"
    instances = var.v2 ? 3 : 2
    tags      = var.v2 ? { Env = "prod", Team = "platform" } : { Env = "prod" }
    zones     = var.v2 ? ["a", "c", "d"] : ["a", "c"]
    script    = local.script
    policy    = jsonencode(local.policy)
  }
}
resource "random_password" "db" {
  length  = var.v2 ? 24 : 16
  special = false
}
resource "random_id" "suffix" {
  byte_length = 4
  keepers     = { version = var.v2 ? "2" : "1" }
}
resource "terraform_data" "worker" {
  count = var.v2 ? 1 : 2
  input = "worker-${count.index}"
}
resource "terraform_data" "legacy" {
  count = var.v2 ? 0 : 1
  input = "legacy"
}
resource "terraform_data" "moved_one" {
  input = "same"
}
data "cloudinit_config" "boot" {
  gzip          = false
  base64_encode = false
  part {
    content_type = "text/x-shellscript"
    content      = local.script
  }
  part {
    content_type = "text/cloud-config"
    content      = var.v2 ? "packages: [nginx]\n# ${random_id.suffix.hex}\n" : "packages: [httpd]\n"
  }
}
resource "terraform_data" "boot" {
  input = data.cloudinit_config.boot.rendered
}
output "suffix" { value = random_id.suffix.hex }
output "password" {
  value     = random_password.db.result
  sensitive = true
}
output "zones" { value = terraform_data.app.input.zones }

moved {
  from = terraform_data.renamed
  to   = terraform_data.moved_one
}
resource "terraform_data" "new" {
  input = { id = random_id.suffix.hex, enabled = true }
}

resource "terraform_data" "migrate" {
  count = var.v2 ? 1 : 0
  input = terraform_data.app.output.name
  provisioner "local-exec" {
    command = "echo 'running migration'; sleep 1; echo 'ERROR: relation \"users\" already exists' >&2; exit 1"
  }
}
resource "terraform_data" "after_migrate" {
  count      = var.v2 ? 1 : 0
  input      = "ready"
  depends_on = [terraform_data.migrate]
}
resource "terraform_data" "warmup" {
  count = var.v2 ? 1 : 0
  input = "cache"
  provisioner "local-exec" {
    command = "sleep 11"
  }
}
