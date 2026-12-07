#!/usr/bin/env bash
# The workflow invokes this from the VPS checkout while holding deploy.lock.
set -euo pipefail

root=${1:?Missing deploy root}
commit=${2:?Missing Git commit}
release_id=${3:?Missing release ID}
release_id_pattern='^([a-f0-9]{40})-[0-9]+-[0-9]+$'
if [[ ! "$release_id" =~ $release_id_pattern || "${BASH_REMATCH[1]}" != "$commit" ]]; then
  echo 'Invalid release ID or Git commit.' >&2
  exit 1
fi

project=smartpos-csdlpqh
release="$root/releases/$release_id"
current="$root/current"
temporary_link="$root/.current-$release_id"

compose() (
  cd "$1" || exit
  export SMARTPOS_RELEASE_TAG="${1##*/}"
  shift
  # Apply the current deployment health check to archived releases as well.
  docker compose --env-file .env -p "$project" \
    -f docker-compose.yml -f "$release/deploy/compose.release.yml" "$@"
)

prepare_release() {
  local revision=$1 target=$2
  mkdir "$target"
  git archive "$revision" docker-compose.yml BE FE nginx | tar -xf - -C "$target"
  mkdir -p "$target/deploy"
  git show "$commit:deploy/compose.release.yml" > "$target/deploy/compose.release.yml"
  ln -s "$root/shared/.env" "$target/.env"
}

capture_legacy_release() {
  local backend_id frontend_id service metadata service_project image
  backend_id=$(docker ps -aq --filter 'name=^/smartpos-backend$')
  frontend_id=$(docker ps -aq --filter 'name=^/smartpos-frontend$')
  if [[ -z "$backend_id" && -z "$frontend_id" ]]; then
    return
  fi
  if [[ -z "$backend_id" || -z "$frontend_id" ]]; then
    echo 'Expected both existing SmartPOS containers to save a first-release rollback.' >&2
    exit 1
  fi

  previous="$root/releases/legacy-$release_id"
  prepare_release HEAD "$previous"
  for service in backend frontend; do
    metadata=$(docker container inspect \
      --format '{{ index .Config.Labels "com.docker.compose.project" }} {{ .Image }}' "smartpos-$service")
    read -r service_project image <<< "$metadata"
    if [[ "$service_project" != "$project" ]]; then
      echo "Expected smartpos-$service to belong to Compose project $project." >&2
      exit 1
    fi
    docker image tag "$image" "smartpos-$service:${previous##*/}"
  done
}

start_release() {
  echo "Starting ${1##*/}"
  compose "$1" up -d --no-build --pull never --wait --wait-timeout 180 backend frontend
}

check_health() {
  curl -fsS --max-time 15 -o /dev/null http://127.0.0.1:8081/v1/status &&
    curl -fsS --max-time 15 -o /dev/null http://127.0.0.1:3000/
}

activate() {
  ln -sfnT "$1" "$temporary_link" && mv -Tf "$temporary_link" "$current"
}

show_health() {
  compose "$1" ps -a || true
  docker inspect --format '{{.Name}}{{with .State.Health}}{{range .Log}}{{println}}{{.ExitCode}} {{.Output}}{{end}}{{end}}' \
    smartpos-backend smartpos-frontend || true
}

recover() {
  local status=$1
  if [[ "$status" == 0 || "$(readlink "$current" || true)" == "$release" ]]; then
    return "$status"
  fi
  trap - EXIT
  echo "Deploy failed for $release_id." >&2
  show_health "$release"
  if [[ -z "$previous" ]]; then
    echo 'No previous release is available for rollback.' >&2
    compose "$release" rm --stop --force backend frontend || true
  elif start_release "$previous" && check_health && activate "$previous"; then
    echo "Rollback verified for ${previous##*/}." >&2
  else
    echo "Rollback failed for ${previous##*/}." >&2
    show_health "$previous"
  fi
  exit "$status"
}

mkdir -p "$root/releases"
install -d -m 700 "$root/shared"
if [[ ! -e "$root/shared/.env" ]]; then
  install -m 600 .env "$root/shared/.env"
fi
test -s "$root/shared/.env"

prepare_release "$commit" "$release"
previous=''
if [[ -e "$current" || -L "$current" ]]; then
  previous=$(readlink -e "$current")
  if [[ ! -L "$current" || "${previous%/*}" != "$root/releases" ]]; then
    echo 'Expected current to link directly to a release.' >&2
    exit 1
  fi
else
  capture_legacy_release
fi

if [[ -n "$previous" ]]; then
  compose "$previous" config --quiet
  docker image inspect "smartpos-backend:${previous##*/}" "smartpos-frontend:${previous##*/}" >/dev/null
  if [[ ! -L "$current" ]] && check_health; then
    activate "$previous"
  fi
fi

compose "$release" config --quiet
compose "$release" build backend frontend

trap 'recover "$?"' EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
start_release "$release"
check_health
activate "$release"
trap - EXIT INT TERM
echo "Production healthy at $release_id."
