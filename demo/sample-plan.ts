// Generates demo/terraform-plan.json: a sample `terraform show -json` plan of a
// production web service on AWS (hashicorp/aws v6). Values are fictitious
// (account 123456789012 and the 203.0.113.0/24 range are documentation values).
//
// prior_state and configuration are omitted because the viewer does not use them.
import { writeFileSync } from "node:fs";
import type { Change, JsonValue, ResourceChange } from "../src/types.ts";

// A resource or another object of the sample, to copy and edit.
type Obj = Record<string, JsonValue>;
type SampleChange = Change & { previous_address?: string; action_reason?: string; deposed?: string };
type SampleResource = ResourceChange & { provider_name: string; change: Change & { actions: string[] } };

const account = "123456789012";
const region = "ap-northeast-1";
const defaultTags = { Env: "prod", ManagedBy: "terraform", Service: "shop" };
const tagsAll = (tags: Record<string, string> = {}) => ({ ...defaultTags, ...tags });
const unknown = (...keys: string[]) => Object.fromEntries(keys.map((key) => [key, true]));
const empty = (value: JsonValue): JsonValue => JSON.parse(JSON.stringify(value, (_, v) => (v !== null && typeof v === "object" ? v : undefined)));

// Mirrors a value with {} / [] so that before_sensitive etc. have the usual shape.
function shape(value: JsonValue, marks: Obj = {}): Obj {
  const mirror = (v: JsonValue): JsonValue => (Array.isArray(v) ? v.map(mirror) :
    v !== null && typeof v === "object" ? Object.fromEntries(Object.entries(v)
      .filter(([, x]) => x !== null && typeof x === "object").map(([k, x]) => [k, mirror(x)])) : false);
  const result = value == null ? {} : mirror(value);
  return { ...result, ...marks };
}

function resource(address: string, { previous_address, action_reason, deposed, ...change }: SampleChange): SampleResource {
  const match = /^(?:(module\.[^.]+(?:\[[^\]]+\])?)\.)?(?:(data)\.)?([^.]+)\.([^.[]+)(?:\[(.+)\])?$/.exec(address);
  const [, moduleAddress, data, type, name, rawIndex] = match!;
  const entry: SampleResource = {
    address,
    ...(previous_address ? { previous_address } : {}),
    ...(moduleAddress ? { module_address: moduleAddress } : {}),
    mode: data ? "data" : "managed",
    type,
    name,
    ...(rawIndex !== undefined ? { index: JSON.parse(rawIndex) } : {}),
    provider_name: "registry.terraform.io/hashicorp/aws",
    ...(deposed ? { deposed } : {}),
    change: {
      actions: change.actions ?? [],
      before: change.before ?? null,
      after: change.after ?? null,
      after_unknown: change.after_unknown ?? {},
      before_sensitive: change.before_sensitive ?? (change.before == null ? false : shape(change.before)),
      after_sensitive: change.after_sensitive ?? (change.after == null ? false : shape(change.after)),
      ...(change.replace_paths ? { replace_paths: change.replace_paths } : {}),
      ...(change.importing ? { importing: change.importing } : {}),
    },
  };
  if (action_reason) entry.action_reason = action_reason;
  return entry;
}

const same = (before: JsonValue, after: JsonValue = before) => ({ before, after });

// --- Existing objects -------------------------------------------------------

const webInstance = {
  ami: "ami-0d52744d6551d851e",
  arn: `arn:aws:ec2:${region}:${account}:instance/i-0a1b2c3d4e5f60718`,
  associate_public_ip_address: false,
  availability_zone: "ap-northeast-1a",
  capacity_reservation_specification: [{ capacity_reservation_preference: "open", capacity_reservation_target: [] }],
  cpu_options: [{ amd_sev_snp: "", core_count: 1, threads_per_core: 2 }],
  credit_specification: [{ cpu_credits: "unlimited" }],
  disable_api_stop: false,
  disable_api_termination: true,
  ebs_block_device: [],
  ebs_optimized: true,
  enclave_options: [{ enabled: false }],
  get_password_data: false,
  hibernation: false,
  iam_instance_profile: "shop-web",
  id: "i-0a1b2c3d4e5f60718",
  instance_initiated_shutdown_behavior: "stop",
  instance_state: "running",
  instance_type: "t3.medium",
  key_name: "",
  maintenance_options: [{ auto_recovery: "default" }],
  metadata_options: [{
    http_endpoint: "enabled", http_protocol_ipv6: "disabled", http_put_response_hop_limit: 1,
    http_tokens: "optional", instance_metadata_tags: "disabled",
  }],
  monitoring: true,
  primary_network_interface_id: "eni-0f1e2d3c4b5a69788",
  private_dns: "ip-10-20-11-37.ap-northeast-1.compute.internal",
  private_ip: "10.20.11.37",
  public_ip: "",
  region,
  root_block_device: [{
    delete_on_termination: true, device_name: "/dev/xvda", encrypted: true, iops: 3000,
    kms_key_id: `arn:aws:kms:${region}:${account}:key/1f2e3d4c-5b6a-4789-8a0b-1c2d3e4f5a6b`,
    tags: {}, tags_all: {}, throughput: 125, volume_id: "vol-0123456789abcdef0", volume_size: 20, volume_type: "gp3",
  }],
  source_dest_check: true,
  subnet_id: "subnet-0aa11bb22cc33dd44",
  tags: { Name: "shop-web" },
  tags_all: tagsAll({ Name: "shop-web" }),
  tenancy: "default",
  user_data: "8d4a1b6f3e2c5a7b9d0e1f2a3b4c5d6e7f8a9b0c",
  vpc_security_group_ids: ["sg-0123abcd4567ef890"],
};

