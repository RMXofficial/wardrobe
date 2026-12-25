import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import fs from 'node:fs';
import { config } from '../config.js';
import { SYSTEM } from './prompts.js';

let client;

/** One structured Claude API call. Returns the object parsed against `schema`. */
export async function ask({ prompt, schema, imagePath }) {
  client ??= new Anthropic({ timeout: 120_000, maxRetries: 1 });
  const content = [];
  if (imagePath) {
    content.push({
      type: 'image',
      source: { type: 'base64', media_type: 'image/jpeg', data: fs.readFileSync(imagePath).toString('base64') },
    });
  }
  content.push({ type: 'text', text: prompt });

  const response = await client.messages.parse({
    model: config.model,
    max_tokens: 16000,
    system: [{ type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } }],
    output_config: { effort: config.effort, format: zodOutputFormat(schema) },
    messages: [{ role: 'user', content }],
  });

  if (response.stop_reason === 'refusal') throw new Error('Claude declined this request');
  if (!response.parsed_output) throw new Error(`No structured output (stop_reason: ${response.stop_reason})`);
  return response.parsed_output;
}
