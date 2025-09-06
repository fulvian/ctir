// State Persistence - Persistenza stato per progetto
import { ProjectContext } from './project-detector';
import { ResumeState } from './project-auto-resume-manager';
import { ScheduleEvent } from './project-scheduler';

export interface ProjectState {
  projectPath: string;
  context: ProjectContext;
  resumeState: ResumeState;
  scheduleEvents: ScheduleEvent[];
  lastUpdated: Date;
  version: string;
}

export interface StateSnapshot {
  timestamp: Date;
  projectPath: string;
  state: ProjectState;
  checksum: string;
}

export interface StateBackup {
  id: string;
  projectPath: string;
  timestamp: Date;
  state: ProjectState;
  checksum: string;
  size: number;
  description?: string;
}

export class StatePersistence {
  private logger = console; // TODO: Replace with proper logger
  private stateSnapshots: Map<string, StateSnapshot> = new Map();
  private backups: Map<string, StateBackup> = new Map();
  private maxSnapshots = 10;
  private maxBackups = 50;

  async saveProjectState(
    projectPath: string,
    context: ProjectContext,
    resumeState: ResumeState,
    scheduleEvents: ScheduleEvent[]
  ): Promise<void> {
    
    try {
      this.logger.log(`💾 Saving project state: ${projectPath}`);
      
      const projectState: ProjectState = {
        projectPath,
        context,
        resumeState,
        scheduleEvents,
        lastUpdated: new Date(),
        version: '1.0.0'
      };
      
      // Create snapshot
      const snapshot = await this.createSnapshot(projectPath, projectState);
      
      // Save snapshot
      await this.saveSnapshot(snapshot);
      
      // Cleanup old snapshots
      await this.cleanupSnapshots(projectPath);
      
      this.logger.log(`✅ Project state saved: ${projectPath}`);
      
    } catch (error) {
      this.logger.error(`❌ Failed to save project state: ${error}`);
      throw error;
    }
  }

  async loadProjectState(projectPath: string): Promise<ProjectState | null> {
    try {
      this.logger.log(`📁 Loading project state: ${projectPath}`);
      
      const snapshot = this.stateSnapshots.get(projectPath);
      if (!snapshot) {
        this.logger.log(`📁 No state found for project: ${projectPath}`);
        return null;
      }
      
      // Verify checksum
      const currentChecksum = await this.calculateChecksum(snapshot.state);
      if (currentChecksum !== snapshot.checksum) {
        this.logger.warn(`⚠️ State checksum mismatch for project: ${projectPath}`);
        return null;
      }
      
      this.logger.log(`✅ Project state loaded: ${projectPath}`);
      return snapshot.state;
      
    } catch (error) {
      this.logger.error(`❌ Failed to load project state: ${error}`);
      return null;
    }
  }

  async createBackup(
    projectPath: string,
    description?: string
  ): Promise<string> {
    
    try {
      this.logger.log(`📦 Creating backup for project: ${projectPath}`);
      
      const snapshot = this.stateSnapshots.get(projectPath);
      if (!snapshot) {
        throw new Error(`No state found for project: ${projectPath}`);
      }
      
      const backupId = `backup-${projectPath}-${Date.now()}`;
      const stateData = JSON.stringify(snapshot.state);
      const checksum = await this.calculateChecksum(snapshot.state);
      
      const backup: StateBackup = {
        id: backupId,
        projectPath,
        timestamp: new Date(),
        state: snapshot.state,
        checksum,
        size: stateData.length,
        description
      };
      
      // Save backup
      await this.saveBackup(backup);
      
      // Cleanup old backups
      await this.cleanupBackups();
      
      this.logger.log(`✅ Backup created: ${backupId}`);
      return backupId;
      
    } catch (error) {
      this.logger.error(`❌ Failed to create backup: ${error}`);
      throw error;
    }
  }

  async restoreBackup(backupId: string): Promise<boolean> {
    try {
      this.logger.log(`🔄 Restoring backup: ${backupId}`);
      
      const backup = this.backups.get(backupId);
      if (!backup) {
        throw new Error(`Backup not found: ${backupId}`);
      }
      
      // Verify checksum
      const currentChecksum = await this.calculateChecksum(backup.state);
      if (currentChecksum !== backup.checksum) {
        throw new Error(`Backup checksum mismatch: ${backupId}`);
      }
      
      // Create snapshot from backup
      const snapshot = await this.createSnapshot(backup.projectPath, backup.state);
      
      // Save snapshot
      await this.saveSnapshot(snapshot);
      
      this.logger.log(`✅ Backup restored: ${backupId}`);
      return true;
      
    } catch (error) {
      this.logger.error(`❌ Failed to restore backup: ${error}`);
      return false;
    }
  }

