# GMBOT Image Transfer MCP

This MCP server downloads a ChatGPT-provided image and uploads it directly to
TechnovaHub Business. It does not forward images to n8n and it never publishes
an image automatically.

## Configuration

Set `TECHNOVAHUB_API_URL` to the HTTPS TechnovaHub API origin. Do not put a
user JWT, shared JWT, Google token, or any other access token in the MCP
environment.

In production, ChatGPT must obtain a short-lived OAuth access token from the
registered TechnovaHub OAuth client. Each MCP HTTP request carries that token:

```text
Authorization: Bearer <short-lived MCP OAuth access token>
```

The MCP server validates the token with TechnovaHub before downloading the
ChatGPT file. TechnovaHub revalidates the user, workspace membership and role
on every upload, resolves the user's workspace-owned Google Drive connection,
and saves the image as `PENDING_REVIEW`.

## OAuth flow

TechnovaHub is the OAuth 2.1 authorization server. ChatGPT must use the
registered client and authorization-code flow with PKCE S256. OAuth is
disabled until `MCP_OAUTH_ENABLED=true` is configured on TechnovaHub and the
exact client redirect URIs have been registered there. The MCP server does not
store user tokens or Google credentials.

## Upload and review lifecycle

`upload_generated_image` calls:

```text
POST /api/mcp/google-post-media/single
```

The backend stores the image in the authenticated workspace's connected Drive
folder as `PENDING_REVIEW`. An owner or administrator must explicitly call the
review API to move it to `AVAILABLE`; only `AVAILABLE` media can be reserved
by Google Post publishing. Rejected, reserved, or consumed media cannot be
approved or rejected again.
