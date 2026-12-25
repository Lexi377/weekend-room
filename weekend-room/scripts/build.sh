#!/usr/bin/env bash
set -euo pipefail

project_root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
dist_root="$project_root/dist"


mkdir -p "$dist_root/server" "$dist_root/.openai"
cp "$project_root/worker/index.js" "$dist_root/server/index.js"
config="$project_root/.openai/hosting.json"
if [[ ! -f "$config" ]]; then
  config="$project_root/.openai/hosting.example.json"
  echo "Using the example manifest for local validation. Configure your own project before deploying."
fi
cp "$config" "$dist_root/.openai/hosting.json"

echo "Built $dist_root"
mkdir -p "$dist_root/drizzle"
cp "$project_root"/drizzle/*.sql "$dist_root/drizzle/"
