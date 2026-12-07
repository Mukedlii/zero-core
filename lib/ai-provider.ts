import { createOpenAI } from '@ai-sdk/openai';

const gatewayKey = process.env.AI_GATEWAY_API_KEY;
const directKey = process.env.OPENAI_API_KEY;

export const aiProviderConfigured = Boolean(gatewayKey || directKey);
export const aiModel = process.env.AI_MODEL || (gatewayKey ? 'openai/gpt-4.1-mini' : 'gpt-4.1-mini');

export const openai = createOpenAI({
  apiKey: gatewayKey || directKey || 'disabled',
  ...(gatewayKey ? { baseURL: 'https://ai-gateway.vercel.sh/v1' } : {}),
});
