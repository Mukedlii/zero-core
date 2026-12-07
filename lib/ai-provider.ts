import { createOpenAI } from '@ai-sdk/openai';

const gatewayKey = process.env.AI_GATEWAY_API_KEY;
const directKey = process.env.OPENAI_API_KEY;

export const aiProviderConfigured = Boolean(gatewayKey || directKey);
const configuredModel = process.env.AI_MODEL;
export const aiModel = gatewayKey
  ? (configuredModel ? (configuredModel.includes('/') ? configuredModel : 'openai/' + configuredModel) : 'openai/gpt-4.1-mini')
  : (configuredModel?.startsWith('openai/') ? configuredModel.slice(7) : configuredModel || 'gpt-4.1-mini');

export const openai = createOpenAI({
  apiKey: gatewayKey || directKey || 'disabled',
  ...(gatewayKey ? { baseURL: 'https://ai-gateway.vercel.sh/v1' } : {}),
});
