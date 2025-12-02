/**
 * Backend Server Configuration
 * All configuration settings for the monitoring backend
 */

require('dotenv').config();

module.exports = {
  // Server settings
  server: {
    port: parseInt(process.env.PORT) || 3001,
    host: process.env.HOST || '0.0.0.0'
  },

  // CORS configuration
  cors: {
    origin: process.env.CORS_ORIGIN || '*',
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    credentials: true
  },

  // API Key for agent authentication
  apiKey: process.env.API_KEY || 'default-api-key-change-in-production',

  // MongoDB configuration (optional)
  mongodb: {
    enabled: process.env.MONGODB_ENABLED === 'true',
    uri: process.env.MONGODB_URI || 'mongodb://localhost:27017/process_monitor',
    options: {
      maxPoolSize: 10
    }
  },

  // Data retention settings
  retention: {
    // Keep telemetry data for this many seconds
    telemetryTtl: parseInt(process.env.TELEMETRY_TTL) || 300, // 5 minutes
    // Maximum snapshots to keep per agent
    maxSnapshots: parseInt(process.env.MAX_SNAPSHOTS) || 60
  },

  // Anomaly detection thresholds
  anomaly: {
    cpuThreshold: parseFloat(process.env.CPU_THRESHOLD) || 90, // CPU % threshold
    memoryThreshold: parseFloat(process.env.MEMORY_THRESHOLD) || 90, // Memory % threshold
    cpuSpikeThreshold: parseFloat(process.env.CPU_SPIKE_THRESHOLD) || 50, // Sudden increase
    checkInterval: parseInt(process.env.ANOMALY_CHECK_INTERVAL) || 5000 // ms
  },

  // Logging configuration
  logging: {
    level: process.env.LOG_LEVEL || 'info',
    file: process.env.LOG_FILE || './logs/backend.log'
  },

  // Agent timeout settings
  agent: {
    // Mark agent as offline after this many ms of no telemetry
    timeoutMs: parseInt(process.env.AGENT_TIMEOUT) || 10000,
    // Clean up offline agents after this many ms
    cleanupMs: parseInt(process.env.AGENT_CLEANUP) || 60000
  }
};
