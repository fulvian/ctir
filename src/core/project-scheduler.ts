// Project Scheduler - Scheduling progetto-specifico
import { ProjectContext } from './project-detector';
import { ResumeState } from './project-auto-resume-manager';

export interface ScheduleEvent {
  id: string;
  projectPath: string;
  eventType: 'resume' | 'pause' | 'checkpoint' | 'notification';
  scheduledTime: Date;
  description: string;
  data?: Record<string, any>;
  executed: boolean;
  executionTime?: Date;
  result?: string;
}

export interface ScheduleConfig {
  enabled: boolean;
  checkIntervalMinutes: number;
  maxConcurrentProjects: number;
  notificationEnabled: boolean;
  autoResumeEnabled: boolean;
  checkpointIntervalMinutes: number;
}

export class ProjectScheduler {
  private logger = console; // TODO: Replace with proper logger
  private scheduleEvents: Map<string, ScheduleEvent> = new Map();
  private activeProjects: Set<string> = new Set();
  private config: ScheduleConfig = {
    enabled: true,
    checkIntervalMinutes: 5,
    maxConcurrentProjects: 5,
    notificationEnabled: true,
    autoResumeEnabled: true,
    checkpointIntervalMinutes: 30
  };
  private schedulerInterval?: NodeJS.Timeout;

  constructor() {
    this.startScheduler();
  }

  /**
   * Calcola il prossimo reset della sessione (ogni 5 ore)
   * Basato sui limiti ufficiali Claude Code Pro (10-40 prompt ogni 5 ore)
   */
  private calculateNextResetTime(): Date {
    const now = new Date();
    const hoursSinceMidnight = now.getHours();
    
    // Calcola il prossimo slot di 5 ore (00:00, 05:00, 10:00, 15:00, 20:00)
    const nextResetHour = Math.ceil(hoursSinceMidnight / 5) * 5;
    
    const resetTime = new Date(now);
    resetTime.setHours(nextResetHour, 0, 0, 0);
    
    // Se il prossimo reset è domani
    if (nextResetHour >= 24) {
      resetTime.setDate(resetTime.getDate() + 1);
      resetTime.setHours(0, 0, 0, 0);
    }
    
    return resetTime;
  }

  async scheduleResume(
    projectPath: string,
    resumeTime: Date,
    reason: string,
    data?: Record<string, any>
  ): Promise<string> {
    
    // Se non è specificato un tempo, usa il prossimo reset di sessione (5 ore)
    if (!resumeTime) {
      resumeTime = this.calculateNextResetTime();
    }
    
    const eventId = `resume-${projectPath}-${Date.now()}`;
    
    const event: ScheduleEvent = {
      id: eventId,
      projectPath,
      eventType: 'resume',
      scheduledTime: resumeTime,
      description: `Resume project: ${reason}`,
      data: {
        reason,
        ...data
      },
      executed: false
    };
    
    this.scheduleEvents.set(eventId, event);
    
    this.logger.log(`📅 Scheduled resume for ${projectPath} at ${resumeTime.toISOString()} (Claude Code reset: 5h limit)`);
    
    return eventId;
  }

  async schedulePause(
    projectPath: string,
    pauseTime: Date,
    reason: string,
    data?: Record<string, any>
  ): Promise<string> {
    
    const eventId = `pause-${projectPath}-${Date.now()}`;
    
    const event: ScheduleEvent = {
      id: eventId,
      projectPath,
      eventType: 'pause',
      scheduledTime: pauseTime,
      description: `Pause project: ${reason}`,
      data,
      executed: false
    };
    
    this.scheduleEvents.set(eventId, event);
    
    this.logger.log(`📅 Scheduled pause for ${projectPath} at ${pauseTime.toISOString()}`);
    
    return eventId;
  }

  async scheduleCheckpoint(
    projectPath: string,
    checkpointTime: Date,
    description: string,
    data?: Record<string, any>
  ): Promise<string> {
    
    const eventId = `checkpoint-${projectPath}-${Date.now()}`;
    
    const event: ScheduleEvent = {
      id: eventId,
      projectPath,
      eventType: 'checkpoint',
      scheduledTime: checkpointTime,
      description,
      data,
      executed: false
    };
    
    this.scheduleEvents.set(eventId, event);
    
    this.logger.log(`📅 Scheduled checkpoint for ${projectPath} at ${checkpointTime.toISOString()}`);
    
    return eventId;
  }

  async scheduleNotification(
    projectPath: string,
    notificationTime: Date,
    message: string,
    data?: Record<string, any>
  ): Promise<string> {
    
    const eventId = `notification-${projectPath}-${Date.now()}`;
    
    const event: ScheduleEvent = {
      id: eventId,
      projectPath,
      eventType: 'notification',
      scheduledTime: notificationTime,
      description: message,
      data,
      executed: false
    };
    
    this.scheduleEvents.set(eventId, event);
    
    this.logger.log(`📅 Scheduled notification for ${projectPath} at ${notificationTime.toISOString()}`);
    
    return eventId;
  }

