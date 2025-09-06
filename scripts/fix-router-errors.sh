#!/bin/bash
# Script to fix TypeScript errors in router files

echo "🔧 Fixing TypeScript errors in router files..."

# Fix router.ts
sed -i '' 's/reasoning: "\([^"]*\)",$/reasoning: "\1",\n        estimatedTokens: 3000,\n        contextStrategy: '\''minimal'\''/g' src/core/router.ts

# Fix router-simple.ts  
sed -i '' 's/reasoning: "\([^"]*\)",$/reasoning: "\1",\n        estimatedTokens: 3000,\n        contextStrategy: '\''minimal'\''/g' src/core/router-simple.ts

echo "✅ Router files fixed!"
