#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

const mcp = new McpServer({ name: "ctir-router-mcp", version: "0.1.0" });

type ORMessage = {
  role: "user" | "assistant" | "system";
  content: string | Array<{ type: string; text?: string }>;
};

async function callOpenRouter(args: {
  apiKey: string;
  model: string;
  messages: ORMessage[];
  temperature?: number;
  max_tokens?: number;
}): Promise<{ text: string; raw: any }> {
  const { apiKey, model, messages, temperature = 0.2, max_tokens = 2048 } = args;

  const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "HTTP-Referer": "https://ctir.local",
      "X-Title": "CTIR Router MCP"
    },
    body: JSON.stringify({ model, messages, temperature, max_tokens, stream: false })
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`OpenRouter HTTP ${res.status} ${res.statusText}: ${errText.slice(0, 500)}`);
  }

  const data = await res.json();
  const out = data?.choices?.[0]?.message?.content ?? "";
  const text = Array.isArray(out) ? out.map((c: any) => c?.text || "").join("\n") : String(out ?? "");
  return { text, raw: data };
}

// Simple heuristic classifier for routing
function chooseORModel(input: {
  description: string;
  difficulty?: number; // 0..1
  risk?: number; // 0..1
  strategyHint?: "technical" | "prototyping" | "research" | "multilang" | "efficiency";
}): { model: string; reason: string } {
  const { description, difficulty = 0.5, risk = 0.5, strategyHint } = input;
  const isProd = process.env.NODE_ENV === "production";

  const premium = {
    technical: "qwen/qwen3-coder-480b-a35b-instruct",
    prototyping: "openai/gpt-oss-120b",
    research: "google/gemini-2.5-pro-experimental",
    multilang: "qwen/qwen2.5-coder-32b-instruct",
    efficiency: "agentica-org/deepcoder-14b-preview"
  } as const;
  const free = {
    technical: "qwen/qwen-2.5-coder-32b-instruct:free",
    prototyping: "openai/gpt-oss-120b:free",
    research: "qwen/qwen-2.5-coder-32b-instruct:free",
    multilang: "qwen/qwen-2.5-coder-32b-instruct:free",
    efficiency: "agentica-org/deepcoder-14b-preview:free"
  } as const;

  const bank = isProd ? premium : free;

  if (strategyHint) {
    return { model: bank[strategyHint], reason: `hint:${strategyHint}` };
  }

  const d = difficulty, r = risk;
  const desc = description.toLowerCase();
  if (d > 0.8 || desc.includes("architecture") || desc.includes("design")) {
    return { model: bank.technical, reason: "high_difficulty_or_architecture" };
  }
  if (desc.includes("research") || desc.includes("investigate") || desc.includes("paper")) {
    return { model: bank.research, reason: "research_context" };
  }
  if (desc.includes("prototype") || (d >= 0.5 && d <= 0.7 && r < 0.5)) {
    return { model: bank.prototyping, reason: "rapid_prototyping" };
  }
  if (desc.includes("i18n") || desc.includes("multilingual") || desc.includes("localization")) {
    return { model: bank.multilang, reason: "multilang_context" };
  }
  if (r < 0.4) {
    return { model: bank.efficiency, reason: "low_risk_efficiency" };
  }
  return { model: bank.multilang, reason: "default_multilang" };
}

// Tools
const OpenRouterChatShape = {
  messages: z.array(z.object({
    role: z.enum(["user", "assistant", "system"]),
    content: z.union([z.string(), z.array(z.object({ type: z.string(), text: z.string().optional() }))])
  })),
  model: z.string().optional(),
  temperature: z.number().optional(),
  max_tokens: z.number().optional()
};

mcp.tool(
  "openrouter_chat",
  "Call an OpenRouter model with chat messages. Returns plain text.",
  OpenRouterChatShape,
  async ({ messages, model, temperature, max_tokens }) => {
    const apiKey = process.env.OPEN_ROUTER_API_KEY || process.env.OPENROUTER_API_KEY || "";
    if (!apiKey) throw new Error("OPEN_ROUTER_API_KEY not configured in MCP env");
    const chosen = model || (process.env.NODE_ENV === "production" ? "qwen/qwen3-coder-480b-a35b-instruct" : "qwen/qwen-2.5-coder-32b-instruct:free");
    const { text } = await callOpenRouter({ apiKey, model: chosen, messages, temperature, max_tokens });
    return { content: [{ type: "text", text }] } as any;
  }
);

const RouteTaskShape = {
  description: z.string(),
  difficulty: z.number().min(0).max(1).optional(),
  risk: z.number().min(0).max(1).optional(),
  strategyHint: z.enum(["technical", "prototyping", "research", "multilang", "efficiency"]).optional(),
  instruction: z.string().optional()
};

mcp.tool(
  "route_task",
  "Route a coding subtask to the best external LLM via OpenRouter and return the answer.",
  RouteTaskShape,
  async ({ description, difficulty, risk, strategyHint, instruction }) => {
    const apiKey = process.env.OPEN_ROUTER_API_KEY || process.env.OPENROUTER_API_KEY || "";
    if (!apiKey) throw new Error("OPEN_ROUTER_API_KEY not configured in MCP env");
    const { model, reason } = chooseORModel({ description, difficulty, risk, strategyHint });

    const sys = "You are a focused coding sub-agent. Be precise, return only the requested artifacts.";
    const user = `${description}${instruction ? `\n\nInstructions:\n${instruction}` : ""}`;
    const { text } = await callOpenRouter({
      apiKey,
      model,
      messages: [
        { role: "system", content: sys },
        { role: "user", content: user }
      ]
    });
    return { content: [{ type: "text", text: `Model: ${model}\nReason: ${reason}\n\n${text}` }] } as any;
  }
);

// Simple health check tool
mcp.tool(
  "health",
  "Health check for ctir-router-mcp",
  {},
  async () => {
    return { content: [{ type: "text", text: "ok" }] } as any;
  }
);

await mcp.connect(new StdioServerTransport());

