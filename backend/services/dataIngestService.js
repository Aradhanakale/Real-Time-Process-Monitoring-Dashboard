/**
 * Data Ingest Service
 * Handles incoming telemetry data from agents
 */

const logger = require('../utils/logger');
const config = require('../config');
const agentRegistry = require('./agentRegistry');
const anomalyService = require('./anomalyService');

class DataIngestService {
  constructor() {
    // In-memory storage for latest telemetry per agent
    // Format: agentId -> { processes: [], system: {}, timestamp }
    this.latestTelemetry = new Map();
    
    // Historical snapshots per agent (limited buffer)
    // Format: agentId -> [{ timestamp, data }]
    this.telemetryHistory = new Map();
    
    // Callbacks for real-time broadcast
    this.broadcastCallbacks = [];
    
    // Start cleanup interval
    this.startCleanupInterval();
  }

  /**
   * Register a callback for telemetry broadcasts
   * @param {Function} callback - Function to call with new telemetry
   */
  onTelemetry(callback) {
    this.broadcastCallbacks.push(callback);
  }

  /**
   * Process incoming telemetry from an agent
   * @param {Object} telemetry - Telemetry data
   * @returns {Object} Processing result
   */
  async processTelemetry(telemetry) {
    const { agentId, hostname, timestamp, processes, system, collectionTime, agentUptime } = telemetry;

    if (!agentId) {
      logger.warn('Telemetry missing agent ID');
      return { success: false, error: 'Missing agent ID' };
    }

    try {
      // Update agent registry
      agentRegistry.updateTelemetryStats(agentId);
      agentRegistry.heartbeat(agentId);

      // Store latest telemetry
      const processedData = {
        agentId,
        hostname,
        timestamp: timestamp || Date.now(),
        receivedAt: Date.now(),
        processes: this.processProcessData(processes),
        system: this.processSystemData(system),
        collectionTime,
        agentUptime
      };

      this.latestTelemetry.set(agentId, processedData);

      // Add to history
      this.addToHistory(agentId, processedData);

      // Check for anomalies
      const anomalies = anomalyService.analyze(processedData);
      if (anomalies.length > 0) {
        processedData.anomalies = anomalies;
        this.broadcastAnomalies(anomalies, agentId);
      }

      // Broadcast to all listeners
      this.broadcast(processedData);

      logger.debug('Telemetry processed', { 
        agentId, 
        processCount: processes?.length || 0 
      });

      return { 
        success: true, 
        timestamp: processedData.receivedAt,
        anomalyCount: anomalies.length
      };

    } catch (error) {
      logger.error('Error processing telemetry', { agentId, error: error.message });
      return { success: false, error: error.message };
    }
  }

  /**
   * Process and normalize process data
   * @param {Array} processes - Raw process list
   * @returns {Array} Processed process list
   */
  processProcessData(processes) {
    if (!Array.isArray(processes)) return [];

    return processes.map(proc => ({
      pid: proc.pid,
      name: proc.name || 'Unknown',
      cmd: proc.cmd || proc.name,
      cpu: parseFloat(proc.cpu) || 0,
      memory: proc.memory || 0,
      memoryPercent: parseFloat(proc.memoryPercent) || 0,
      ppid: proc.ppid,
      state: proc.state || 'unknown',
      user: proc.user || 'unknown',
      startTime: proc.startTime
    }));
  }

  /**
   * Process and normalize system data
   * @param {Object} system - Raw system stats
   * @returns {Object} Processed system stats
   */
  processSystemData(system) {
    if (!system) return null;

    return {
      timestamp: system.timestamp,
      uptime: system.uptime,
      os: system.os,
      cpu: {
        currentLoad: system.cpu?.currentLoad || 0,
        currentLoadUser: system.cpu?.currentLoadUser || 0,
        currentLoadSystem: system.cpu?.currentLoadSystem || 0,
        currentLoadIdle: system.cpu?.currentLoadIdle || 0,
        cpuCount: system.cpu?.cpuCount || 0,
        cpuModel: system.cpu?.cpuModel || 'Unknown',
        perCore: system.cpu?.perCore || []
      },
      memory: {
        total: system.memory?.total || 0,
        used: system.memory?.used || 0,
        free: system.memory?.free || 0,
        usedPercent: system.memory?.usedPercent || 0
      },
      disks: system.disks || [],
      network: system.network || [],
      loadAverage: system.loadAverage || [0, 0, 0]
    };
  }

  /**
   * Add telemetry to historical buffer
   * @param {string} agentId - Agent ID
   * @param {Object} data - Telemetry data
   */
  addToHistory(agentId, data) {
    if (!this.telemetryHistory.has(agentId)) {
      this.telemetryHistory.set(agentId, []);
    }

    const history = this.telemetryHistory.get(agentId);
    history.push({
      timestamp: data.timestamp,
      cpu: data.system?.cpu?.currentLoad || 0,
      memory: data.system?.memory?.usedPercent || 0,
      processCount: data.processes?.length || 0
    });

    // Keep only max snapshots
    while (history.length > config.retention.maxSnapshots) {
      history.shift();
    }
  }

  /**
   * Get latest telemetry for an agent
   * @param {string} agentId - Agent ID
   * @returns {Object|null} Latest telemetry or null
   */
  getLatestTelemetry(agentId) {
    return this.latestTelemetry.get(agentId) || null;
  }

  /**
   * Get latest telemetry for all agents
   * @returns {Array} Array of latest telemetry per agent
   */
  getAllLatestTelemetry() {
    return Array.from(this.latestTelemetry.values());
  }

  /**
   * Get historical data for an agent
   * @param {string} agentId - Agent ID
   * @returns {Array} Historical data points
   */
  getHistory(agentId) {
    return this.telemetryHistory.get(agentId) || [];
  }

  /**
   * Broadcast telemetry to all registered callbacks
   * @param {Object} data - Telemetry data
   */
  broadcast(data) {
    for (const callback of this.broadcastCallbacks) {
      try {
        callback('telemetry', data);
      } catch (error) {
        logger.error('Broadcast callback error', { error: error.message });
      }
    }
  }

  /**
   * Broadcast anomaly alerts
   * @param {Array} anomalies - List of anomalies
   * @param {string} agentId - Agent ID
   */
  broadcastAnomalies(anomalies, agentId) {
    for (const callback of this.broadcastCallbacks) {
      try {
        callback('alert', { agentId, anomalies, timestamp: Date.now() });
      } catch (error) {
        logger.error('Alert broadcast error', { error: error.message });
      }
    }
  }

  /**
   * Start cleanup interval for old telemetry data
   */
  startCleanupInterval() {
    setInterval(() => {
      const now = Date.now();
      const ttlMs = config.retention.telemetryTtl * 1000;

      // Clean up old latest telemetry
      for (const [agentId, data] of this.latestTelemetry.entries()) {
        if (now - data.receivedAt > ttlMs) {
          this.latestTelemetry.delete(agentId);
          logger.debug('Cleaned up stale telemetry', { agentId });
        }
      }
    }, 60000); // Run every minute
  }

  /**
   * Get service statistics
   * @returns {Object} Service stats
   */
  getStats() {
    return {
      activeAgents: this.latestTelemetry.size,
      totalDataPoints: Array.from(this.telemetryHistory.values())
        .reduce((sum, history) => sum + history.length, 0)
    };
  }
}

module.exports = new DataIngestService();
