## Terraform plan

**Plan: 1 to import, 8 to add, 7 to change, 6 to destroy, 1 to forget.**

| Create | Update | Destroy | Replace | Import | Move | Forget | Read |
|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|
| 8 | 7 | 6 | 3 | 1 | 1 | 1 | 1 |

> [!WARNING]
> **6 resources will be destroyed or replaced**
>
> - `-` `aws_cloudwatch_log_group.batch` will be destroyed
> - `-/+` `aws_ecs_task_definition.app` must be replaced
> - `-/+` `aws_instance.bastion` is tainted, so must be replaced
> - `-` `aws_instance.worker[2]` will be destroyed
> - `+/-` `aws_lb_target_group.app` must be replaced
> - `-` `module.legacy_cache.aws_elasticache_cluster.this` will be destroyed

### Resource changes

<details><summary><code>~</code> <code>aws_cloudfront_function.rewrite</code> will be updated in-place <sub>(3 changes)</sub></summary>

```diff
   # aws_cloudfront_function.rewrite will be updated in-place
!  ~ resource "aws_cloudfront_function" "rewrite" {
!      ~ code                         = <<-EOT
             # (2 unchanged lines hidden)
               var uri = request.uri;

+          +   if (request.headers.host && request.headers.host.value === 'shop.example.com') {
+          +     return {
+          +       statusCode: 301,
+          +       statusDescription: 'Moved Permanently',
+          +       headers: { location: { value: 'https://www.shop.example.com' + uri } },
+          +     };
+          +   }
+          +
               if (uri.endsWith('/')) {
                 request.uri += 'index.html';
             # (6 unchanged lines hidden)
         EOT
!      ~ etag                         = "E3UN6WX5RRO2AG" -> (known after apply)
         id                           = "shop-rewrite"
!      ~ live_stage_etag              = "E3UN6WX5RRO2AG" -> (known after apply)
         name                         = "shop-rewrite"
         # (6 unchanged attributes hidden)
     }
```

</details>

<details><summary><code>-</code> <code>aws_cloudwatch_log_group.batch</code> will be destroyed</summary>

```diff
   # aws_cloudwatch_log_group.batch will be destroyed
   # (because aws_cloudwatch_log_group.batch is not in configuration)
-  - resource "aws_cloudwatch_log_group" "batch" {
-      - arn                         = "arn:aws:logs:ap-northeast-1:123456789012:log-group:/shop/batch" -> null
-      - id                          = "/shop/batch" -> null
-      - name                        = "/shop/batch" -> null
         # (9 other attributes hidden)
     }
```

</details>

<details><summary><code>~</code> <code>aws_db_instance.main</code> will be updated in-place <sub>(5 changes)</sub></summary>

```diff
   # aws_db_instance.main will be updated in-place
!  ~ resource "aws_db_instance" "main" {
!      ~ backup_retention_period             = 3 -> 14
!      ~ engine_version                      = "16.8" -> "16.9"
!      ~ engine_version_actual               = "16.8" -> (known after apply)
         id                                  = "db-ABCDEFGHIJKLMNOPQRSTUVWXY"
!      ~ instance_class                      = "db.t4g.large" -> "db.r7g.large"
!      ~ password                            = (sensitive value)
         tags                                = {
             Name = "shop-prod"
         }
         # (37 unchanged attributes hidden)
     }
```

</details>

<details><summary><code>~</code> <code>aws_ecs_service.app</code> will be updated in-place <sub>(3 changes)</sub></summary>

```diff
   # aws_ecs_service.app will be updated in-place
!  ~ resource "aws_ecs_service" "app" {
!      ~ desired_count                      = 2 -> 3
         id                                 = "arn:aws:ecs:ap-northeast-1:123456789012:service/shop-prod/shop-app"
         name                               = "shop-app"
!      ~ task_definition                    = "arn:aws:ecs:ap-northeast-1:123456789012:task-definition/shop-app:41" -> (known after apply)
!      ~ load_balancer {
!          ~ target_group_arn = "arn:aws:elasticloadbalancing:ap-northeast-1:123456789012:targetgroup/shop-app-20250310/6d0ecf831eec9f09" -> (known after apply)
             # (3 unchanged attributes hidden)
         }
         # (19 unchanged attributes hidden)
         # (3 unchanged blocks hidden)
     }
```

