// The race assistant's model runtime: downloads and loads the model, and answers one
// question at a time from the live race as it is at that moment, which it reads through tools.

import { useCallback, useEffect, useRef, useState } from "react";
import { useLLMChatSession, type LLMChatTurnResult } from "react-native-executorch";
import type { ToolDefinition } from "react-native-executorch/llm";

import type { AssistantModel } from "./models";
import { questionMessage, SYSTEM_PROMPT } from "./prompt";
import { headerLine } from "./raceFacts";
import { parseToolCalls, streamingAnswer } from "./toolCalls";
import { createRaceTools, describeToolCall, type RaceData } from "./tools";

/** The live race and the viewer's delay behind live, as the assistant gets them. */
export type LatestRace = { race: RaceData; delayMs: number };

export type Exchange = {
  id: number;
  question: string;
  /** The lap and the viewer's delay behind live when the question was asked. */
  lap: number;
  delayMs: number;
  /** `pending` while the model works on it, `stopped` when the viewer stopped it. */
  status: "pending" | "done" | "stopped" | "failed";
  /** The answer, or what's shown of it so far. */
  answer: string;
  /** Whether the model is looking something up and has no text to show yet. */
  lookingUp: boolean;
  /** What the tools looked up, e.g. "OKO laps". */
  lookups: string[];
};

export type AssistantStatus =
  | { phase: "downloading"; progress: number }
  | { phase: "loading" }
  | { phase: "ready" }
  | { phase: "error"; message: string };

const NOT_FOUND = "I couldn't find that in the race data.";
const INITIAL_MESSAGES = [{ role: "system", content: SYSTEM_PROMPT }] as const;
// Low temperature: answers should copy the data, not get creative. Thinking would spend the
// token budget before the answer.
const GENERATION = { temperature: 0.2, topP: 0.9, maxNewTokens: 300, enableThinking: false } as const;
const MAX_TOOL_TURNS = 3;
/** A generation that wrote this has ended with a tool call; the next one starts after the result. */
const TOOL_CALL_END = "</tool_call>";

type ToolCallListener = (name: string, args: Record<string, unknown>) => void;

/** The last assistant message is the answer; anything that still looks like a tool call isn't one. */
function finalAnswer({ messages, finishReason }: LLMChatTurnResult): string {
  const last = messages.at(-1);
  if (finishReason !== "stop" || last?.role !== "assistant" || typeof last.content !== "string") return "";
  return streamingAnswer(last.content).text;
}

/**
 * What the session's tools read when the model calls them: the latest race, and who to tell about
 * each call. Made once, as the session takes its tools once; set from effects and handlers only.
 */
function createToolBridge() {
  let latest: LatestRace | null = null;
  let listener: ToolCallListener | null = null;
  const tools: ToolDefinition[] = createRaceTools(() => latest?.race ?? null).map((tool) => ({
    type: "function",
    function: { name: tool.name, description: tool.description, parameters: tool.parameters },
    execute: (args) => {
      listener?.(tool.name, args);
      return tool.execute(args);
    },
  }));
  return {
    tools,
    latest: () => latest,
    setLatest: (race: LatestRace | null) => {
      latest = race;
    },
    listen: (onToolCall: ToolCallListener | null) => {
      listener = onToolCall;
    },
  };
}

type SessionFunctions = Partial<
  Pick<ReturnType<typeof useLLMChatSession>, "sendMessage" | "reset" | "getHistory" | "stop">
>;

/** The model's context fills up when a question needs too much race data at once. */
function errorMessage(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  if (message.includes("Context length exceeded")) {
    return "That needs more race data than the model can hold at once. Try a narrower question.";
  }
  return `Something went wrong: ${message}`;
}

/**
 * The model lives only while the calling screen is mounted. Every question is answered on its own:
 * the session is reset first, so earlier questions stay on screen but the model doesn't see them.
 *
 * The live race comes in through `setRace` rather than from the live context here: it changes every
 * 250 ms, and the screen holding the chat shouldn't re-render for each update.
 */
