/**
 * Escapes a string for safe inclusion in a JavaScript string literal.
 * 
 * This function prevents injection attacks by escaping characters that could
 * break out of a JavaScript string context when the value is embedded in
 * inline script content.
 * 
 * @param value - The string value to escape
 * @returns The escaped string safe for use in JavaScript string literals
 * 
 * @example
 * ```ts
 * const pixelId = "123'); alert('XSS');//";
 * const safe = escapeJavaScriptString(pixelId);
 * // safe = "123\\'); alert(\\'XSS\\');//"
 * const script = `ttq.load('${safe}');`; // Safe from injection
 * ```
 * 
 * @remarks
 * This function escapes the following characters:
 * - Backslash (\) → \\
 * - Single quote (') → \'
 * - Double quote (") → \"
 * - Newline (\n) → \\n
 * - Carriage return (\r) → \\r
 * - Line separator (\u2028) → \\u2028
 * - Paragraph separator (\u2029) → \\u2029
 * - Null byte (\0) → \\0
 * - Backspace (\b) → \\b
 * - Form feed (\f) → \\f
 * - Tab (\t) → \\t
 * - Vertical tab (\v) → \\v
 */
export function escapeJavaScriptString(value: string): string {
	return value
		.replace(/\\/g, '\\\\') // Backslash must be first
		.replace(/'/g, "\\'") // Single quote
		.replace(/"/g, '\\"') // Double quote
		.replace(/\n/g, '\\n') // Newline
		.replace(/\r/g, '\\r') // Carriage return
		.replace(/\u2028/g, '\\u2028') // Line separator
		.replace(/\u2029/g, '\\u2029') // Paragraph separator
		.replace(/\0/g, '\\0') // Null byte
		.replace(/\b/g, '\\b') // Backspace
		.replace(/\f/g, '\\f') // Form feed
		.replace(/\t/g, '\\t') // Tab
		.replace(/\v/g, '\\v'); // Vertical tab
}
