# Going online for the first time

Everything is ready on branches in three repos, and nothing has been pushed. The order below keeps every step harmless
until the next one: strangers can reach the button from step 3 on, and find the page from step 4 on.

Nothing in here has been tried on the real homelab. All of it has run on a copy, see `dev/copy.sh`.

## 1. This repo, so that there's an image

1. Create the empty repo `homelab-web` on Gitea. The page links to it, so make it public, or take the line
   `visit` of `this-page` out of `content/parts.yaml`.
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

## 3. Keyhole: the button

```bash
cd ~/Gitea/keyhole
git merge --ff-only glovebox
git push origin main
```

`glove` can't start until the workflow has built the new image and written it down, which takes a few minutes. Keyhole
itself goes on with the old one until then.

**From here on, the button is public,** also without the page: `keyhole.thanaspapa.com` answers everyone.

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

- The strip at the top says "Live", and all lamps on the big wall have their place.
- Press the button in all five positions. "Behind Git's back" should be undone by Argo CD, not by glove. The printout says
  who it was.
- Show the guards a manifest with only `latest` switched on. That's the one that gets as far as Kyverno.
- Wake one of the apps. This couldn't be tried on the copy.
- `kubectl -n keyhole logs deployment/glove` should have no complaints, except for "no answer" while keyhole was starting.

## 7. Afterwards

- Record the five experiments again, this time from the real homelab, and push that. So far the recordings say that they're
  from a copy.

  ```bash
  SITE=https://homelab.thanaspapa.com KEYHOLE=https://keyhole.thanaspapa.com node dev/record.mjs one all new bad drift
  ```

- Link to it from thanaspapa.com.
- Remove the two worktrees: `git worktree remove ../homelab-control-panel` in the homelab repo, and
  `git worktree remove .worktrees/glovebox` in keyhole's.

## Taking it back

| | |
|---|---|
| The button and the guards | `replicas: 0` in `deploy/k8s/glove.yaml` in keyhole's repo. The page says that it's locked, and the rest goes on. |
| The page | Take `homelab` out of `tunnel_hostnames` in `external/cloudflare/locals.tf`, and apply that. |

Do it through Git. Argo CD undoes what's only changed in the cluster, which is the point of the fifth experiment.
