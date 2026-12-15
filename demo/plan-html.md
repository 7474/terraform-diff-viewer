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
> - `-/+` `aws_instance.bastion` is tainted, so it must be replaced
> - `-` `aws_instance.worker[2]` will be destroyed
> - `+/-` `aws_lb_target_group.app` must be replaced
> - `-` `module.legacy_cache.aws_elasticache_cluster.this` will be destroyed

### Resource changes

<details><summary><code>~</code> <code>aws_cloudfront_function.rewrite</code> will be updated in-place <sub>(3 changes)</sub></summary>

<table>
<thead><tr><th></th><th>Attribute</th><th>Before</th><th>After</th></tr></thead>
<tbody>
<tr><td>🟡</td><td><code>code</code></td><td colspan="2"><pre>+   if (request.headers.host &amp;&amp; request.headers.host.value === 'shop.example.com') {
+     return {
+       statusCode: 301,
+       statusDescription: 'Moved Permanently',
+       headers: { location: { value: 'https://www.shop.example.com' + uri } },
+     };
+   }
+ </pre></td></tr>
<tr><td>🟡</td><td><code>etag</code></td><td><code>"E3UN6WX5RRO2AG"</code></td><td><i>(known after apply)</i></td></tr>
<tr><td>⚪</td><td><code>id</code></td><td colspan="2"><code>"shop-rewrite"</code></td></tr>
<tr><td>🟡</td><td><code>live_stage_etag</code></td><td><code>"E3UN6WX5RRO2AG"</code></td><td><i>(known after apply)</i></td></tr>
<tr><td>⚪</td><td><code>name</code></td><td colspan="2"><code>"shop-rewrite"</code></td></tr>
</tbody>
</table>

<sub>6 unchanged attributes hidden</sub>

</details>

<details><summary><code>-</code> <code>aws_cloudwatch_log_group.batch</code> will be destroyed</summary>

<p>ℹ️ because aws_cloudwatch_log_group.batch is not in configuration</p>

<table>
<thead><tr><th></th><th>Attribute</th><th>Value</th></tr></thead>
<tbody>
<tr><td>🔴</td><td><code>arn</code></td><td><code>"arn:aws:logs:ap-northeast-1:123456789012:log-group:/shop/batch"</code></td></tr>
<tr><td>🔴</td><td><code>id</code></td><td><code>"/shop/batch"</code></td></tr>
<tr><td>🔴</td><td><code>name</code></td><td><code>"/shop/batch"</code></td></tr>
</tbody>
</table>

<sub>9 other attributes hidden</sub>

</details>

<details><summary><code>~</code> <code>aws_db_instance.main</code> will be updated in-place <sub>(5 changes)</sub></summary>

<table>
<thead><tr><th></th><th>Attribute</th><th>Before</th><th>After</th></tr></thead>
<tbody>
<tr><td>🟡</td><td><code>backup_retention_period</code></td><td><code>3</code></td><td><code>14</code></td></tr>
<tr><td>🟡</td><td><code>engine_version</code></td><td><code>"16.<b>8</b>"</code></td><td><code>"16.<b>9</b>"</code></td></tr>
<tr><td>🟡</td><td><code>engine_version_actual</code></td><td><code>"16.8"</code></td><td><i>(known after apply)</i></td></tr>
<tr><td>⚪</td><td><code>id</code></td><td colspan="2"><code>"db-ABCDEFGHIJKLMNOPQRSTUVWXY"</code></td></tr>
<tr><td>🟡</td><td><code>instance_class</code></td><td><code>"db.<b>t4</b>g.large"</code></td><td><code>"db.<b>r7</b>g.large"</code></td></tr>
<tr><td>🟡</td><td><code>password</code></td><td><i>(sensitive value)</i></td><td><i>(sensitive value)</i></td></tr>
<tr><td>⚪</td><td><code>tags</code></td><td colspan="2"><code>{ Name = "shop-prod" }</code></td></tr>
</tbody>
</table>

<sub>37 unchanged attributes hidden</sub>

</details>

<details><summary><code>~</code> <code>aws_ecs_service.app</code> will be updated in-place <sub>(3 changes)</sub></summary>