</details>

<details><summary><code>-/+</code> <code>aws_ecs_task_definition.app</code> must be replaced <sub>(6 changes)</sub></summary>

```diff
   # aws_ecs_task_definition.app must be replaced
   # (destroy and then create replacement)
!-/+ resource "aws_ecs_task_definition" "app" {
!      ~ arn                      = "arn:aws:ecs:ap-northeast-1:123456789012:task-definition/shop-app:41" -> (known after apply)
!      ~ container_definitions    = jsonencode( # forces replacement
!          ~ [
!              ~ {
!                  ~ environment       = [
+                      + {
+                          + name  = "FEATURE_NEW_CHECKOUT"
+                          + value = "true"
                         },
                         {
                             name  = "NODE_ENV"
                             value = "production"
                         },
                         # (1 unchanged element hidden)
                     ]
!                  ~ image             = "123456789012.dkr.ecr.ap-northeast-1.amazonaws.com/shop-app:v1.41.0" -> "123456789012.dkr.ecr.ap-northeast-1.amazonaws.com/shop-app:v1.42.0"
!                  ~ memoryReservation = 512 -> 768
                     # (9 unchanged attributes hidden)
                 },
             ]
         )
!      ~ id                       = "shop-app" -> (known after apply)
!      ~ revision                 = 41 -> (known after apply)
         # (20 unchanged attributes hidden)
         # (1 unchanged block hidden)
     }
```

</details>

<details><summary><code>·</code> <code>aws_iam_role.github_actions</code> will be imported</summary>

```diff
   # aws_iam_role.github_actions will be imported
     resource "aws_iam_role" "github_actions" {
         id                    = "github-actions-deploy"
         name                  = "github-actions-deploy"
         # (13 unchanged attributes hidden)
     }
```

</details>

<details><summary><code>~</code> <code>aws_iam_role_policy.uploads</code> will be updated in-place <sub>(3 changes)</sub></summary>

```diff
   # aws_iam_role_policy.uploads will be updated in-place
!  ~ resource "aws_iam_role_policy" "uploads" {
         id          = "shop-app:uploads"
         name        = "uploads"
!      ~ policy      = jsonencode(
!          ~ {
!              ~ Statement = [
                     {
                         Action   = [
                             "s3:ListBucket",
                         ]
                         Effect   = "Allow"
                         Resource = "arn:aws:s3:::shop-prod-uploads"
                         Sid      = "List"
                     },
!                  ~ {
!                      ~ Action   = [
+                          + "s3:DeleteObject",
                             "s3:GetObject",
                             # (1 unchanged element hidden)
                         ]
!                      ~ Resource = "arn:aws:s3:::shop-prod-uploads/*" -> [
+                          + "arn:aws:s3:::shop-prod-uploads/*",
+                          + "arn:aws:s3:::shop-prod-thumbnails/*",
                         ]
                         # (2 unchanged attributes hidden)
                     },
                 ]
                 # (1 unchanged attribute hidden)
             }
         )
         # (2 unchanged attributes hidden)
     }
```

</details>

<details><summary><code>-/+</code> <code>aws_instance.bastion</code> is tainted, so must be replaced <sub>(15 changes)</sub></summary>