const bastion = {
  ...webInstance,
  ami: "ami-0d52744d6551d851e",
  arn: `arn:aws:ec2:${region}:${account}:instance/i-0b9a8c7d6e5f40312`,
  associate_public_ip_address: true,
  disable_api_termination: false,
  iam_instance_profile: "shop-bastion",
  id: "i-0b9a8c7d6e5f40312",
  instance_type: "t3.nano",
  metadata_options: [{ ...webInstance.metadata_options[0], http_tokens: "required" }],
  primary_network_interface_id: "eni-0a9b8c7d6e5f40311",
  private_dns: "ip-10-20-1-15.ap-northeast-1.compute.internal",
  private_ip: "10.20.1.15",
  public_dns: "ec2-198-51-100-24.ap-northeast-1.compute.amazonaws.com",
  public_ip: "198.51.100.24",
  root_block_device: [{ ...webInstance.root_block_device[0], volume_id: "vol-0fedcba9876543210", volume_size: 8 }],
  subnet_id: "subnet-0ff11ee22dd33cc44",
  tags: { Name: "shop-bastion" },
  tags_all: tagsAll({ Name: "shop-bastion" }),
  user_data: null,
  vpc_security_group_ids: ["sg-0fedcba9876543210"],
};

const worker2 = {
  ...webInstance,
  arn: `arn:aws:ec2:${region}:${account}:instance/i-0c1d2e3f4a5b60729`,
  disable_api_termination: false,
  iam_instance_profile: "shop-worker",
  id: "i-0c1d2e3f4a5b60729",
  instance_type: "c7i.large",
  primary_network_interface_id: "eni-0c1d2e3f4a5b60730",
  private_dns: "ip-10-20-12-201.ap-northeast-1.compute.internal",
  private_ip: "10.20.12.201",
  root_block_device: [{ ...webInstance.root_block_device[0], volume_id: "vol-0c1d2e3f4a5b60731", volume_size: 30 }],
  subnet_id: "subnet-0bb22cc33dd44ee55",
  tags: { Name: "shop-worker-2" },
  tags_all: tagsAll({ Name: "shop-worker-2" }),
  vpc_security_group_ids: ["sg-0aa1bb2cc3dd4ee5f"],
};

const db = {
  address: "shop-prod.c9akciq32xyz.ap-northeast-1.rds.amazonaws.com",
  allocated_storage: 100,
  allow_major_version_upgrade: null,
  apply_immediately: false,
  arn: `arn:aws:rds:${region}:${account}:db:shop-prod`,
  auto_minor_version_upgrade: true,
  availability_zone: "ap-northeast-1a",
  backup_retention_period: 3,
  backup_target: "region",
  backup_window: "18:00-18:30",
  ca_cert_identifier: "rds-ca-rsa2048-g1",
  copy_tags_to_snapshot: true,
  db_name: "shop",
  db_subnet_group_name: "shop-prod",
  deletion_protection: true,
  enabled_cloudwatch_logs_exports: ["postgresql"],
  endpoint: "shop-prod.c9akciq32xyz.ap-northeast-1.rds.amazonaws.com:5432",
  engine: "postgres",
  engine_version: "16.8",
  engine_version_actual: "16.8",
  final_snapshot_identifier: "shop-prod-final",
  hosted_zone_id: "Z24O6O9L7SGTNB",
  iam_database_authentication_enabled: false,
  id: "db-ABCDEFGHIJKLMNOPQRSTUVWXY",
  identifier: "shop-prod",
  instance_class: "db.t4g.large",
  iops: 3000,
  kms_key_id: `arn:aws:kms:${region}:${account}:key/1f2e3d4c-5b6a-4789-8a0b-1c2d3e4f5a6b`,
  maintenance_window: "sun:19:00-sun:19:30",
  max_allocated_storage: 500,
  monitoring_interval: 60,
  multi_az: true,
  parameter_group_name: "shop-prod-postgres16",
  password: "old-password-not-shown",
  performance_insights_enabled: true,
  port: 5432,
  publicly_accessible: false,
  region,
  skip_final_snapshot: false,
  storage_encrypted: true,
  storage_type: "gp3",
  tags: { Name: "shop-prod" },
  tags_all: tagsAll({ Name: "shop-prod" }),
  username: "shop_admin",
  vpc_security_group_ids: ["sg-0db1db2db3db4db5d"],
};

