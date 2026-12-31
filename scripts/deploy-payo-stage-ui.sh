#!/usr/bin/env bash
# Run as ubuntu on the existing Stage server. Never updates production or PMI.
set -Eeuo pipefail
trap 'printf "Deployment stopped at line %s: %s\n" "$LINENO" "$BASH_COMMAND" >&2' ERR
repo=/home/ubuntu/payo-staging/kb
service=payo-stage-kb
target=${1:?Pass the full reviewed target commit SHA}
[[ "$target" =~ ^[a-f0-9]{40}$ ]] || { echo 'Expected a full commit SHA.' >&2; exit 1; }
expected=ec52407d6f2520a7aa32f5bcc403e85089af0c26
[[ -d "$repo/.git" || -f "$repo/.git" ]] || { echo 'Stage checkout not found; no changes made.' >&2; exit 1; }
cd "$repo"
exec 9>/home/ubuntu/payo-staging/.seo-deploy.lock
flock -n 9 || { echo 'Another SEO deployment is running.' >&2; exit 1; }
[[ "$(systemctl show "$service" -p WorkingDirectory --value)" == "$repo" ]] || { echo 'Unexpected service directory; stopped.' >&2; exit 1; }
if ! git diff --quiet -- . ':!pnpm-workspace.yaml' || ! git diff --cached --quiet; then
  echo 'Local source changes found; preserved without overwriting. Changed filenames:' >&2
  git status --short
  exit 1
fi
test -s dist/server/wrangler.stage.json
test -d node_modules
sudo -v
# By default use the shared Payo staging branch. Only the reviewed editorial
# release may be staged from its PR before it is promoted to that branch.
source_ref=${2:-codex/stage-settings-typescript}
case "$source_ref" in
  codex/stage-settings-typescript) ;;
  codex/payo-seo-editorial-agents-20261229) ;;
  *) echo 'Not an approved Payo Stage branch.' >&2; exit 1 ;;
esac
if [[ "$source_ref" == codex/payo-seo-editorial-agents-20261229 ]]; then
  # The pinned installer can already have fetched the exact release. Do not
  # require a second connection (or an SSH key) in that case.
  if [[ "$(git rev-parse --verify -q FETCH_HEAD || true)" != "$target" ]]; then
    git fetch --no-tags origin "$source_ref" || git fetch --no-tags https://github.com/tianna1727git/KB.git "$source_ref"
  fi
else
  git fetch origin "$source_ref"
fi
git cat-file -e "$target^{commit}"
git merge-base --is-ancestor "$target" FETCH_HEAD
if [[ "$source_ref" == codex/payo-seo-editorial-agents-20261229 ]]; then
  reviewed_app=971179c72ffd9a7168499e8b392fdd90bc35c7f5
  git merge-base --is-ancestor "$reviewed_app" "$target"
  git diff --quiet "$reviewed_app" "$target" -- . ':!scripts/deploy-payo-stage-ui.sh' || {
    echo 'App files differ from the verified Help Center and Inna Guide release; stopped.' >&2; exit 1
  }