```diff
   # aws_instance.bastion is tainted, so must be replaced
   # (destroy and then create replacement)
!-/+ resource "aws_instance" "bastion" {
!      ~ arn                                  = "arn:aws:ec2:ap-northeast-1:123456789012:instance/i-0b9a8c7d6e5f40312" -> (known after apply)
!      ~ id                                   = "i-0b9a8c7d6e5f40312" -> (known after apply)
!      ~ instance_state                       = "running" -> (known after apply)
+      + ipv6_addresses                       = (known after apply)
+      + outpost_arn                          = (known after apply)
+      + password_data                        = (known after apply)
+      + placement_group                      = (known after apply)
!      ~ primary_network_interface_id         = "eni-0a9b8c7d6e5f40311" -> (known after apply)
!      ~ private_dns                          = "ip-10-20-1-15.ap-northeast-1.compute.internal" -> (known after apply)
!      ~ private_ip                           = "10.20.1.15" -> (known after apply)
!      ~ public_dns                           = "ec2-198-51-100-24.ap-northeast-1.compute.amazonaws.com" -> (known after apply)
!      ~ public_ip                            = "198.51.100.24" -> (known after apply)
+      + secondary_private_ips                = (known after apply)
+      + security_groups                      = (known after apply)
         tags                                 = {
             Name = "shop-bastion"
         }
!      ~ root_block_device {
!          ~ volume_id             = "vol-0fedcba9876543210" -> (known after apply)
             # (10 unchanged attributes hidden)
         }
         # (20 unchanged attributes hidden)
         # (6 unchanged blocks hidden)
     }
```

</details>

<details><summary><code>~</code> <code>aws_instance.web</code> will be updated in-place <sub>(5 changes)</sub></summary>

```diff
   # aws_instance.web will be updated in-place
!  ~ resource "aws_instance" "web" {
         id                                   = "i-0a1b2c3d4e5f60718"
!      ~ instance_type                        = "t3.medium" -> "t3.large"
!      ~ tags                                 = {
+          + Backup = "daily"
             # (1 unchanged attribute hidden)
         }
!      ~ tags_all                             = {
+          + Backup    = "daily"
             # (4 unchanged attributes hidden)
         }
!      ~ metadata_options {
!          ~ http_tokens                 = "optional" -> "required"
             # (4 unchanged attributes hidden)
         }
!      ~ root_block_device {
!          ~ volume_size           = 20 -> 40
             # (10 unchanged attributes hidden)
         }
         # (25 unchanged attributes hidden)
         # (5 unchanged blocks hidden)
     }
```

</details>

<details><summary><code>-</code> <code>aws_instance.worker[2]</code> will be destroyed</summary>

```diff
   # aws_instance.worker[2] will be destroyed
   # (because index [2] is out of range for count)
-  - resource "aws_instance" "worker" {
-      - arn                                  = "arn:aws:ec2:ap-northeast-1:123456789012:instance/i-0c1d2e3f4a5b60729" -> null
-      - id                                   = "i-0c1d2e3f4a5b60729" -> null
         # (27 other attributes hidden)
         # (7 other blocks hidden)
     }
```

</details>

<details><summary><code>~</code> <code>aws_lambda_function.thumbnail</code> will be updated in-place <sub>(9 changes)</sub></summary>

```diff
   # aws_lambda_function.thumbnail will be updated in-place
!  ~ resource "aws_lambda_function" "thumbnail" {
!      ~ code_sha256                    = "pX4x0xU3nUoJk2bKZ0lTn3D9d7xY0YqC0YH0eV2xw8E=" -> (known after apply)
         id                             = "shop-thumbnail"
!      ~ last_modified                  = "2026-11-20T02:14:09.000+0000" -> (known after apply)
!      ~ memory_size                    = 512 -> 1024
!      ~ qualified_arn                  = "arn:aws:lambda:ap-northeast-1:123456789012:function:shop-thumbnail:$LATEST" -> (known after apply)
!      ~ source_code_hash               = "pX4x0xU3nUoJk2bKZ0lTn3D9d7xY0YqC0YH0eV2xw8E=" -> "Qm9vdHN0cmFwX2hhc2hfY2hhbmdlZF9mb3JfZGVtbz0="
!      ~ source_code_size               = 1834201 -> (known after apply)
!      ~ version                        = "$LATEST" -> (known after apply)
!      ~ environment {
!          ~ variables = {
!              ~ LOG_LEVEL = "info" -> "warn"
!              ~ MAX_WIDTH = "800" -> "1200"
                 # (1 unchanged attribute hidden)
             }
         }
         # (19 unchanged attributes hidden)
         # (3 unchanged blocks hidden)
     }
```

