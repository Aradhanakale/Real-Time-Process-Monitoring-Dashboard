#!/usr/bin/env node

/**
 * Process Monitor Agent
 * Main entry point for the monitoring agent
 * 
 * This agent collects process and system metrics from the host machine
 * and sends them to the backend server via HTTP or WebSocket.
 * It also receives and executes control commands from the backend.
 */

const config = require('./config');
const logger = require('./utils/logger');
const processCollector = require('./services/processCollector');
const systemStats = require('./services/systemStats');
const transport = require('./services/transport');
const commandExecutor = require('./services/commandExecutor');

// Collection interval handle
let collectionInterval = null;
let isShuttingDown = false;

/**
 * Initialize the agent
 */
async function initialize() {
  logger.info('==========================================');
  logger.info('Process Monitor Agent Starting');
  logger.info('==========================================');
  logger.info('Agent Configuration', {
    agentId: config.agentId,
    hostname: config.hostname,
    platform: config.platform,
    backendUrl: config.backend.httpUrl,
    transportMode: config.transportMode,
    collectionInterval: config.collection.interval
  });

  try {
    // Initialize transport layer
    await transport.initialize();
    logger.info('Transport layer initialized');

    // Register command handlers
    registerCommandHandlers();
    logger.info('Command handlers registered');

    // Start telemetry collection loop
    startCollectionLoop();
    logger.info('Collection loop started');

    logger.info('Agent initialization complete');

  } catch (error) {
    logger.error('Agent initialization failed', { error: error.message });
    process.exit(1);
  }
}

/**
 * Register handlers for incoming commands
 */
function registerCommandHandlers() {
  // Kill process command
  transport.onCommand('kill', async (command) => {
    const { pid, signal } = command.payload;
    return await commandExecutor.killProcess(pid, signal);
  });

  // Restart process command
  transport.onCommand('restart', async (command) => {
    const { pid, command: cmd, cwd, env } = command.payload;
    return await commandExecutor.restartProcess({ pid, command: cmd, cwd, env });
  });

  // Renice (change priority) command
  transport.onCommand('renice', async (command) => {
    const { pid, priority } = command.payload;
    return await commandExecutor.reniceProcess(pid, priority);
  });

  // Execute custom command
  transport.onCommand('execute', async (command) => {
    const { cmd, options } = command.payload;
    return await commandExecutor.executeCommand(cmd, options);
  });

  // Ping/health check command
  transport.onCommand('ping', async () => {
    return {
      status: 'alive',
      uptime: process.uptime(),
      memoryUsage: process.memoryUsage()
    };
  });

  // Get specific process info
  transport.onCommand('getProcess', async (command) => {
    const { pid } = command.payload;
    return await processCollector.getProcessByPid(pid);
  });
}

/**
 * Start the telemetry collection loop
 */
function startCollectionLoop() {
  // Perform initial collection immediately
  collectAndSend();

  // Set up periodic collection
  collectionInterval = setInterval(() => {
    if (!isShuttingDown) {
      collectAndSend();
    }
  }, config.collection.interval);

  logger.info('Telemetry collection scheduled', { 
    intervalMs: config.collection.interval 
  });
}

/**
 * Collect telemetry and send to backend
 */
async function collectAndSend() {
  try {
    const startTime = Date.now();

    // Collect data in parallel
    const [processes, system] = await Promise.all([
      processCollector.collectProcesses(),
      config.collection.includeSystemStats ? systemStats.collect() : null
    ]);

    // Build telemetry payload
    const telemetry = {
      processes,
      system,
      collectionTime: Date.now() - startTime,
      agentUptime: process.uptime()
    };

    // Send telemetry
    await transport.sendTelemetry(telemetry);

    logger.debug('Telemetry cycle complete', {
      processCount: processes.length,
      collectionTimeMs: telemetry.collectionTime
    });

  } catch (error) {
    logger.error('Telemetry collection/send failed', { error: error.message });
  }
}

/**
 * Graceful shutdown handler
 */
async function shutdown(signal) {
  if (isShuttingDown) return;
  isShuttingDown = true;

  logger.info('Shutdown signal received', { signal });

  // Stop collection loop
  if (collectionInterval) {
    clearInterval(collectionInterval);
  }

  // Disconnect transport
  transport.disconnect();

  logger.info('Agent shutdown complete');
  process.exit(0);
}

// Handle process signals
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGHUP', () => shutdown('SIGHUP'));

// Handle uncaught exceptions
process.on('uncaughtException', (error) => {
  logger.error('Uncaught exception', { error: error.message, stack: error.stack });
  shutdown('uncaughtException');
});

// Handle unhandled promise rejections
process.on('unhandledRejection', (reason, promise) => {
  logger.error('Unhandled rejection', { reason, promise });
});

// Start the agent
initialize().catch((error) => {
  logger.error('Fatal error during initialization', { error: error.message });
  process.exit(1);
});

// Export for testing
module.exports = { initialize, shutdown };