const containerDefinitions = (image: string, environment: { name: string; value: string }[], memory: number) => JSON.stringify([{
  cpu: 0,
  environment,
  essential: true,
  image,
  logConfiguration: {
    logDriver: "awslogs",
    options: { "awslogs-group": "/shop/app", "awslogs-region": region, "awslogs-stream-prefix": "app" },
  },
  memoryReservation: memory,
  mountPoints: [],
  name: "app",
  portMappings: [{ containerPort: 3000, hostPort: 3000, protocol: "tcp" }],
  secrets: [{ name: "DATABASE_PASSWORD", valueFrom: `arn:aws:ssm:${region}:${account}:parameter/shop/prod/db-password` }],
  systemControls: [],
  volumesFrom: [],
}]);

const taskDefinition = {
  arn: `arn:aws:ecs:${region}:${account}:task-definition/shop-app:41`,
  arn_without_revision: `arn:aws:ecs:${region}:${account}:task-definition/shop-app`,
  container_definitions: containerDefinitions(
    `${account}.dkr.ecr.${region}.amazonaws.com/shop-app:v1.41.0`,
    [{ name: "NODE_ENV", value: "production" }, { name: "PORT", value: "3000" }],
    512,
  ),
  cpu: "512",
  enable_fault_injection: false,
  ephemeral_storage: [],
  execution_role_arn: `arn:aws:iam::${account}:role/shop-ecs-execution`,
  family: "shop-app",
  id: "shop-app",
  ipc_mode: "",
  memory: "1024",
  network_mode: "awsvpc",
  pid_mode: "",
  placement_constraints: [],
  proxy_configuration: [],
  region,
  requires_compatibilities: ["FARGATE"],
  revision: 41,
  runtime_platform: [{ cpu_architecture: "ARM64", operating_system_family: "LINUX" }],
  skip_destroy: false,
  tags: {},
  tags_all: tagsAll({}),
  task_role_arn: `arn:aws:iam::${account}:role/shop-ecs-task`,
  track_latest: false,
  volume: [],
};

const ecsService = {
  alarms: [],
  availability_zone_rebalancing: "ENABLED",
  capacity_provider_strategy: [],
  cluster: `arn:aws:ecs:${region}:${account}:cluster/shop-prod`,
  deployment_circuit_breaker: [{ enable: true, rollback: true }],
  deployment_controller: [{ type: "ECS" }],
  deployment_maximum_percent: 200,
  deployment_minimum_healthy_percent: 100,
  desired_count: 2,
  enable_ecs_managed_tags: true,
  enable_execute_command: false,
  force_new_deployment: null,
  health_check_grace_period_seconds: 60,
  iam_role: "/aws-service-role/ecs.amazonaws.com/AWSServiceRoleForECS",
  id: `arn:aws:ecs:${region}:${account}:service/shop-prod/shop-app`,
  launch_type: "FARGATE",
  load_balancer: [{
    container_name: "app", container_port: 3000, elb_name: "",
    target_group_arn: `arn:aws:elasticloadbalancing:${region}:${account}:targetgroup/shop-app-20250310/6d0ecf831eec9f09`,
  }],
  name: "shop-app",
  network_configuration: [{
    assign_public_ip: false,
    security_groups: ["sg-0aa1bb2cc3dd4ee5f"],
    subnets: ["subnet-0aa11bb22cc33dd44", "subnet-0bb22cc33dd44ee55", "subnet-0cc33dd44ee55ff66"],
  }],
  platform_version: "LATEST",
  propagate_tags: "SERVICE",
  region,
  scheduling_strategy: "REPLICA",
  tags: {},
  tags_all: tagsAll({}),
  task_definition: taskDefinition.arn,
  triggers: {},
  wait_for_steady_state: false,
};

const targetGroup = {
  arn: `arn:aws:elasticloadbalancing:${region}:${account}:targetgroup/shop-app-20250310/6d0ecf831eec9f09`,
  arn_suffix: "targetgroup/shop-app-20250310/6d0ecf831eec9f09",
  connection_termination: false,
  deregistration_delay: "60",
  health_check: [{
    enabled: true, healthy_threshold: 3, interval: 30, matcher: "200", path: "/health",
    port: "traffic-port", protocol: "HTTP", timeout: 5, unhealthy_threshold: 3,
  }],
  id: `arn:aws:elasticloadbalancing:${region}:${account}:targetgroup/shop-app-20250310/6d0ecf831eec9f09`,
  ip_address_type: "ipv4",
  lambda_multi_value_headers_enabled: false,
  load_balancer_arns: [`arn:aws:elasticloadbalancing:${region}:${account}:loadbalancer/app/shop-prod/50dc6c495c0c9188`],
  load_balancing_algorithm_type: "round_robin",
  name: "shop-app-20250310",
  name_prefix: "shop-app-",
  port: 8080,
  protocol: "HTTP",
  protocol_version: "HTTP1",
  region,
  slow_start: 0,
  stickiness: [{ cookie_duration: 86400, cookie_name: "", enabled: false, type: "lb_cookie" }],
  tags: {},
  tags_all: tagsAll({}),
  target_type: "ip",
  vpc_id: "vpc-0123456789abcdef0",
};

