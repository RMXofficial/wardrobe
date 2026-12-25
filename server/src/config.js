import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dataDir = path.resolve(root, process.env.DATA_DIR ?? 'data');

/**
 * AI_PROVIDER:
 *   auto        - anthropic if ANTHROPIC_API_KEY is set, llama if LLAMA_BASE_URL is set, else rules (default)
 *   anthropic   - Claude API (needs ANTHROPIC_API_KEY)
 *   llama       - a Llama model behind an OpenAI-compatible API (Ollama, Groq, ...)
 *   claude-cli  - the local `claude` CLI, i.e. your Claude subscription (local testing only)
 *   rules       - no AI, built-in heuristics
 */
function resolveProvider() {
  const p = (process.env.AI_PROVIDER ?? 'auto').toLowerCase();
  if (p !== 'auto') return p;
  if (process.env.ANTHROPIC_API_KEY) return 'anthropic';
  return process.env.LLAMA_BASE_URL ? 'llama' : 'rules';
}

export const config = {
  port: Number(process.env.PORT ?? 3300),
  host: process.env.HOST ?? '0.0.0.0',
  dataDir,
  uploadsDir: path.join(dataDir, 'uploads'),
  clientDist: path.resolve(root, '../client/dist/client/browser'),
  aiProvider: resolveProvider(),
  model: process.env.AI_MODEL ?? 'claude-opus-5-5',
  effort: process.env.AI_EFFORT ?? 'medium',
  cliModel: process.env.CLAUDE_CLI_MODEL ?? 'sonnet',
  llama: {
    baseUrl: process.env.LLAMA_BASE_URL ?? 'http://127.0.0.1:11434/v1',
    apiKey: process.env.LLAMA_API_KEY ?? '',
    model: process.env.LLAMA_MODEL ?? 'llama3.2:3b',
    // only needed for photo tagging and "should I buy this?"; without it those fall back to rules
    visionModel: process.env.LLAMA_VISION_MODEL || null,
    timeoutMs: Number(process.env.LLAMA_TIMEOUT_MS ?? 180_000),
  },
};
