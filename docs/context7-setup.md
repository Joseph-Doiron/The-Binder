# Context7 Setup Guide

Context7 is an MCP (Model Context Protocol) server that provides up-to-date documentation and code examples directly to your AI coding assistant. This ensures you always get the latest information about dependencies, frameworks, and libraries.

## Step-by-Step Installation

### Step 1: Enable MCP in VS Code

1. Open VS Code
2. Open the Command Palette: **Ctrl+Shift+P**
3. Search for and select: **`@mcp`**
4. This opens the MCP Marketplace/Gallery

### Step 2: Download Context7 MCP Server

1. In the MCP Gallery, search for **"Context7"**
2. Find the extension by **Upstash** ("Context7 MCP Server")
3. Click **Install** (or **Add** if available)
4. VS Code will download and register the extension

### Step 3: Configure the API Key

1. Open the Command Palette: **Ctrl+Shift+P**
2. Search for and select: **`MCP Edit Config`**
3. This opens your `mcp.json` configuration file
4. Add or update the Context7 server configuration:

```json
{
  "mcp": {
    "servers": {
      "context7": {
        "type": "http",
        "url": "https://mcp.context7.com/mcp",
        "headers": {
          "CONTEXT7_API_KEY": "YOUR_API_KEY_HERE"
        }
      }
    }
  }
}
```

5. Replace `YOUR_API_KEY_HERE` with your actual API key (ask the team lead)
6. Save the file (Ctrl+S)
7. Restart VS Code completely

### Step 4: Verify Context7 is Working

**Test in Copilot Chat:**

1. Open Copilot Chat in VS Code (Ctrl+L or click the Chat icon)
2. Try one of these test prompts:

```
@context7 What are the latest Next.js 16 App Router features?
```

Or:

```
Help me set up TypeScript 5 with strict type checking. use context7
```

**What to look for:**
- ✅ **Success**: Copilot mentions "Context7" in the response and includes up-to-date documentation/code examples
- ✅ **Success**: You see references to official Next.js/TypeScript/Tailwind docs in parentheses
- ❌ **Failure**: Response ignores your `@context7` or `use context7` request
- ❌ **Failure**: Generic/outdated information without references to docs

**Advanced Test:**
Ask for something version-specific:
```
@context7 How do I use TanStack Query v5 in a Next.js 16 Server Component?
```

If Context7 is working, it should fetch version-specific documentation and provide current examples.

## Using Context7

### Recommended: Direct Reference with `@context7`

Type `@context7` in Copilot Chat to explicitly invoke the Context7 MCP server:

```
@context7 Create a Next.js Server Component that fetches data with error handling

@context7 Set up TanStack Query v5 for this project

@context7 Help me configure Tailwind CSS v4 responsive grid layout
```

Context7 will fetch the latest documentation and include it in the response.

### Alternative: Inline Mention

Include `use context7` in your request:

```
Create a React component using the latest TypeScript patterns. use context7
```

## Troubleshooting

### Context7 doesn't appear in Copilot Chat

**Issue**: `@context7` isn't recognized or doesn't show up as an option

**Solutions:**
- Verify the Context7 MCP Server extension is installed: Check Settings → Extensions and search "context7"
- Verify the API key is correctly set in your `mcp.json` under `mcp.servers.context7.headers.CONTEXT7_API_KEY`
- Make sure you have the correct API key (ask the team lead if unsure)
- Restart VS Code completely (closing all windows)
- Check that `chat.mcp.gallery.enabled` is `true` in your VS Code settings

### API Key Error

**Issue**: You get an authentication or API error when using Context7

**Solutions:**
- Double-check the API key in `mcp.json` is exactly correct (no extra spaces)
- Verify the key hasn't expired (check context7.com/dashboard)
- Ensure the key is stored in `mcp.servers.context7.headers.CONTEXT7_API_KEY` in `mcp.json`

### Context7 Installed But Not Fetching Docs

**Issue**: Response mentions Context7 but doesn't include updated documentation

**Solutions:**
- Try a version-specific request: `@context7 How do I use TanStack Query v5?`
- Clear your Copilot Chat history and try again
- Check VS Code's MCP logs: **Ctrl+Shift+P** → `View: Toggle Output` → select "MCP" from dropdown
- Ensure you're using `@context7` (not just `use context7`) for the strongest integration

### Still Not Working?

- Visit [context7 troubleshooting docs](https://context7.com/docs/resources/troubleshooting)
- Check the [Context7 GitHub repo](https://github.com/upstash/context7) for known issues
- Ask the team lead for help

## References

- [context7 Repository](https://github.com/upstash/context7)
- [context7 Website](https://context7.com/)
- [API Reference](https://context7.com/docs/api-guide)
