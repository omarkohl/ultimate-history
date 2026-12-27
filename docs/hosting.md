# Hosting the Site

Everybody can browse the data. GitHub users can edit in a draft that only they
see. Users on a list are editors: "Publish" makes their draft live and also a commit on a review branch. Other users
send their draft to the editors, who accept or reject each change. Reasons:
[ADR 003](adr/003-hosted-version.md), [ADR 005](adr/005-json-files-drafts-and-feedback.md).

## Try it

This starts a read-only copy of the site on your computer, at <http://localhost:8765>. You need only Docker.

```bash
docker run --rm --publish 127.0.0.1:8765:8765 \
  --env UH_PUBLIC_URL=http://localhost:8765 \
  --env UH_GIT_REMOTE=https://github.com/omarkohl/ultimate-history.git \
  ghcr.io/omarkohl/ultimate-history
```

The image has the app only. The server clones the data from `UH_GIT_REMOTE` at the start. To edit on your own
computer, use the [local app](development.md#local-web-app-and-api).

## Images

`ghcr.io/omarkohl/ultimate-history`, for `linux/amd64` and `linux/arm64`:

| Tag | Content |
|---|---|
| `latest` | newest release of the app |
| `<version>` (`1.2.3`) | one release, to stay on it or go back to it |
| `<major>.<minor>` (`1.2`) | newest release with this start |

The app has its own versions (git tags `app/v1.2.3`), separate from the deck (`v0.5.0`). The data always comes from
`main`. If a change of its format is too new for the app, the server keeps its old data until you update.

## Set up

You need a server with Docker, ports 80 and 443 open, and a domain name that points to it.

1. **GitHub login:** create an OAuth app (GitHub: Settings, Developer settings, OAuth Apps).
   Callback URL: `https://<your domain>/auth/callback`. The app asks for no permissions.
2. **Push access:** create a fine-grained token for the data repository only, with the permission
   "Contents: read and write". Protect the `main` branch: the server never pushes to it, and the
   protection makes sure that the token cannot do it.
3. **Files:** the server needs three files from [`deploy/`](../deploy), not the repository.

   ```bash
   mkdir ultimate-history && cd ultimate-history
   url=https://raw.githubusercontent.com/omarkohl/ultimate-history/main/deploy
   curl --fail --remote-name-all "$url/compose.yaml" "$url/Caddyfile" "$url/hosted.env.example"
   cp hosted.env.example hosted.env
   chmod 600 hosted.env   # it will contain secrets
   ```

4. **Settings and start:** fill in `hosted.env`, then:

   ```bash
   docker compose --env-file hosted.env up --detach
   ```

Caddy gets the TLS certificate by itself. Without the GitHub values the site is read-only.

| Variable | Meaning |
|---|---|
| `UH_IMAGE` | image to run, for Compose only (`ghcr.io/omarkohl/ultimate-history:latest`) |
| `UH_PUBLIC_URL` | address of the site; requests for other hosts are refused |
| `UH_GIT_REMOTE` | repository to clone (HTTPS) |
| `UH_GIT_TOKEN` | token for the push |
| `UH_GITHUB_CLIENT_ID`, `UH_GITHUB_CLIENT_SECRET` | the OAuth app |
| `UH_SESSION_SECRET` | signs the login cookies; a new value signs everybody out |
| `UH_EDITORS` | GitHub logins, comma-separated; they publish and review. Not `*`: then every GitHub user can publish |
| `UH_PRIVACY_NAME`, `UH_PRIVACY_CONTACT` | your name and an e-mail address (or a web page) for the privacy notice; both turn on feedback and suggestions |
| `UH_SMTP_HOST`, `UH_SMTP_PORT`, `UH_SMTP_USER`, `UH_SMTP_PASSWORD` | mail server for the [notifications](#e-mail-to-the-editors); without a host the app sends no e-mail |
| `UH_SMTP_SECURITY` | `starttls` (default, port 587), `tls` (port 465) or `none` (port 25, without a password) |
| `UH_MAIL_FROM`, `UH_MAIL_TO` | sender, and one or more receivers, comma-separated |
| `UH_MAIL_WAIT_MINUTES` | quiet time before the e-mail about feedback (30) |
| `UH_GIT_BRANCH`, `UH_GIT_UPSTREAM` | review branch (`web-edits`) and source branch (`main`) |

## Review the edits

The server pushes to `web-edits` some seconds after an edit. Open a pull request from
`web-edits` to `main`, review it and merge it with a **merge commit**. (After a squash, a later edit
of the same row can conflict.) The branch can stay; the next edits use it again.

The server fetches every 5 minutes and merges `main` into its data. If that fails, the site keeps
its data, editors see it below the header, and the log has the reason. To repair it, merge `main`
into `web-edits` on your computer, resolve the conflict and push `web-edits`.

## Feedback and suggestions

With `UH_PRIVACY_NAME` and `UH_PRIVACY_CONTACT`, visitors can send a message without an account, and the app shows
a privacy notice. **Read the notice before you turn it on** (`web/src/Privacy.tsx`): it is a draft, not legal advice.
Add who runs your server, and any log or statistics that you add.

- Every GitHub user can then also send a draft for review. Without the two settings, only editors can edit.
- A message can be about one field of a note, and can have a contact (optional).
- Editors see the number of open messages and drafts, and the list. "Done" deletes a message with its contact;
  with the checkboxes and "Delete selected" you delete many. After 12 months the server deletes it.
- Limits: 2,000 characters, one message every 10 seconds for each address (one IPv6 network counts as one, and so
  does a home or a school), and 2,000 open messages, so that nobody can fill the disk. Then the app accepts
  new messages only after you delete old ones. The addresses are in memory only, for about a minute. The server reads the last address in `X-Forwarded-For`, so it must
  be behind a proxy that sets this header, like the Caddy of the Compose file.

### E-mail to the editors

With `UH_SMTP_HOST`, `UH_MAIL_FROM` and `UH_MAIL_TO`, the app sends an e-mail when somebody sends feedback or a draft
for review. All new feedback is one e-mail: 30 minutes after the last message (`UH_MAIL_WAIT_MINUTES`), or 24 hours
after the first one at the latest. It has the texts, the contacts and links to the notes, at most 50 messages. If there
is only one message, "Reply" goes to its contact if that is an e-mail address. A draft is an e-mail of its own, at once. The list in the app stays complete: a mail that fails is only in the log, and after 30 mails in an hour the app
sends no more.

The privacy notice then says that the editors get the message by e-mail and delete it there too. **So delete the mail
when you click "Done".**

## Backup

- The messages and the drafts are in `/data/feedback.sqlite`, not in git. New pictures of drafts are in
  `/data/repo/.cache/uploads` and are not in this backup. **Backup:** once a day, from the computer that keeps it:

  ```bash
  ssh <server> 'cd ultimate-history && docker compose --env-file hosted.env exec -T app python -c "import sqlite3; print(chr(10).join(sqlite3.connect(\"/data/feedback.sqlite\").iterdump()))"' \
    > "feedback-$(date +%F).sql"
  find . -name 'feedback-*.sql' -mtime +29 -delete   # the notice promises 30 days
  ```

  To restore: `sqlite3 feedback.sqlite < feedback-<date>.sql`. A lost file loses only open messages and
  drafts, never a published note.

## Operation

- **Update:** `docker compose --env-file hosted.env up --pull always --detach`. New data needs no update,
  the server fetches it.
- **Go back:** set `UH_IMAGE` in `hosted.env` to an older version and run the start command again.
- **Data:** the volume `data` holds the clone. Edits that are not pushed yet exist only there. After
  a successful push it can be deleted; the server clones it again.
- **Access:** remove a login from `UH_EDITORS` and restart. The change applies to open sessions too.
- **Logs:** `docker compose --env-file hosted.env logs app`.
- **State:** `docker compose --env-file hosted.env ps` shows `healthy` when the site answers and the data is valid.
- **Other proxy:** remove the service `proxy`, publish the port of `app` (`127.0.0.1:8765:8765`), keep the
  original `Host` header, and add TLS and compression in the proxy.
- One server process per data volume.
