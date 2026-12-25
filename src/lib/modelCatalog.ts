import type { DetectedAiModel } from '../types';

export const PAID_NEXT_LEVEL_MODELS: DetectedAiModel[] = [
  {
    id: 'llama-3.3-70b-versatile',
    label: 'Llama 3.3 70B Versatile',
    provider: 'groq',
    providerLabel: 'Groq LPU',
    capabilities: ['text', 'code'],
    bestFor: 'Next-Level High-Speed Reasoning & Full-Stack Coding',
    tier: 'Pro',
    category: 'paid',
  },
  {
    id: 'openai/gpt-oss-120b',
    label: 'OpenAI GPT-OSS 120B',
    provider: 'groq',
    providerLabel: 'Groq LPU',
    capabilities: ['text', 'code'],
    bestFor: 'Frontier Open-Weight 120B Architecture & Deep Logic',
    tier: 'Pro',
    category: 'paid',
  },
  {
    id: 'agentrouter/langchain',
    label: 'LangChain',
    provider: 'agentrouter',
    providerLabel: 'Agent Router',
    capabilities: ['text', 'code'],
    bestFor: 'Chained Tool Use, RAG & Autonomous Workflows',
    tier: 'Pro',
    category: 'paid',
  },
  {
    id: 'agentrouter/crewai',
    label: 'CrewAI',
    provider: 'agentrouter',
    providerLabel: 'Agent Router',
    capabilities: ['text', 'code'],
    bestFor: 'Multi-Agent Collaboration & Complex Task Orchestration',
    tier: 'Pro',
    category: 'paid',
  },
];

export const SUPER_FAST_MODELS: DetectedAiModel[] = [
  {
    id: 'llama-3.1-8b-instant',
    label: 'Llama 3.1 8B Instruct',
    provider: 'groq',
    providerLabel: 'Groq LPU',
    capabilities: ['text', 'code'],
    bestFor: 'Ultra-Low Latency Instant Chat & Quick Replies',
    tier: 'Free',
    category: 'super_fast',
  },
  {
    id: 'llama-3.2-11b-vision-preview',
    label: 'Llama 3.2 11B',
    provider: 'groq',
    providerLabel: 'Groq LPU',
    capabilities: ['text', 'code', 'multimodal'],
    bestFor: 'Fast Vision + Text Reasoning on Groq LPUs',
    tier: 'Pro',
    category: 'super_fast',
  },
  {
    id: 'meta-llama/Llama-3.2-3B-Instruct',
    label: 'Llama 3.2 3B Instruct',
    provider: 'hf',
    providerLabel: 'Hugging Face',
    capabilities: ['text', 'code'],
    bestFor: 'Lightweight Open-Weight Fast Chat (Free)',
    tier: 'Free',
    category: 'super_fast',
  },
  {
    id: 'Qwen/Qwen2.5-3B-Instruct',
    label: 'Qwen 2.5 3B',
    provider: 'hf',
    providerLabel: 'Hugging Face',
    capabilities: ['text', 'code'],
    bestFor: 'Compact Multilingual & Bangla Fast Responses (Free)',
    tier: 'Free',
    category: 'super_fast',
  },
  {
    id: 'agentrouter/litellm',
    label: 'LiteLLM Fast Router',
    provider: 'agentrouter',
    providerLabel: 'Agent Router',
    capabilities: ['text', 'code'],
    bestFor: 'Lightweight Low-Overhead Multi-Provider Routing',
    tier: 'Free',
    category: 'super_fast',
  },
];

export const DEDICATED_AGENT_BOT_MODELS: DetectedAiModel[] = [
  {
    id: 'agentrouter/agent-bot',
    label: 'Agent Bot (Master Autonomous)',
    provider: 'agentrouter',
    providerLabel: 'BNX Agent Bot',
    capabilities: ['text', 'code'],
    bestFor: 'Dedicated Autonomous Planning, Coding, Debugging & Execution (separate from LangChain/CrewAI)',
    tier: 'Pro',
    category: 'paid',
  },
];

export const ALL_SPECIAL_CATEGORY_MODEL_IDS = new Set(
  [...DEDICATED_AGENT_BOT_MODELS, ...PAID_NEXT_LEVEL_MODELS, ...SUPER_FAST_MODELS].map((m) => m.id)
);

export function getModelTierCategory(modelId: string): 'paid' | 'super_fast' | 'standard' {
  const low = String(modelId || '').trim().toLowerCase();
  if (!low) return 'standard';
  if (
    DEDICATED_AGENT_BOT_MODELS.some((m) => m.id.toLowerCase() === low) ||
    PAID_NEXT_LEVEL_MODELS.some((m) => m.id.toLowerCase() === low)
  ) {
    return 'paid';
  }
  if (SUPER_FAST_MODELS.some((m) => m.id.toLowerCase() === low)) return 'super_fast';
  return 'standard';
}