<table>
<thead><tr><th></th><th>Attribute</th><th>Before</th><th>After</th></tr></thead>
<tbody>
<tr><td>🟡</td><td><code>desired_count</code></td><td><code>2</code></td><td><code>3</code></td></tr>
<tr><td>⚪</td><td><code>id</code></td><td colspan="2"><code>"arn:aws:ecs:ap-northeast-1:123456789012:service/shop-prod/shop-app"</code></td></tr>
<tr><td>🟡</td><td><code>load_balancer[0].target_group_arn</code></td><td><code>"arn:aws:elasticloadbalancing:ap-northeast-1:123456789012:targetgroup/shop-app-20250310/6d0ecf831eec9f09"</code></td><td><i>(known after apply)</i></td></tr>
<tr><td>⚪</td><td><code>name</code></td><td colspan="2"><code>"shop-app"</code></td></tr>
<tr><td>⚪</td><td><code>tags</code></td><td colspan="2"><code>{}</code></td></tr>
<tr><td>🟡</td><td><code>task_definition</code></td><td><code>"arn:aws:ecs:ap-northeast-1:123456789012:task-definition/shop-app:41"</code></td><td><i>(known after apply)</i></td></tr>
</tbody>
</table>

<sub>24 unchanged attributes hidden</sub>

</details>

<details><summary><code>-/+</code> <code>aws_ecs_task_definition.app</code> must be replaced <sub>(6 changes)</sub></summary>

<p>ℹ️ destroy and then create replacement</p>

<table>
<thead><tr><th></th><th>Attribute</th><th>Before</th><th>After</th></tr></thead>
<tbody>
<tr><td>🟡</td><td><code>arn</code></td><td><code>"arn:aws:ecs:ap-northeast-1:123456789012:task-definition/shop-app:41"</code></td><td><i>(known after apply)</i></td></tr>
<tr><td>🟢</td><td><code>container_definitions[0].environment[0]</code><br><b>⚠️ forces replacement</b></td><td></td><td><code>{ "name" = "FEATURE_NEW_CHECKOUT", "value" = "true" }</code></td></tr>
<tr><td>🟡</td><td><code>container_definitions[0].image</code><br><b>⚠️ forces replacement</b></td><td><code>"123456789012.dkr.ecr.ap-northeast-1.amazonaws.com/shop-app:v1.4<b>1</b>.0"</code></td><td><code>"123456789012.dkr.ecr.ap-northeast-1.amazonaws.com/shop-app:v1.4<b>2</b>.0"</code></td></tr>
<tr><td>🟡</td><td><code>container_definitions[0].memoryReservation</code><br><b>⚠️ forces replacement</b></td><td><code>512</code></td><td><code>768</code></td></tr>
<tr><td>🟡</td><td><code>id</code></td><td><code>"shop-app"</code></td><td><i>(known after apply)</i></td></tr>
<tr><td>🟡</td><td><code>revision</code></td><td><code>41</code></td><td><i>(known after apply)</i></td></tr>
<tr><td>⚪</td><td><code>tags</code></td><td colspan="2"><code>{}</code></td></tr>
</tbody>
</table>

<sub>31 unchanged attributes hidden</sub>

</details>

<details><summary><code>·</code> <code>aws_iam_role.github_actions</code> will be imported</summary>

<table>
<thead><tr><th></th><th>Attribute</th><th>Before</th><th>After</th></tr></thead>
<tbody>
<tr><td>⚪</td><td><code>id</code></td><td colspan="2"><code>"github-actions-deploy"</code></td></tr>
<tr><td>⚪</td><td><code>name</code></td><td colspan="2"><code>"github-actions-deploy"</code></td></tr>
<tr><td>⚪</td><td><code>tags</code></td><td colspan="2"><code>{}</code></td></tr>
</tbody>
</table>

<sub>12 unchanged attributes hidden</sub>

</details>

<details><summary><code>~</code> <code>aws_iam_role_policy.uploads</code> will be updated in-place <sub>(3 changes)</sub></summary>

