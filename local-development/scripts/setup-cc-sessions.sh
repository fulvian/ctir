#!/bin/bash
# CTIR CC-Sessions Setup Script
# Installs and configures cc-sessions integration for CTIR

set -e

echo "🚀 Setting up CC-Sessions integration for CTIR..."

# Check if we're in the CTIR project root
if [[ ! -f "package.json" ]] || [[ ! -d "submodules/cc-sessions" ]]; then
    echo "❌ Error: This script must be run from the CTIR project root"
    echo "   Make sure you have the cc-sessions submodule installed"
    exit 1
fi

# Check Python installation
echo "🐍 Checking Python installation..."
if ! command -v python3 &> /dev/null; then
    echo "❌ Error: Python 3 is required for cc-sessions hooks"
    echo "   Please install Python 3 and try again"
    exit 1
fi

# Check if cc-sessions submodule is properly initialized
echo "📁 Checking cc-sessions submodule..."
if [[ ! -f "submodules/cc-sessions/cc_sessions/hooks/shared_state.py" ]]; then
    echo "❌ Error: cc-sessions submodule not properly initialized"
    echo "   Run: git submodule update --init --recursive"
    exit 1
fi

# Create .claude directory structure
echo "📂 Creating .claude directory structure..."
mkdir -p .claude/{hooks,state,sessions/{tasks,context}}

# Copy Python hooks from submodule
echo "🔧 Installing Python hooks..."
cp submodules/cc-sessions/cc_sessions/hooks/*.py .claude/hooks/ 2>/dev/null || true

# Copy DAIC script
echo "⚡ Installing DAIC command..."
cp submodules/cc-sessions/cc_sessions/scripts/daic .claude/hooks/ 2>/dev/null || true
chmod +x .claude/hooks/daic 2>/dev/null || true

# Copy statusline script
echo "📊 Installing statusline script..."
cp submodules/cc-sessions/cc_sessions/scripts/statusline-script.sh .claude/hooks/ 2>/dev/null || true
chmod +x .claude/hooks/statusline-script.sh 2>/dev/null || true

# Create sessions configuration
echo "⚙️ Creating sessions configuration..."
mkdir -p sessions
cat > sessions/sessions-config.json << 'EOF'
{
  "trigger_phrases": ["make it so", "run that", "go ahead", "ship it"],
  "blocked_tools": ["Edit", "Write", "MultiEdit", "NotebookEdit"],
  "branch_enforcement": {
    "enabled": true,
    "task_prefixes": ["implement-", "fix-", "refactor-", "migrate-", "test-", "docs-"],
    "branch_prefixes": {
      "implement-": "feature/",
      "fix-": "fix/",
      "refactor-": "feature/",
      "migrate-": "feature/",
      "test-": "feature/",
      "docs-": "feature/"
    }
  },
  "read_only_bash_commands": [
    "ls", "ll", "pwd", "cd", "echo", "cat", "head", "tail", "less", "more",
    "grep", "rg", "find", "which", "whereis", "type", "file", "stat",
    "du", "df", "tree", "basename", "dirname", "realpath", "readlink",
    "whoami", "env", "printenv", "date", "cal", "uptime", "ps", "top",
    "wc", "cut", "sort", "uniq", "comm", "diff", "cmp", "md5sum", "sha256sum",
    "git status", "git log", "git diff", "git show", "git branch", 
    "git remote", "git fetch", "git describe", "git rev-parse", "git blame",
    "docker ps", "docker images", "docker logs", "npm list", "npm ls",
    "pip list", "pip show", "yarn list", "curl", "wget", "jq", "awk",
    "sed -n", "tar -t", "unzip -l"
  ]
}
EOF

# Create initial DAIC state
echo "🎯 Initializing DAIC state..."
cat > .claude/state/daic-mode.json << 'EOF'
{
  "mode": "discussion",
  "lastToggle": "2024-01-01T00:00:00.000Z",
  "sessionId": "session-initial"
}
EOF

# Create initial task state
echo "📋 Initializing task state..."
cat > .claude/state/current_task.json << 'EOF'
{
  "task": null,
  "branch": null,
  "services": [],
  "updated": "2024-01-01"
}
EOF

# Create initial session
echo "📝 Creating initial session..."
cat > .claude/sessions/current-session.json << 'EOF'
{
  "sessionId": "session-initial",
  "projectRoot": ".",
  "currentTask": null,
  "contextManifest": {
    "projectOverview": "CTIR Project - Claude Task Intelligence Router",
    "techStack": ["TypeScript", "Node.js"],
    "keyFiles": ["package.json", "README.md"],
    "dependencies": [],
    "recentChanges": [],
    "contextRules": [
      "Follow existing code patterns",
      "Maintain test coverage",
      "Use TypeScript strict mode",
      "Follow project naming conventions",
      "Document complex logic"
    ]
  },
  "taskHistory": [],
  "sessionState": {
    "currentBranch": "main",
    "modifiedFiles": [],
    "lastCommit": "unknown",
    "dependencies": [],
    "testStatus": "unknown",
    "activeAgents": [],
    "contextWindow": {
      "size": 160000,
      "utilization": 0
    }
  }
}
EOF

# Test Python hooks
echo "🧪 Testing Python hooks..."
if python3 -c "
import sys
sys.path.insert(0, '.claude/hooks')
try:
    from shared_state import get_project_root, check_daic_mode_bool
    print('✅ Python hooks working correctly')
except Exception as e:
    print(f'❌ Python hooks error: {e}')
    sys.exit(1)
"; then
    echo "✅ Python hooks test passed"
else
    echo "❌ Python hooks test failed"
    exit 1
fi

# Test DAIC command
echo "⚡ Testing DAIC command..."
if bash .claude/hooks/daic 2>/dev/null | grep -q "DAIC"; then
    echo "✅ DAIC command working correctly"
else
    echo "❌ DAIC command test failed"
    exit 1
fi

# Test statusline script
echo "📊 Testing statusline script..."
if echo '{"workspace":{"current_dir":"."},"model":{"display_name":"Claude"}}' | bash .claude/hooks/statusline-script.sh 2>/dev/null | grep -q "Task:"; then
    echo "✅ Statusline script working correctly"
else
    echo "❌ Statusline script test failed"
    exit 1
fi

echo ""
echo "✅ CC-Sessions integration setup complete!"
echo ""
echo "📋 What was installed:"
echo "   • Python hooks for DAIC enforcement"
echo "   • DAIC command for mode switching"
echo "   • Statusline script for real-time monitoring"
echo "   • Session management system"
echo "   • Task management with branch enforcement"
echo ""
echo "🎯 Next steps:"
echo "   1. Run 'npm run build' to build CTIR with cc-sessions integration"
echo "   2. Test the integration with 'npm test'"
echo "   3. Use 'daic' command to toggle between Discussion/Implementation modes"
echo "   4. Check statusline in Claude Code for real-time session info"
echo ""
echo "🔧 Configuration files:"
echo "   • sessions/sessions-config.json - Main configuration"
echo "   • .claude/state/daic-mode.json - DAIC state"
echo "   • .claude/state/current_task.json - Task state"
echo "   • .claude/sessions/current-session.json - Session data"
echo ""
echo "🚀 CC-Sessions is now fully integrated with CTIR!"