const rule = (from: number, to: number, cidrs: string[], ipv6: string[], description: string) => ({
  cidr_blocks: cidrs, description, from_port: from, ipv6_cidr_blocks: ipv6,
  prefix_list_ids: [], protocol: "tcp", security_groups: [], self: false, to_port: to,
});
const securityGroup = {
  arn: `arn:aws:ec2:${region}:${account}:security-group/sg-0123abcd4567ef890`,
  description: "shop web servers",
  egress: [{
    cidr_blocks: ["0.0.0.0/0"], description: "", from_port: 0, ipv6_cidr_blocks: [], prefix_list_ids: [],
    protocol: "-1", security_groups: [], self: false, to_port: 0,
  }],
  id: "sg-0123abcd4567ef890",
  ingress: [
    rule(22, 22, ["203.0.113.0/24"], [], "SSH from office"),
    rule(443, 443, ["0.0.0.0/0"], [], "HTTPS"),
    rule(80, 80, ["0.0.0.0/0"], [], "HTTP"),
  ],
  name: "shop-web",
  name_prefix: "",
  owner_id: account,
  region,
  revoke_rules_on_delete: false,
  tags: { Name: "shop-web" },
  tags_all: tagsAll({ Name: "shop-web" }),
  timeouts: null,
  vpc_id: "vpc-0123456789abcdef0",
};

const policy = (statements: Obj[]) => JSON.stringify({ Version: "2012-10-17", Statement: statements });
const s3Policy = (actions: string[], resources: string | string[]) => policy([
  { Action: ["s3:ListBucket"], Effect: "Allow", Resource: "arn:aws:s3:::shop-prod-uploads", Sid: "List" },
  { Action: actions, Effect: "Allow", Resource: resources, Sid: "ReadWrite" },
]);

const lambda = {
  architectures: ["arm64"],
  arn: `arn:aws:lambda:${region}:${account}:function:shop-thumbnail`,
  code_sha256: "pX4x0xU3nUoJk2bKZ0lTn3D9d7xY0YqC0YH0eV2xw8E=",
  dead_letter_config: [],
  description: "Generate thumbnails for uploaded images",
  environment: [{ variables: { BUCKET: "shop-prod-uploads", LOG_LEVEL: "info", MAX_WIDTH: "800" } }],
  ephemeral_storage: [{ size: 512 }],
  filename: "build/thumbnail.zip",
  function_name: "shop-thumbnail",
  handler: "index.handler",
  id: "shop-thumbnail",
  invoke_arn: `arn:aws:apigateway:${region}:lambda:path/2015-03-31/functions/arn:aws:lambda:${region}:${account}:function:shop-thumbnail/invocations`,
  last_modified: "2026-11-20T02:14:09.000+0000",
  layers: [],
  logging_config: [{ application_log_level: "", log_format: "Text", log_group: "/aws/lambda/shop-thumbnail", system_log_level: "" }],
  memory_size: 512,
  package_type: "Zip",
  publish: false,
  qualified_arn: `arn:aws:lambda:${region}:${account}:function:shop-thumbnail:$LATEST`,
  region,
  reserved_concurrent_executions: -1,
  role: `arn:aws:iam::${account}:role/shop-thumbnail`,
  runtime: "nodejs22.x",
  source_code_hash: "pX4x0xU3nUoJk2bKZ0lTn3D9d7xY0YqC0YH0eV2xw8E=",
  source_code_size: 1834201,
  tags: {},
  tags_all: tagsAll({}),
  timeout: 30,
  tracing_config: [{ mode: "PassThrough" }],
  version: "$LATEST",
  vpc_config: [],
};

const cfCode = (lines: string[]) => `${lines.join("\n")}\n`;
const cfFunction = {
  arn: `arn:aws:cloudfront::${account}:function/shop-rewrite`,
  code: cfCode([
    "function handler(event) {",
    "  var request = event.request;",
    "  var uri = request.uri;",
    "",
    "  if (uri.endsWith('/')) {",
    "    request.uri += 'index.html';",
    "  } else if (!uri.includes('.')) {",
    "    request.uri += '/index.html';",
    "  }",
    "",
    "  return request;",
    "}",
  ]),
  comment: "Rewrite directory requests to index.html",
  etag: "E3UN6WX5RRO2AG",
  id: "shop-rewrite",
  key_value_store_associations: [],
  live_stage_etag: "E3UN6WX5RRO2AG",
  name: "shop-rewrite",
  publish: true,
  runtime: "cloudfront-js-2.0",
  status: "UNPUBLISHED",
};

const logGroup = {
  arn: `arn:aws:logs:${region}:${account}:log-group:/shop/batch`,
  deletion_protection_enabled: false,
  id: "/shop/batch",
  kms_key_id: "",
  log_group_class: "STANDARD",
  name: "/shop/batch",
  name_prefix: "",
  region,
  retention_in_days: 14,
  skip_destroy: false,
  tags: {},
  tags_all: tagsAll({}),
};

