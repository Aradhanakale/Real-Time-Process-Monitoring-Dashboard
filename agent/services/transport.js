/**
 * Transport Service
 * Handles communication with the backend server via HTTP or WebSocket
 */

const axios = require('axios');
const { io } = require('socket.io-client');
const logger = require('../utils/logger');
const config = require('../config');

class Transport {
  constructor() {
    this.socket = null;
    this.isConnected = false;
    this.reconnectAttempts = 0;
    this.messageQueue = [];
    this.commandHandlers = new Map();
  }

  /**
   * Initialize the transport layer
   * @returns {Promise<void>}
   */
  async initialize() {
    if (config.transportMode === 'websocket') {
      await this.initializeWebSocket();
    } else {
      await this.initializeHttp();
    }
  }

  /**
   * Initialize WebSocket connection
   * @returns {Promise<void>}
   */
  async initializeWebSocket() {
    return new Promise((resolve, reject) => {
      logger.info('Initializing WebSocket connection', { url: config.backend.wsUrl });

      this.socket = io(config.backend.wsUrl, {
        auth: {
          agentId: config.agentId,
          apiKey: config.backend.apiKey,
          hostname: config.hostname,
          platform: config.platform
        },
        reconnection: true,
        reconnectionAttempts: config.retry.maxAttempts,
        reconnectionDelay: config.retry.baseDelay,
        reconnectionDelayMax: config.retry.maxDelay,
        timeout: 10000
      });

      // Connection established
      this.socket.on('connect', () => {
        logger.info('WebSocket connected', { socketId: this.socket.id });
        this.isConnected = true;
        this.reconnectAttempts = 0;
        
        // Register agent with backend
        this.socket.emit('agent:register', {
          agentId: config.agentId,
          hostname: config.hostname,
          platform: config.platform,
          version: '1.0.0'
        });

        // Flush message queue
        this.flushMessageQueue();
        resolve();
      });

      // Connection error
      this.socket.on('connect_error', (error) => {
        logger.error('WebSocket connection error', { error: error.message });
        this.isConnected = false;
        this.reconnectAttempts++;
        
        if (this.reconnectAttempts >= config.retry.maxAttempts) {
          reject(new Error('Max reconnection attempts reached'));
        }
      });

      // Disconnection
      this.socket.on('disconnect', (reason) => {
        logger.warn('WebSocket disconnected', { reason });
        this.isConnected = false;
      });

      // Handle incoming commands from backend
      this.socket.on('command', (command) => {
        logger.info('Received command from backend', { command });
        this.handleCommand(command);
      });

      // Handle acknowledgments
      this.socket.on('telemetry:ack', (data) => {
        logger.debug('Telemetry acknowledged', { timestamp: data.timestamp });
      });

      // Handle errors
      this.socket.on('error', (error) => {
        logger.error('Socket error', { error });
      });
    });
  }

  /**
   * Initialize HTTP transport (fallback)
   * @returns {Promise<void>}
   */
  async initializeHttp() {
    logger.info('Initializing HTTP transport', { url: config.backend.httpUrl });
    
    try {
      // Test connection by registering agent
      await this.httpPost('/api/agents/register', {
        agentId: config.agentId,
        hostname: config.hostname,
        platform: config.platform,
        version: '1.0.0'
      });
      
      this.isConnected = true;
      logger.info('HTTP transport initialized successfully');
      
      // Start polling for commands
      this.startCommandPolling();
      
    } catch (error) {
      logger.error('Failed to initialize HTTP transport', { error: error.message });
      throw error;
    }
  }

