# Test fixtures

`terraform-data-plan.json` is real output of `terraform show -json` from Terraform 1.17.3. It uses only the built-in `terraform_data` resource and covers an in-place update, a replacement, a `moved` block, a `removed` block (forget) and a sensitive output.

`text-plan.txt` and `text-plan.json` are `terraform show -no-color` and `terraform show -json` of the same saved plan, from Terraform 1.17.3 with the `hashicorp/random` and `hashicorp/cloudinit` providers. [text-plan.tf](text-plan.tf) is its final configuration. The plan covers in-place updates with `jsonencode` and heredoc values, replacements (by attribute and tainted), a `moved` block, count removal, a data source read during apply, and sensitive values. The test checks that the text output reads the same as the JSON.