</details>

<details><summary><code>+/-</code> <code>aws_lb_target_group.app</code> must be replaced <sub>(8 changes)</sub></summary>

```diff
   # aws_lb_target_group.app must be replaced
   # (create replacement and then destroy)
!+/- resource "aws_lb_target_group" "app" {
!      ~ arn                                = "arn:aws:elasticloadbalancing:ap-northeast-1:123456789012:targetgroup/shop-app-20250310/6d0ecf831eec9f09" -> (known after apply)
!      ~ arn_suffix                         = "targetgroup/shop-app-20250310/6d0ecf831eec9f09" -> (known after apply)
!      ~ id                                 = "arn:aws:elasticloadbalancing:ap-northeast-1:123456789012:targetgroup/shop-app-20250310/6d0ecf831eec9f09" -> (known after apply)
!      ~ load_balancer_arns                 = [
-          - "arn:aws:elasticloadbalancing:ap-northeast-1:123456789012:loadbalancer/app/shop-prod/50dc6c495c0c9188",
         ] -> (known after apply)
!      ~ name                               = "shop-app-20250310" -> (known after apply)
!      ~ port                               = 8080 -> 3000 # forces replacement
!      ~ health_check {
!          ~ interval            = 30 -> 15
!          ~ path                = "/health" -> "/healthz"
             # (7 unchanged attributes hidden)
         }
         # (14 unchanged attributes hidden)
         # (1 unchanged block hidden)
     }
```

</details>

<details><summary><code>·</code> <code>aws_route53_record.web</code> has moved to aws_route53_record.www</summary>

```diff
   # aws_route53_record.web has moved to aws_route53_record.www
     resource "aws_route53_record" "www" {
         id                               = "Z0123456789ABCDEFGHIJ_www.shop.example.com_A"
         name                             = "www.shop.example.com"
         alias {
             evaluate_target_health = true
             name                   = "shop-prod-1234567890.ap-northeast-1.elb.amazonaws.com"
             zone_id                = "Z14GRHDCWA56QT"
         }
         # (14 unchanged attributes hidden)
     }
```

</details>

<details><summary><code>+</code> <code>aws_s3_bucket.assets</code> will be created</summary>

```diff
   # aws_s3_bucket.assets will be created
+  + resource "aws_s3_bucket" "assets" {
+      + acceleration_status                  = (known after apply)
+      + acl                                  = (known after apply)
+      + arn                                  = (known after apply)
+      + bucket                               = "shop-prod-assets"
+      + bucket_domain_name                   = (known after apply)
+      + bucket_prefix                        = (known after apply)
+      + bucket_region                        = (known after apply)
+      + bucket_regional_domain_name          = (known after apply)
+      + cors_rule                            = (known after apply)
+      + force_destroy                        = false
+      + grant                                = (known after apply)
+      + hosted_zone_id                       = (known after apply)
+      + id                                   = (known after apply)
+      + lifecycle_rule                       = (known after apply)
+      + logging                              = (known after apply)
+      + object_lock_configuration            = (known after apply)
+      + object_lock_enabled                  = false
+      + policy                               = (known after apply)
+      + region                               = "ap-northeast-1"
+      + replication_configuration            = (known after apply)
+      + request_payer                        = (known after apply)
+      + server_side_encryption_configuration = (known after apply)
+      + tags                                 = {
+          + Name = "shop-prod-assets"
         }
+      + tags_all                             = {
+          + Env       = "prod"
+          + ManagedBy = "terraform"
+          + Name      = "shop-prod-assets"
+          + Service   = "shop"
         }
+      + versioning                           = (known after apply)
+      + website                              = (known after apply)
+      + website_domain                       = (known after apply)
+      + website_endpoint                     = (known after apply)
     }
```