  /**
   * Send telemetry data to backend
   * @param {Object} telemetry - Telemetry data object
   * @returns {Promise<void>}
   */
  async sendTelemetry(telemetry) {
    const payload = {
      agentId: config.agentId,
      hostname: config.hostname,
      timestamp: Date.now(),
      ...telemetry
    };

    if (config.transportMode === 'websocket') {
      if (this.isConnected && this.socket) {
        this.socket.emit('telemetry', payload);
        logger.debug('Telemetry sent via WebSocket');
      } else {
        // Queue message for later delivery
        this.messageQueue.push(payload);
        logger.warn('WebSocket not connected, message queued', { queueSize: this.messageQueue.length });
      }
    } else {
      try {
        await this.httpPost('/api/telemetry', payload);
        logger.debug('Telemetry sent via HTTP');
      } catch (error) {
        logger.error('Failed to send telemetry via HTTP', { error: error.message });
        this.messageQueue.push(payload);
      }
    }
  }

  /**
   * Send command result back to backend
   * @param {string} commandId - Command identifier
   * @param {Object} result - Command execution result
   */
  async sendCommandResult(commandId, result) {
    const payload = {
      agentId: config.agentId,
      commandId,
      result,
      timestamp: Date.now()
    };

    if (config.transportMode === 'websocket' && this.isConnected) {
      this.socket.emit('command:result', payload);
    } else {
      await this.httpPost('/api/commands/result', payload);
    }
  }

  /**
   * Register a handler for incoming commands
   * @param {string} commandType - Type of command to handle
   * @param {Function} handler - Handler function
   */
  onCommand(commandType, handler) {
    this.commandHandlers.set(commandType, handler);
  }

  /**
   * Handle incoming command from backend
   * @param {Object} command - Command object
   */
  async handleCommand(command) {
    const handler = this.commandHandlers.get(command.type);
    
    if (handler) {
      try {
        const result = await handler(command);
        await this.sendCommandResult(command.id, { success: true, data: result });
      } catch (error) {
        await this.sendCommandResult(command.id, { success: false, error: error.message });
      }
    } else {
      logger.warn('No handler for command type', { type: command.type });
      await this.sendCommandResult(command.id, { success: false, error: 'Unknown command type' });
    }
  }

  /**
   * Make HTTP POST request
   * @param {string} endpoint - API endpoint
   * @param {Object} data - Request body
   * @returns {Promise<Object>} Response data
   */
  async httpPost(endpoint, data) {
    const response = await axios.post(`${config.backend.httpUrl}${endpoint}`, data, {
      headers: {
        'Content-Type': 'application/json',
        'X-Agent-Id': config.agentId,
        'X-Api-Key': config.backend.apiKey
      },
      timeout: 5000
    });
    return response.data;
  }

  /**
   * Make HTTP GET request
   * @param {string} endpoint - API endpoint
   * @returns {Promise<Object>} Response data
   */
  async httpGet(endpoint) {
    const response = await axios.get(`${config.backend.httpUrl}${endpoint}`, {
      headers: {
        'X-Agent-Id': config.agentId,
        'X-Api-Key': config.backend.apiKey
      },
      timeout: 5000
    });
    return response.data;
  }

  /**
   * Start polling for commands (HTTP mode only)
   */
  startCommandPolling() {
    if (config.transportMode !== 'http') return;

    setInterval(async () => {
      try {
        const response = await this.httpGet(`/api/agents/${config.agentId}/commands`);
        if (response.commands && response.commands.length > 0) {
          for (const command of response.commands) {
            await this.handleCommand(command);
          }
        }
      } catch (error) {
        logger.error('Command polling failed', { error: error.message });
      }
    }, 5000); // Poll every 5 seconds
  }

  /**
   * Flush queued messages
   */
  flushMessageQueue() {
    while (this.messageQueue.length > 0 && this.isConnected) {
      const message = this.messageQueue.shift();
      if (config.transportMode === 'websocket') {
        this.socket.emit('telemetry', message);
      }
    }
    if (this.messageQueue.length > 0) {
      logger.info('Message queue flushed', { remaining: this.messageQueue.length });
    }
  }

  /**
   * Check if transport is connected
   * @returns {boolean}
   */
  isTransportConnected() {
    return this.isConnected;
  }

  /**
   * Disconnect transport
   */
  disconnect() {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
    this.isConnected = false;
    logger.info('Transport disconnected');
  }
}

module.exports = new Transport();
