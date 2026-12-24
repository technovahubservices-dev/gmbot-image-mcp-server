
import "dotenv/config";
import express from "express";
import axios from "axios";
import FormData from "form-data";
import { AsyncLocalStorage } from "node:async_hooks";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { z } from "zod";
import { validateImageBuffer } from "./imageValidation.js";

const PORT = Number(process.env.PORT || 3001);
const TECHNOVAHUB_API_URL = (process.env.TECHNOVAHUB_API_URL || "").trim().replace(/\/$/, "");
const MCP_PUBLIC_URL = (process.env.MCP_PUBLIC_URL || "").trim().replace(/\/$/, "");
const MCP_RESOURCE_URI = (process.env.MCP_RESOURCE_URI || MCP_PUBLIC_URL).trim().replace(/\/$/, "");
const MCP_OAUTH_ISSUER = (process.env.MCP_OAUTH_ISSUER || TECHNOVAHUB_API_URL).trim().replace(/\/$/, "");
const MCP_OAUTH_ENABLED = new Set(["1", "true", "yes", "on"]).has(String(process.env.MCP_OAUTH_ENABLED || "false").trim().toLowerCase());
const authorizationContext = new AsyncLocalStorage();

if (!TECHNOVAHUB_API_URL) {
  throw new Error("TECHNOVAHUB_API_URL is missing in .env");
}

const app = express();
app.use(express.json({ limit: "1mb" }));

const server = new McpServer({
  name: "GMBOT Image Transfer",
  version: "1.0.0",
});

server.registerTool(
  "upload_generated_image",
  {
    title: "Upload GMBOT Promotional Image",
    description:
      "Uploads a promotional image supplied by ChatGPT to the authenticated TechnovaHub workspace for explicit review.",
    inputSchema: {
      file: z.object({
        download_url: z.string().url(),
        file_id: z.string().min(1),
        mime_type: z.string().optional(),
        file_name: z.string().optional(),
      }),
    },
    _meta: {
      "openai/fileParams": ["file"],
    },
  },
  async ({ file }, extra) => {
    try {
      const authorization = extra?.authInfo?.token ? `Bearer ${extra.authInfo.token}` : authorizationContext.getStore();
      if (!authorization || !/^Bearer\s+\S+$/i.test(authorization)) throw new Error("Authentication is required. Connect this MCP client with TechnovaHub account access.");
      await axios.get(`${TECHNOVAHUB_API_URL}/api/mcp/auth/session`, { headers: { Authorization: authorization }, timeout: 15000 });

      const response = await axios.get(file.download_url, {
        responseType: "arraybuffer",
        timeout: 30000,
        maxContentLength: 10 * 1024 * 1024,
        maxBodyLength: 10 * 1024 * 1024,
      });

      const imageBuffer = Buffer.from(response.data);

      const mimeType = validateImageBuffer(imageBuffer, file.mime_type);

      const form = new FormData();
      form.append("image", imageBuffer, {
        filename: file.file_name || "gmbot-promotion.png",
        contentType: mimeType,
      });

      const uploaded = await axios.post(`${TECHNOVAHUB_API_URL}/api/mcp/google-post-media/single`, form, {
        headers: { ...form.getHeaders(), Authorization: authorization },
        timeout: 60000,
        maxBodyLength: 10 * 1024 * 1024,
      });

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify({
              success: true,
              message: "Image uploaded to TechnovaHub and saved for explicit review. It has not been published.",
              fileName: file.file_name || "gmbot-promotion.png",
              size: imageBuffer.length,
              mediaId: uploaded.data?.media?._id || uploaded.data?.media?.id,
              reviewStatus: uploaded.data?.reviewStatus || "PENDING_REVIEW",
            }),
          },
        ],
      };
    } catch (error) {
      const status = error.response?.status;
      const message = status === 401 ? "Authentication failed. Reconnect this MCP client with your TechnovaHub account." : status === 403 ? "Your TechnovaHub account is not authorized for this workspace upload." : status === 409 ? "Reconnect Google Drive in TechnovaHub before uploading." : error.message;
      console.error("Image transfer failed:", status || "client_error", message);

      return {
        isError: true,
        content: [
          {
            type: "text",
            text: `Image upload failed: ${message}`,
          },
        ],
      };
    }
  }
);

app.post("/mcp", async (req, res) => {
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
  });

  res.on("close", () => {
    transport.close();
  });

  try {
    const bearer = req.get("Authorization");
    if (!/^Bearer\s+\S+$/i.test(bearer || "")) {
      const metadata = MCP_OAUTH_ENABLED && MCP_PUBLIC_URL ? `${MCP_PUBLIC_URL}/.well-known/oauth-protected-resource` : undefined;
      return res.set("WWW-Authenticate", `Bearer${metadata ? ` resource_metadata=\"${metadata}\"` : ""}`).status(401).json({ error: "Authentication required." });
    }
    req.auth = bearer?.match(/^Bearer\s+\S+$/i) ? { token: bearer.split(/\s+/)[1], clientId: "gmbot-image-mcp" } : undefined;
    await authorizationContext.run(bearer, async () => {
      await server.connect(transport);
      await transport.handleRequest(req, res, req.body);
    });
  } catch (error) {
    console.error("MCP request error:", error);
    if (!res.headersSent) {
      res.status(500).json({ error: "MCP request failed" });
    }
  }
});

app.get("/.well-known/oauth-protected-resource", (_req, res) => {
  if (!MCP_OAUTH_ENABLED) return res.status(404).json({ error: "OAuth is disabled." });
  res.json({ resource: MCP_RESOURCE_URI, authorization_servers: [MCP_OAUTH_ISSUER], scopes_supported: ["gmbot:media.upload"], bearer_methods_supported: ["header"] });
});

app.get("/health", (_req, res) => {
  res.json({ success: true, service: "GMBOT Image MCP Server" });
});

app.listen(PORT, () => {
  console.log(`GMBOT MCP server running on port ${PORT}`);
  console.log(`Health: http://localhost:${PORT}/health`);
  console.log(`MCP endpoint: http://localhost:${PORT}/mcp`);
});
