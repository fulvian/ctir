import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { CCSessionsIntegration } from '@/integrations/cc-sessions';
import { CCSessionsHooksManager } from '@/integrations/cc-sessions-hooks';
import { CCSessionsStatusline } from '@/integrations/cc-sessions-statusline';
import fs from 'fs/promises';
import path from 'path';
import os from 'os';

describe('CC-Sessions Integration', () => {
  let tempDir: string;
  let ccSessions: CCSessionsIntegration;

  beforeEach(async () => {
    // Create temporary directory for testing
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ctir-test-'));
    ccSessions = new CCSessionsIntegration(tempDir);
  });

  afterEach(async () => {
    // Cleanup temporary directory
    try {
      await fs.rm(tempDir, { recursive: true, force: true });
    } catch (error) {
      console.warn('Failed to cleanup temp directory:', error);
    }
  });

  describe('Basic Functionality', () => {
    it('should initialize cc-sessions integration', async () => {
      expect(ccSessions).toBeDefined();
      
      // Check if directories are created
      const sessionsPath = path.join(tempDir, '.claude', 'sessions');
      const tasksPath = path.join(sessionsPath, 'tasks');
      const contextPath = path.join(sessionsPath, 'context');
      
      try {
        await fs.access(sessionsPath);
        await fs.access(tasksPath);
        await fs.access(contextPath);
        expect(true).toBe(true); // All paths exist
      } catch (error) {
        expect.fail('CC-Sessions directories not created');
      }
    });

    it('should create initial session file', async () => {
      const sessionFile = path.join(tempDir, '.claude', 'sessions', 'current-session.json');
      
      try {
        await fs.access(sessionFile);
        const sessionData = JSON.parse(await fs.readFile(sessionFile, 'utf-8'));
        
        expect(sessionData).toHaveProperty('sessionId');
        expect(sessionData).toHaveProperty('projectRoot', tempDir);
        expect(sessionData).toHaveProperty('contextManifest');
        expect(sessionData).toHaveProperty('taskHistory');
        expect(sessionData).toHaveProperty('sessionState');
      } catch (error) {
        expect.fail('Initial session file not created');
      }
    });
  });

  describe('DAIC Mode Management', () => {
    it('should toggle DAIC mode', async () => {
      const initialMode = await ccSessions.getDAICMode();
      expect(initialMode).toBe('Discussion Mode');
      
      const newMode = await ccSessions.toggleDAICMode();
      expect(newMode).toBe('Implementation Mode');
      
      const finalMode = await ccSessions.getDAICMode();
      expect(finalMode).toBe('Implementation Mode');
    });

    it('should check tool blocking in discussion mode', async () => {
      // Ensure we're in discussion mode
      const currentMode = await ccSessions.getDAICMode();
      if (currentMode === 'Implementation Mode') {
        await ccSessions.toggleDAICMode();
      }
      
      const blockingResult = await ccSessions.shouldBlockTool('Edit', { file_path: 'test.ts' });
      expect(blockingResult.blocked).toBe(true);
      expect(blockingResult.reason).toContain('discussion mode');
    });

    it('should allow tools in implementation mode', async () => {
      // Switch to implementation mode
      await ccSessions.toggleDAICMode();
      
      const blockingResult = await ccSessions.shouldBlockTool('Edit', { file_path: 'test.ts' });
      expect(blockingResult.blocked).toBe(false);
    });
  });

  describe('Task Management', () => {
    it('should create task file', async () => {
      const taskFile = await ccSessions.createTaskFile(
        'Test task description',
        {
          complexityScore: 0.5,
          estimatedTokens: 1000,
          recommendedStrategy: 'claude_direct',
          fallbackStrategy: 'mcp_delegate',
          specializedModel: 'qwen2.5-coder:7b'
        },
        ['test.ts', 'test.spec.ts']
      );

      expect(taskFile).toHaveProperty('taskId');
      expect(taskFile).toHaveProperty('description', 'Test task description');
      expect(taskFile).toHaveProperty('successCriteria');
      expect(taskFile).toHaveProperty('servicesInvolved');
      expect(taskFile).toHaveProperty('routingMetadata');
      expect(taskFile).toHaveProperty('contextFiles');
    });

    it('should set current task with branch enforcement', async () => {
      await ccSessions.setCurrentTask('test-task', 'feature/test-branch', ['service1', 'service2']);
      
      // Check if task state is set
      const hooksManager = ccSessions.getHooksManager();
      const taskState = await hooksManager.getTaskState();
      
      expect(taskState.task).toBe('test-task');
      expect(taskState.branch).toBe('feature/test-branch');
      expect(taskState.services).toEqual(['service1', 'service2']);
    });
  });

  describe('Statusline Generation', () => {
    it('should generate statusline data', async () => {
      const mockContext = {
        workspace: { current_dir: tempDir },
        model: { display_name: 'Claude Sonnet' },
        session_id: 'test-session',
        transcript_path: null
      };

      const statusline = await ccSessions.generateStatusline(mockContext);
      
      expect(statusline).toContain('Task:');
      expect(statusline).toContain('DAIC:');
      expect(statusline).toContain('files');
      expect(statusline).toContain('open');
    });
  });

  describe('Health Checks', () => {
    it('should pass health check', async () => {
      const isHealthy = await ccSessions.healthCheck();
      expect(isHealthy).toBe(true);
    });
  });
});

