# Counts in the way of Terraform's "Plan: N to add, N to change, N to destroy."
# (a replacement counts as one add and one destroy), plus the drift that
# Terraform reports: changes outside Terraform to resources that the
# configuration refers to. Prints lines for $GITHUB_OUTPUT.
#   jq -r -f counts.jq plan.json
[.resource_changes[]?.change.actions] as $actions
| ([.relevant_attributes[]?.resource] | unique) as $relevant
| "add=\([$actions[] | select(index("create"))] | length)",
  "change=\([$actions[] | select(. == ["update"])] | length)",
  "destroy=\([$actions[] | select(index("delete"))] | length)",
  "drift=\([.resource_drift[]? | select(.address as $address | $relevant | index($address))] | length)"
