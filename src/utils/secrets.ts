import { logger } from "@/utils/logger";

// Private store for the hydrated secret
let openRouterApiKey: string | undefined;

/**
 * Reads secrets from the environment variables and stores them in a private module-level variable.
 * This should be called once at application startup.
 */
export function hydrateSecrets() {
  openRouterApiKey = process.env.OPEN_ROUTER_API_KEY?.trim();

  if (openRouterApiKey) {
    const masked = `${openRouterApiKey.slice(0, 12)}...${openRouterApiKey.slice(-4)}`;
    logger.info(`✅ OpenRouter API Key loaded successfully. Masked: ${masked}`);
  } else {
    logger.error(`❌ CRITICAL: OPEN_ROUTER_API_KEY not found in environment. OpenRouter will not work.`);
  }
}

/**
 * Securely retrieves the hydrated OpenRouter API key.
 * @returns The API key, or undefined if not found.
 */
export function getOpenRouterKey(): string | undefined {
  return openRouterApiKey;
}