<table>
<thead><tr><th></th><th>Attribute</th><th>Before</th><th>After</th></tr></thead>
<tbody>
<tr><td>⚪</td><td><code>id</code></td><td colspan="2"><code>"shop-app:uploads"</code></td></tr>
<tr><td>⚪</td><td><code>name</code></td><td colspan="2"><code>"uploads"</code></td></tr>
<tr><td>🟢</td><td><code>policy.Statement[1].Action[0]</code></td><td></td><td><code>"s3:DeleteObject"</code></td></tr>
<tr><td>🟡</td><td><code>policy.Statement[1].Resource</code></td><td><code>"arn:aws:s3:::shop-prod-uploads/*"</code></td><td><code>["arn:aws:s3:::shop-prod-uploads/*", "arn:aws:s3:::shop-prod-thumbnails/*"]</code></td></tr>
</tbody>
</table>

<sub>8 unchanged attributes hidden</sub>

</details>

<details><summary><code>-/+</code> <code>aws_instance.bastion</code> is tainted, so it must be replaced <sub>(15 changes)</sub></summary>

<p>ℹ️ destroy and then create replacement</p>

<table>
<thead><tr><th></th><th>Attribute</th><th>Before</th><th>After</th></tr></thead>
<tbody>
<tr><td>🟡</td><td><code>arn</code></td><td><code>"arn:aws:ec2:ap-northeast-1:123456789012:instance/i-0b9a8c7d6e5f40312"</code></td><td><i>(known after apply)</i></td></tr>
<tr><td>🟡</td><td><code>id</code></td><td><code>"i-0b9a8c7d6e5f40312"</code></td><td><i>(known after apply)</i></td></tr>
<tr><td>🟡</td><td><code>instance_state</code></td><td><code>"running"</code></td><td><i>(known after apply)</i></td></tr>
<tr><td>🟢</td><td><code>ipv6_addresses</code></td><td></td><td><i>(known after apply)</i></td></tr>
<tr><td>🟢</td><td><code>outpost_arn</code></td><td></td><td><i>(known after apply)</i></td></tr>
<tr><td>🟢</td><td><code>password_data</code></td><td></td><td><i>(known after apply)</i></td></tr>
<tr><td>🟢</td><td><code>placement_group</code></td><td></td><td><i>(known after apply)</i></td></tr>
<tr><td>🟡</td><td><code>primary_network_interface_id</code></td><td><code>"eni-0a9b8c7d6e5f40311"</code></td><td><i>(known after apply)</i></td></tr>
<tr><td>🟡</td><td><code>private_dns</code></td><td><code>"ip-10-20-1-15.ap-northeast-1.compute.internal"</code></td><td><i>(known after apply)</i></td></tr>
<tr><td>🟡</td><td><code>private_ip</code></td><td><code>"10.20.1.15"</code></td><td><i>(known after apply)</i></td></tr>
<tr><td>🟡</td><td><code>public_dns</code></td><td><code>"ec2-198-51-100-24.ap-northeast-1.compute.amazonaws.com"</code></td><td><i>(known after apply)</i></td></tr>
<tr><td>🟡</td><td><code>public_ip</code></td><td><code>"198.51.100.24"</code></td><td><i>(known after apply)</i></td></tr>
<tr><td>🟡</td><td><code>root_block_device[0].volume_id</code></td><td><code>"vol-0fedcba9876543210"</code></td><td><i>(known after apply)</i></td></tr>
<tr><td>🟢</td><td><code>secondary_private_ips</code></td><td></td><td><i>(known after apply)</i></td></tr>
<tr><td>🟢</td><td><code>security_groups</code></td><td></td><td><i>(known after apply)</i></td></tr>
<tr><td>⚪</td><td><code>tags</code></td><td colspan="2"><code>{ Name = "shop-bastion" }</code></td></tr>
</tbody>
</table>

<sub>36 unchanged attributes hidden</sub>

</details>

<details><summary><code>~</code> <code>aws_instance.web</code> will be updated in-place <sub>(5 changes)</sub></summary>

<table>
<thead><tr><th></th><th>Attribute</th><th>Before</th><th>After</th></tr></thead>
<tbody>
<tr><td>⚪</td><td><code>id</code></td><td colspan="2"><code>"i-0a1b2c3d4e5f60718"</code></td></tr>
<tr><td>🟡</td><td><code>instance_type</code></td><td><code>"t3.<b>medium</b>"</code></td><td><code>"t3.<b>large</b>"</code></td></tr>
<tr><td>🟡</td><td><code>metadata_options[0].http_tokens</code></td><td><code>"optional"</code></td><td><code>"required"</code></td></tr>
<tr><td>🟡</td><td><code>root_block_device[0].volume_size</code></td><td><code>20</code></td><td><code>40</code></td></tr>
<tr><td>🟢</td><td><code>tags.Backup</code></td><td></td><td><code>"daily"</code></td></tr>
<tr><td>🟢</td><td><code>tags_all.Backup</code></td><td></td><td><code>"daily"</code></td></tr>
</tbody>
</table>