fi
# Permit the server's local pnpm settings only when the feature has not changed
# the tracked version. Git switch will retain the local modification in place.
git diff --quiet HEAD "$target" -- pnpm-workspace.yaml || {
  echo 'Target changes pnpm-workspace.yaml; resolve the configuration before deployment.' >&2
  exit 1
}
previous=$(git rev-parse HEAD)
[[ "$previous" == 002a56f4953e5e3c50b78c06d178c50a544ce144 ||
   "$previous" == 1eec5d513d3ce942695b76f27560306eee0db1a1 ||
   "$previous" == a356e079e1085f68b7a3e8dc076fbe929511e435 ||
   "$previous" == 21da9bb40f2e6a582f8b8db08bbb72efe236ca9b ||
   "$previous" == 775973a9fee24d4ab8041faa815eca18e5d8424b ||
   "$previous" == 306a850c74c47ae579b27f13a3e3190996a829e8 ||
   "$previous" == fe090b11c07f2e4ac3f27ea1bfb1f326a7767ba6 ||
   "$previous" == 6a8a59b216c547c95eea0b8f09fd7d3ade102f09 ||
   "$previous" == 0473506ef1cf8b23fdd52788b96b7eeb3f35a723 ||
   "$previous" == a1d806c3fe9f93044cf76f2f60c22e0ec4bccb67 ||
   "$previous" == 77e45704bd16d27df6a08a5412211f49d6814b92 ||
   "$previous" == 28f43b462656c20c511276687bbe0e81dbaed797 ||
   "$previous" == e4b59c51c7e937d969eb50c724bca4d00de43a5b ||
   "$previous" == b148ebfd0d427f8c9f601936573d77c20d02e7d7 ||
   "$previous" == 07c472fd1e569783a0911fdc79077f78c185c7ab ||
   "$previous" == 5f758a505719e80c82a7781798b78bfc93bbcd34 ||
   "$previous" == e141a400093c8274dea0efe751e2988e0d457ca0 ||
   "$previous" == 1b18e4a4638659a05eb4e22297ccdc8db01cbb15 ||
   "$previous" == 050b07386acaaeaa5a419004ad63019b59b5e280 ||
   "$previous" == 96c24f858c384548c25c008dfa174f917c2d4475 ||
   "$previous" == 46b243a6ea4fa5382c82533fe1558199ab2d5f16 ||
   "$previous" == 7655327ca137481261472089b614e60f553eee4e ||
   "$previous" == ebeb55a8bf9454c21735cf14323338c4ffb5f3ec ||
   "$previous" == 637342502270d1204c6c38da6a3f8e7a07d7fd51 ||
   "$previous" == 5913f415cd144ecef6f04e67f6be5f01fc1b94de ||
   "$previous" == fab9d06d2681b15527c00cb179eea83190f1dade ||
   "$previous" == 3a1e767e1256091cf08462317a05a01723ddf64a ||
   "$previous" == 2b912d3eb459c4e12f9464dc1ab99da7a02fbaac ||
   "$previous" == a8bdae6251d7040af4adbc1efbcfb5cacf77e652 ||
   "$previous" == 34b5fa9bda22fd86a5430709935cfe83fb53a390 ||
   "$previous" == b109ae16e87fda5d1b0249c21a80f15f4707b20a ||
   "$previous" == 6c73ff567f0965472b44c7ce6a2b99556bb5e8de ||
   "$previous" == 35e81bd2aed87229e568888925e809fe666c9267 ||
   "$previous" == 3f4b457993036902d4e62d5c476e90bd0a64a45e ||
   "$previous" == 52660ef7220cbe23e07aa4313d002461cd139ecd ||
   "$previous" == 73a048d1072b2a68ec2297fa8eed953a70980b18 ||
   "$previous" == 80d893472b013ea05a760be7dd542751afacb424 ||
   "$previous" == 7173082b0a4bef0d6f293373ba21a36dbc9953a4 ||
   "$previous" == 106ab25ca24b4d0d2fc14f6d058e1a9d48173acc ||
   "$previous" == 1ec264c4b3a3e0794651b6f05a2d686aa3461d6f ||
   "$previous" == 731003a4c8f9bd0ffa12617b1d8ff9c50cd7e6bc ||
   "$previous" == 212ea2d3f68ff78a3289a04f6ecaad54c8fca479 ||
   "$previous" == 0822ddc1ddde8eae498cbe2cfdb829cb7a90231c ||
   "$previous" == 1ce83e7d248c937f81ad2684e2c1c13460518260 ||
   "$previous" == e3ea28b8e210933a8a6d120cb73cf9ad3da5ded5 ||
   "$previous" == 9f2dd9b35979ab8493434e2bf6f96c67c58183eb ||
   "$previous" == e7f8194170bfa8d9c0aac9845a103ba21c8e1b3b ||
   "$previous" == fcdbcd3af07d66c41e5fec044910cfd0032ca186 ||
   "$previous" == cd6ffc89e47fb7ab0ad358c6f4eb2bf80aa5cf1b ||
   "$previous" == 647e89824d34a4e673f3252f9ae957744261c4ae || "$previous" == 97f23a70354428b5a4720d6c6205c47a05d09c25 || "$previous" == 95f18635f4f0b4c6ef3fb2a2f5e80b36039d057d || "$previous" == 8c8bd779b0d363427a054a392449f0d97a36dd2f || "$previous" == dbba4f448f337f235fe054182c2b61484cd45215 || "$previous" == 4e9c427f700b7834944316b0efd7a467d75c9759 || "$previous" == 548aa3e7d3f25815f29d6f23e2661a336ded643f || "$previous" == 0a10301718e8238147f017a36f1e45d6bca033c0 || "$previous" == 738e6a00057a32f89ce9809b44c81c8d14858938 || "$previous" == c474030c0b6c83aff76ae2d400a012891c5a5a3e || "$previous" == 012cb3180fe9b8064d778da2d3e9286f8ff07cbf || "$previous" == 2ae3f217d79d0a71a814369c8d36e92549fc018b || "$previous" == 9b74d78e58e1c1997e577c9a088c196b05e620e6 || "$previous" == dbdbcd754b65603c4fb0a8716310be4fc224cf85 || "$previous" == b87db8e08464cacf17b350d659a6897d70c91817 || "$previous" == 6208c6188ebee0291170b5cb0e40d068167d41bd || "$previous" == 26fcb39232b17e5da80c251ed30d23086714a291 || "$previous" == 1bf64a3df2abdc395fe1c83a0e5c769212fcc2f3 || "$previous" == bb8073a3799193ea20a774062d2ac54907d5e32f || "$previous" == fd3c3813bd01733a47e36d00dbad36014ee10f98 || "$previous" == 2002aaa0e672e3c295b4b32e70a580dd485a509f || "$previous" == c9b180e71ae4c1a7e49e545938591de47555d18b || "$previous" == 3827841e331fe7679ec634d4eb2c1ce02b4c19b7 || "$previous" == 2826ff5165e5295f4ab52d914d9fdf5e051cd894 || "$previous" == 2b1db74cc51ede26f8d94ca97af789366db36b89 || "$previous" == 7807c41b3161960ee2dd55bb8278a8a85641bc79 || "$previous" == 42d2c83c3f22f64232504d7ef87114066a202877 || "$previous" == 41c19be151442556007f22446647664dc2866ccf || "$previous" == 69db254d5db2e579ac4f12398b0229813e25ec1b || "$previous" == 32ce14a06047d65326a8b357a7a44736cd45b132 || "$previous" == 935bb7814b99180c96e7a3382bf3e97d0eb4371a || "$previous" == 454e0ef3bebf0a14164cf8a1d7a66463067132ea || "$previous" == 0b2b4f7d19227b260055904ce4039380cdf412d3 || "$previous" == 218602938ff5dc727166d235017cb45b3b2bfbc6 || "$previous" == 482411028694ec624158398136b9d114a9e57857 || "$previous" == 8283dc58b9ff0413f5c01b7ceba98c9977b2da4a || "$previous" == f25e5d5c7c15e2317aafaec4d8d4c16e47e3a84c || "$previous" == 9561f6a08a4020f672ae51545be515fa17d4a9e6 || "$previous" == 2fc16f0bb295245a2f59c80e6d919a1c2bca3e4c || "$previous" == 46b79ebb35cef3a90d976fede745b15a3ab728fb || "$previous" == "eab76172ae1cf6c9860fcd2e3507f97cf8e7aba6" || "$previous" == a976d541315f12e2603bd176b5037c3387c8b238 || "$previous" == "$expected" || "$previous" == "$target" || "$previous" == 77afcf5431ff03613538e0af7d9e0b4344bb0abf || "$previous" == ba9b7885175eb19e67dae93fb253ba9b1ab22bbf ]] || { echo 'Server code changed since review; stopped.' >&2; exit 1; }