  async cancelEvent(eventId: string): Promise<boolean> {
    const event = this.scheduleEvents.get(eventId);
    if (!event) {
      return false;
    }
    
    this.scheduleEvents.delete(eventId);
    this.logger.log(`❌ Cancelled event: ${eventId}`);
    
    return true;
  }

  async getScheduledEvents(projectPath?: string): Promise<ScheduleEvent[]> {
    const events = Array.from(this.scheduleEvents.values());
    
    if (projectPath) {
      return events.filter(event => event.projectPath === projectPath);
    }
    
    return events.sort((a, b) => a.scheduledTime.getTime() - b.scheduledTime.getTime());
  }

  async getUpcomingEvents(projectPath?: string, limit: number = 10): Promise<ScheduleEvent[]> {
    const now = new Date();
    const events = await this.getScheduledEvents(projectPath);
    
    return events
      .filter(event => !event.executed && event.scheduledTime > now)
      .slice(0, limit);
  }

  private startScheduler(): void {
    if (!this.config.enabled) {
      return;
    }
    
    this.schedulerInterval = setInterval(async () => {
      await this.processScheduledEvents();
    }, this.config.checkIntervalMinutes * 60 * 1000);
    
    this.logger.log(`🕐 Project scheduler started (check interval: ${this.config.checkIntervalMinutes} minutes)`);
  }

  private async processScheduledEvents(): Promise<void> {
    try {
      const now = new Date();
      const eventsToProcess = Array.from(this.scheduleEvents.values())
        .filter(event => !event.executed && event.scheduledTime <= now);
      
      for (const event of eventsToProcess) {
        await this.executeEvent(event);
      }
      
    } catch (error) {
      this.logger.error(`❌ Error processing scheduled events: ${error}`);
    }
  }

  private async executeEvent(event: ScheduleEvent): Promise<void> {
    try {
      this.logger.log(`⚡ Executing event: ${event.id} (${event.eventType})`);
      
      let result: string;
      
      switch (event.eventType) {
        case 'resume':
          result = await this.executeResumeEvent(event);
          break;
        case 'pause':
          result = await this.executePauseEvent(event);
          break;
        case 'checkpoint':
          result = await this.executeCheckpointEvent(event);
          break;
        case 'notification':
          result = await this.executeNotificationEvent(event);
          break;
        default:
          result = 'Unknown event type';
      }
      
      // Mark event as executed
      event.executed = true;
      event.executionTime = new Date();
      event.result = result;
      
      this.logger.log(`✅ Event executed: ${event.id} - ${result}`);
      
    } catch (error) {
      this.logger.error(`❌ Failed to execute event ${event.id}: ${error}`);
      
      // Mark event as executed with error
      event.executed = true;
      event.executionTime = new Date();
      event.result = `Error: ${error}`;
    }
  }

  private async executeResumeEvent(event: ScheduleEvent): Promise<string> {
    try {
      // Import ProjectAutoResumeManager
      const { ProjectAutoResumeManager } = await import('./project-auto-resume-manager');
      const resumeManager = new ProjectAutoResumeManager();
      
      // Resume the project
      const resumeState = await resumeManager.resumeProject(event.projectPath);
      
      if (resumeState) {
        // Send notification if enabled
        if (this.config.notificationEnabled) {
          await this.sendNotification(
            event.projectPath,
            `Project resumed: ${event.description}`,
            'success'
          );
        }
        
        return `Project resumed successfully`;
      } else {
        return `Project resume failed or not needed`;
      }
      
    } catch (error) {
      return `Resume failed: ${error}`;
    }
  }

  private async executePauseEvent(event: ScheduleEvent): Promise<string> {
    try {
      // Import ProjectAutoResumeManager
      const { ProjectAutoResumeManager } = await import('./project-auto-resume-manager');
      const resumeManager = new ProjectAutoResumeManager();
      
      // Pause the project
      await resumeManager.pauseProject(event.projectPath, event.description);
      
      // Send notification if enabled
      if (this.config.notificationEnabled) {
        await this.sendNotification(
          event.projectPath,
          `Project paused: ${event.description}`,
          'info'
        );
      }
      
      return `Project paused successfully`;
      
    } catch (error) {
      return `Pause failed: ${error}`;
    }
  }