<sub>49 unchanged attributes hidden</sub>

</details>

<details><summary><code>-</code> <code>aws_instance.worker[2]</code> will be destroyed</summary>

<p>ℹ️ because index [2] is out of range for count</p>

<table>
<thead><tr><th></th><th>Attribute</th><th>Value</th></tr></thead>
<tbody>
<tr><td>🔴</td><td><code>arn</code></td><td><code>"arn:aws:ec2:ap-northeast-1:123456789012:instance/i-0c1d2e3f4a5b60729"</code></td></tr>
<tr><td>🔴</td><td><code>id</code></td><td><code>"i-0c1d2e3f4a5b60729"</code></td></tr>
</tbody>
</table>

<sub>34 other attributes hidden</sub>

</details>

<details><summary><code>~</code> <code>aws_lambda_function.thumbnail</code> will be updated in-place <sub>(9 changes)</sub></summary>

<table>
<thead><tr><th></th><th>Attribute</th><th>Before</th><th>After</th></tr></thead>
<tbody>
<tr><td>🟡</td><td><code>code_sha256</code></td><td><code>"pX4x0xU3nUoJk2bKZ0lTn3D9d7xY0YqC0YH0eV2xw8E="</code></td><td><i>(known after apply)</i></td></tr>
<tr><td>🟡</td><td><code>environment[0].variables.LOG_LEVEL</code></td><td><code>"info"</code></td><td><code>"warn"</code></td></tr>
<tr><td>🟡</td><td><code>environment[0].variables.MAX_WIDTH</code></td><td><code>"<b>8</b>00"</code></td><td><code>"<b>12</b>00"</code></td></tr>
<tr><td>⚪</td><td><code>id</code></td><td colspan="2"><code>"shop-thumbnail"</code></td></tr>
<tr><td>🟡</td><td><code>last_modified</code></td><td><code>"2026-11-20T02:14:09.000+0000"</code></td><td><i>(known after apply)</i></td></tr>
<tr><td>🟡</td><td><code>memory_size</code></td><td><code>512</code></td><td><code>1024</code></td></tr>
<tr><td>🟡</td><td><code>qualified_arn</code></td><td><code>"arn:aws:lambda:ap-northeast-1:123456789012:function:shop-thumbnail:$LATEST"</code></td><td><i>(known after apply)</i></td></tr>
<tr><td>🟡</td><td><code>source_code_hash</code></td><td><code>"pX4x0xU3nUoJk2bKZ0lTn3D9d7xY0YqC0YH0eV2xw8E="</code></td><td><code>"Qm9vdHN0cmFwX2hhc2hfY2hhbmdlZF9mb3JfZGVtbz0="</code></td></tr>
<tr><td>🟡</td><td><code>source_code_size</code></td><td><code>1834201</code></td><td><i>(known after apply)</i></td></tr>
<tr><td>⚪</td><td><code>tags</code></td><td colspan="2"><code>{}</code></td></tr>
<tr><td>🟡</td><td><code>version</code></td><td><code>"$LATEST"</code></td><td><i>(known after apply)</i></td></tr>
</tbody>
</table>

<sub>22 unchanged attributes hidden</sub>

</details>

<details><summary><code>+/-</code> <code>aws_lb_target_group.app</code> must be replaced <sub>(8 changes)</sub></summary>

<p>ℹ️ create replacement and then destroy</p>