previous_ref=$(git symbolic-ref --short -q HEAD || true)
backup=$(mktemp -d /home/ubuntu/payo-staging/payo-settings-backup.XXXXXX)
build_dir="$backup/build"
restore_code=false
restore_dist=false
worktree=false
cleanup() {
  result=$?
  trap - EXIT
  if [[ "$result" != 0 ]]; then
    echo "Deployment failed. Backup: $backup" >&2
    if $restore_dist; then
      if [[ -e "$repo/dist" ]]; then mv "$repo/dist" "$backup/failed-dist"; fi
      mv "$backup/previous-dist" "$repo/dist"
    fi
    if $restore_code; then git -C "$repo" switch --detach "$previous"; fi
    if [[ -n "$previous_ref" ]] && $restore_code; then git -C "$repo" switch "$previous_ref"; fi
    if $restore_dist; then sudo systemctl restart "$service" || true; fi
  fi
  if $worktree; then git -C "$repo" worktree remove --force "$build_dir" || true; fi
  exit "$result"
}
trap cleanup EXIT
cp -p dist/server/wrangler.stage.json "$backup/wrangler.stage.json"
cp -p pnpm-workspace.yaml "$backup/pnpm-workspace.yaml"
git worktree add --detach "$build_dir" "$target"
worktree=true
cp -p "$backup/pnpm-workspace.yaml" "$build_dir/pnpm-workspace.yaml"
# This update changes no dependency versions. Refuse reuse if lockfiles differ.
cmp pnpm-lock.yaml "$build_dir/pnpm-lock.yaml"
ln -s "$repo/node_modules" "$build_dir/node_modules"
if [[ "$source_ref" == codex/payo-seo-editorial-agents-20261229 ]]; then
  (
    cd "$build_dir"
    node --experimental-strip-types --test tests/seo-source-scope.test.mjs tests/insights-policy.test.mjs tests/geo-reader.test.mjs \
      tests/intent-ranking.test.mjs tests/intent-score.test.mjs tests/seo-nonpayment.test.mjs
    node --experimental-strip-types --test tests/seo-quality.test.mjs tests/seo-publication.test.mjs tests/seo-delivery.test.mjs \
      tests/seo-writer-audit.test.mjs tests/seo-verified-sources.test.mjs tests/seo-faq-output.test.mjs
    node --test tests/help-wiki.test.mjs tests/help-guide.test.mjs
    node tests/title-flow.integration.mjs
    node tests/insights-collection.integration.mjs
    node tests/insights-channels.integration.mjs
    node tests/official-site.integration.mjs
  )
