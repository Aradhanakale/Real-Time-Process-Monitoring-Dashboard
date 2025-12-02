/**
 * Anomaly Detection Service
 * Detects CPU spikes, high memory usage, and other anomalies
 */

const logger = require('../utils/logger');
const config = require('../config');

class AnomalyService {
  constructor() {
    // Store historical metrics per agent for trend analysis
    // Format: agentId -> { cpuHistory: [], memoryHistory: [] }
    this.metricsHistory = new Map();
    
    // Active alerts
    // Format: alertId -> { agentId, type, message, timestamp, acknowledged }
    this.activeAlerts = new Map();
    
    // Alert callbacks
    this.alertCallbacks = [];
    
    // Historical window size for spike detection
    this.historySize = 30; // 30 data points (~1 minute at 2s interval)
  }

  /**
   * Register a callback for new alerts
   * @param {Function} callback - Alert handler function
   */
  onAlert(callback) {
    this.alertCallbacks.push(callback);
  }

  /**
   * Analyze telemetry data for anomalies
   * @param {Object} telemetry - Telemetry data
   * @returns {Array} List of detected anomalies
   */
  analyze(telemetry) {
    const { agentId, system, processes } = telemetry;
    const anomalies = [];

    if (!system) return anomalies;

    // Initialize history for new agents
    if (!this.metricsHistory.has(agentId)) {
      this.metricsHistory.set(agentId, {
        cpuHistory: [],
        memoryHistory: []
      });
    }

    const history = this.metricsHistory.get(agentId);

    // Check for high CPU usage
    if (system.cpu?.currentLoad > config.anomaly.cpuThreshold) {
      const anomaly = this.createAnomaly(agentId, 'HIGH_CPU', {
        current: system.cpu.currentLoad,
        threshold: config.anomaly.cpuThreshold,
        message: `CPU usage is ${system.cpu.currentLoad.toFixed(1)}% (threshold: ${config.anomaly.cpuThreshold}%)`
      });
      anomalies.push(anomaly);
    }

    // Check for CPU spike (sudden increase)
    const cpuSpike = this.detectSpike(
      history.cpuHistory, 
      system.cpu?.currentLoad || 0,
      config.anomaly.cpuSpikeThreshold
    );
    if (cpuSpike) {
      const anomaly = this.createAnomaly(agentId, 'CPU_SPIKE', {
        current: system.cpu.currentLoad,
        average: cpuSpike.average,
        increase: cpuSpike.increase,
        message: `CPU spiked by ${cpuSpike.increase.toFixed(1)}% (from avg ${cpuSpike.average.toFixed(1)}% to ${system.cpu.currentLoad.toFixed(1)}%)`
      });
      anomalies.push(anomaly);
    }

    // Check for high memory usage
    if (system.memory?.usedPercent > config.anomaly.memoryThreshold) {
      const anomaly = this.createAnomaly(agentId, 'HIGH_MEMORY', {
        current: system.memory.usedPercent,
        threshold: config.anomaly.memoryThreshold,
        message: `Memory usage is ${system.memory.usedPercent.toFixed(1)}% (threshold: ${config.anomaly.memoryThreshold}%)`
      });
      anomalies.push(anomaly);
    }

    // Check for runaway processes (single process using too much CPU)
    if (processes && processes.length > 0) {
      const runawayProcesses = processes.filter(p => p.cpu > 80);
      for (const proc of runawayProcesses) {
        const anomaly = this.createAnomaly(agentId, 'RUNAWAY_PROCESS', {
          pid: proc.pid,
          name: proc.name,
          cpu: proc.cpu,
          message: `Process "${proc.name}" (PID: ${proc.pid}) is using ${proc.cpu.toFixed(1)}% CPU`
        });
        anomalies.push(anomaly);
      }
    }

    // Update history
    history.cpuHistory.push(system.cpu?.currentLoad || 0);
    history.memoryHistory.push(system.memory?.usedPercent || 0);

    // Trim history
    while (history.cpuHistory.length > this.historySize) {
      history.cpuHistory.shift();
    }
    while (history.memoryHistory.length > this.historySize) {
      history.memoryHistory.shift();
    }

    // Log anomalies
    if (anomalies.length > 0) {
      logger.warn('Anomalies detected', { agentId, count: anomalies.length });
      this.notifyAlerts(anomalies);
    }

    return anomalies;
  }

