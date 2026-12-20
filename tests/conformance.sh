#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
: "${ORQELLA_SHELL_KIT:?}" "${ORQELLA_TEST_DAEMON:?}" "${ORQELLA_CONNECT_SITE:?}"
export ORQELLA="$ORQELLA_TEST_DAEMON"
mkdir -p build
sh build.sh >build/pack.log
bundle="$PWD/dist/orqella-shell-$(node -p 'require("./shell.json").version').tar.gz"
check() {
  name=$1
  requested=$2
  shift 2
  node "$ORQELLA_SHELL_KIT/conformance/run.mjs" "$ORQELLA" "$bundle" "$requested" tests/navigation.json "$@" >"build/$name.json" ||
    { cat "build/$name.json"; return 1; }
  node -e 'const r=require("./build/"+process.argv[1]+".json"); console.log(process.argv[1],r.status,r.scenarios.length,r.tree)' "$name"
}
check prospective core,connect-shared-origin
node -e 'const r=require("./build/prospective.json"); if(!r.connect_report || r.status!=="passed")process.exit(1);console.log(JSON.stringify(r.connect_report))' >build/connect.json
sh build.sh build/connect.json >build/final.log
profiles=core,modules,remote,settings,apps
check browser "$profiles,connect-shared-origin"
for client in desktop android ios; do
  check "$client" "$profiles" "--simulate=$client"
done