  private async executeCheckpointEvent(event: ScheduleEvent): Promise<string> {
    try {
      // Import ProjectAutoResumeManager
      const { ProjectAutoResumeManager } = await import('./project-auto-resume-manager');
      const resumeManager = new ProjectAutoResumeManager();
      
      // Get current state
      const resumeState = await resumeManager.getResumeState(event.projectPath);
      
      if (resumeState) {
        // Update context snapshot
        await resumeManager.updateTaskActivity(
          event.projectPath,
          'checkpoint',
          event.description
        );
        
        return `Checkpoint created successfully`;
      } else {
        return `No resume state found for checkpoint`;
      }
      
    } catch (error) {
      return `Checkpoint failed: ${error}`;
    }
  }

  private async executeNotificationEvent(event: ScheduleEvent): Promise<string> {
    try {
      await this.sendNotification(
        event.projectPath,
        event.description,
        'info'
      );
      
      return `Notification sent successfully`;
      
    } catch (error) {
      return `Notification failed: ${error}`;
    }
  }

  private async sendNotification(
    projectPath: string,
    message: string,
    type: 'info' | 'success' | 'warning' | 'error'
  ): Promise<void> {
    
    if (!this.config.notificationEnabled) {
      return;
    }
    
    // This would integrate with actual notification system
    // For now, just log
    this.logger.log(`📢 [${type.toUpperCase()}] ${projectPath}: ${message}`);
    
    // Could integrate with:
    // - Desktop notifications
    // - Email notifications
    // - Slack/Discord webhooks
    // - System tray notifications
  }

  async startProject(projectPath: string): Promise<boolean> {
    if (this.activeProjects.size >= this.config.maxConcurrentProjects) {
      this.logger.warn(`⚠️ Maximum concurrent projects reached (${this.config.maxConcurrentProjects})`);
      return false;
    }
    
    this.activeProjects.add(projectPath);
    
    // Schedule regular checkpoints
    if (this.config.autoResumeEnabled) {
      const checkpointTime = new Date(Date.now() + this.config.checkpointIntervalMinutes * 60 * 1000);
      await this.scheduleCheckpoint(
        projectPath,
        checkpointTime,
        'Regular checkpoint'
      );
    }
    
    this.logger.log(`🚀 Project started: ${projectPath}`);
    return true;
  }

  async stopProject(projectPath: string): Promise<void> {
    this.activeProjects.delete(projectPath);
    
    // Cancel all pending events for this project
    const projectEvents = await this.getScheduledEvents(projectPath);
    for (const event of projectEvents) {
      if (!event.executed) {
        await this.cancelEvent(event.id);
      }
    }
    
    this.logger.log(`🛑 Project stopped: ${projectPath}`);
  }

  async getActiveProjects(): Promise<string[]> {
    return Array.from(this.activeProjects);
  }

  async getProjectStatus(projectPath: string): Promise<{
    isActive: boolean;
    scheduledEvents: number;
    nextEvent?: ScheduleEvent;
  }> {
    const isActive = this.activeProjects.has(projectPath);
    const scheduledEvents = await this.getScheduledEvents(projectPath);
    const upcomingEvents = await this.getUpcomingEvents(projectPath, 1);
    
    return {
      isActive,
      scheduledEvents: scheduledEvents.length,
      nextEvent: upcomingEvents[0]
    };
  }

  updateConfig(config: Partial<ScheduleConfig>): void {
    this.config = { ...this.config, ...config };
    
    // Restart scheduler if interval changed
    if (config.checkIntervalMinutes && this.schedulerInterval) {
      clearInterval(this.schedulerInterval);
      this.startScheduler();
    }
  }

  getConfig(): ScheduleConfig {
    return { ...this.config };
  }

  async exportSchedule(): Promise<string> {
    return JSON.stringify({
      events: Array.from(this.scheduleEvents.values()),
      activeProjects: Array.from(this.activeProjects),
      config: this.config
    }, null, 2);
  }

  async importSchedule(scheduleData: string): Promise<void> {
    try {
      const data = JSON.parse(scheduleData);
      
      // Import events
      if (data.events) {
        this.scheduleEvents.clear();
        for (const event of data.events) {
          this.scheduleEvents.set(event.id, event);
        }
      }
      
      // Import active projects
      if (data.activeProjects) {
        this.activeProjects.clear();
        for (const projectPath of data.activeProjects) {
          this.activeProjects.add(projectPath);
        }
      }
      
      // Import config
      if (data.config) {
        this.config = { ...this.config, ...data.config };
      }
      
      this.logger.log('✅ Schedule imported successfully');
      
    } catch (error) {
      this.logger.error(`❌ Failed to import schedule: ${error}`);
      throw error;
    }
  }

  destroy(): void {
    if (this.schedulerInterval) {
      clearInterval(this.schedulerInterval);
      this.schedulerInterval = undefined;
    }
    
    this.logger.log('🛑 Project scheduler destroyed');
  }
}
