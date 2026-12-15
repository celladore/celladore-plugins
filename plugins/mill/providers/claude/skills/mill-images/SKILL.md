---
name: mill-images
description: Inspect or convert local images with the bundled Mill MCP tools in Claude Code or local Cowork.
---

# Mill local images

The bundled `mill-images` MCP server handles local image files in Claude Code or local Cowork. It does not run in claude.ai.

1. Confirm the source file, desired output format, and output location. Keep the original.
2. Use `get_image_info` to inspect the source if available, then `convert_image` for a local file. Use `convert_image_base64` only when the image is already supplied as bytes.
3. Use `list_supported_formats` if the requested format is uncertain.
4. Report the result's path, format, dimensions, and any quality or transparency change. Do not claim a conversion succeeded without a tool result.
