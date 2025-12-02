/**
 * Process Collector Service
 * Collects detailed information about running processes
 */

const psList = require('ps-list');
const pidusage = require('pidusage');
const logger = require('../utils/logger');
const config = require('../config');

class ProcessCollector {
  constructor() {
    this.lastCollection = null;
    this.collectionCount = 0;
  }

  /**
   * Get list of all running processes with resource usage
   * @returns {Promise<Array>} Array of process objects
   */
  async collectProcesses() {
    try {
      const startTime = Date.now();
      
      // Get basic process list
      const processes = await psList();
      
      // Limit to configured max processes (sorted by CPU will happen after usage fetch)
      const limitedProcesses = processes.slice(0, config.collection.maxProcesses * 2);
      
      // Get PIDs for resource usage lookup
      const pids = limitedProcesses.map(p => p.pid);
      
      // Fetch CPU and memory usage for all processes
      let usageMap = {};
      try {
        usageMap = await pidusage(pids);
      } catch (usageError) {
        // Some processes may have exited, continue with partial data
        logger.debug('Partial usage data collected', { error: usageError.message });
      }

      // Combine process info with resource usage
      const enrichedProcesses = limitedProcesses.map(proc => {
        const usage = usageMap[proc.pid] || {};
        return {
          pid: proc.pid,
          name: proc.name,
          cmd: proc.cmd || proc.name,
          cpu: parseFloat((usage.cpu || 0).toFixed(2)),
          memory: usage.memory || 0,
          memoryPercent: parseFloat(((usage.memory || 0) / (require('os').totalmem()) * 100).toFixed(2)),
          ppid: proc.ppid,
          state: this.determineProcessState(usage),
          startTime: usage.elapsed ? Date.now() - usage.elapsed : null,
          user: proc.username || 'unknown'
        };
      });

      // Sort by CPU usage and limit
      const sortedProcesses = enrichedProcesses
        .sort((a, b) => b.cpu - a.cpu)
        .slice(0, config.collection.maxProcesses);

      const collectionTime = Date.now() - startTime;
      this.collectionCount++;
      this.lastCollection = Date.now();

      logger.debug('Process collection completed', {
        processCount: sortedProcesses.length,
        collectionTimeMs: collectionTime,
        totalCollections: this.collectionCount
      });

      return sortedProcesses;

    } catch (error) {
      logger.error('Failed to collect processes', { error: error.message });
      throw error;
    }
  }

  /**
   * Determine the state of a process based on its resource usage
   * @param {Object} usage - pidusage result
   * @returns {string} Process state
   */
  determineProcessState(usage) {
    if (!usage || typeof usage.cpu === 'undefined') {
      return 'unknown';
    }
    if (usage.cpu > 50) {
      return 'running-high';
    }
    if (usage.cpu > 0) {
      return 'running';
    }
    return 'idle';
  }

  /**
   * Get information about a specific process
   * @param {number} pid - Process ID
   * @returns {Promise<Object|null>} Process info or null if not found
   */
  async getProcessByPid(pid) {
    try {
      const processes = await psList();
      const process = processes.find(p => p.pid === pid);
      
      if (!process) {
        return null;
      }

      const usage = await pidusage(pid);
      
      return {
        pid: process.pid,
        name: process.name,
        cmd: process.cmd || process.name,
        cpu: parseFloat((usage.cpu || 0).toFixed(2)),
        memory: usage.memory || 0,
        memoryPercent: parseFloat(((usage.memory || 0) / (require('os').totalmem()) * 100).toFixed(2)),
        ppid: process.ppid,
        state: this.determineProcessState(usage),
        user: process.username || 'unknown'
      };

    } catch (error) {
      logger.error('Failed to get process by PID', { pid, error: error.message });
      return null;
    }
  }

  /**
   * Get collection statistics
   * @returns {Object} Statistics about process collection
   */
  getStats() {
    return {
      lastCollection: this.lastCollection,
      totalCollections: this.collectionCount
    };
  }
}

module.exports = new ProcessCollector();
