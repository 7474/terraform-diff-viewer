# The planned changes that a fingerprint covers, in a stable order: resources
# that change, move or are imported (with their values before and after) and
# outputs that change. Hash the output with sha256sum.
#   jq -S -f fingerprint.jq plan.json | sha256sum
{
  resources: ([.resource_changes[]?
    | select(.change.actions != ["no-op"] or .previous_address != null or .change.importing != null)
    | {address, previous_address, change}] | sort_by(.address)),
  outputs: ((.output_changes // {}) | with_entries(select(.value.actions != ["no-op"])))
}
