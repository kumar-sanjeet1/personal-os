# TripzOS Public MCP Gateway

This guide makes the TripzOS Brain MCP available to team members, cloud AI
clients, and scheduled agents without SSH tunnels.

The production shape is:

```text
Cloud AI client
  -> https://brain.tripzsearch.com/mcp
  -> Nginx TLS gateway
  -> http://127.0.0.1:8787/mcp on OpenClaw
  -> TripzOS Brain
  -> Supabase
```

The Brain service stays bound to loopback. Nginx exposes only `/mcp` and
`/health`.

## 1. Create Access Tokens

On the OpenClaw machine:

```bash
cd /home/ubuntu/workspace/personal-os
npm run openclaw:create-token -- arya team
npm run openclaw:create-token -- kajal team
npm run openclaw:create-token -- content-agent agent
npm run openclaw:create-token -- finance-agent agent
```

Append the generated entries to `.env.openclaw`:

```env
BRAIN_ACCESS_TOKENS=arya:team:<token>,kajal:team:<token>,content-agent:agent:<token>,finance-agent:agent:<token>
```

Keep `BRAIN_TOKEN` as the owner/admin fallback token.

### Roles

| Role | Intended Use | Access |
|---|---|---|
| `admin` | Sanjeet / trusted owner client | Full MCP access, approvals, conversions, deletes |
| `team` | Human teammates | Read context, capture/update tasks, comment/request revisions |
| `agent` | OpenClaw or scheduled AI agents | Read context, create Workspace proposals, update assigned agent tasks |
| `read` | Dashboards or research clients | Read/search only |

## 2. Restart Brain

```bash
sudo systemctl restart orbit-brain
sudo systemctl status orbit-brain --no-pager
```

Verify locally:

```bash
TOKEN="<team-or-agent-token>"
curl -s http://127.0.0.1:8787/mcp \
  -H "authorization: Bearer $TOKEN" \
  -H "content-type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```

Expected: a valid JSON-RPC response. Team and agent tokens will see only the
tools their role can use.

## 3. Add Nginx Gateway

Copy the template:

```bash
sudo cp deploy/openclaw/nginx-tripzos-mcp.conf.example /etc/nginx/sites-available/tripzos-mcp
sudo nano /etc/nginx/sites-available/tripzos-mcp
```

Replace:

```text
brain.tripzsearch.com
```

with your chosen domain.

Enable it:

```bash
sudo ln -sf /etc/nginx/sites-available/tripzos-mcp /etc/nginx/sites-enabled/tripzos-mcp
sudo nginx -t
sudo systemctl reload nginx
```

## 4. Add HTTPS

Point your DNS record to the OpenClaw public IP, then run:

```bash
sudo certbot --nginx -d brain.tripzsearch.com
sudo nginx -t
sudo systemctl reload nginx
```

If you do not have a domain yet, use the EC2 public DNS over HTTP only for short
testing. Do not put long-lived team tokens on plain HTTP.

## 5. Connect AI Clients

Use this MCP config:

```json
{
  "mcpServers": {
    "tripzos-brain": {
      "url": "https://brain.tripzsearch.com/mcp",
      "headers": {
        "Authorization": "Bearer <CLIENT_TOKEN>"
      }
    }
  }
}
```

For Claude Code or other local clients that do not support remote headers, keep
using the SSH tunnel method from
[`docs/ai-client-setup-and-execution-guide.md`](./ai-client-setup-and-execution-guide.md).

## 6. Verify Public Access

From your laptop or any non-OpenClaw network:

```bash
TOKEN="<client-token>"
BASE="https://brain.tripzsearch.com"

curl -s "$BASE/health"

curl -s "$BASE/mcp" \
  -H "authorization: Bearer $TOKEN" \
  -H "content-type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-11-25","capabilities":{},"clientInfo":{"name":"public-smoke","version":"1"}}}'

curl -s "$BASE/mcp" \
  -H "authorization: Bearer $TOKEN" \
  -H "content-type: application/json" \
  -d '{"jsonrpc":"2.0","id":2,"method":"tools/list"}'
```

Expected:

- `/health` returns `status: ok`.
- MCP initializes.
- `tools/list` returns tools appropriate for that token role.
- Admin-only tools are hidden for `team`, `agent`, and `read` tokens.

## 7. Operating Rules

For team and cloud AI clients:

- Read context before mutation.
- Use Stream Knowledge before stream work.
- Use Workspace proposals for large plans.
- Keep approvals and task conversion admin-only.
- Use task events for status updates.
- Never share the owner `BRAIN_TOKEN`.

For scheduled agents:

- Use an `agent` token.
- Submit larger plans with `workspace_create_proposal`.
- Update only assigned execution tasks with agent tools.
- Propose Stream Knowledge updates after meaningful work.

## 8. Revoking Access

To revoke a client:

1. Remove its entry from `BRAIN_ACCESS_TOKENS`.
2. Restart Brain:

```bash
sudo systemctl restart orbit-brain
```

The token stops working immediately after restart.
