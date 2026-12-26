# Where everything runs

| | Where | What puts it there |
|---|---|---|
| The page | Cloudflare, as a Worker that has no program, only files | A push to `main` of this repo on GitHub |
| `keyhole`, `lookout`, `glove`, and the three in the glass box | The cluster | A push to `main` of keyhole's repo on Gitea |
| Their accounts, guards, quotas and network rules | The cluster | A push to `main` of the homelab repo on GitHub |
| Keyhole's address, and what Cloudflare must not do to the page | Cloudflare | `terraform apply` in `external/cloudflare` of the homelab repo |

The page's own address isn't in Terraform. Cloudflare made it for the Worker, because `wrangler.jsonc` asks for it.

## The first time

The order kept every step harmless until the next one:

1. **The homelab repo.** It adds the namespaces `glovebox` and `glovebox-gate`, glove's account with its few rights, and the
   policy, quotas and network rules around it. It also lets lookout list Argo CD's applications and read the metrics. Argo CD
   needed a few minutes and several attempts, because the projects that allow all of this change in the same push. The app
   `glovebox` shows an error until step 2, because its folder isn't there yet.
2. **Keyhole's repo.** `glove` can't start until the workflow has built the new image and written it down. From here on,
   strangers can act, also without the page: `keyhole.thanaspapa.com` answers everyone.
3. **Terraform.** It only adds the page's address to the rule `website_plain_pages`. Without that, Cloudflare writes a script
   into the page that the page's own security policy forbids.
4. **This repo.** `npx wrangler deploy` makes the Worker, its address and its certificate. After that, the Worker gets
   connected to the repo on GitHub, with these settings:

   | | |
   |---|---|
   | Build command | `npm ci --ignore-scripts && ./build.sh` |
   | Deploy command | `npx wrangler deploy` |
   | Variables for the build | `SKIP_DEPENDENCY_INSTALL=1`, because the build command does that itself, without scripts |

   GitHub only tells Cloudflare about a push if Cloudflare's app may see the repo. That's set at
   <https://github.com/settings/installations>, under "Cloudflare Workers and Pages". It may, so a push is enough.

Before any of this, all of it had run on a copy, see `dev/copy.sh`.

## What to look at after a change

- The line under the drawing says "Live", and every part has its blocks.
- Press all five buttons under "Now pull one out". The last one should be undone by Argo CD, not by glove. The list below says
  who it was.
- Read a line under "What they all write down", and one behind a step of the experiment. What's on the list in keyhole's repo gets
  out, and the rest is blacked out.
- Show the guards a request with only "Take whatever image is the latest". That's the one that gets as far as Kyverno.
- Measure the way under "Cloudflare". It should name the building that's near you.
- Wake one of the apps.
- `kubectl -n keyhole logs deployment/glove` should have no complaints, except for "no answer" while keyhole was starting.
  In the log of `lookout`, the last line should be "Panel: All is well". A new one gets no answer from Prometheus in its first
  minute, because the other laptop's firewall doesn't know its address yet.

The recordings are what the buttons play while the homelab is off. After a change to the glass box, make them again. This
really breaks the three, five times:

```bash
SITE=https://homelab.thanaspapa.com KEYHOLE=https://keyhole.thanaspapa.com node dev/record.mjs one all new bad drift log
```

`log` is for the lines from the logs, which visitors can read then, too. They come through a small window in front of Loki,
`log-window` in the homelab repo, which always asks the same questions. Lookout says "Logs: All is well" when it gets through.

## Taking it back

| | |
|---|---|
| The five buttons and the guards | `replicas: 0` in `deploy/k8s/glove.yaml` in keyhole's repo. The page says that glove isn't running, and the rest goes on. |
| A version of the page | `npx wrangler rollback`, or a push that undoes the commit. |
| The page | `npx wrangler delete`. Look under DNS whether the address is gone too. The certificate stays under SSL/TLS until it's deleted there. |

What's in the cluster has to go through Git. Argo CD undoes what's only changed there, which is the point of the fifth button.