export function useRaceAssistant(model: AssistantModel) {
  const [bridge] = useState(createToolBridge);
  // Set the moment a question starts, so a second tap or Return can't start another turn before
  // `busy` renders.
  const busyRef = useRef(false);
  const nextId = useRef(0);
  const [exchanges, setExchanges] = useState<Exchange[]>([]);
  const [busy, setBusy] = useState(false);

  // The session's functions, read when called, so `ask` and `stop` needn't change with them.
  const session = useRef<SessionFunctions>({});

  // Declared before the session, so on unmount a running answer stops before the session is disposed.
  useEffect(() => () => session.current.stop?.(), []);

  const llm = useLLMChatSession(model.model, {
    initialMessages: INITIAL_MESSAGES,
    generationConfig: GENERATION,
    toolOpts: { tools: bridge.tools, parseToolCalls, maxToolTurns: MAX_TOOL_TURNS },
  });

  useEffect(() => {
    session.current = { sendMessage: llm.sendMessage, reset: llm.reset, getHistory: llm.getHistory, stop: llm.stop };
  }, [llm.sendMessage, llm.reset, llm.getHistory, llm.stop]);

  const status: AssistantStatus = llm.error
    ? { phase: "error", message: llm.error.message }
    : llm.isReady
      ? { phase: "ready" }
      : llm.resource
        ? { phase: "loading" }
        : { phase: "downloading", progress: llm.downloadProgress };

  // `ask` and `stop` stay the same functions while an answer streams in, so the composer doesn't
  // re-render for every token.
  const ask = useCallback(async (text: string) => {
    const update = (id: number, changes: Partial<Exchange>) =>
      setExchanges((list) => list.map((exchange) => (exchange.id === id ? { ...exchange, ...changes } : exchange)));

    const { sendMessage, reset, getHistory } = session.current;
    const current = bridge.latest();
    const question = text.trim();
    if (busyRef.current || !sendMessage || !reset || !getHistory || !current || !question) return;
    busyRef.current = true;
    setBusy(true);

    const id = nextId.current++;
    const { race, delayMs } = current;
    setExchanges((list) => [
      ...list,
      { id, question, lap: race.state.lap, delayMs, status: "pending", answer: "", lookingUp: false, lookups: [] },
    ]);

    // Tokens of every generation in the turn arrive through one callback, so the text starts over
    // when one ends with a tool call: on its closing tag, or when the tool runs.
    let streamed = "";
    const lookups: string[] = [];
    bridge.listen((name, args) => {
      const lookup = describeToolCall(name, args, race.session.drivers);
      if (!lookups.includes(lookup)) lookups.push(lookup);
      streamed = "";
      update(id, { answer: "", lookingUp: true, lookups: [...lookups] });
    });

    try {
      // Forget the last question: back to the system prompt alone, which stays in the model's cache
      // (see the react-native-executorch patch), so only this question is read anew.
      if (getHistory().length > INITIAL_MESSAGES.length) reset();
      const result = await sendMessage(questionMessage(headerLine(race.session, race.state), question), (token) => {
        streamed += token;
        if (streamed.includes(TOOL_CALL_END)) {
          streamed = "";
          update(id, { answer: "", lookingUp: true });
          return;
        }
        const answer = streamingAnswer(streamed);
        update(id, { answer: answer.text, lookingUp: answer.toolCall || (lookups.length > 0 && !answer.text) });
      });
      if (result.finishReason === "cancelled") {
        update(id, { status: "stopped", lookingUp: false });
      } else {
        update(id, { status: "done", answer: finalAnswer(result) || NOT_FOUND, lookingUp: false });
      }
    } catch (error) {
      update(id, { status: "failed", answer: errorMessage(error), lookingUp: false });
    } finally {
      bridge.listen(null);
      busyRef.current = false;
      setBusy(false);
    }
  }, [bridge]);

  const stop = useCallback(() => session.current.stop?.(), []);

  return { status, exchanges, busy, ask, stop, setRace: bridge.setLatest };
}
