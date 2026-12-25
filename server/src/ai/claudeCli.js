// Local-testing provider: runs the `claude` CLI headlessly so requests use the
// Claude subscription you're logged into on this machine. Not for production.
import { spawn } from 'node:child_process';
import path from 'node:path';
import { z } from 'zod';
import { config } from '../config.js';
import { SYSTEM } from './prompts.js';

// Env vars that would point a nested CLI at a parent Claude Code session instead of your own login.
const STRIP_ENV = /^(ANTHROPIC_BASE_URL|CLAUDECODE|CLAUDE_CODE_.*|CLAUDE_AGENT_SDK_VERSION|CLAUDE_PID|CLAUDE_EFFORT)$/;

export function ask({ prompt, schema, imagePath }) {
  const jsonSchema = JSON.stringify(z.toJSONSchema(schema));
  const fullPrompt = `${SYSTEM}\n\n${imagePath ? `First use the Read tool to look at the photo at ${imagePath}.\n\n` : ''}${prompt}`;
  const args = ['-p', fullPrompt, '--output-format', 'json', '--json-schema', jsonSchema, '--model', config.cliModel];
  if (imagePath) args.push('--tools', 'Read', '--allowedTools', 'Read', '--add-dir', path.dirname(imagePath));
  else args.push('--tools', '');

  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !STRIP_ENV.test(k)));

  return new Promise((resolve, reject) => {
    const child = spawn('claude', args, { env, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '', err = '';
    const timer = setTimeout(() => { child.kill(); reject(new Error('claude CLI timed out')); }, 240_000);
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (err += d));
    child.on('error', (e) => { clearTimeout(timer); reject(e); });
    child.on('close', () => {
      clearTimeout(timer);
      try {
        const res = JSON.parse(out);
        if (res.is_error) return reject(new Error(`claude CLI: ${res.result}`));
        let data = res.structured_output;
        if (!data) {
          const m = /\{[\s\S]*\}/.exec(res.result ?? '');
          data = m ? JSON.parse(m[0]) : null;
        }
        resolve(schema.parse(data));
      } catch (e) {
        reject(new Error(`claude CLI returned unusable output: ${(err || out).slice(0, 300)} (${e.message})`));
      }
    });
  });
}
