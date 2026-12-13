// Tool calls in the model's own output. Qwen3 writes JSON:
//   <tool_call>
//   {"name": "get_driver_laps", "arguments": {"driver": "VER"}}
//   </tool_call>
// Generation can stop before the closing tag, so it's optional.

export type ToolCall = { function: { name: string; arguments: Record<string, unknown> } };

/**
 * Same shape as executorch's ToolParserResult. `toolCalls` can be empty when the model started a
 * call that can't be read (e.g. cut off mid-JSON): the output is still not an answer.
 */
export type ParsedToolCalls = { toolCalls: ToolCall[]; textContent?: string };

/** Everything up to the next opening tag, the closing tag or the end. */
const TOOL_CALL = /<tool_call>([\s\S]*?)(?:<\/tool_call>|(?=<tool_call>)|$)/g;

/**
 * The answer without the model's reasoning: `<think>...</think>` blocks go, and so does an
 * unfinished one at the end. A lone `</think>` means the prompt opened the block, so everything
 * before it goes too.
 */
export function stripThinking(text: string): string {
  let result = text.replace(/<think>[\s\S]*?<\/think>/g, "").replace(/<think>[\s\S]*$/, "");
  const close = result.lastIndexOf("</think>");
  if (close !== -1) result = result.slice(close + "</think>".length);
  return result.trim();
}

/**
 * What the model said before any tool call, without reasoning or leftover code fences: the text
 * to show as its answer. Empty when it said nothing else.
 */
export function answerText(text: string): string {
  const visible = stripThinking(text);
  const start = visible.indexOf("<tool_call");
  return (start === -1 ? visible : visible.slice(0, start))
    .replace(/```[\w-]*\s*```/g, "")
    .replace(/```[\w-]*\s*$/, "")
    .trim();
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/**
 * Every outermost `{...}` in the text that parses, skipping braces inside strings. Finds one call,
 * several in a row, or the calls in an array, with any text around them (e.g. a code fence).
 */
function jsonObjects(text: string): unknown[] {
  const objects: unknown[] = [];
  let depth = 0;
  let start = 0;
  let inString = false;
  let escaped = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === '"') inString = false;
    } else if (char === '"' && depth > 0) {
      inString = true;
    } else if (char === "{") {
      if (depth === 0) start = i;
      depth++;
    } else if (char === "}" && depth > 0) {
      depth--;
      if (depth === 0) {
        const parsed = parseJson(text.slice(start, i + 1));
        if (parsed !== undefined) objects.push(parsed);
      }
    }
  }
  return objects;
}

/**
 * `arguments` (or `parameters`) as an object, or as a JSON string of one. Without either, the
 * call's other fields, as in {"name": "get_driver_laps", "driver": "VER"}.
 */
function toArguments(call: Record<string, unknown>): Record<string, unknown> {
  const value = call.arguments ?? call.parameters;
  if (value === undefined) {
    const { name: _name, ...rest } = call;
    return rest;
  }
  const parsed = typeof value === "string" ? parseJson(value) : value;
  return isObject(parsed) ? parsed : {};
}

function fromJson(body: string): ToolCall[] {
  return jsonObjects(body).flatMap((call) => {
    if (!isObject(call) || typeof call.name !== "string" || !call.name) return [];
    return [{ function: { name: call.name, arguments: toArguments(call) } }];
  });
}

/**
 * The tool calls in a model's output. undefined when it has no `<tool_call`, which makes the
 * output the final answer. Otherwise the calls that could be read, possibly none, and as
 * `textContent` what the model said before them (see `answerText`). Reasoning is ignored.
 */
export function parseToolCalls(text: string): ParsedToolCalls | undefined {
  const visible = stripThinking(text);
  if (!visible.includes("<tool_call")) return undefined;
  const toolCalls = [...visible.matchAll(TOOL_CALL)].flatMap(([, body]) => fromJson(body!));
  const textContent = answerText(visible);
  return textContent ? { toolCalls, textContent } : { toolCalls };
}

/** Where tool-call markup starts: the opening tag, or a closing tag left over from the call before. */
const TOOL_MARKUP = /<\/?tool_call/;
const MARKUP_PREFIXES = ["<think>", "</think>", "<tool_call>", "</tool_call>"];

/**
 * What to show of an answer while it streams: `answerText`, also cut where a closing tag starts,
 * so tool-call markup never flashes on screen. A trailing "<", "<to", ... is held back
 * until it's clear whether a tag follows. `toolCall` says whether the model has started writing a
 * tool call.
 */
export function streamingAnswer(streamed: string): { text: string; toolCall: boolean } {
  const visible = stripThinking(streamed);
  const markup = visible.search(TOOL_MARKUP);
  const toolCall = markup !== -1;
  let text = answerText(toolCall ? visible.slice(0, markup) : visible);
  const lastTag = text.lastIndexOf("<");
  if (lastTag !== -1 && MARKUP_PREFIXES.some((prefix) => prefix.startsWith(text.slice(lastTag)))) {
    text = text.slice(0, lastTag);
  }
  return { text: text.trim(), toolCall };
}