fi
(cd "$build_dir" && npm run typecheck && npm run build)
test -s "$build_dir/dist/server/index.js"
test -s "$build_dir/dist/server/__vite_rsc_assets_manifest.js"
test ! -e "$build_dir/dist/client/payo-baidu-planner.zip"
if [[ "$source_ref" == codex/payo-seo-editorial-agents-20261229 ]]; then
  for face in moonless-sc-regular.otf source-han-sans-cn-vf.otf zqk-scribbled.ttf; do
    font="$build_dir/dist/client/fonts/$face"
    if [[ ! -s "$font" || "$(git hash-object "$font")" != "$(git rev-parse "$reviewed_app:public/fonts/$face")" ]]; then
      echo "Missing or changed workspace font: $face; stopped." >&2
      exit 1
    fi
  done
fi
# Check generated assets, not merely the source checkout. A 401 by itself
# cannot distinguish a new route from an old worker behind the gateway.
python3 - "$build_dir/dist" "$source_ref" <<'PY'
import re, sys
from pathlib import Path
for folder, markers in [('client', ['editorialProfile', 'profile-tabs', 'seo-editorial-v1', 'source-settings-fields', 'source-summary', 'brandSites']),
                        ('server', ['editorialProfile', 'editorialReview', 'seo-editorial-v1', 'citationPriority', 'smo', 'brandSites'])]:
    if sys.argv[2] == 'codex/payo-seo-editorial-agents-20261229':
        markers += ['insightsAnalyze', 'source-preview', 'suggestedGenre', 'seo-browser']
        markers += (['source-mode', 'source-insight-lines', 'sb-focus', 'rule-default',
                     'intent-score-panel', 'trafficPeak', 'source-choice-list', 'seo-publication', 'selfCheck',
                     'inna-guide:v1:', 'ig-spotlight', 'ih-wiki', 'ih-article', 'kb-evidence', 'seo-campaign', 'geo-question', 'article-review'] if folder == 'client'
                    else ['sourceAttribute', 'insightUsage', 'editorialTask', 'getAll(sourceId)', 'seo-quality-v1', 'selfCheck'])
    missing = set(markers)
    for asset in (Path(sys.argv[1]) / folder).rglob('*.js'):
        data = asset.read_bytes()
        if 'getAll(sourceId)' in missing and re.search(rb"""\.getAll\(\s*(['"`])sourceId\1\s*\)""", data):
            missing.discard('getAll(sourceId)')
        missing = {m for m in missing if m.encode() not in data}
        if not missing:
            break
    if missing:
        raise SystemExit(f'Incomplete {folder} build: {sorted(missing)}')
    print(f'Payo {folder} verified: {", ".join(markers)}')
