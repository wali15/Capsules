export type ProviderCategory =
  | "general_assistant"
  | "coding_assistant"
  | "research_assistant"
  | "local_llm"
  | "api_gateway";

export type IntegrationMethod =
  | "browser_extension"
  | "official_api"
  | "mcp"
  | "file_exchange"
  | "local_interface";

export interface ProviderCapabilities {
  conversationExtraction: boolean;
  contextInsertion: boolean;
  capsuleImport: boolean;
  capsuleExport: boolean;
  projectRecognition: boolean;
  usageTracking: boolean;
  quotaDetection: boolean;
  skillsSupport: boolean;
  mcpSupport: boolean;
  nativeApiSupport: boolean;
  requiresAuth: boolean;
}

export interface ProviderDefinition {
  id: string;
  name: string;
  category: ProviderCategory;
  integrationMethods: IntegrationMethod[];
  capabilities: ProviderCapabilities;
  notes?: string;
}
