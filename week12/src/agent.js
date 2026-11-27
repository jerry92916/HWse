const { chatCompletion } = require("./llm");

const MAX_TOOL_ROUNDS = 5;

const TOOLS = [
  {
    type: "function",
    function: {
      name: "calculate",
      description:
        "計算只包含加、減、乘、除與括號的數學算式。需要精確計算時使用。",
      parameters: {
        type: "object",
        properties: {
          expression: {
            type: "string",
            description: "例如 (12 + 8) / 4",
          },
        },
        required: ["expression"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_current_time",
      description: "取得目前的日期與時間（ISO 8601 格式）。",
      parameters: { type: "object", properties: {}, additionalProperties: false },
    },
  },
];

function calculate(expression) {
  if (typeof expression !== "string" || expression.length > 200) {
    throw new Error("算式必須是 200 字元以內的文字。");
  }

  const tokens = [];
  let offset = 0;
  while (offset < expression.length) {
    const rest = expression.slice(offset);
    const whitespace = rest.match(/^\s+/);
    if (whitespace) {
      offset += whitespace[0].length;
      continue;
    }
    const token = rest.match(/^(?:\d+(?:\.\d*)?|\.\d+|[()+*/-])/);
    if (!token) throw new Error("算式包含不支援的字元。");
    tokens.push(token[0]);
    offset += token[0].length;
    if (tokens.length > 100) throw new Error("算式太長。");
  }
  if (tokens.length === 0) throw new Error("算式不可為空。");

  let position = 0;
  function parsePrimary() {
    const token = tokens[position++];
    if (token === "+" || token === "-") {
      const value = parsePrimary();
      return token === "-" ? -value : value;
    }
    if (token === "(") {
      const value = parseExpression();
      if (tokens[position++] !== ")") throw new Error("括號不成對。");
      return value;
    }
    if (token === undefined || !/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(token)) {
      throw new Error("算式格式錯誤。");
    }
    return Number(token);
  }
  function parseTerm() {
    let value = parsePrimary();
    while (tokens[position] === "*" || tokens[position] === "/") {
      const operator = tokens[position++];
      const right = parsePrimary();
      if (operator === "/" && right === 0) {
        throw new Error("不可除以零。");
      }
      value = operator === "*" ? value * right : value / right;
    }
    return value;
  }
  function parseExpression() {
    let value = parseTerm();
    while (tokens[position] === "+" || tokens[position] === "-") {
      const operator = tokens[position++];
      const right = parseTerm();
      value = operator === "+" ? value + right : value - right;
    }
    return value;
  }

  const result = parseExpression();
  if (position !== tokens.length) throw new Error("算式格式錯誤。");
  if (!Number.isFinite(result)) throw new Error("計算結果超出有效範圍。");
  return result;
}

function executeTool(name, rawArguments) {
  let args;
  try {
    args = JSON.parse(rawArguments || "{}");
  } catch {
    return { error: "工具參數不是有效 JSON。" };
  }

  try {
    if (name === "calculate") {
      return { result: calculate(args.expression) };
    }
    if (name === "get_current_time") {
      return { result: new Date().toISOString() };
    }
    return { error: `不支援的工具：${name}` };
  } catch (error) {
    return { error: error.message };
  }
}

async function runAgent({
  messages,
  model,
  apiKey,
  complete = chatCompletion,
}) {
  const conversation = [...messages];
  const trace = [];

  for (let round = 0; round <= MAX_TOOL_ROUNDS; round += 1) {
    const response = await complete({
      messages: conversation,
      model,
      tools: TOOLS,
      apiKey,
    });
    const assistantMessage = response.message;
    const toolCalls = assistantMessage.tool_calls || [];

    if (toolCalls.length === 0) {
      return { reply: response.content, trace };
    }
    if (round === MAX_TOOL_ROUNDS) {
      throw new Error("Agent 已達工具呼叫上限，請縮短或調整問題。");
    }

    conversation.push(assistantMessage);
    for (const call of toolCalls) {
      const result = executeTool(
        call.function?.name,
        call.function?.arguments,
      );
      trace.push({
        name: call.function?.name || "unknown",
        arguments: call.function?.arguments || "{}",
        result,
      });
      conversation.push({
        role: "tool",
        tool_call_id: call.id,
        content: JSON.stringify(result),
      });
    }
  }

  throw new Error("Agent 執行結束時未取得最終回覆。");
}

module.exports = { calculate, executeTool, runAgent };