<table>
<thead><tr><th></th><th>Attribute</th><th>Before</th><th>After</th></tr></thead>
<tbody>
<tr><td>🟡</td><td><code>arn</code></td><td><code>"arn:aws:elasticloadbalancing:ap-northeast-1:123456789012:targetgroup/shop-app-20250310/6d0ecf831eec9f09"</code></td><td><i>(known after apply)</i></td></tr>
<tr><td>🟡</td><td><code>arn_suffix</code></td><td><code>"targetgroup/shop-app-20250310/6d0ecf831eec9f09"</code></td><td><i>(known after apply)</i></td></tr>
<tr><td>🟡</td><td><code>health_check[0].interval</code></td><td><code>30</code></td><td><code>15</code></td></tr>
<tr><td>🟡</td><td><code>health_check[0].path</code></td><td><code>"/health"</code></td><td><code>"/health<b>z</b>"</code></td></tr>
<tr><td>🟡</td><td><code>id</code></td><td><code>"arn:aws:elasticloadbalancing:ap-northeast-1:123456789012:targetgroup/shop-app-20250310/6d0ecf831eec9f09"</code></td><td><i>(known after apply)</i></td></tr>
<tr><td>🟡</td><td><code>load_balancer_arns</code></td><td><code>["arn:aws:elasticloadbalancing:ap-northeast-1:123456789012:loadbalancer/app/shop-prod/50dc6c495c0c9188"]</code></td><td><i>(known after apply)</i></td></tr>
<tr><td>🟡</td><td><code>name</code></td><td><code>"shop-app-20250310"</code></td><td><i>(known after apply)</i></td></tr>
<tr><td>🟡</td><td><code>port</code><br><b>⚠️ forces replacement</b></td><td><code>8080</code></td><td><code>3000</code></td></tr>
<tr><td>⚪</td><td><code>tags</code></td><td colspan="2"><code>{}</code></td></tr>
</tbody>
</table>

<sub>21 unchanged attributes hidden</sub>

</details>

<details><summary><code>·</code> <code>aws_route53_record.web</code> has moved to aws_route53_record.www</summary>

<table>
<thead><tr><th></th><th>Attribute</th><th>Before</th><th>After</th></tr></thead>
<tbody>
<tr><td>⚪</td><td><code>id</code></td><td colspan="2"><code>"Z0123456789ABCDEFGHIJ_www.shop.example.com_A"</code></td></tr>
<tr><td>⚪</td><td><code>name</code></td><td colspan="2"><code>"www.shop.example.com"</code></td></tr>
</tbody>
</table>

<sub>15 unchanged attributes hidden</sub>

</details>

<details><summary><code>+</code> <code>aws_s3_bucket.assets</code> will be created</summary>

<table>
<thead><tr><th></th><th>Attribute</th><th>Value</th></tr></thead>
<tbody>
<tr><td>🟢</td><td><code>acceleration_status</code></td><td><i>(known after apply)</i></td></tr>
<tr><td>🟢</td><td><code>acl</code></td><td><i>(known after apply)</i></td></tr>
<tr><td>🟢</td><td><code>arn</code></td><td><i>(known after apply)</i></td></tr>
<tr><td>🟢</td><td><code>bucket</code></td><td><code>"shop-prod-assets"</code></td></tr>
<tr><td>🟢</td><td><code>bucket_domain_name</code></td><td><i>(known after apply)</i></td></tr>
<tr><td>🟢</td><td><code>bucket_prefix</code></td><td><i>(known after apply)</i></td></tr>
<tr><td>🟢</td><td><code>bucket_region</code></td><td><i>(known after apply)</i></td></tr>
<tr><td>🟢</td><td><code>bucket_regional_domain_name</code></td><td><i>(known after apply)</i></td></tr>
<tr><td>🟢</td><td><code>cors_rule</code></td><td><i>(known after apply)</i></td></tr>
<tr><td>🟢</td><td><code>force_destroy</code></td><td><code>false</code></td></tr>
<tr><td>🟢</td><td><code>grant</code></td><td><i>(known after apply)</i></td></tr>
<tr><td>🟢</td><td><code>hosted_zone_id</code></td><td><i>(known after apply)</i></td></tr>
<tr><td>🟢</td><td><code>id</code></td><td><i>(known after apply)</i></td></tr>
<tr><td>🟢</td><td><code>lifecycle_rule</code></td><td><i>(known after apply)</i></td></tr>
<tr><td>🟢</td><td><code>logging</code></td><td><i>(known after apply)</i></td></tr>
<tr><td>🟢</td><td><code>object_lock_configuration</code></td><td><i>(known after apply)</i></td></tr>
<tr><td>🟢</td><td><code>object_lock_enabled</code></td><td><code>false</code></td></tr>
<tr><td>🟢</td><td><code>policy</code></td><td><i>(known after apply)</i></td></tr>
<tr><td>🟢</td><td><code>region</code></td><td><code>"ap-northeast-1"</code></td></tr>
<tr><td>🟢</td><td><code>replication_configuration</code></td><td><i>(known after apply)</i></td></tr>
<tr><td>🟢</td><td><code>request_payer</code></td><td><i>(known after apply)</i></td></tr>
<tr><td>🟢</td><td><code>server_side_encryption_configuration</code></td><td><i>(known after apply)</i></td></tr>
<tr><td>🟢</td><td><code>tags</code></td><td><code>{ Name = "shop-prod-assets" }</code></td></tr>
<tr><td>🟢</td><td><code>tags_all</code></td><td><code>{ Env = "prod", ManagedBy = "terraform", Service = "shop", Name = "shop-prod-assets" }</code></td></tr>
<tr><td>🟢</td><td><code>versioning</code></td><td><i>(known after apply)</i></td></tr>
<tr><td>🟢</td><td><code>website</code></td><td><i>(known after apply)</i></td></tr>
<tr><td>🟢</td><td><code>website_domain</code></td><td><i>(known after apply)</i></td></tr>
<tr><td>🟢</td><td><code>website_endpoint</code></td><td><i>(known after apply)</i></td></tr>
</tbody>
</table>

