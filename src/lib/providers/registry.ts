import type { ProviderDefinition } from "./types";

const REGISTERED_PROVIDERS: ProviderDefinition[] = [
  {
    id: "chatgpt",
    name: "ChatGPT",
    category: "general_assistant",
    integrationMethods: ["browser_extension", "file_exchange"],
    capabilities: {
      conversationExtraction: true,
      contextInsertion: true,
      capsuleImport: true,
      capsuleExport: true,
      projectRecognition: true,
      usageTracking: false,
      quotaDetection: true,
      skillsSupport: false,
      mcpSupport: false,
      nativeApiSupport: false,
      requiresAuth: true,
    },
    notes: "Supported via Chrome MV3 extension adapter (chatgpt.com, chat.openai.com).",
  },
  {
    id: "claude",
    name: "Claude",
    category: "general_assistant",
    integrationMethods: ["browser_extension", "file_exchange"],
    capabilities: {
      conversationExtraction: true,
      contextInsertion: true,
      capsuleImport: true,
      capsuleExport: true,
      projectRecognition: true,
      usageTracking: false,
      quotaDetection: true,
      skillsSupport: false,
      mcpSupport: false,
      nativeApiSupport: false,
      requiresAuth: true,
    },
    notes: "Supported via Chrome MV3 extension adapter (claude.ai).",
  },
  {
    id: "gemini",
    name: "Gemini",
    category: "general_assistant",
    integrationMethods: ["browser_extension", "file_exchange"],
    capabilities: {
      conversationExtraction: true,
      contextInsertion: true,
      capsuleImport: true,
      capsuleExport: true,
      projectRecognition: true,
      usageTracking: false,
      quotaDetection: true,
      skillsSupport: false,
      mcpSupport: false,
      nativeApiSupport: false,
      requiresAuth: true,
    },
    notes: "Supported via Chrome MV3 extension adapter (gemini.google.com).",
  },
  {
    id: "grok",
    name: "Grok",
    category: "general_assistant",
    integrationMethods: ["browser_extension", "file_exchange"],
    capabilities: {
      conversationExtraction: true,
      contextInsertion: true,
      capsuleImport: true,
      capsuleExport: true,
      projectRecognition: true,
      usageTracking: false,
      quotaDetection: true,
      skillsSupport: false,
      mcpSupport: false,
      nativeApiSupport: false,
      requiresAuth: true,
    },
    notes: "Supported via Chrome MV3 extension adapter (grok.com, x.com/i/grok).",
  },
  {
    id: "deepseek",
    name: "DeepSeek",
    category: "general_assistant",
    integrationMethods: ["browser_extension", "file_exchange"],
    capabilities: {
      conversationExtraction: true,
      contextInsertion: true,
      capsuleImport: true,
      capsuleExport: true,
      projectRecognition: true,
      usageTracking: false,
      quotaDetection: true,
      skillsSupport: false,
      mcpSupport: false,
      nativeApiSupport: false,
      requiresAuth: true,
    },
    notes: "Supported via Chrome MV3 extension adapter (chat.deepseek.com).",
  },
];

export function listProviders(): ProviderDefinition[] {
  return REGISTERED_PROVIDERS;
}

export function getProviderById(id: string): ProviderDefinition | null {
  return REGISTERED_PROVIDERS.find((p) => p.id === id.toLowerCase()) ?? null;
}
