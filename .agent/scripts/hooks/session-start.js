/**
 * BeSync Session Start Hook
 * @version 11.0
 * @description Load context and prepare environment on session start
 */

const path = require('path');
const { readFile, readJSON, fileExists, getAgentDir, log } = require('../lib/utils');

/**
 * Main entry point for session start hook
 */
async function main() {
  log('INFO', 'Session start hook executing...');
  
  const agentDir = getAgentDir();
  const results = {
    contextLoaded: false,
    stateLoaded: false,
    indexFresh: false,
    gitClean: false
  };
  
  try {
    // 1. Load session context
    const contextPath = path.join(agentDir, 'session-context.md');
    if (await fileExists(contextPath)) {
      const context = await readFile(contextPath);
      log('INFO', `Context loaded: ${context.split('\n').length} lines`);
      results.contextLoaded = true;
    }
    
    // 2. Load session state
    const statePath = path.join(agentDir, 'session-state.json');
    if (await fileExists(statePath)) {
      const state = await readJSON(statePath);
      log('INFO', `State loaded: currentTask = ${state.currentTask || 'none'}`);
      results.stateLoaded = true;
      
      if (state.currentTask) {
        log('INFO', `Resuming: ${state.currentTask}`);
      }
    }
    
    // 3. Check knowledge index freshness
    const indexStatePath = path.join(agentDir, 'knowledge', 'data', 'index_state.json');
    if (await fileExists(indexStatePath)) {
      const indexState = await readJSON(indexStatePath);
      const lastIndexed = new Date(indexState.last_indexed_at);
      const hoursSince = (Date.now() - lastIndexed.getTime()) / (1000 * 60 * 60);
      
      results.indexFresh = hoursSince < 24;
      
      if (!results.indexFresh) {
        log('WARN', `Knowledge index is stale (${Math.round(hoursSince)} hours old)`);
      } else {
        log('INFO', `Knowledge index is fresh (${Math.round(hoursSince)} hours old)`);
      }
    }
    
    // Summary
    log('INFO', 'Session start complete');
    console.log(JSON.stringify(results, null, 2));
    
  } catch (error) {
    log('ERROR', `Session start failed: ${error.message}`);
    process.exit(1);
  }
}

main();
