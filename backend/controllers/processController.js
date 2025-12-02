/**
 * Process Controller
 * Handles process data API endpoints
 */

const dataIngestService = require('../services/dataIngestService');
const agentRegistry = require('../services/agentRegistry');
const logger = require('../utils/logger');

/**
 * Get live process data for all agents
 * GET /api/processes/live
 */
async function getLiveProcesses(req, res) {
  try {
    const { agentId } = req.query;

    let telemetryList;
    if (agentId) {
      // Get telemetry for specific agent
      const telemetry = dataIngestService.getLatestTelemetry(agentId);
      telemetryList = telemetry ? [telemetry] : [];
    } else {
      // Get telemetry for all agents
      telemetryList = dataIngestService.getAllLatestTelemetry();
    }

    // Transform data for response
    const result = telemetryList.map(telemetry => ({
      agentId: telemetry.agentId,
      hostname: telemetry.hostname,
      timestamp: telemetry.timestamp,
      system: telemetry.system,
      processes: telemetry.processes,
      processCount: telemetry.processes?.length || 0
    }));

    res.json({
      success: true,
      count: result.length,
      data: result
    });

  } catch (error) {
    logger.error('Get live processes error', { error: error.message });
    res.status(500).json({ error: 'Failed to get live processes' });
  }
}

/**
 * Get process data for a specific agent
 * GET /api/processes/agent/:agentId
 */
async function getAgentProcesses(req, res) {
  try {
    const { agentId } = req.params;
    const { sort, limit } = req.query;

    const telemetry = dataIngestService.getLatestTelemetry(agentId);
    
    if (!telemetry) {
      return res.status(404).json({ 
        error: 'No telemetry data found for agent' 
      });
    }

    let processes = telemetry.processes || [];

    // Apply sorting
    if (sort) {
      const [field, order] = sort.split(':');
      processes = processes.sort((a, b) => {
        const aVal = a[field] || 0;
        const bVal = b[field] || 0;
        return order === 'desc' ? bVal - aVal : aVal - bVal;
      });
    }

    // Apply limit
    if (limit) {
      processes = processes.slice(0, parseInt(limit));
    }

    res.json({
      success: true,
      agentId,
      hostname: telemetry.hostname,
      timestamp: telemetry.timestamp,
      system: telemetry.system,
      processCount: processes.length,
      processes
    });

  } catch (error) {
    logger.error('Get agent processes error', { error: error.message });
    res.status(500).json({ error: 'Failed to get agent processes' });
  }
}

/**
 * Get a specific process by PID
 * GET /api/processes/:agentId/:pid
 */
async function getProcessByPid(req, res) {
  try {
    const { agentId, pid } = req.params;
    const numericPid = parseInt(pid);

    const telemetry = dataIngestService.getLatestTelemetry(agentId);
    
    if (!telemetry) {
      return res.status(404).json({ 
        error: 'No telemetry data found for agent' 
      });
    }

    const process = telemetry.processes?.find(p => p.pid === numericPid);
    
    if (!process) {
      return res.status(404).json({ 
        error: `Process with PID ${pid} not found` 
      });
    }

    res.json({
      success: true,
      agentId,
      process
    });

  } catch (error) {
    logger.error('Get process by PID error', { error: error.message });
    res.status(500).json({ error: 'Failed to get process' });
  }
}

/**
 * Receive telemetry data from agent (HTTP mode)
 * POST /api/telemetry
 */
async function receiveTelemetry(req, res) {
  try {
    const telemetry = req.body;
    
    const result = await dataIngestService.processTelemetry(telemetry);

    if (result.success) {
      res.json({
        success: true,
        timestamp: result.timestamp,
        anomalyCount: result.anomalyCount
      });
    } else {
      res.status(400).json({ 
        success: false, 
        error: result.error 
      });
    }

  } catch (error) {
    logger.error('Receive telemetry error', { error: error.message });
    res.status(500).json({ error: 'Failed to process telemetry' });
  }
}

/**
 * Get historical metrics for an agent
 * GET /api/processes/history/:agentId
 */
async function getProcessHistory(req, res) {
  try {
    const { agentId } = req.params;
    
    const history = dataIngestService.getHistory(agentId);

    res.json({
      success: true,
      agentId,
      dataPoints: history.length,
      history
    });

  } catch (error) {
    logger.error('Get process history error', { error: error.message });
    res.status(500).json({ error: 'Failed to get history' });
  }
}

/**
 * Get top processes by resource usage
 * GET /api/processes/top
 */
async function getTopProcesses(req, res) {
  try {
    const { metric = 'cpu', limit = 10 } = req.query;
    
    const allTelemetry = dataIngestService.getAllLatestTelemetry();
    
    // Aggregate all processes across agents
    const allProcesses = [];
    for (const telemetry of allTelemetry) {
      for (const proc of (telemetry.processes || [])) {
        allProcesses.push({
          ...proc,
          agentId: telemetry.agentId,
          hostname: telemetry.hostname
        });
      }
    }

    // Sort by metric
    const sorted = allProcesses.sort((a, b) => {
      if (metric === 'memory') {
        return b.memoryPercent - a.memoryPercent;
      }
      return b.cpu - a.cpu;
    });

    const topProcesses = sorted.slice(0, parseInt(limit));

    res.json({
      success: true,
      metric,
      count: topProcesses.length,
      processes: topProcesses
    });

  } catch (error) {
    logger.error('Get top processes error', { error: error.message });
    res.status(500).json({ error: 'Failed to get top processes' });
  }
}

module.exports = {
  getLiveProcesses,
  getAgentProcesses,
  getProcessByPid,
  receiveTelemetry,
  getProcessHistory,
  getTopProcesses
};
