# Celladore Mill for Claude

Mill inspects and converts local image files through a bundled local MCP server. The four tools are `get_image_info`, `list_supported_formats`, `convert_image`, and `convert_image_base64`. The server is available in Claude Code and local Cowork. Claude on the web does not run local MCP servers; the skill there can only explain the workflow.

The bundle uses a managed Python runtime and Pillow. Image processing stays local. This package does not connect to Mill's hosted API or include a credential.

Animated images are rejected because this converter does not preserve multiple frames.

The accompanying license governs use of this plugin. Listing metadata links to documentation, support, privacy, and terms.