</details>

<details><summary><code>+</code> <code>aws_s3_bucket_public_access_block.assets</code> will be created</summary>

<table>
<thead><tr><th></th><th>Attribute</th><th>Value</th></tr></thead>
<tbody>
<tr><td>🟢</td><td><code>block_public_acls</code></td><td><code>true</code></td></tr>
<tr><td>🟢</td><td><code>block_public_policy</code></td><td><code>true</code></td></tr>
<tr><td>🟢</td><td><code>bucket</code></td><td><i>(known after apply)</i></td></tr>
<tr><td>🟢</td><td><code>id</code></td><td><i>(known after apply)</i></td></tr>
<tr><td>🟢</td><td><code>ignore_public_acls</code></td><td><code>true</code></td></tr>
<tr><td>🟢</td><td><code>region</code></td><td><code>"ap-northeast-1"</code></td></tr>
<tr><td>🟢</td><td><code>restrict_public_buckets</code></td><td><code>true</code></td></tr>
</tbody>
</table>

</details>

<details><summary><code>+</code> <code>aws_s3_bucket_versioning.assets</code> will be created</summary>

<table>
<thead><tr><th></th><th>Attribute</th><th>Value</th></tr></thead>
<tbody>
<tr><td>🟢</td><td><code>bucket</code></td><td><i>(known after apply)</i></td></tr>
<tr><td>🟢</td><td><code>id</code></td><td><i>(known after apply)</i></td></tr>
<tr><td>🟢</td><td><code>region</code></td><td><code>"ap-northeast-1"</code></td></tr>
<tr><td>🟢</td><td><code>versioning_configuration</code></td><td><code>[{ status = "Enabled", mfa_delete = (known after apply) }]</code></td></tr>
</tbody>
</table>

</details>

<details><summary><code>~</code> <code>aws_security_group.web</code> will be updated in-place <sub>(2 changes)</sub></summary>

<table>
<thead><tr><th></th><th>Attribute</th><th>Before</th><th>After</th></tr></thead>
<tbody>
<tr><td>⚪</td><td><code>id</code></td><td colspan="2"><code>"sg-0123abcd4567ef890"</code></td></tr>
<tr><td>🔴</td><td><code>ingress[0]</code></td><td><code>{ cidr_blocks = ["203.0.113.0/24"], description = "SSH from office", from_port = 22, ipv6_cidr_blocks = [], prefix_list_ids = [], protocol = "tcp", security_groups = [], self = false, to_port = 22 }</code></td><td></td></tr>
<tr><td>🟢</td><td><code>ingress[1]</code></td><td></td><td><code>{ cidr_blocks = [], description = "HTTPS (IPv6)", from_port = 443, ipv6_cidr_blocks = ["::/0"], prefix_list_ids = [], protocol = "tcp", security_groups = [], self = false, to_port = 443 }</code></td></tr>
<tr><td>⚪</td><td><code>name</code></td><td colspan="2"><code>"shop-web"</code></td></tr>
<tr><td>⚪</td><td><code>tags</code></td><td colspan="2"><code>{ Name = "shop-web" }</code></td></tr>
</tbody>
</table>

