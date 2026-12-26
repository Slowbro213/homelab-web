# Going online for the first time

Everything is ready on branches in three repos, and nothing has been pushed. The order below keeps every step harmless
until the next one: strangers can break the three from step 3 on, and find the page from step 4 on.

All of it has run on a copy, see `dev/copy.sh`. Of the real homelab, only `lookout` has seen anything so far. It ran on my PC
on 26 December 2026, could only read, and got everything right.

## 1. This repo, so that there's an image

1. Create the empty repo `homelab-web` on Gitea. The page links to it, so make it public, or take out both links: the
   line `code` of `this-page` in `content/parts.yaml`, and "The code of this page" in `web/pages/all.html`.
2. Give its Actions the secrets `ZOT_USERNAME` and `ZOT_PASSWORD`, the same as in keyhole's repo. If it's private, it needs
   `GITEA_TOKEN`, too.
3. Push it:

   ```bash
   git remote add gitea "$(git -C ../keyhole remote get-url origin | sed 's/keyhole\.git$/homelab-web.git/')"
   git push -u gitea main
   ```

When the workflow is through, the registry has `frontends/homelab-web:main`.

## 2. The homelab repo: accounts, fences and the site

```bash
cd ~/Github/homelab
git merge --ff-only control-panel
git push origin main
```

Read the branch first: `git diff main...control-panel`. It adds the namespaces `glovebox`, `glovebox-gate` and
`homelab-web`, glove's account with its few rights, the policy and quotas around it, network rules, and two apps. It also
lets lookout list Argo CD's applications and read the metrics, and keeps the lamps out of Prometheus.

The app `glovebox` shows an error until step 3, because its folder isn't there yet.

## 3. Keyhole: glove and the three

```bash
cd ~/Gitea/keyhole
git merge --ff-only glovebox
git push origin main
```

`glove` can't start until the workflow has built the new image and written it down, which takes a few minutes. Keyhole
itself goes on with the old one until then.

**From here on, strangers can act,** also without the page: `keyhole.thanaspapa.com` answers everyone.

## 4. The address

```bash
cd ~/Github/homelab/external/cloudflare
sops exec-env ../secrets.yaml 'terraform plan -out=tfplan'
sops exec-env ../secrets.yaml 'terraform apply tfplan'
```

The plan should have one new DNS record, a new line in the tunnel's routes, and a changed page rule. If there's more in it,
somebody has changed something in the dashboard.

## 5. The cache

The cache rule `website_cache` isn't in Terraform, because the token may not touch cache rules. It only covers
`thanaspapa.com`, so `homelab.thanaspapa.com` has to be added to it by hand. Without that, the page is gone whenever the
homelab is, and with it stays for up to a week. That's what the recordings are for.

```bash
curl -sI https://homelab.thanaspapa.com | grep -i cf-cache-status     # twice; the second time it says HIT
```

## 6. Look at it

- The line under the drawing says "Live", and every part has its blocks.
- Press all five buttons under "Now pull one out". The last one should be undone by Argo CD, not by glove. The list below says
  who it was.
- Show the guards a request with only "Take whatever image is the latest". That's the one that gets as far as Kyverno.
- Measure the way under "Cloudflare". It should name the building that's near you.
- Wake one of the apps. This couldn't be tried on the copy.
- `kubectl -n keyhole logs deployment/glove` should have no complaints, except for "no answer" while keyhole was starting.

## 7. Afterwards

- Record the five experiments again, this time from the real homelab, and push that. So far the recordings say that they're
  from a copy.

  ```bash
  SITE=https://homelab.thanaspapa.com KEYHOLE=https://keyhole.thanaspapa.com node dev/record.mjs one all new bad drift
  ```

- Link to it from thanaspapa.com.
- Remove the worktrees: `git worktree remove ../homelab-control-panel` in the homelab repo, `git worktree remove
  .worktrees/glovebox` in keyhole's, and `.worktrees/taken-apart` and `.worktrees/ideas` in this one.
- Take down the preview on the PC: `dev/preview.sh down`.

## Taking it back

| | |
|---|---|
| The five buttons and the guards | `replicas: 0` in `deploy/k8s/glove.yaml` in keyhole's repo. The page says that glove isn't running, and the rest goes on. |
| The page | Take `homelab` out of `tunnel_hostnames` in `external/cloudflare/locals.tf`, and apply that. |

Do it through Git. Argo CD undoes what's only changed in the cluster, which is the point of the fifth experiment.
