# funtest

A generative pastel poster maker. Every poster is drawn from a seed string, so the same seed always gives the same poster and the URL hash reproduces it exactly. Six composition types, eight pastel palettes, a 1600x2200 PNG download. No build step, no backend: three static files served by nginx.

## Deploying

**`git push` to `main` is the deploy.** Nothing else. GitHub Actions builds a `linux/arm64`
image, pushes it to `ghcr.io/rafikee/funtest:latest`, and calls the Coolify API, which
pulls the new image on the baradapi Pi and restarts the container.

```bash
~/.claude/skills/newapp/scripts/watch-deploy.sh funtest     # follow the build + deploy
~/.claude/skills/newapp/scripts/verify-app.sh funtest e7d3qwbxors1ujhgqsptgqzd 8101
```

Roughly a minute end to end for a small image.

**Don't watch "the latest run" and don't stop at a 200.** Both lie on a redeploy:

- `gh run watch` with no run id (and `gh run list --limit 1`) takes the newest row, and
  GitHub often hasn't created your run yet seconds after a push — so it reports the
  *previous* commit's `completed success`. `watch-deploy.sh` keys on
  `headSha == git rev-parse HEAD` instead, and waits when there's no run yet.
- `curl https://funtest.barada.dev/` returns 200 from the container you're replacing. `verify-app.sh`
  compares GHCR's `:latest` digest against both the `:<HEAD sha>` tag and the digest the
  running container was pulled from, which is what actually proves Coolify pulled. Run it
  from inside this repo or it skips the HEAD half.

**Never `docker build` on the Pi, and never deploy by hand.** Source builds peg the Pi's
load past 20 and drop SSH; the whole pipeline exists to prevent that. If a deploy needs
forcing without a code change:

```bash
gh workflow run build-and-deploy -R rafikee/funtest
```

## This app's values

| | |
|---|---|
| Public URL | `https://funtest.barada.dev` |
| Image | `ghcr.io/rafikee/funtest:latest` (public) |
| Coolify app UUID | `e7d3qwbxors1ujhgqsptgqzd` |
| Ports | host `8101` → container `80` |
| Server | `baradapi` (Pi 5, `ssh baradapi`) |

## Secrets and env vars

Never bake them into the image — it's public. Coolify injects env at runtime; set them
through the Coolify UI at https://coolify.barada.dev, or the API
(`/api/v1/applications/e7d3qwbxors1ujhgqsptgqzd/envs`), then redeploy.

## When a deploy doesn't take

```bash
cd ~/dev/funtest && ~/.claude/skills/newapp/scripts/verify-app.sh funtest e7d3qwbxors1ujhgqsptgqzd 8101
```

Eight checks from the image outward; the first failure names the layer. Common ones: a 502
with the container healthy means the host port isn't bound or the tunnel ingress is wrong;
`running:unknown` in Coolify is normal for an app with no healthcheck; check 4 failing
(container digest != GHCR `:latest`) means Coolify never pulled and the site is serving the
old build behind a perfectly good 200 — re-trigger with
`gh workflow run build-and-deploy -R rafikee/funtest`.

Full pipeline docs, including how this app was created and how to tear it down:
`~/dev/new-app-runbook.md`. Changing the port or the hostname touches three places (Coolify
`ports_mappings`, `/etc/cloudflared/config.yml` on the Pi, and the Cloudflare DNS record) —
read that runbook before touching any of them.