  async getBackups(projectPath?: string): Promise<StateBackup[]> {
    const backups = Array.from(this.backups.values());
    
    if (projectPath) {
      return backups.filter(backup => backup.projectPath === projectPath);
    }
    
    return backups.sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());
  }

  async deleteBackup(backupId: string): Promise<boolean> {
    const backup = this.backups.get(backupId);
    if (!backup) {
      return false;
    }
    
    this.backups.delete(backupId);
    this.logger.log(`🗑️ Backup deleted: ${backupId}`);
    
    return true;
  }

  async exportProjectState(projectPath: string): Promise<string> {
    const snapshot = this.stateSnapshots.get(projectPath);
    if (!snapshot) {
      throw new Error(`No state found for project: ${projectPath}`);
    }
    
    return JSON.stringify({
      projectPath,
      state: snapshot.state,
      checksum: snapshot.checksum,
      timestamp: snapshot.timestamp
    }, null, 2);
  }

  async importProjectState(stateData: string): Promise<void> {
    try {
      const data = JSON.parse(stateData);
      
      // Verify checksum
      const currentChecksum = await this.calculateChecksum(data.state);
      if (currentChecksum !== data.checksum) {
        throw new Error('State checksum mismatch');
      }
      
      // Create snapshot
      const snapshot = await this.createSnapshot(data.projectPath, data.state);
      
      // Save snapshot
      await this.saveSnapshot(snapshot);
      
      this.logger.log(`✅ Project state imported: ${data.projectPath}`);
      
    } catch (error) {
      this.logger.error(`❌ Failed to import project state: ${error}`);
      throw error;
    }
  }

  async getProjectHistory(projectPath: string): Promise<StateSnapshot[]> {
    const snapshots = Array.from(this.stateSnapshots.values())
      .filter(snapshot => snapshot.projectPath === projectPath)
      .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());
    
    return snapshots;
  }

  async getStateStatistics(): Promise<{
    totalProjects: number;
    totalSnapshots: number;
    totalBackups: number;
    totalSize: number;
    oldestSnapshot?: Date;
    newestSnapshot?: Date;
  }> {
    const snapshots = Array.from(this.stateSnapshots.values());
    const backups = Array.from(this.backups.values());
    
    const totalSize = backups.reduce((sum, backup) => sum + backup.size, 0);
    
    const timestamps = snapshots.map(s => s.timestamp.getTime());
    const oldestTimestamp = timestamps.length > 0 ? Math.min(...timestamps) : undefined;
    const newestTimestamp = timestamps.length > 0 ? Math.max(...timestamps) : undefined;
    
    return {
      totalProjects: new Set(snapshots.map(s => s.projectPath)).size,
      totalSnapshots: snapshots.length,
      totalBackups: backups.length,
      totalSize,
      oldestSnapshot: oldestTimestamp ? new Date(oldestTimestamp) : undefined,
      newestSnapshot: newestTimestamp ? new Date(newestTimestamp) : undefined
    };
  }

  private async createSnapshot(projectPath: string, state: ProjectState): Promise<StateSnapshot> {
    const checksum = await this.calculateChecksum(state);
    
    return {
      timestamp: new Date(),
      projectPath,
      state,
      checksum
    };
  }

  private async saveSnapshot(snapshot: StateSnapshot): Promise<void> {
    try {
      const fs = await import('fs/promises');
      const path = await import('path');
      
      const snapshotPath = path.join(snapshot.projectPath, '.ctir', 'state', 'snapshot.json');
      
      // Ensure directory exists
      await fs.mkdir(path.dirname(snapshotPath), { recursive: true });
      
      // Save snapshot
      await fs.writeFile(snapshotPath, JSON.stringify(snapshot, null, 2));
      
      // Update in-memory state
      this.stateSnapshots.set(snapshot.projectPath, snapshot);
      
    } catch (error) {
      this.logger.error(`❌ Failed to save snapshot: ${error}`);
      throw error;
    }
  }

  private async saveBackup(backup: StateBackup): Promise<void> {
    try {
      const fs = await import('fs/promises');
      const path = await import('path');
      
      const backupPath = path.join(backup.projectPath, '.ctir', 'backups', `${backup.id}.json`);
      
      // Ensure directory exists
      await fs.mkdir(path.dirname(backupPath), { recursive: true });
      
      // Save backup
      await fs.writeFile(backupPath, JSON.stringify(backup, null, 2));
      
      // Update in-memory state
      this.backups.set(backup.id, backup);
      
    } catch (error) {
      this.logger.error(`❌ Failed to save backup: ${error}`);
      throw error;
    }
  }

  private async calculateChecksum(state: ProjectState): Promise<string> {
    const crypto = await import('crypto');
    const stateString = JSON.stringify(state);
    return crypto.createHash('sha256').update(stateString).digest('hex');
  }

  private async cleanupSnapshots(projectPath: string): Promise<void> {
    const snapshots = Array.from(this.stateSnapshots.values())
      .filter(snapshot => snapshot.projectPath === projectPath)
      .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());
    
    if (snapshots.length > this.maxSnapshots) {
      const snapshotsToDelete = snapshots.slice(this.maxSnapshots);
      
      for (const snapshot of snapshotsToDelete) {
        this.stateSnapshots.delete(snapshot.projectPath);
      }
      
      this.logger.log(`🧹 Cleaned up ${snapshotsToDelete.length} old snapshots for ${projectPath}`);
    }
  }

  private async cleanupBackups(): Promise<void> {
    const backups = Array.from(this.backups.values())
      .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());
    
    if (backups.length > this.maxBackups) {
      const backupsToDelete = backups.slice(this.maxBackups);
      
      for (const backup of backupsToDelete) {
        this.backups.delete(backup.id);
      }
      
      this.logger.log(`🧹 Cleaned up ${backupsToDelete.length} old backups`);
    }
  }

  async loadAllStates(): Promise<void> {
    try {
      const fs = await import('fs/promises');
      const path = await import('path');
      const os = await import('os');
      
      // Look for state files in common project locations
      const searchPaths = [
        path.join(os.homedir(), 'Projects'),
        path.join(os.homedir(), 'Documents', 'Projects'),
        path.join(os.homedir(), 'Desktop'),
        process.cwd()
      ];
      
      for (const searchPath of searchPaths) {
        try {
          await this.loadStatesFromPath(searchPath);
        } catch (error) {
          // Path might not exist, continue
        }
      }
      
      this.logger.log(`📁 Loaded states for ${this.stateSnapshots.size} projects`);
      
    } catch (error) {
      this.logger.error(`❌ Failed to load all states: ${error}`);
    }
  }

  private async loadStatesFromPath(searchPath: string): Promise<void> {
    const fs = await import('fs/promises');
    const path = await import('path');
    
    const entries = await fs.readdir(searchPath, { withFileTypes: true });
    
    for (const entry of entries) {
      if (entry.isDirectory()) {
        const projectPath = path.join(searchPath, entry.name);
        const snapshotPath = path.join(projectPath, '.ctir', 'state', 'snapshot.json');
        
        try {
          const snapshotData = await fs.readFile(snapshotPath, 'utf-8');
          const snapshot = JSON.parse(snapshotData);
          
          // Convert date strings back to Date objects
          snapshot.timestamp = new Date(snapshot.timestamp);
          snapshot.state.lastUpdated = new Date(snapshot.state.lastUpdated);
          snapshot.state.resumeState.sessionStartTime = new Date(snapshot.state.resumeState.sessionStartTime);
          snapshot.state.resumeState.lastActivityTime = new Date(snapshot.state.resumeState.lastActivityTime);
          
          this.stateSnapshots.set(snapshot.projectPath, snapshot);
          
        } catch (error) {
          // No snapshot file, continue
        }
      }
    }
  }

  setMaxSnapshots(maxSnapshots: number): void {
    this.maxSnapshots = maxSnapshots;
  }

  setMaxBackups(maxBackups: number): void {
    this.maxBackups = maxBackups;
  }

  getMaxSnapshots(): number {
    return this.maxSnapshots;
  }

  getMaxBackups(): number {
    return this.maxBackups;
  }
}
