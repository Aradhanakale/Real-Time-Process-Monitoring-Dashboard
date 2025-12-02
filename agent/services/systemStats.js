/**
 * System Statistics Service
 * Collects system-level CPU, memory, and disk metrics
 */

const si = require('systeminformation');
const os = require('os');
const logger = require('../utils/logger');

class SystemStats {
  constructor() {
    this.lastStats = null;
    this.cpuHistory = [];
    this.maxHistoryLength = 60; // Keep 60 data points (2 minutes at 2s interval)
  }

  /**
   * Collect comprehensive system statistics
   * @returns {Promise<Object>} System statistics object
   */
  async collect() {
    try {
      const startTime = Date.now();

      // Parallel collection of different metrics
      const [cpuLoad, memInfo, diskInfo, networkStats, osInfo] = await Promise.all([
        si.currentLoad(),
        si.mem(),
        si.fsSize(),
        si.networkStats(),
        this.getOsInfo()
      ]);

      // Calculate CPU metrics
      const cpuMetrics = {
        currentLoad: parseFloat(cpuLoad.currentLoad.toFixed(2)),
        currentLoadUser: parseFloat(cpuLoad.currentLoadUser.toFixed(2)),
        currentLoadSystem: parseFloat(cpuLoad.currentLoadSystem.toFixed(2)),
        currentLoadIdle: parseFloat(cpuLoad.currentLoadIdle.toFixed(2)),
        cpuCount: os.cpus().length,
        cpuModel: os.cpus()[0]?.model || 'Unknown',
        perCore: cpuLoad.cpus.map((cpu, index) => ({
          core: index,
          load: parseFloat(cpu.load.toFixed(2))
        }))
      };

      // Update CPU history
      this.cpuHistory.push({
        timestamp: Date.now(),
        load: cpuMetrics.currentLoad
      });
      if (this.cpuHistory.length > this.maxHistoryLength) {
        this.cpuHistory.shift();
      }

      // Calculate memory metrics
      const memoryMetrics = {
        total: memInfo.total,
        used: memInfo.used,
        free: memInfo.free,
        available: memInfo.available,
        usedPercent: parseFloat(((memInfo.used / memInfo.total) * 100).toFixed(2)),
        swapTotal: memInfo.swaptotal,
        swapUsed: memInfo.swapused,
        swapFree: memInfo.swapfree,
        swapUsedPercent: memInfo.swaptotal > 0 
          ? parseFloat(((memInfo.swapused / memInfo.swaptotal) * 100).toFixed(2))
          : 0
      };

      // Calculate disk metrics
      const diskMetrics = diskInfo.map(disk => ({
        fs: disk.fs,
        mount: disk.mount,
        type: disk.type,
        size: disk.size,
        used: disk.used,
        available: disk.available,
        usedPercent: parseFloat(disk.use.toFixed(2))
      }));

      // Calculate network metrics
      const networkMetrics = networkStats
        .filter(net => net.iface !== 'lo') // Exclude loopback
        .map(net => ({
          interface: net.iface,
          rxBytes: net.rx_bytes,
          txBytes: net.tx_bytes,
          rxSec: net.rx_sec,
          txSec: net.tx_sec
        }));

      // Build complete stats object
      const stats = {
        timestamp: Date.now(),
        uptime: os.uptime(),
        os: osInfo,
        cpu: cpuMetrics,
        memory: memoryMetrics,
        disks: diskMetrics,
        network: networkMetrics,
        loadAverage: os.loadavg()
      };

      this.lastStats = stats;
      
      const collectionTime = Date.now() - startTime;
      logger.debug('System stats collected', { collectionTimeMs: collectionTime });

      return stats;

    } catch (error) {
      logger.error('Failed to collect system stats', { error: error.message });
      throw error;
    }
  }

  /**
   * Get operating system information
   * @returns {Promise<Object>} OS information
   */
  async getOsInfo() {
    return {
      platform: os.platform(),
      type: os.type(),
      release: os.release(),
      arch: os.arch(),
      hostname: os.hostname()
    };
  }

  /**
   * Get CPU usage history
   * @returns {Array} Array of CPU load data points
   */
  getCpuHistory() {
    return [...this.cpuHistory];
  }

  /**
   * Get quick memory snapshot (without full collection)
   * @returns {Object} Basic memory info
   */
  getQuickMemory() {
    const total = os.totalmem();
    const free = os.freemem();
    const used = total - free;
    
    return {
      total,
      used,
      free,
      usedPercent: parseFloat(((used / total) * 100).toFixed(2))
    };
  }

  /**
   * Get the last collected stats
   * @returns {Object|null} Last stats or null
   */
  getLastStats() {
    return this.lastStats;
  }
}

module.exports = new SystemStats();
