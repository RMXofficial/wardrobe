// Llama provider. Speaks the OpenAI-compatible chat API that Llama hosts expose:
//   - Ollama on your own machine/server (default):  LLAMA_BASE_URL=http://127.0.0.1:11434/v1
//   - Groq, Together, OpenRouter, ...:              LLAMA_BASE_URL=<their /v1 url>  LLAMA_API_KEY=...
import fs from 'node:fs';
import { z } from 'zod';
import { config } from '../config.js';
import { SYSTEM } from './prompts.js';

export async function ask({ prompt, schema, imagePath }) {
  if (imagePath && !config.llama.visionModel) throw new Error('no Llama vision model configured (LLAMA_VISION_MODEL)');
  const jsonSchema = z.toJSONSchema(schema);
  const userContent = [{
    type: 'text',
    text: `${prompt}\n\nReply with ONLY a JSON object matching this JSON Schema, no prose:\n${JSON.stringify(jsonSchema)}`,
  }];
  if (imagePath) {
    userContent.unshift({
      type: 'image_url',
      image_url: { url: `data:image/jpeg;base64,${fs.readFileSync(imagePath).toString('base64')}` },
    });
  }

  const res = await fetch(`${config.llama.baseUrl.replace(/\/$/, '')}/chat/completions`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(config.llama.apiKey ? { authorization: `Bearer ${config.llama.apiKey}` } : {}),
    },
    body: JSON.stringify({
      model: imagePath ? config.llama.visionModel : config.llama.model,
      temperature: 0.4,
      messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: userContent }],
      response_format: { type: 'json_schema', json_schema: { name: 'result', schema: jsonSchema } },
    }),
    signal: AbortSignal.timeout(config.llama.timeoutMs),
  });
  if (!res.ok) throw new Error(`Llama ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const data = await res.json();
  const text = data.choices?.[0]?.message?.content ?? '';
  const json = /\{[\s\S]*\}/.exec(text)?.[0];
  if (!json) throw new Error('Llama returned no JSON');
  return schema.parse(JSON.parse(json));
}
