/**
 * Agent Configuration
 * Defines all settings for the process monitoring agent
 */

const os = require('os');
const { v4: uuidv4 } = require('uuid');

// Generate or load persistent agent ID
const AGENT_ID = process.env.AGENT_ID || uuidv4();

module.exports = {
  // Unique identifier for this agent instance
  agentId: AGENT_ID,
  
  // Hostname of the machine running the agent
  hostname: os.hostname(),
  
  // Operating system platform
  platform: os.platform(),
  
  // Backend server configuration
  backend: {
    // HTTP endpoint for telemetry
    httpUrl: process.env.BACKEND_HTTP_URL || 'http://localhost:3001',
    // WebSocket endpoint
    wsUrl: process.env.BACKEND_WS_URL || 'http://localhost:3001',
    // API key for authentication
    apiKey: process.env.API_KEY || 'default-api-key-change-in-production'
  },
  
  // Data collection settings
  collection: {
    // Interval between telemetry sends (milliseconds)
    interval: parseInt(process.env.COLLECTION_INTERVAL) || 2000,
    // Maximum number of processes to report
    maxProcesses: parseInt(process.env.MAX_PROCESSES) || 100,
    // Include system-level stats
    includeSystemStats: true
  },
  
  // Transport mode: 'http' or 'websocket'
  transportMode: process.env.TRANSPORT_MODE || 'websocket',
  
  // Logging configuration
  logging: {
    level: process.env.LOG_LEVEL || 'info',
    file: process.env.LOG_FILE || './logs/agent.log'
  },
  
  // Retry configuration for failed connections
  retry: {
    maxAttempts: 5,
    baseDelay: 1000,
    maxDelay: 30000
  }
};
