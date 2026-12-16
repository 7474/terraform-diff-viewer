# One line per change that the fingerprint covers: "<operation> <address>".
# It holds no values, so it can be kept longer than the plan.
#   jq -r -f changes.jq plan.json
def operation:
  .change.actions as $a
  | if ($a | index("create")) and ($a | index("delete")) then "replace"
    elif $a == ["create"] then "create"
    elif $a == ["update"] then "update"
    elif $a == ["delete"] then "delete"
    elif $a == ["read"] then "read"
    elif $a == ["forget"] then "forget"
    elif .previous_address != null then "move"
    elif .change.importing != null then "import"
    else "no-op" end;
(
  [.resource_changes[]?
    | select(.change.actions != ["no-op"] or .previous_address != null or .change.importing != null)
    | "\(operation) \(.address)"]
  + [(.output_changes // {}) | to_entries[] | select(.value.actions != ["no-op"])
    | "\(.value.actions | join(",")) output.\(.key)"]
) | sort_by(split(" ")[1]) | .[]
