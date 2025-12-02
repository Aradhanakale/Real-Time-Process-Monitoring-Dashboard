#!/usr/bin/env node

/**
 * Process Monitor Backend Server
 * Main entry point for the monitoring backend
 * 
 * Features:
 * - REST API for process data and control commands
 * - WebSocket for real-time telemetry streaming
 * - Agent registration and management
 * - Anomaly detection and alerting
 */

const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const helmet = require('helmet');

const config = require('./config');
const logger = require('./utils/logger');
const { validateSocketConnection, validateAgentApiKey, rateLimiter } = require('./utils/authMiddleware');

// Import routes
const agentsRoutes = require('./routes/agents');
const processesRoutes = require('./routes/processes');
const controlRoutes = require('./routes/control');

// Import services
const agentRegistry = require('./services/agentRegistry');
const dataIngestService = require('./services/dataIngestService');
const commandService = require('./services/commandService');
const anomalyService = require('./services/anomalyService');
const processController = require('./controllers/processController');

// Initialize Express app
const app = express();
const server = http.createServer(app);

// Initialize Socket.IO
const io = new Server(server, {
  cors: config.cors,
  pingTimeout: 60000,
  pingInterval: 25000
});

// Set Socket.IO instance in command service
commandService.setSocketIO(io);

// Middleware
app.use(helmet({
  contentSecurityPolicy: false // Disable for API server
}));
app.use(cors(config.cors));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Request logging middleware
app.use((req, res, next) => {
  logger.debug('HTTP Request', {
    method: req.method,
    path: req.path,
    ip: req.ip
  });
  next();
});

// Rate limiting for API endpoints
app.use('/api', rateLimiter);

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({
    status: 'healthy',
    timestamp: Date.now(),
    uptime: process.uptime()
  });
});

// API Routes
app.use('/api/agents', agentsRoutes);
app.use('/api/processes', processesRoutes);
app.use('/api', controlRoutes);

// Telemetry ingestion endpoint (for HTTP mode)
app.post('/api/telemetry', validateAgentApiKey, processController.receiveTelemetry);

// Dashboard stats endpoint
app.get('/api/stats', (req, res) => {
  res.json({
    success: true,
    agents: agentRegistry.getStats(),
    data: dataIngestService.getStats(),
    commands: commandService.getStats(),
    alerts: anomalyService.getStats()
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: 'Not found' });
});

// Error handler
app.use((err, req, res, next) => {
  logger.error('Express error', { error: err.message, stack: err.stack });
  res.status(500).json({ error: 'Internal server error' });
});

// WebSocket connection handling
io.use(validateSocketConnection);

io.on('connection', (socket) => {
  logger.info('WebSocket client connected', {
    socketId: socket.id,
    agentId: socket.agentId
  });

  // Handle agent registration
  socket.on('agent:register', (data) => {
    const agent = agentRegistry.register(data, socket.id);
    socket.emit('agent:registered', { success: true, agent });
    logger.info('Agent registered via WebSocket', { agentId: data.agentId });
  });

  // Handle telemetry data
  socket.on('telemetry', async (telemetry) => {
    try {
      const result = await dataIngestService.processTelemetry(telemetry);
      socket.emit('telemetry:ack', { 
        success: result.success, 
        timestamp: Date.now() 
      });
    } catch (error) {
      logger.error('WebSocket telemetry error', { error: error.message });
    }
  });

  // Handle command results
  socket.on('command:result', (result) => {
    commandService.handleCommandResult(result);
  });

  // Handle disconnection
  socket.on('disconnect', (reason) => {
    logger.info('WebSocket client disconnected', {
      socketId: socket.id,
      agentId: socket.agentId,
      reason
    });
    
    if (socket.agentId) {
      agentRegistry.disconnect(socket.agentId);
    }
  });

  // Handle errors
  socket.on('error', (error) => {
    logger.error('WebSocket error', {
      socketId: socket.id,
      error: error.message
    });
  });
});

// Set up real-time broadcast to frontend clients
dataIngestService.onTelemetry((event, data) => {
  io.emit(event, data);
});

// Broadcast alerts
anomalyService.onAlert((anomalies) => {
  io.emit('alert', { anomalies, timestamp: Date.now() });
});

// Start server
server.listen(config.server.port, config.server.host, () => {
  logger.info('==========================================');
  logger.info('Process Monitor Backend Server Started');
  logger.info('==========================================');
  logger.info('Server Configuration', {
    host: config.server.host,
    port: config.server.port,
    corsOrigin: config.cors.origin,
    mongoEnabled: config.mongodb.enabled
  });
  logger.info(`HTTP API: http://${config.server.host}:${config.server.port}/api`);
  logger.info(`WebSocket: ws://${config.server.host}:${config.server.port}`);
  logger.info(`Health Check: http://${config.server.host}:${config.server.port}/health`);
  logger.info('==========================================');
});

// Graceful shutdown
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

async function shutdown(signal) {
  logger.info('Shutdown signal received', { signal });
  
  // Close WebSocket connections
  io.close();
  
  // Close HTTP server
  server.close(() => {
    logger.info('Server shutdown complete');
    process.exit(0);
  });

  // Force exit after 10 seconds
  setTimeout(() => {
    logger.warn('Forced shutdown');
    process.exit(1);
  }, 10000);
}

// Handle uncaught exceptions
process.on('uncaughtException', (error) => {
  logger.error('Uncaught exception', { error: error.message, stack: error.stack });
  process.exit(1);
});

process.on('unhandledRejection', (reason, promise) => {
  logger.error('Unhandled rejection', { reason });
});

module.exports = { app, server, io };