const ssmParameter = {
  allowed_pattern: "",
  arn: `arn:aws:ssm:${region}:${account}:parameter/shop/prod/legacy-api-key`,
  data_type: "text",
  description: "API key for the retired payment gateway",
  id: "/shop/prod/legacy-api-key",
  insecure_value: null,
  key_id: "alias/aws/ssm",
  name: "/shop/prod/legacy-api-key",
  overwrite: null,
  region,
  tags: {},
  tags_all: tagsAll({}),
  tier: "Standard",
  type: "SecureString",
  value: "legacy-secret-not-shown",
  value_wo: null,
  value_wo_version: null,
  version: 3,
};

const githubRole = {
  arn: `arn:aws:iam::${account}:role/github-actions-deploy`,
  assume_role_policy: JSON.stringify({
    Version: "2012-10-17",
    Statement: [{
      Action: "sts:AssumeRoleWithWebIdentity",
      Condition: {
        StringEquals: { "token.actions.githubusercontent.com:aud": "sts.amazonaws.com" },
        StringLike: { "token.actions.githubusercontent.com:sub": "repo:example-org/shop:ref:refs/heads/main" },
      },
      Effect: "Allow",
      Principal: { Federated: `arn:aws:iam::${account}:oidc-provider/token.actions.githubusercontent.com` },
    }],
  }),
  create_date: "2024-06-03T05:12:44Z",
  description: "Deploy role assumed from GitHub Actions",
  force_detach_policies: false,
  id: "github-actions-deploy",
  managed_policy_arns: [],
  max_session_duration: 3600,
  name: "github-actions-deploy",
  name_prefix: "",
  path: "/",
  permissions_boundary: "",
  tags: {},
  tags_all: {},
  unique_id: "AROAEXAMPLEGITHUBROLE",
};

const route53 = {
  alias: [{
    evaluate_target_health: true, name: "shop-prod-1234567890.ap-northeast-1.elb.amazonaws.com", zone_id: "Z14GRHDCWA56QT",
  }],
  allow_overwrite: null,
  cidr_routing_policy: [],
  failover_routing_policy: [],
  fqdn: "www.shop.example.com",
  geolocation_routing_policy: [],
  geoproximity_routing_policy: [],
  health_check_id: "",
  id: "Z0123456789ABCDEFGHIJ_www.shop.example.com_A",
  latency_routing_policy: [],
  multivalue_answer_routing_policy: false,
  name: "www.shop.example.com",
  records: [],
  set_identifier: "",
  ttl: 0,
  type: "A",
  weighted_routing_policy: [],
  zone_id: "Z0123456789ABCDEFGHIJ",
};

const cache = {
  arn: `arn:aws:elasticache:${region}:${account}:cluster:shop-session`,
  availability_zone: "ap-northeast-1a",
  cache_nodes: [{ address: "shop-session.abc123.0001.apne1.cache.amazonaws.com", availability_zone: "ap-northeast-1a", id: "0001", outpost_arn: "", port: 6379 }],
  cluster_id: "shop-session",
  engine: "redis",
  engine_version: "7.1",
  id: "shop-session",
  maintenance_window: "sun:20:00-sun:21:00",
  node_type: "cache.t4g.small",
  num_cache_nodes: 1,
  parameter_group_name: "default.redis7",
  port: 6379,
  region,
  security_group_ids: ["sg-0ca1ca2ca3ca4ca5c"],
  snapshot_retention_limit: 0,
  subnet_group_name: "shop-prod-cache",
  tags: { Name: "shop-session" },
  tags_all: tagsAll({ Name: "shop-session" }),
};

// --- Changes -------------------------------------------------------------

const webAfter = {
  ...webInstance,
  instance_type: "t3.large",
  metadata_options: [{ ...webInstance.metadata_options[0], http_tokens: "required" }],
  root_block_device: [{ ...webInstance.root_block_device[0], volume_size: 40 }],
  tags: { Backup: "daily", Name: "shop-web" },
  tags_all: tagsAll({ Backup: "daily", Name: "shop-web" }),
};

const bastionComputed = [
  "arn", "id", "instance_state", "primary_network_interface_id", "private_dns", "private_ip",
  "public_dns", "public_ip", "ipv6_addresses", "outpost_arn", "password_data", "placement_group",
  "secondary_private_ips", "security_groups",
];
const bastionAfter: Obj = Object.fromEntries(Object.entries(bastion).filter(([key]) => !bastionComputed.includes(key)));
bastionAfter.root_block_device = [Object.fromEntries(
  Object.entries(bastion.root_block_device[0]).filter(([key]) => key !== "volume_id"),
)];

