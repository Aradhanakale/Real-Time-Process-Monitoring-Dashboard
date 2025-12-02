/**
 * Command Service
 * Handles sending commands to agents and tracking results
 */

const { v4: uuidv4 } = require('uuid');
const logger = require('../utils/logger');
const agentRegistry = require('./agentRegistry');

class CommandService {
  constructor() {
    // Store pending commands and their results
    // Format: commandId -> { command, status, result, createdAt }
    this.commands = new Map();
    
    // Socket.IO instance (set by server)
    this.io = null;
    
    // Command timeout (30 seconds)
    this.commandTimeout = 30000;
    
    // Start cleanup interval
    this.startCleanupInterval();
  }

  /**
   * Set Socket.IO instance
   * @param {Object} io - Socket.IO server instance
   */
  setSocketIO(io) {
    this.io = io;
  }

  /**
   * Send kill command to an agent
   * @param {string} agentId - Target agent ID
   * @param {number} pid - Process ID to kill
   * @param {string} signal - Kill signal (default: SIGTERM)
   * @returns {Promise<Object>} Command result
   */
  async killProcess(agentId, pid, signal = 'SIGTERM') {
    const command = {
      id: uuidv4(),
      type: 'kill',
      payload: { pid, signal },
      agentId,
      createdAt: Date.now()
    };

    return this.sendCommand(command);
  }

  /**
   * Send restart command to an agent
   * @param {string} agentId - Target agent ID
   * @param {Object} options - Restart options
   * @returns {Promise<Object>} Command result
   */
  async restartProcess(agentId, options) {
    const command = {
      id: uuidv4(),
      type: 'restart',
      payload: {
        pid: options.pid,
        command: options.command,
        cwd: options.cwd,
        env: options.env
      },
      agentId,
      createdAt: Date.now()
    };

    return this.sendCommand(command);
  }

  /**
   * Send renice command to an agent
   * @param {string} agentId - Target agent ID
   * @param {number} pid - Process ID
   * @param {number} priority - New priority
   * @returns {Promise<Object>} Command result
   */
  async reniceProcess(agentId, pid, priority) {
    const command = {
      id: uuidv4(),
      type: 'renice',
      payload: { pid, priority },
      agentId,
      createdAt: Date.now()
    };

    return this.sendCommand(command);
  }

  /**
   * Send a command to an agent
   * @param {Object} command - Command object
   * @returns {Promise<Object>} Command result
   */
  async sendCommand(command) {
    const { agentId, id } = command;

    // Check if agent exists
    const agent = agentRegistry.getAgent(agentId);
    if (!agent) {
      throw new Error(`Agent ${agentId} not found`);
    }

    // Store command
    this.commands.set(id, {
      ...command,
      status: 'pending',
      result: null
    });

    logger.info('Sending command to agent', { 
      commandId: id, 
      type: command.type, 
      agentId 
    });

    // Try WebSocket first
    const socketId = agentRegistry.getSocketId(agentId);
    if (socketId && this.io) {
      return this.sendViaWebSocket(command, socketId);
    }

    // Fall back to HTTP polling
    return this.sendViaHttp(command);
  }

  /**
   * Send command via WebSocket
   * @param {Object} command - Command object
   * @param {string} socketId - Target socket ID
   * @returns {Promise<Object>} Command result
   */
  sendViaWebSocket(command, socketId) {
    return new Promise((resolve, reject) => {
      const timeoutId = setTimeout(() => {
        const cmd = this.commands.get(command.id);
        if (cmd && cmd.status === 'pending') {
          cmd.status = 'timeout';
          reject(new Error('Command timeout'));
        }
      }, this.commandTimeout);

      // Store resolve/reject for later
      const cmd = this.commands.get(command.id);
      cmd.resolve = (result) => {
        clearTimeout(timeoutId);
        resolve(result);
      };
      cmd.reject = (error) => {
        clearTimeout(timeoutId);
        reject(error);
      };

      // Emit command to agent
      this.io.to(socketId).emit('command', command);
    });
  }

  /**
   * Send command via HTTP (agent polling)
   * @param {Object} command - Command object
   * @returns {Promise<Object>} Command result
   */
  sendViaHttp(command) {
    return new Promise((resolve, reject) => {
      // Add to pending commands for agent to poll
      agentRegistry.addPendingCommand(command.agentId, command);

      const timeoutId = setTimeout(() => {
        const cmd = this.commands.get(command.id);
        if (cmd && cmd.status === 'pending') {
          cmd.status = 'timeout';
          reject(new Error('Command timeout - agent may be offline'));
        }
      }, this.commandTimeout);

      // Store resolve/reject for later
      const cmd = this.commands.get(command.id);
      cmd.resolve = (result) => {
        clearTimeout(timeoutId);
        resolve(result);
      };
      cmd.reject = (error) => {
        clearTimeout(timeoutId);
        reject(error);
      };
    });
  }

  /**
   * Handle command result from agent
   * @param {Object} result - Command result
   */
  handleCommandResult(result) {
    const { commandId, result: cmdResult } = result;

    const command = this.commands.get(commandId);
    if (!command) {
      logger.warn('Received result for unknown command', { commandId });
      return;
    }

    logger.info('Command result received', { 
      commandId, 
      success: cmdResult.success 
    });

    command.status = cmdResult.success ? 'completed' : 'failed';
    command.result = cmdResult;
    command.completedAt = Date.now();

    // Resolve the waiting promise
    if (command.resolve) {
      if (cmdResult.success) {
        command.resolve(cmdResult);
      } else {
        command.reject(new Error(cmdResult.error || 'Command failed'));
      }
    }
  }

  /**
   * Get command status
   * @param {string} commandId - Command ID
   * @returns {Object|null} Command info or null
   */
  getCommand(commandId) {
    return this.commands.get(commandId) || null;
  }

  /**
   * Get all commands for an agent
   * @param {string} agentId - Agent ID
   * @returns {Array} List of commands
   */
  getCommandsForAgent(agentId) {
    return Array.from(this.commands.values())
      .filter(cmd => cmd.agentId === agentId)
      .sort((a, b) => b.createdAt - a.createdAt);
  }

  /**
   * Start cleanup interval for old commands
   */
  startCleanupInterval() {
    setInterval(() => {
      const now = Date.now();
      const maxAge = 5 * 60 * 1000; // 5 minutes

      for (const [id, command] of this.commands.entries()) {
        if (now - command.createdAt > maxAge) {
          this.commands.delete(id);
        }
      }
    }, 60000); // Run every minute
  }

  /**
   * Get service statistics
   * @returns {Object} Service stats
   */
  getStats() {
    const commands = Array.from(this.commands.values());
    return {
      total: commands.length,
      pending: commands.filter(c => c.status === 'pending').length,
      completed: commands.filter(c => c.status === 'completed').length,
      failed: commands.filter(c => c.status === 'failed').length,
      timeout: commands.filter(c => c.status === 'timeout').length
    };
  }
}

module.exports = new CommandService();