</details>

<details><summary><code>+</code> <code>aws_s3_bucket_public_access_block.assets</code> will be created</summary>

```diff
   # aws_s3_bucket_public_access_block.assets will be created
+  + resource "aws_s3_bucket_public_access_block" "assets" {
+      + block_public_acls       = true
+      + block_public_policy     = true
+      + bucket                  = (known after apply)
+      + id                      = (known after apply)
+      + ignore_public_acls      = true
+      + region                  = "ap-northeast-1"
+      + restrict_public_buckets = true
     }
```

</details>

<details><summary><code>+</code> <code>aws_s3_bucket_versioning.assets</code> will be created</summary>

```diff
   # aws_s3_bucket_versioning.assets will be created
+  + resource "aws_s3_bucket_versioning" "assets" {
+      + bucket = (known after apply)
+      + id     = (known after apply)
+      + region = "ap-northeast-1"
+      + versioning_configuration {
+          + mfa_delete = (known after apply)
+          + status     = "Enabled"
         }
     }
```

</details>

<details><summary><code>~</code> <code>aws_security_group.web</code> will be updated in-place <sub>(2 changes)</sub></summary>

```diff
   # aws_security_group.web will be updated in-place
!  ~ resource "aws_security_group" "web" {
         id                     = "sg-0123abcd4567ef890"
         name                   = "shop-web"
         tags                   = {
             Name = "shop-web"
         }
-      - ingress {
-          - cidr_blocks      = [
-              - "203.0.113.0/24",
             ]
-          - description      = "SSH from office"
-          - from_port        = 22
-          - ipv6_cidr_blocks = []
-          - prefix_list_ids  = []
-          - protocol         = "tcp"
-          - security_groups  = []
-          - self             = false
-          - to_port          = 22
         }
+      + ingress {
+          + cidr_blocks      = []
+          + description      = "HTTPS (IPv6)"
+          + from_port        = 443
+          + ipv6_cidr_blocks = [
+              + "::/0",
             ]
+          + prefix_list_ids  = []
+          + protocol         = "tcp"
+          + security_groups  = []
+          + self             = false
+          + to_port          = 443
         }
         # (8 unchanged attributes hidden)
         # (3 unchanged blocks hidden)
     }
```

</details>

<details><summary><code>.</code> <code>aws_ssm_parameter.legacy_api_key</code> will no longer be managed by Terraform, but will not be destroyed</summary>

```diff
   # aws_ssm_parameter.legacy_api_key will no longer be managed by Terraform, but will not be destroyed
   . resource "aws_ssm_parameter" "legacy_api_key" {
         id              = "/shop/prod/legacy-api-key"
         name            = "/shop/prod/legacy-api-key"
         # (12 unchanged attributes hidden)
     }
```

</details>

<details><summary><code>&lt;=</code> <code>data.aws_iam_policy_document.assets_read</code> will be read during apply</summary>

```diff
   # data.aws_iam_policy_document.assets_read will be read during apply
   # (config refers to values not yet known)
  <= data "aws_iam_policy_document" "assets_read" {
+      + id            = (known after apply)
+      + json          = (known after apply)
+      + minified_json = (known after apply)
+      + statement {
+          + actions        = [
+              + "s3:GetObject",
             ]
+          + condition      = []
+          + effect         = "Allow"
+          + not_principals = []
+          + resources      = (known after apply)
+          + sid            = "CloudFrontRead"
+          + principals {
+              + identifiers = [
+                  + "cloudfront.amazonaws.com",
                 ]
+              + type        = "Service"
             }
         }
     }
```

</details>