const taskDefinitionAfter: Obj = {
  ...taskDefinition,
  container_definitions: containerDefinitions(
    `${account}.dkr.ecr.${region}.amazonaws.com/shop-app:v1.42.0`,
    [
      { name: "FEATURE_NEW_CHECKOUT", value: "true" },
      { name: "NODE_ENV", value: "production" },
      { name: "PORT", value: "3000" },
    ],
    768,
  ),
};
delete taskDefinitionAfter.arn;
delete taskDefinitionAfter.id;
delete taskDefinitionAfter.revision;

const ecsServiceAfter: Obj = { ...ecsService, desired_count: 3 };
delete ecsServiceAfter.task_definition;
ecsServiceAfter.load_balancer = [{ ...ecsService.load_balancer[0] }];
delete ecsServiceAfter.load_balancer[0].target_group_arn;

const targetGroupAfter: Obj = {
  ...targetGroup,
  health_check: [{ ...targetGroup.health_check[0], path: "/healthz", interval: 15 }],
  port: 3000,
};
for (const key of ["arn", "arn_suffix", "id", "load_balancer_arns", "name"]) delete targetGroupAfter[key];

const lambdaAfter: Obj = {
  ...lambda,
  environment: [{ variables: { BUCKET: "shop-prod-uploads", LOG_LEVEL: "warn", MAX_WIDTH: "1200" } }],
  memory_size: 1024,
  source_code_hash: "Qm9vdHN0cmFwX2hhc2hfY2hhbmdlZF9mb3JfZGVtbz0=",
};
delete lambdaAfter.last_modified;
delete lambdaAfter.code_sha256;
delete lambdaAfter.source_code_size;
delete lambdaAfter.qualified_arn;
delete lambdaAfter.version;

const cfFunctionAfter: Obj = {
  ...cfFunction,
  code: cfCode([
    "function handler(event) {",
    "  var request = event.request;",
    "  var uri = request.uri;",
    "",
    "  if (request.headers.host && request.headers.host.value === 'shop.example.com') {",
    "    return {",
    "      statusCode: 301,",
    "      statusDescription: 'Moved Permanently',",
    "      headers: { location: { value: 'https://www.shop.example.com' + uri } },",
    "    };",
    "  }",
    "",
    "  if (uri.endsWith('/')) {",
    "    request.uri += 'index.html';",
    "  } else if (!uri.includes('.')) {",
    "    request.uri += '/index.html';",
    "  }",
    "",
    "  return request;",
    "}",
  ]),
};
delete cfFunctionAfter.etag;
delete cfFunctionAfter.live_stage_etag;

const sgAfter = {
  ...securityGroup,
  ingress: [
    rule(443, 443, ["0.0.0.0/0"], [], "HTTPS"),
    rule(443, 443, [], ["::/0"], "HTTPS (IPv6)"),
    rule(80, 80, ["0.0.0.0/0"], [], "HTTP"),
  ],
};

const dbAfter: Obj = {
  ...db,
  backup_retention_period: 14,
  engine_version: "16.9",
  instance_class: "db.r7g.large",
  password: "new-password-not-shown",
};
delete dbAfter.engine_version_actual;

const s3Bucket = {
  bucket: "shop-prod-assets",
  force_destroy: false,
  object_lock_enabled: false,
  region,
  tags: { Name: "shop-prod-assets" },
  tags_all: tagsAll({ Name: "shop-prod-assets" }),
  timeouts: null,
};

const subnet = {
  assign_ipv6_address_on_creation: false,
  availability_zone: "ap-northeast-1d",
  cidr_block: "10.20.13.0/24",
  customer_owned_ipv4_pool: null,
  enable_dns64: false,
  enable_lni_at_device_index: null,
  enable_resource_name_dns_a_record_on_launch: false,
  enable_resource_name_dns_aaaa_record_on_launch: false,
  ipv6_cidr_block: null,
  ipv6_native: false,
  map_customer_owned_ip_on_launch: null,
  map_public_ip_on_launch: false,
  outpost_arn: null,
  region,
  tags: { Name: "shop-prod-private-ap-northeast-1d", Tier: "private" },
  tags_all: tagsAll({ Name: "shop-prod-private-ap-northeast-1d", Tier: "private" }),
  timeouts: null,
  vpc_id: "vpc-0123456789abcdef0",
};

