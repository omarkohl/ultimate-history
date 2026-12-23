# Hosting the Site

Everybody can browse the data. GitHub users on a list can edit. Each edit is live at once and is
also a commit on a review branch. Reasons: [ADR 003](adr/003-hosted-version.md).

## Set up

You need a server with Docker, ports 80 and 443 open, and a domain name that points to it.

1. **GitHub login:** create an OAuth app (GitHub: Settings, Developer settings, OAuth Apps).
   Callback URL: `https://<your domain>/auth/callback`. The app asks for no permissions.
2. **Push access:** create a fine-grained token for the data repository only, with the permission
   "Contents: read and write". Protect the `main` branch: the server never pushes to it, and the
   protection makes sure that the token cannot do it.
3. **Settings and start:**

   ```bash
   cd deploy
   cp hosted.env.example hosted.env   # fill it in; it is ignored by version control
   docker compose --env-file hosted.env up --build --detach
   ```

Caddy gets the TLS certificate by itself. Without the GitHub values the site is read-only.
To update: get the new source version, then run the last command again.

| Variable | Meaning |
|---|---|
| `UH_PUBLIC_URL` | address of the site; requests for other hosts are refused |
| `UH_GIT_REMOTE` | repository to clone (HTTPS) |
| `UH_GIT_TOKEN` | token for the push |
| `UH_GITHUB_CLIENT_ID`, `UH_GITHUB_CLIENT_SECRET` | the OAuth app |
| `UH_SESSION_SECRET` | signs the login cookies; a new value signs everybody out |
| `UH_EDITORS` | GitHub logins, comma-separated; `*` lets every GitHub user edit |
| `UH_GIT_BRANCH`, `UH_GIT_UPSTREAM` | review branch (`web-edits`) and source branch (`main`) |

## Review the edits

The server pushes to `web-edits` some seconds after an edit. Open a pull request from
`web-edits` to `main`, review it and merge it with a **merge commit**. (After a squash, a later edit
of the same row can conflict.) The branch can stay; the next edits use it again.

The server fetches every 5 minutes and merges `main` into its data. If that fails, the site keeps
its data, editors see it in the status bar, and the log has the reason. To repair it, merge `main`
into `web-edits` on your computer, resolve the conflict and push `web-edits`.

## Operation

- **Data:** the volume `data` holds the clone. Edits that are not pushed yet exist only there. After
  a successful push it can be deleted; the server clones it again.
- **Access:** remove a login from `UH_EDITORS` and restart. The change applies to open sessions too.
- **Logs:** `docker compose --env-file hosted.env logs app`.
- **Other proxy:** use only the service `app`, keep the original `Host` header, and add TLS and
  compression in the proxy.
- One server process per data volume.
