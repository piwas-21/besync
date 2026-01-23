/**
 * BeSync Session End Hook
 * @version 11.0
 * @description Save state and update documentation on session end
 */

const path = require('path');
const { readFile, writeJSON, writeFileAtomic, fileExists, getAgentDir, getProjectRoot, formatDate, log } = require('../lib/utils');

/**
 * Main entry point for session end hook
 */
async function main() {
  log('INFO', 'Session end hook executing...');
  
  const agentDir = getAgentDir();
  const projectRoot = getProjectRoot();
  
  try {
    // 1. Update session state
    const statePath = path.join(agentDir, 'session-state.json');
    const state = {
      lastSession: {
        date: new Date().toISOString(),
        endTime: formatDate()
      },
      currentTask: null, // Clear current task on session end
      context: {
        lastUpdated: new Date().toISOString()
      }
    };
    
    // Merge with existing state if present
    if (await fileExists(statePath)) {
      try {
        const existingState = JSON.parse(await readFile(statePath));
        state.previousTask = existingState.currentTask;
        state.context = { ...existingState.context, ...state.context };
      } catch (e) {
        log('WARN', 'Could not read existing state, creating new');
      }
    }
    
    await writeJSON(statePath, state);
    log('INFO', 'Session state saved');
    
    // 2. Update session context
    const contextPath = path.join(agentDir, 'session-context.md');
    const contextContent = `# Session Context

> **Last Updated**: ${formatDate()}

## Current Status

Session ended normally. State has been saved.

## Previous Task

${state.previousTask || 'None'}

## Notes

Session state saved to \`session-state.json\`.
`;
    
    await writeFileAtomic(contextPath, contextContent);
    log('INFO', 'Session context updated');
    
    // 3. Append to PROGRESS.md
    const progressPath = path.join(projectRoot, 'PROGRESS.md');
    if (await fileExists(progressPath)) {
      const logEntry = `

---

### ${formatDate().split(' ')[0]} - Session Log

**Status**: Session ended  
**Time**: ${formatDate()}  
${state.previousTask ? `**Task**: ${state.previousTask}` : ''}
`;
      
      const existingProgress = await readFile(progressPath);
      await writeFileAtomic(progressPath, existingProgress + logEntry);
      log('INFO', 'PROGRESS.md updated');
    }
    
    log('INFO', 'Session end complete');
    
  } catch (error) {
    log('ERROR', `Session end failed: ${error.message}`);
    process.exit(1);
  }
}

main();