const resourceChanges = [
  resource("aws_cloudfront_function.rewrite", {
    actions: ["update"],
    ...same(cfFunction, cfFunctionAfter),
    after_unknown: unknown("etag", "live_stage_etag"),
  }),
  resource("aws_cloudwatch_log_group.batch", {
    actions: ["delete"],
    action_reason: "delete_because_no_resource_config",
    before: logGroup,
  }),
  resource("aws_db_instance.main", {
    actions: ["update"],
    ...same(db, dbAfter),
    after_unknown: { ...shape(dbAfter), engine_version_actual: true },
    before_sensitive: shape(db, { password: true }),
    after_sensitive: shape(dbAfter, { password: true }),
  }),
  resource("aws_ecs_service.app", {
    actions: ["update"],
    ...same(ecsService, ecsServiceAfter),
    after_unknown: { ...shape(ecsServiceAfter), task_definition: true, load_balancer: [{ target_group_arn: true }] },
  }),
  resource("aws_ecs_task_definition.app", {
    actions: ["delete", "create"],
    action_reason: "replace_because_cannot_update",
    ...same(taskDefinition, taskDefinitionAfter),
    after_unknown: { ...shape(taskDefinitionAfter), arn: true, id: true, revision: true },
    replace_paths: [["container_definitions"]],
  }),
  resource("aws_iam_role.github_actions", {
    actions: ["no-op"],
    ...same(githubRole),
    importing: { id: "github-actions-deploy" },
  }),
  resource("aws_iam_role_policy.uploads", {
    actions: ["update"],
    ...same({
      id: "shop-app:uploads",
      name: "uploads",
      name_prefix: "",
      policy: s3Policy(["s3:GetObject", "s3:PutObject"], "arn:aws:s3:::shop-prod-uploads/*"),
      role: "shop-app",
    }, {
      id: "shop-app:uploads",
      name: "uploads",
      name_prefix: "",
      policy: s3Policy(
        ["s3:DeleteObject", "s3:GetObject", "s3:PutObject"],
        ["arn:aws:s3:::shop-prod-uploads/*", "arn:aws:s3:::shop-prod-thumbnails/*"],
      ),
      role: "shop-app",
    }),
  }),
  resource("aws_instance.bastion", {
    actions: ["delete", "create"],
    action_reason: "replace_because_tainted",
    ...same(bastion, bastionAfter),
    after_unknown: {
      ...shape(bastionAfter),
      ...unknown(...bastionComputed),
      root_block_device: [{ volume_id: true, tags_all: {} }],
    },
  }),
  resource("aws_instance.web", {
    actions: ["update"],
    ...same(webInstance, webAfter),
  }),
  resource("aws_instance.worker[2]", {
    actions: ["delete"],
    action_reason: "delete_because_count_index",
    before: worker2,
  }),
  resource("aws_lambda_function.thumbnail", {
    actions: ["update"],
    ...same(lambda, lambdaAfter),
    after_unknown: { ...shape(lambdaAfter), ...unknown("code_sha256", "last_modified", "qualified_arn", "source_code_size", "version") },
  }),
  resource("aws_lb_target_group.app", {
    actions: ["create", "delete"],
    action_reason: "replace_because_cannot_update",
    ...same(targetGroup, targetGroupAfter),
    after_unknown: { ...shape(targetGroupAfter), ...unknown("arn", "arn_suffix", "id", "load_balancer_arns", "name") },
    replace_paths: [["port"]],
  }),
  resource("aws_route53_record.www", {
    previous_address: "aws_route53_record.web",
    actions: ["no-op"],
    ...same(route53),
  }),
  resource("aws_s3_bucket.assets", {
    actions: ["create"],
    after: s3Bucket,
    after_unknown: {
      ...shape(s3Bucket),
      ...unknown(
        "acceleration_status", "acl", "arn", "bucket_domain_name", "bucket_prefix", "bucket_region",
        "bucket_regional_domain_name", "cors_rule", "grant", "hosted_zone_id", "id", "lifecycle_rule",
        "logging", "object_lock_configuration", "policy", "replication_configuration",
        "request_payer", "server_side_encryption_configuration", "versioning", "website",
        "website_domain", "website_endpoint",
      ),
    },
  }),
  resource("aws_s3_bucket_public_access_block.assets", {
    actions: ["create"],
    after: {
      block_public_acls: true, block_public_policy: true, ignore_public_acls: true,
      region, restrict_public_buckets: true, skip_destroy: null,
    },
    after_unknown: unknown("bucket", "id"),
  }),
  resource("aws_s3_bucket_versioning.assets", {
    actions: ["create"],
    after: {
      expected_bucket_owner: null, mfa: null, region,
      versioning_configuration: [{ status: "Enabled" }],
    },
    after_unknown: { ...unknown("bucket", "id"), versioning_configuration: [{ mfa_delete: true }] },
  }),
  resource("aws_security_group.web", {
    actions: ["update"],
    ...same(securityGroup, sgAfter),
  }),
  resource("aws_ssm_parameter.legacy_api_key", {
    actions: ["forget"],
    action_reason: "delete_because_no_resource_config",
    before: ssmParameter,
    before_sensitive: shape(ssmParameter, { value: true }),
    after_sensitive: false,
  }),
  resource("data.aws_iam_policy_document.assets_read", {
    actions: ["read"],
    action_reason: "read_because_config_unknown",
    after: {
      override_policy_documents: null,
      policy_id: null,
      source_policy_documents: null,
      statement: [{
        actions: ["s3:GetObject"], condition: [], effect: "Allow", not_actions: null,
        not_principals: [], not_resources: null, principals: [{
          identifiers: ["cloudfront.amazonaws.com"], type: "Service",
        }], sid: "CloudFrontRead",
      }],
      version: null,
    },
    after_unknown: { ...unknown("id", "json", "minified_json"), statement: [{ actions: [false], condition: [], principals: [{ identifiers: [false] }], resources: true }] },
  }),
  resource("module.legacy_cache.aws_elasticache_cluster.this", {
    actions: ["delete"],
    action_reason: "delete_because_no_module",
    before: cache,
  }),
  resource('module.vpc.aws_route_table_association.private["ap-northeast-1d"]', {
    actions: ["create"],
    after: { gateway_id: null, region, route_table_id: "rtb-0abc1234def567890", timeouts: null },
    after_unknown: unknown("id", "subnet_id"),
  }),
  resource('module.vpc.aws_subnet.private["ap-northeast-1d"]', {
    actions: ["create"],
    after: subnet,
    after_unknown: {
      ...shape(subnet),
      ...unknown("arn", "availability_zone_id", "id", "ipv6_cidr_block_association_id", "owner_id",
        "private_dns_hostname_type_on_launch"),
    },
  }),
];