<sub>11 unchanged attributes hidden</sub>

</details>

<details><summary><code>.</code> <code>aws_ssm_parameter.legacy_api_key</code> will no longer be managed by Terraform, but will not be destroyed</summary>

<table>
<thead><tr><th></th><th>Attribute</th><th>Before</th><th>After</th></tr></thead>
<tbody>
<tr><td>⚪</td><td><code>id</code></td><td colspan="2"><code>"/shop/prod/legacy-api-key"</code></td></tr>
<tr><td>⚪</td><td><code>name</code></td><td colspan="2"><code>"/shop/prod/legacy-api-key"</code></td></tr>
<tr><td>⚪</td><td><code>tags</code></td><td colspan="2"><code>{}</code></td></tr>
</tbody>
</table>

<sub>11 unchanged attributes hidden</sub>

</details>

<details><summary><code>&lt;=</code> <code>data.aws_iam_policy_document.assets_read</code> will be read during apply</summary>

<p>ℹ️ config refers to values not yet known</p>

<table>
<thead><tr><th></th><th>Attribute</th><th>Value</th></tr></thead>
<tbody>
<tr><td>🟢</td><td><code>id</code></td><td><i>(known after apply)</i></td></tr>
<tr><td>🟢</td><td><code>json</code></td><td><i>(known after apply)</i></td></tr>
<tr><td>🟢</td><td><code>minified_json</code></td><td><i>(known after apply)</i></td></tr>
<tr><td>🟢</td><td><code>statement</code></td><td><code>[{ actions = ["s3:GetObject"], condition = [], effect = "Allow", not_principals = [], principals = [{ identifiers = ["cloudfront.amazonaws.com"], type = "Service" }], sid = "CloudFrontRead", resources = (known after apply) }]</code></td></tr>
</tbody>
</table>

</details>

<details><summary><code>-</code> <code>module.legacy_cache.aws_elasticache_cluster.this</code> will be destroyed</summary>

<p>ℹ️ because module.legacy_cache is not in configuration</p>

<table>
<thead><tr><th></th><th>Attribute</th><th>Value</th></tr></thead>
<tbody>
<tr><td>🔴</td><td><code>arn</code></td><td><code>"arn:aws:elasticache:ap-northeast-1:123456789012:cluster:shop-session"</code></td></tr>
<tr><td>🔴</td><td><code>id</code></td><td><code>"shop-session"</code></td></tr>
</tbody>
</table>

<sub>16 other attributes hidden</sub>

</details>

<details><summary><code>+</code> <code>module.vpc.aws_route_table_association.private["ap-northeast-1d"]</code> will be created</summary>

<table>
<thead><tr><th></th><th>Attribute</th><th>Value</th></tr></thead>
<tbody>
<tr><td>🟢</td><td><code>id</code></td><td><i>(known after apply)</i></td></tr>
<tr><td>🟢</td><td><code>region</code></td><td><code>"ap-northeast-1"</code></td></tr>
<tr><td>🟢</td><td><code>route_table_id</code></td><td><code>"rtb-0abc1234def567890"</code></td></tr>
<tr><td>🟢</td><td><code>subnet_id</code></td><td><i>(known after apply)</i></td></tr>
</tbody>
</table>

</details>

<details><summary><code>+</code> <code>module.vpc.aws_subnet.private["ap-northeast-1d"]</code> will be created</summary>

