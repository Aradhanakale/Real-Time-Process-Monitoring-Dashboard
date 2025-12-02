/**
 * Agent Registry Service
 * Manages connected agents and their state
 */

const logger = require('../utils/logger');
const config = require('../config');

class AgentRegistry {
  constructor() {
    // Map of agentId -> agent info
    this.agents = new Map();
    // Map of agentId -> socket id
    this.socketMap = new Map();
    // Pending commands for agents (HTTP polling mode)
    this.pendingCommands = new Map();
    
    // Start cleanup interval
    this.startCleanupInterval();
  }

  /**
   * Register a new agent
   * @param {Object} agentInfo - Agent registration info
   * @param {string} socketId - WebSocket ID (optional)
   * @returns {Object} Registered agent
   */
  register(agentInfo, socketId = null) {
    const { agentId, hostname, platform, version } = agentInfo;

    const agent = {
      agentId,
      hostname,
      platform,
      version: version || '1.0.0',
      socketId,
      status: 'online',
      registeredAt: Date.now(),
      lastSeen: Date.now(),
      telemetryCount: 0,
      lastTelemetry: null
    };

    this.agents.set(agentId, agent);
    
    if (socketId) {
      this.socketMap.set(agentId, socketId);
    }

    // Initialize pending commands queue
    if (!this.pendingCommands.has(agentId)) {
      this.pendingCommands.set(agentId, []);
    }

    logger.info('Agent registered', { agentId, hostname, platform });

    return agent;
  }

  /**
   * Update agent's last seen timestamp
   * @param {string} agentId - Agent ID
   */
  heartbeat(agentId) {
    const agent = this.agents.get(agentId);
    if (agent) {
      agent.lastSeen = Date.now();
      agent.status = 'online';
    }
  }

  /**
   * Update agent's socket ID
   * @param {string} agentId - Agent ID
   * @param {string} socketId - New socket ID
   */
  updateSocket(agentId, socketId) {
    const agent = this.agents.get(agentId);
    if (agent) {
      agent.socketId = socketId;
      this.socketMap.set(agentId, socketId);
    }
  }

  /**
   * Mark agent as disconnected
   * @param {string} agentId - Agent ID
   */
  disconnect(agentId) {
    const agent = this.agents.get(agentId);
    if (agent) {
      agent.status = 'offline';
      agent.socketId = null;
      this.socketMap.delete(agentId);
      logger.info('Agent disconnected', { agentId });
    }
  }

  /**
   * Remove agent from registry
   * @param {string} agentId - Agent ID
   */
  unregister(agentId) {
    this.agents.delete(agentId);
    this.socketMap.delete(agentId);
    this.pendingCommands.delete(agentId);
    logger.info('Agent unregistered', { agentId });
  }

  /**
   * Get agent by ID
   * @param {string} agentId - Agent ID
   * @returns {Object|null} Agent info or null
   */
  getAgent(agentId) {
    return this.agents.get(agentId) || null;
  }

  /**
   * Get all registered agents
   * @returns {Array} List of all agents
   */
  getAllAgents() {
    return Array.from(this.agents.values());
  }

  /**
   * Get online agents only
   * @returns {Array} List of online agents
   */
  getOnlineAgents() {
    return this.getAllAgents().filter(agent => agent.status === 'online');
  }

  /**
   * Get socket ID for an agent
   * @param {string} agentId - Agent ID
   * @returns {string|null} Socket ID or null
   */
  getSocketId(agentId) {
    return this.socketMap.get(agentId) || null;
  }

  /**
   * Add pending command for an agent (HTTP polling mode)
   * @param {string} agentId - Agent ID
   * @param {Object} command - Command to queue
   */
  addPendingCommand(agentId, command) {
    if (!this.pendingCommands.has(agentId)) {
      this.pendingCommands.set(agentId, []);
    }
    this.pendingCommands.get(agentId).push(command);
  }

  /**
   * Get and clear pending commands for an agent
   * @param {string} agentId - Agent ID
   * @returns {Array} List of pending commands
   */
  getPendingCommands(agentId) {
    const commands = this.pendingCommands.get(agentId) || [];
    this.pendingCommands.set(agentId, []);
    return commands;
  }

  /**
   * Update agent telemetry statistics
   * @param {string} agentId - Agent ID
   */
  updateTelemetryStats(agentId) {
    const agent = this.agents.get(agentId);
    if (agent) {
      agent.telemetryCount++;
      agent.lastTelemetry = Date.now();
      agent.lastSeen = Date.now();
      agent.status = 'online';
    }
  }

  /**
   * Start cleanup interval for stale agents
   */
  startCleanupInterval() {
    setInterval(() => {
      const now = Date.now();
      
      for (const [agentId, agent] of this.agents.entries()) {
        const timeSinceLastSeen = now - agent.lastSeen;
        
        // Mark as offline if no activity for timeout period
        if (agent.status === 'online' && timeSinceLastSeen > config.agent.timeoutMs) {
          agent.status = 'offline';
          logger.warn('Agent marked offline due to timeout', { 
            agentId, 
            timeSinceLastSeen 
          });
        }
        
        // Remove if offline for cleanup period
        if (agent.status === 'offline' && timeSinceLastSeen > config.agent.cleanupMs) {
          this.unregister(agentId);
          logger.info('Stale agent cleaned up', { agentId });
        }
      }
    }, config.agent.timeoutMs);
  }

  /**
   * Get registry statistics
   * @returns {Object} Registry stats
   */
  getStats() {
    const agents = this.getAllAgents();
    return {
      totalAgents: agents.length,
      onlineAgents: agents.filter(a => a.status === 'online').length,
      offlineAgents: agents.filter(a => a.status === 'offline').length,
      platforms: [...new Set(agents.map(a => a.platform))]
    };
  }
}

module.exports = new AgentRegistry();
