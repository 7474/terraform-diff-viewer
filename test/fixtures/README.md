# Test fixtures

`terraform-data-plan.json` is real output of `terraform show -json` from Terraform 1.17.3. It uses only the built-in `terraform_data` resource and covers an in-place update, a replacement, a `moved` block, a `removed` block (forget) and a sensitive output.