<table>
<thead><tr><th></th><th>Attribute</th><th>Value</th></tr></thead>
<tbody>
<tr><td>🟢</td><td><code>arn</code></td><td><i>(known after apply)</i></td></tr>
<tr><td>🟢</td><td><code>assign_ipv6_address_on_creation</code></td><td><code>false</code></td></tr>
<tr><td>🟢</td><td><code>availability_zone</code></td><td><code>"ap-northeast-1d"</code></td></tr>
<tr><td>🟢</td><td><code>availability_zone_id</code></td><td><i>(known after apply)</i></td></tr>
<tr><td>🟢</td><td><code>cidr_block</code></td><td><code>"10.20.13.0/24"</code></td></tr>
<tr><td>🟢</td><td><code>enable_dns64</code></td><td><code>false</code></td></tr>
<tr><td>🟢</td><td><code>enable_resource_name_dns_a_record_on_launch</code></td><td><code>false</code></td></tr>
<tr><td>🟢</td><td><code>enable_resource_name_dns_aaaa_record_on_launch</code></td><td><code>false</code></td></tr>
<tr><td>🟢</td><td><code>id</code></td><td><i>(known after apply)</i></td></tr>
<tr><td>🟢</td><td><code>ipv6_cidr_block_association_id</code></td><td><i>(known after apply)</i></td></tr>
<tr><td>🟢</td><td><code>ipv6_native</code></td><td><code>false</code></td></tr>
<tr><td>🟢</td><td><code>map_public_ip_on_launch</code></td><td><code>false</code></td></tr>
<tr><td>🟢</td><td><code>owner_id</code></td><td><i>(known after apply)</i></td></tr>
<tr><td>🟢</td><td><code>private_dns_hostname_type_on_launch</code></td><td><i>(known after apply)</i></td></tr>
<tr><td>🟢</td><td><code>region</code></td><td><code>"ap-northeast-1"</code></td></tr>
<tr><td>🟢</td><td><code>tags</code></td><td><code>{ Name = "shop-prod-private-ap-northeast-1d", Tier = "private" }</code></td></tr>
<tr><td>🟢</td><td><code>tags_all</code></td><td><code>{ Env = "prod", ManagedBy = "terraform", Service = "shop", Name = "shop-prod-private-ap-northeast-1d", Tier = "private" }</code></td></tr>
<tr><td>🟢</td><td><code>vpc_id</code></td><td><code>"vpc-0123456789abcdef0"</code></td></tr>
</tbody>
</table>

</details>

### Changes to outputs

<table>
<thead><tr><th></th><th>Attribute</th><th>Before</th><th>After</th></tr></thead>
<tbody>
<tr><td>🟢</td><td><code>assets_bucket_arn</code></td><td></td><td><i>(known after apply)</i></td></tr>
<tr><td>🟡</td><td><code>bastion_public_ip</code></td><td><code>"198.51.100.24"</code></td><td><i>(known after apply)</i></td></tr>
<tr><td>🟡</td><td><code>database_url</code></td><td><i>(sensitive value)</i></td><td><i>(sensitive value)</i></td></tr>
<tr><td>🔴</td><td><code>worker_instance_ids[2]</code></td><td><code>"i-0c1d2e3f4a5b60729"</code></td><td></td></tr>
</tbody>
</table>

<sub>2 unchanged attributes hidden</sub>

<details><summary>Objects changed outside of Terraform (2)</summary>

Terraform detected these changes while refreshing state. They are not actions of this plan.

<p><code>aws_db_instance.main</code> has changed</p>

<table>
<thead><tr><th></th><th>Attribute</th><th>Before</th><th>After</th></tr></thead>
<tbody>
<tr><td>🟡</td><td><code>backup_retention_period</code></td><td><code>7</code></td><td><code>3</code></td></tr>
<tr><td>⚪</td><td><code>id</code></td><td colspan="2"><code>"db-ABCDEFGHIJKLMNOPQRSTUVWXY"</code></td></tr>
<tr><td>⚪</td><td><code>tags</code></td><td colspan="2"><code>{ Name = "shop-prod" }</code></td></tr>
</tbody>
</table>

<sub>41 unchanged attributes hidden</sub>

<p><code>aws_instance.web</code> has changed</p>

<table>
<thead><tr><th></th><th>Attribute</th><th>Before</th><th>After</th></tr></thead>
<tbody>
<tr><td>⚪</td><td><code>id</code></td><td colspan="2"><code>"i-0a1b2c3d4e5f60718"</code></td></tr>
<tr><td>⚪</td><td><code>tags</code></td><td colspan="2"><code>{ Name = "shop-web" }</code></td></tr>
<tr><td>🟢</td><td><code>tags_all.PatchGroup</code></td><td></td><td><code>"prod-linux"</code></td></tr>
</tbody>
</table>

<sub>37 unchanged attributes hidden</sub>

</details>