const plan: Obj = {
  format_version: "1.2",
  terraform_version: "1.17.3",
  variables: {
    app_image_tag: { value: "v1.42.0" },
    environment: { value: "prod" },
  },
  planned_values: { root_module: {} },
  resource_drift: [
    resource("aws_db_instance.main", {
      actions: ["update"],
      ...same({ ...db, backup_retention_period: 7 }, db),
      before_sensitive: shape(db, { password: true }),
      after_sensitive: shape(db, { password: true }),
    }),
    resource("aws_instance.web", {
      actions: ["update"],
      ...same(
        { ...webInstance, tags: { Name: "shop-web" }, tags_all: tagsAll({ Name: "shop-web" }) },
        { ...webInstance, tags: { Name: "shop-web" }, tags_all: tagsAll({ Name: "shop-web", PatchGroup: "prod-linux" }) },
      ),
    }),
  ],
  resource_changes: resourceChanges,
  output_changes: {
    alb_dns_name: {
      actions: ["no-op"],
      before: "shop-prod-1234567890.ap-northeast-1.elb.amazonaws.com",
      after: "shop-prod-1234567890.ap-northeast-1.elb.amazonaws.com",
      after_unknown: false, before_sensitive: false, after_sensitive: false,
    },
    assets_bucket_arn: {
      actions: ["create"], before: null, after_unknown: true, before_sensitive: false, after_sensitive: false,
    },
    bastion_public_ip: {
      actions: ["update"], before: "198.51.100.24", after_unknown: true, before_sensitive: false, after_sensitive: false,
    },
    database_url: {
      actions: ["update"],
      before: "postgres://shop_admin:old@shop-prod:5432/shop",
      after: "postgres://shop_admin:new@shop-prod:5432/shop",
      after_unknown: false, before_sensitive: true, after_sensitive: true,
    },
    worker_instance_ids: {
      actions: ["update"],
      before: ["i-0d1e2f3a4b5c60701", "i-0d1e2f3a4b5c60702", "i-0c1d2e3f4a5b60729"],
      after: ["i-0d1e2f3a4b5c60701", "i-0d1e2f3a4b5c60702"],
      after_unknown: false, before_sensitive: false, after_sensitive: false,
    },
  },
  relevant_attributes: [
    { resource: "aws_db_instance.main", attribute: ["backup_retention_period"] },
  ],
  timestamp: "2026-12-15T03:21:08Z",
  applyable: true,
  complete: true,
  errored: false,
};

// planned_values mirrors the planned objects, without unknown values.
const rootResources: Obj[] = [];
const childModules = new Map<string, Obj[]>();
for (const rc of resourceChanges) {
  if (!rc.change.after || rc.change.actions.includes("forget")) continue;
  const entry = {
    address: rc.address, mode: rc.mode, type: rc.type, name: rc.name,
    ...(rc.index !== undefined ? { index: rc.index } : {}),
    provider_name: rc.provider_name, schema_version: 0,
    values: rc.change.after, sensitive_values: empty(rc.change.after_sensitive || {}),
  };
  if (rc.module_address) {
    if (!childModules.has(rc.module_address)) childModules.set(rc.module_address, []);
    childModules.get(rc.module_address)!.push(entry);
  } else {
    rootResources.push(entry);
  }
}
plan.planned_values = {
  outputs: {
    alb_dns_name: { sensitive: false, type: "string", value: "shop-prod-1234567890.ap-northeast-1.elb.amazonaws.com" },
    assets_bucket_arn: { sensitive: false },
    bastion_public_ip: { sensitive: false },
    database_url: { sensitive: true, type: "string", value: "postgres://shop_admin:new@shop-prod:5432/shop" },
    worker_instance_ids: { sensitive: false, type: ["tuple", ["string", "string"]], value: ["i-0d1e2f3a4b5c60701", "i-0d1e2f3a4b5c60702"] },
  },
  root_module: {
    resources: rootResources,
    child_modules: [...childModules].map(([address, resources]) => ({ address, resources })),
  },
};

writeFileSync(new URL("./terraform-plan.json", import.meta.url), `${JSON.stringify(plan, null, 2)}\n`);
console.log("Generated demo/terraform-plan.json");
