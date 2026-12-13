import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { answerText, parseToolCalls, streamingAnswer, stripThinking } from "./toolCalls.ts";

const call = (name, args) => ({ function: { name, arguments: args } });

describe("parseToolCalls", () => {
  it("reads the JSON format, with arguments as an object or a JSON string", () => {
    assert.deepEqual(
      parseToolCalls('<tool_call>\n{"name": "get_driver_laps", "arguments": {"driver": "OKO"}}\n</tool_call>'),
      { toolCalls: [call("get_driver_laps", { driver: "OKO" })] },
    );
    assert.deepEqual(
      parseToolCalls('<tool_call>{"name": "get_race_control", "arguments": "{\\"fromLap\\": 2}"}</tool_call>'),
      { toolCalls: [call("get_race_control", { fromLap: 2 })] },
    );
    assert.deepEqual(parseToolCalls('<tool_call>{"name": "get_race_control"}</tool_call>'), {
      toolCalls: [call("get_race_control", {})],
    });
  });

  it("takes the call's other fields as arguments when it has no arguments field", () => {
    assert.deepEqual(parseToolCalls('<tool_call>{"name": "get_race_control", "fromLap": 2, "toLap": 4}</tool_call>'), {
      toolCalls: [call("get_race_control", { fromLap: 2, toLap: 4 })],
    });
  });

  it("reads several JSON objects in one block, with braces inside strings", () => {
    const text = [
      "<tool_call>",
      '{"name": "get_driver_laps", "arguments": {"driver": "OKO {7}"}}',
      '{"name": "get_driver_laps", "arguments": {"driver": "KOV \\"}\\""}}',
      "</tool_call>",
    ].join("\n");
    assert.deepEqual(parseToolCalls(text), {
      toolCalls: [call("get_driver_laps", { driver: "OKO {7}" }), call("get_driver_laps", { driver: 'KOV "}"' })],
    });
  });

  it("reads several calls and keeps the text before them", () => {
    const text = [
      "Let me check.",
      "```json",
      '<tool_call>\n{"name": "get_driver_laps", "arguments": {"driver": "OKO"}}\n</tool_call>',
      '<tool_call>\n{"name": "get_driver_laps", "arguments": {"driver": "KOV"}}\n</tool_call>',
    ].join("\n");
    assert.deepEqual(parseToolCalls(text), {
      toolCalls: [call("get_driver_laps", { driver: "OKO" }), call("get_driver_laps", { driver: "KOV" })],
      textContent: "Let me check.",
    });
  });

  it("copes with missing closing tags", () => {
    assert.deepEqual(parseToolCalls('<tool_call>\n{"name": "get_driver_laps", "arguments": {"driver": "OKO"}}'), {
      toolCalls: [call("get_driver_laps", { driver: "OKO" })],
    });
  });

  it("ignores tool calls inside the reasoning", () => {
    const thinking = '<think>\nMaybe <tool_call>{"name": "get_race_control"}</tool_call>?\n</think>\n';
    assert.deepEqual(parseToolCalls(`${thinking}<tool_call>{"name": "get_driver_laps", "arguments": {"driver": 7}}`), {
      toolCalls: [call("get_driver_laps", { driver: 7 })],
    });
  });

  it("gives undefined for a plain answer", () => {
    assert.equal(parseToolCalls("<think></think>\nOKO leads by 1.104s."), undefined);
    assert.equal(parseToolCalls("OKO leads by 1.104s."), undefined);
  });

  it("gives no calls, not an answer, for a call it can't read", () => {
    assert.deepEqual(parseToolCalls("<tool_call>\n{not json\n</tool_call>"), { toolCalls: [] });
    assert.deepEqual(parseToolCalls('Checking.\n<tool_call>\n{"name": "get_driver_laps", "argum'), {
      toolCalls: [],
      textContent: "Checking.",
    });
  });
});

describe("answerText", () => {
  it("keeps what comes before any tool call, without reasoning or empty code fences", () => {
    assert.equal(answerText("<think>hm</think>\nOKO leads."), "OKO leads.");
    assert.equal(answerText('OKO leads.\n```json\n<tool_call>{"name": "get_race_control"'), "OKO leads.");
    assert.equal(answerText("OKO leads.\n```\n```"), "OKO leads.");
    assert.equal(answerText('<tool_call>{"name": "get_race_control"}</tool_call>'), "");
  });
});

describe("stripThinking", () => {
  it("removes reasoning, empty or unfinished", () => {
    assert.equal(stripThinking("<think>\nOKO is P1.\n</think>\n\nOKO leads."), "OKO leads.");
    assert.equal(stripThinking("<think></think>OKO leads."), "OKO leads.");
    assert.equal(stripThinking("OKO leads.<think>but"), "OKO leads.");
    // The chat template opened the block.
    assert.equal(stripThinking("OKO is P1.\n</think>\nOKO leads."), "OKO leads.");
    assert.equal(stripThinking("OKO leads."), "OKO leads.");
  });
});

describe("streamingAnswer", () => {
  it("shows plain text as it comes", () => {
    assert.deepEqual(streamingAnswer("OKO leads by 2.1s"), { text: "OKO leads by 2.1s", toolCall: false });
  });

  it("cuts the text where a tool call starts", () => {
    assert.deepEqual(streamingAnswer('Let me check. <tool_call>\n{"name": "get_dr'), {
      text: "Let me check.",
      toolCall: true,
    });
    // A closing tag left over from the call before.
    assert.deepEqual(streamingAnswer("</tool_call>"), { text: "", toolCall: true });
  });

  it("holds back what may be the start of a tag", () => {
    assert.deepEqual(streamingAnswer("Checking <to"), { text: "Checking", toolCall: false });
    assert.deepEqual(streamingAnswer("<thi"), { text: "", toolCall: false });
    assert.deepEqual(streamingAnswer("OKO is P1 <"), { text: "OKO is P1", toolCall: false });
    // Not a tag: shown as is.
    assert.deepEqual(streamingAnswer("Gap < 1s"), { text: "Gap < 1s", toolCall: false });
  });

  it("leaves out a code fence opened for the call", () => {
    assert.deepEqual(streamingAnswer("```json\n<tool_call>"), { text: "", toolCall: true });
  });

  it("leaves out the reasoning", () => {
    assert.deepEqual(streamingAnswer("<think>Who leads?</think>OKO"), { text: "OKO", toolCall: false });
    assert.deepEqual(streamingAnswer("<think>Who le"), { text: "", toolCall: false });
  });
});
