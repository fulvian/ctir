import { logger } from "@/utils/logger";
import { execSync } from "child_process";
import fs from "fs/promises";
import path from "path";

export interface StatuslineData {
  progressBar: string;
  taskInfo: string;
  daicMode: string;
  filesInfo: string;
  tasksInfo: string;
  contextUsage: {
    current: number;
    limit: number;
    percentage: number;
    formatted: string;
  };
}

export interface ClaudeCodeContext {
  workspace?: {
    current_dir: string;
  };
  cwd?: string;
  model?: {
    display_name: string;
  };
  session_id?: string;
  transcript_path?: string;
}

export class CCSessionsStatusline {
  private projectRoot: string;
  private statuslineScriptPath: string;

  constructor(projectRoot?: string) {
    this.projectRoot = projectRoot || process.cwd();
    this.statuslineScriptPath = path.join(this.projectRoot, 'submodules', 'cc-sessions', 'cc_sessions', 'scripts', 'statusline-script.sh');
    
    logger.info("CC-Sessions Statusline initialized", { 
      projectRoot: this.projectRoot,
      scriptPath: this.statuslineScriptPath
    });
  }

  /**
   * Generate statusline data from Claude Code context
   */
  async generateStatusline(context: ClaudeCodeContext): Promise<StatuslineData> {
    try {
      // Prepare input for statusline script
      const scriptInput = JSON.stringify(context);
      
      // Execute statusline script
      const result = execSync(`bash "${this.statuslineScriptPath}"`, {
        input: scriptInput,
        encoding: 'utf-8',
        cwd: this.projectRoot
      });

      // Parse the two-line output
      const lines = result.trim().split('\n');
      const progressLine = lines[0] || '';
      const infoLine = lines[1] || '';

      // Extract context usage information
      const contextUsage = await this.extractContextUsage(context);

      return {
        progressBar: progressLine,
        taskInfo: this.extractTaskInfo(infoLine),
        daicMode: this.extractDAICMode(infoLine),
        filesInfo: this.extractFilesInfo(infoLine),
        tasksInfo: this.extractTasksInfo(infoLine),
        contextUsage
      };
    } catch (error) {
      logger.error("Failed to generate statusline", { error });
      return this.getDefaultStatusline();
    }
  }

  /**
   * Extract context usage from transcript or context
   */
  private async extractContextUsage(context: ClaudeCodeContext): Promise<StatuslineData['contextUsage']> {
    try {
      const transcriptPath = context.transcript_path;
      
      if (transcriptPath && await this.fileExists(transcriptPath)) {
        // Parse transcript to get token usage
        const transcriptData = await fs.readFile(transcriptPath, 'utf-8');
        const lines = transcriptData.split('\n');
        
        let mostRecentUsage = null;
        let mostRecentTimestamp = null;
        
        for (const line of lines) {
          try {
            const data = JSON.parse(line.trim());
            
            // Skip sidechain entries
            if (data.isSidechain) continue;
            
            // Check for usage data
            if (data.message?.usage) {
              const timestamp = data.timestamp;
              if (!mostRecentTimestamp || timestamp > mostRecentTimestamp) {
                mostRecentTimestamp = timestamp;
                mostRecentUsage = data.message.usage;
              }
            }
          } catch {
            continue;
          }
        }
        
        if (mostRecentUsage) {
          const current = mostRecentUsage.input_tokens + 
                         mostRecentUsage.cache_read_input_tokens + 
                         mostRecentUsage.cache_creation_input_tokens;
          
          // Determine context limit based on model
          const modelName = context.model?.display_name || '';
          const limit = modelName.includes('Sonnet') ? 800000 : 160000;
          
          const percentage = Math.min((current * 100) / limit, 100);
          const formatted = `${Math.floor(current / 1000)}k/${Math.floor(limit / 1000)}k`;
          
          return { current, limit, percentage, formatted };
        }
      }
      
      // Default values
      return {
        current: 17900,
        limit: 160000,
        percentage: 11.2,
        formatted: "18k/160k"
      };
    } catch (error) {
      logger.error("Failed to extract context usage", { error });
      return {
        current: 0,
        limit: 160000,
        percentage: 0,
        formatted: "0k/160k"
      };
    }
  }

  /**
   * Extract task information from statusline
   */
  private extractTaskInfo(infoLine: string): string {
    const match = infoLine.match(/Task: ([^|]+)/);
    return match ? match[1].trim() : 'None';
  }

  /**
   * Extract DAIC mode from statusline
   */
  private extractDAICMode(infoLine: string): string {
    const match = infoLine.match(/DAIC: ([^|]+)/);
    return match ? match[1].trim() : 'Discussion';
  }

  /**
   * Extract files information from statusline
   */
  private extractFilesInfo(infoLine: string): string {
    const match = infoLine.match(/✎ (\d+) files/);
    return match ? match[1] : '0';
  }

  /**
   * Extract tasks information from statusline
   */
  private extractTasksInfo(infoLine: string): string {
    const match = infoLine.match(/\[(\d+) open\]/);
    return match ? match[1] : '0';
  }

  /**
   * Get default statusline when generation fails
   */
  private getDefaultStatusline(): StatuslineData {
    return {
      progressBar: "██░░░░░░░░ 11.2% (18k/160k)",
      taskInfo: "None",
      daicMode: "Discussion",
      filesInfo: "0",
      tasksInfo: "0",
      contextUsage: {
        current: 17900,
        limit: 160000,
        percentage: 11.2,
        formatted: "18k/160k"
      }
    };
  }

  /**
   * Check if file exists
   */
  private async fileExists(filePath: string): Promise<boolean> {
    try {
      await fs.access(filePath);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Health check for statusline
   */
  async healthCheck(): Promise<boolean> {
    try {
      await fs.access(this.statuslineScriptPath);
      logger.debug("CC-Sessions statusline health check passed");
      return true;
    } catch (error) {
      logger.warn("CC-Sessions statusline health check failed", { error });
      return false;
    }
  }

  /**
   * Create a formatted statusline string for display
   */
  formatStatusline(data: StatuslineData): string {
    return `${data.progressBar} | ${data.taskInfo}\n${data.daicMode} | ✎ ${data.filesInfo} files | [${data.tasksInfo} open]`;
  }

  /**
   * Create a simplified statusline for API responses
   */
  formatSimpleStatusline(data: StatuslineData): string {
    return `${data.contextUsage.formatted} | ${data.taskInfo} | ${data.daicMode} | ${data.filesInfo} files | ${data.tasksInfo} open`;
  }
}
