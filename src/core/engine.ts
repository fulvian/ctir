import { logger } from "@/utils/logger";
import { CTIRProxy } from '@/integrations/ctir-proxy';

// Minimal CTIR Core to resolve build errors
export class CTIRCore {
  private proxy = new CTIRProxy();

  async start(): Promise<void> {
    logger.info("Starting MINIMAL CTIR Core...");
    this.proxy.start();
  }
}