<details><summary><code>-</code> <code>module.legacy_cache.aws_elasticache_cluster.this</code> will be destroyed</summary>

```diff
   # module.legacy_cache.aws_elasticache_cluster.this will be destroyed
   # (because module.legacy_cache is not in configuration)
-  - resource "aws_elasticache_cluster" "this" {
-      - arn                      = "arn:aws:elasticache:ap-northeast-1:123456789012:cluster:shop-session" -> null
-      - id                       = "shop-session" -> null
         # (15 other attributes hidden)
         # (1 other block hidden)
     }
```

</details>

<details><summary><code>+</code> <code>module.vpc.aws_route_table_association.private[&quot;ap-northeast-1d&quot;]</code> will be created</summary>

```diff
   # module.vpc.aws_route_table_association.private["ap-northeast-1d"] will be created
+  + resource "aws_route_table_association" "private" {
+      + id             = (known after apply)
+      + region         = "ap-northeast-1"
+      + route_table_id = "rtb-0abc1234def567890"
+      + subnet_id      = (known after apply)
     }
```

</details>

<details><summary><code>+</code> <code>module.vpc.aws_subnet.private[&quot;ap-northeast-1d&quot;]</code> will be created</summary>

```diff
   # module.vpc.aws_subnet.private["ap-northeast-1d"] will be created
+  + resource "aws_subnet" "private" {
+      + arn                                            = (known after apply)
+      + assign_ipv6_address_on_creation                = false
+      + availability_zone                              = "ap-northeast-1d"
+      + availability_zone_id                           = (known after apply)
+      + cidr_block                                     = "10.20.13.0/24"
+      + enable_dns64                                   = false
+      + enable_resource_name_dns_a_record_on_launch    = false
+      + enable_resource_name_dns_aaaa_record_on_launch = false
+      + id                                             = (known after apply)
+      + ipv6_cidr_block_association_id                 = (known after apply)
+      + ipv6_native                                    = false
+      + map_public_ip_on_launch                        = false
+      + owner_id                                       = (known after apply)
+      + private_dns_hostname_type_on_launch            = (known after apply)
+      + region                                         = "ap-northeast-1"
+      + tags                                           = {
+          + Name = "shop-prod-private-ap-northeast-1d"
+          + Tier = "private"
         }
+      + tags_all                                       = {
+          + Env       = "prod"
+          + ManagedBy = "terraform"
+          + Name      = "shop-prod-private-ap-northeast-1d"
+          + Service   = "shop"
+          + Tier      = "private"
         }
+      + vpc_id                                         = "vpc-0123456789abcdef0"
     }
```

</details>

### Changes to outputs

```diff
+  + assets_bucket_arn   = (known after apply)
!  ~ bastion_public_ip   = "198.51.100.24" -> (known after apply)
!  ~ database_url        = (sensitive value)
!  ~ worker_instance_ids = [
         # (1 unchanged element hidden)
         "i-0d1e2f3a4b5c60702",
-      - "i-0c1d2e3f4a5b60729",
     ]
```

<details><summary>Objects changed outside of Terraform (2)</summary>

Terraform detected these changes while refreshing state. They are not actions of this plan.

```diff
   # aws_db_instance.main has changed
!  ~ resource "aws_db_instance" "main" {
!      ~ backup_retention_period             = 7 -> 3
         id                                  = "db-ABCDEFGHIJKLMNOPQRSTUVWXY"
         tags                                = {
             Name = "shop-prod"
         }
         # (41 unchanged attributes hidden)
     }
```

```diff
   # aws_instance.web has changed
!  ~ resource "aws_instance" "web" {
         id                                   = "i-0a1b2c3d4e5f60718"
         tags                                 = {
             Name = "shop-web"
         }
!      ~ tags_all                             = {
+          + PatchGroup = "prod-linux"
             # (4 unchanged attributes hidden)
         }
         # (26 unchanged attributes hidden)
         # (7 unchanged blocks hidden)
     }
```

</details>