  /**
   * Detect sudden spikes in a metric
   * @param {Array} history - Historical values
   * @param {number} current - Current value
   * @param {number} threshold - Spike threshold
   * @returns {Object|null} Spike info or null
   */
  detectSpike(history, current, threshold) {
    if (history.length < 5) return null; // Need enough history

    // Calculate average of recent history (excluding very recent)
    const recentHistory = history.slice(-10, -2);
    if (recentHistory.length < 3) return null;

    const average = recentHistory.reduce((a, b) => a + b, 0) / recentHistory.length;
    const increase = current - average;

    if (increase > threshold) {
      return { average, increase };
    }

    return null;
  }

  /**
   * Create an anomaly object
   * @param {string} agentId - Agent ID
   * @param {string} type - Anomaly type
   * @param {Object} details - Anomaly details
   * @returns {Object} Anomaly object
   */
  createAnomaly(agentId, type, details) {
    const alertId = `${agentId}-${type}-${Date.now()}`;
    
    const anomaly = {
      id: alertId,
      agentId,
      type,
      severity: this.getSeverity(type),
      ...details,
      timestamp: Date.now(),
      acknowledged: false
    };

    // Store as active alert
    this.activeAlerts.set(alertId, anomaly);

    return anomaly;
  }

  /**
   * Get severity level for anomaly type
   * @param {string} type - Anomaly type
   * @returns {string} Severity level
   */
  getSeverity(type) {
    const severityMap = {
      'HIGH_CPU': 'warning',
      'CPU_SPIKE': 'warning',
      'HIGH_MEMORY': 'warning',
      'RUNAWAY_PROCESS': 'critical',
      'PROCESS_CRASH': 'critical'
    };
    return severityMap[type] || 'info';
  }

  /**
   * Notify all alert callbacks
   * @param {Array} anomalies - List of anomalies
   */
  notifyAlerts(anomalies) {
    for (const callback of this.alertCallbacks) {
      try {
        callback(anomalies);
      } catch (error) {
        logger.error('Alert callback error', { error: error.message });
      }
    }
  }

  /**
   * Get all active alerts
   * @returns {Array} List of active alerts
   */
  getActiveAlerts() {
    return Array.from(this.activeAlerts.values())
      .filter(alert => !alert.acknowledged)
      .sort((a, b) => b.timestamp - a.timestamp);
  }

  /**
   * Get alerts for a specific agent
   * @param {string} agentId - Agent ID
   * @returns {Array} List of alerts
   */
  getAlertsForAgent(agentId) {
    return Array.from(this.activeAlerts.values())
      .filter(alert => alert.agentId === agentId)
      .sort((a, b) => b.timestamp - a.timestamp);
  }

  /**
   * Acknowledge an alert
   * @param {string} alertId - Alert ID
   * @returns {boolean} Success
   */
  acknowledgeAlert(alertId) {
    const alert = this.activeAlerts.get(alertId);
    if (alert) {
      alert.acknowledged = true;
      alert.acknowledgedAt = Date.now();
      return true;
    }
    return false;
  }

  /**
   * Clear old alerts
   * @param {number} maxAge - Maximum age in milliseconds
   */
  clearOldAlerts(maxAge = 3600000) { // 1 hour default
    const now = Date.now();
    for (const [id, alert] of this.activeAlerts.entries()) {
      if (now - alert.timestamp > maxAge) {
        this.activeAlerts.delete(id);
      }
    }
  }

  /**
   * Get service statistics
   * @returns {Object} Service stats
   */
  getStats() {
    const alerts = Array.from(this.activeAlerts.values());
    return {
      totalAlerts: alerts.length,
      activeAlerts: alerts.filter(a => !a.acknowledged).length,
      acknowledgedAlerts: alerts.filter(a => a.acknowledged).length,
      byType: this.countByType(alerts),
      bySeverity: this.countBySeverity(alerts)
    };
  }

  /**
   * Count alerts by type
   * @param {Array} alerts - List of alerts
   * @returns {Object} Counts by type
   */
  countByType(alerts) {
    return alerts.reduce((acc, alert) => {
      acc[alert.type] = (acc[alert.type] || 0) + 1;
      return acc;
    }, {});
  }

  /**
   * Count alerts by severity
   * @param {Array} alerts - List of alerts
   * @returns {Object} Counts by severity
   */
  countBySeverity(alerts) {
    return alerts.reduce((acc, alert) => {
      acc[alert.severity] = (acc[alert.severity] || 0) + 1;
      return acc;
    }, {});
  }
}

module.exports = new AnomalyService();