PY
python3 - "$backup/wrangler.stage.json" "$build_dir/dist/server/wrangler.stage.json" <<'PY'
import json, sys
from pathlib import Path
c = json.loads(Path(sys.argv[1]).read_text())
v = c.get('vars', {})
assert v.get('AUTH_WORKSPACE') == 'kb', 'Configuration does not target Payo'
assert v.get('STUDIO_AUTH_MODE') == 'gateway', 'Unexpected authentication mode'
assert v.get('AUTH_PUBLIC_ORIGIN', '').rstrip('/') == 'https://stage.tianna.net.cn', 'Unexpected origin'
assert c.get('main') in ('index.js', './index.js'), 'Unexpected worker entrypoint'
c['find_additional_modules'] = True
rules = c.setdefault('rules', [])
if not any(r.get('type') == 'ESModule' and '**/*.js' in r.get('globs', []) for r in rules):
    rules.append({'type': 'ESModule', 'globs': ['**/*.js', '**/*.mjs']})
Path(sys.argv[2]).write_text(json.dumps(c, indent=2) + '\n')
PY
git switch --detach "$target"
restore_code=true
mv "$repo/dist" "$backup/previous-dist"
restore_dist=true
mv "$build_dir/dist" "$repo/dist"
sudo systemctl restart "$service"
healthy=false
for attempt in {1..15}; do
  code=$(curl -s -o /dev/null -w '%{http_code}' --connect-timeout 1 --max-time 2 'http://127.0.0.1:5184/api/studio/editorialProfile?channel=seo&role=research' || true)
  if [[ "$code" == 401 ]] && systemctl is-active --quiet "$service"; then healthy=true; break; fi
  sleep 2
done
$healthy || { echo 'Local authenticated service did not become ready.' >&2; exit 1; }

echo "Payo Stage deployed: $target"
echo "Rollback artifacts: $backup/previous-dist"
echo "Payo service: $(systemctl is-active "$service")"
if [[ "$source_ref" == codex/payo-seo-editorial-agents-20261229 ]]; then
  echo "Payo verified: Help Wiki, Inna Guide spotlight, workspace fonts and SEO editorial tools | app $reviewed_app"
  echo 'Check Inna Guide: click Inna on step 4 while Calendar loads and confirm step 5 at https://stage.tianna.net.cn/'
fi
echo 'Existing data, accounts, gateway, PMI, runtime secrets and Nginx were preserved.'
