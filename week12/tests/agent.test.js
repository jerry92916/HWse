const test = require("node:test");
const assert = require("node:assert/strict");
const { calculate, executeTool, runAgent } = require("../src/agent");

test("calculator respects operator precedence and parentheses", () => {
  assert.equal(calculate("(128 * 3 + 64) / 4"), 112);
  assert.equal(calculate("-2 + 3 * 4"), 10);
});

test("calculator rejects unsupported syntax and division by zero", () => {
  assert.throws(() => calculate("1 / 0"), /不可除以零/);
  assert.throws(() => calculate("process.exit()"), /不支援的字元/);
  assert.throws(() => calculate("(1 + 2"), /括號不成對/);
});

test("tool errors are returned as observations instead of crashing the agent", () => {
  assert.deepEqual(executeTool("calculate", '{"expression":"1 / 0"}'), {
    error: "不可除以零。",
  });
});

test("agent executes a requested tool and sends its result back to the model", async () => {
  const requests = [];
  const complete = async (request) => {
    requests.push(request);
    if (requests.length === 1) {
      return {
        content: "",
        message: {
          role: "assistant",
          content: null,
          tool_calls: [
            {
              id: "call_1",
              type: "function",
              function: {
                name: "calculate",
                arguments: '{"expression":"(12 + 8) / 4"}',
              },
            },
          ],
        },
      };
    }
    return {
      content: "答案是 5。",
      message: { role: "assistant", content: "答案是 5。" },
    };
  };

  const result = await runAgent({
    messages: [{ role: "user", content: "算一下" }],
    model: "test-model",
    apiKey: "test-key-not-real",
    complete,
  });

  assert.equal(result.reply, "答案是 5。");
  assert.equal(requests[0].apiKey, "test-key-not-real");
  assert.equal(result.trace.length, 1);
  assert.deepEqual(result.trace[0].result, { result: 5 });
  assert.equal(requests[1].messages.at(-1).role, "tool");
  assert.equal(requests[1].messages.at(-1).tool_call_id, "call_1");
});

test("agent stops after the configured tool-call limit", async () => {
  await assert.rejects(
    runAgent({
      messages: [{ role: "user", content: "keep going" }],
      model: "test-model",
      complete: async () => ({
        content: "",
        message: {
          role: "assistant",
          tool_calls: [
            {
              id: "call_loop",
              function: {
                name: "get_current_time",
                arguments: "{}",
              },
            },
          ],
        },
      }),
    }),
    /工具呼叫上限/,
  );
});
