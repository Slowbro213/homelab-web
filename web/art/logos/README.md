# Logos

Each file here is a logo that the page shows next to a name, and that the drawing cuts out of a block. It has two paths: the
edge around the logo, and the ink in it. They're made by a script out of the real ones:

```bash
node web/art/logos.mjs postgres postgres.svg        # needs Firefox
```

To give an app a logo, put its file here and its name after `logo` in `content/parts.yaml`. If it only writes into the logs, that goes into `content/lines.yaml`. The build stops if an app has none, or
if there's a logo that nobody needs. If a program has no logo, or if its owner's logo isn't mine to show, it gets an icon for what
it does.

| Logos | Where they're from | License |
| --- | --- | --- |
| argo, authentik, cloudflare, falco, gitea, grafana, kubernetes, linux, longhorn, nats, neo4j, postgres, prometheus, redis, tailscale, traefik, vault | [Simple Icons](https://simpleicons.org) | CC0 1.0 |
| cert-manager, cloudnativepg, keda, kyverno, velero, zot | [CNCF](https://github.com/cncf/artwork) | the Linux Foundation's [guidelines](https://www.linuxfoundation.org/trademark-usage/) |
| loki | [Dashboard Icons](https://github.com/homarr-labs/dashboard-icons) | Apache 2.0 |
| rustfs | [its own console](https://github.com/rustfs/console) | Apache 2.0 |
| systemd | [its own site](https://brand.systemd.io), by Tobias Bernard. I made it black and white | CC BY-SA 4.0 |
| pgadmin | [its own repo](https://github.com/pgadmin-org/pgadmin4) | PostgreSQL License, see `LICENSES.txt` |
| badge, disk, ghost, hourglass, key, runner, terminal | [Phosphor](https://phosphoricons.com) | MIT, see `LICENSES.txt` |
| dedup, pawn | my own projects | |

The snowflake of NixOS in `web/model/shapes.ts` is from Simple Icons as well. All of these logos belong to their owners, who have
nothing to do with this page. They're only here to show what I run.