describe('CC-Sessions Hooks Manager', () => {
  let tempDir: string;
  let hooksManager: CCSessionsHooksManager;

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ctir-hooks-test-'));
    hooksManager = new CCSessionsHooksManager(tempDir);
  });

  afterEach(async () => {
    try {
      await fs.rm(tempDir, { recursive: true, force: true });
    } catch (error) {
      console.warn('Failed to cleanup temp directory:', error);
    }
  });

  it('should initialize hooks manager', async () => {
    expect(hooksManager).toBeDefined();
    
    // Check if hooks directory is created
    const hooksPath = path.join(tempDir, '.claude', 'hooks');
    try {
      await fs.access(hooksPath);
      expect(true).toBe(true);
    } catch (error) {
      expect.fail('Hooks directory not created');
    }
  });

  it('should manage DAIC state', async () => {
    const initialState = await hooksManager.getDAICMode();
    expect(initialState.mode).toBe('discussion');
    
    const newState = await hooksManager.toggleDAICMode();
    expect(newState.mode).toBe('implementation');
  });

  it('should manage task state', async () => {
    await hooksManager.setTaskState('test-task', 'feature/test', ['service1']);
    
    const taskState = await hooksManager.getTaskState();
    expect(taskState.task).toBe('test-task');
    expect(taskState.branch).toBe('feature/test');
    expect(taskState.services).toEqual(['service1']);
  });
});

describe('CC-Sessions Statusline', () => {
  let tempDir: string;
  let statusline: CCSessionsStatusline;

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ctir-statusline-test-'));
    statusline = new CCSessionsStatusline(tempDir);
  });

  afterEach(async () => {
    try {
      await fs.rm(tempDir, { recursive: true, force: true });
    } catch (error) {
      console.warn('Failed to cleanup temp directory:', error);
    }
  });

  it('should generate statusline from context', async () => {
    const mockContext = {
      workspace: { current_dir: tempDir },
      model: { display_name: 'Claude Sonnet' },
      session_id: 'test-session'
    };

    const statuslineData = await statusline.generateStatusline(mockContext);
    
    expect(statuslineData).toHaveProperty('progressBar');
    expect(statuslineData).toHaveProperty('taskInfo');
    expect(statuslineData).toHaveProperty('daicMode');
    expect(statuslineData).toHaveProperty('filesInfo');
    expect(statuslineData).toHaveProperty('tasksInfo');
    expect(statuslineData).toHaveProperty('contextUsage');
  });

  it('should format statusline correctly', async () => {
    const mockData = {
      progressBar: '██░░░░░░░░ 11.2% (18k/160k)',
      taskInfo: 'Test Task',
      daicMode: 'Discussion',
      filesInfo: '3',
      tasksInfo: '2',
      contextUsage: {
        current: 18000,
        limit: 160000,
        percentage: 11.2,
        formatted: '18k/160k'
      }
    };

    const formatted = statusline.formatStatusline(mockData);
    expect(formatted).toContain('██░░░░░░░░');
    expect(formatted).toContain('Test Task');
    expect(formatted).toContain('Discussion');
    expect(formatted).toContain('3 files');
    expect(formatted).toContain('2 open');
  });
});
