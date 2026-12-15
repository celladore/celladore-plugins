# Celladore Mill Format Converter for Claude

Mill covers supported document, image, audio, and media conversion workflows. The general skill helps select a supported route and verify the result. The bundled local MCP server handles images only, through `get_image_info`, `list_supported_formats`, `convert_image`, and `convert_image_base64`. The server is available in Claude Code and local Cowork. Claude on the web does not run local MCP servers; its skills can still guide a conversion.

The image bundle uses a managed Python runtime and Pillow. Image processing stays local. This package does not connect to Mill's hosted API or include a credential. Document conversion requires an available local Mill tool; authenticated audio and other media paths require separately authorized Mill access.

Animated images are rejected because this converter does not preserve multiple frames.

The accompanying license governs use of this plugin. Listing metadata links to documentation, support, privacy, and terms.
