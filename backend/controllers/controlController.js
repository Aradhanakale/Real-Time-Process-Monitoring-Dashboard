/**
 * Control Controller
 * Handles process control commands (kill, restart, renice)
 */

const commandService = require('../services/commandService');
const agentRegistry = require('../services/agentRegistry');
const anomalyService = require('../services/anomalyService');
const logger = require('../utils/logger');

/**
 * Kill a process
 * POST /api/processes/:agentId/:pid/kill
 */
async function killProcess(req, res) {
  try {
    const { agentId, pid } = req.params;
    const { signal = 'SIGTERM' } = req.body;

    // Validate agent exists
    const agent = agentRegistry.getAgent(agentId);
    if (!agent) {
      return res.status(404).json({ error: 'Agent not found' });
    }

    if (agent.status !== 'online') {
      return res.status(400).json({ error: 'Agent is offline' });
    }

    logger.info('Kill process request', { agentId, pid, signal });

    const result = await commandService.killProcess(agentId, parseInt(pid), signal);

    res.json({
      success: true,
      message: `Kill command sent to process ${pid}`,
      result
    });

  } catch (error) {
    logger.error('Kill process error', { error: error.message });
    res.status(500).json({ 
      error: 'Failed to kill process', 
      message: error.message 
    });
  }
}

/**
 * Restart a process
 * POST /api/processes/:agentId/:pid/restart
 */
async function restartProcess(req, res) {
  try {
    const { agentId, pid } = req.params;
    const { command, cwd, env } = req.body;

    if (!command) {
      return res.status(400).json({ 
        error: 'Command is required for restart' 
      });
    }

    // Validate agent exists
    const agent = agentRegistry.getAgent(agentId);
    if (!agent) {
      return res.status(404).json({ error: 'Agent not found' });
    }

    if (agent.status !== 'online') {
      return res.status(400).json({ error: 'Agent is offline' });
    }

    logger.info('Restart process request', { agentId, pid, command });

    const result = await commandService.restartProcess(agentId, {
      pid: parseInt(pid),
      command,
      cwd,
      env
    });

    res.json({
      success: true,
      message: `Restart command sent for process ${pid}`,
      result
    });

  } catch (error) {
    logger.error('Restart process error', { error: error.message });
    res.status(500).json({ 
      error: 'Failed to restart process', 
      message: error.message 
    });
  }
}

/**
 * Change process priority (renice)
 * POST /api/processes/:agentId/:pid/renice
 */
async function reniceProcess(req, res) {
  try {
    const { agentId, pid } = req.params;
    const { priority } = req.body;

    if (typeof priority !== 'number') {
      return res.status(400).json({ 
        error: 'Priority must be a number' 
      });
    }

    // Validate agent exists
    const agent = agentRegistry.getAgent(agentId);
    if (!agent) {
      return res.status(404).json({ error: 'Agent not found' });
    }

    if (agent.status !== 'online') {
      return res.status(400).json({ error: 'Agent is offline' });
    }

    logger.info('Renice process request', { agentId, pid, priority });

    const result = await commandService.reniceProcess(agentId, parseInt(pid), priority);

    res.json({
      success: true,
      message: `Renice command sent for process ${pid}`,
      result
    });

  } catch (error) {
    logger.error('Renice process error', { error: error.message });
    res.status(500).json({ 
      error: 'Failed to renice process', 
      message: error.message 
    });
  }
}

/**
 * Handle command result from agent (HTTP mode)
 * POST /api/commands/result
 */
async function handleCommandResult(req, res) {
  try {
    const result = req.body;
    
    commandService.handleCommandResult(result);

    res.json({ success: true });

  } catch (error) {
    logger.error('Handle command result error', { error: error.message });
    res.status(500).json({ error: 'Failed to process command result' });
  }
}

/**
 * Get command status
 * GET /api/commands/:commandId
 */
async function getCommandStatus(req, res) {
  try {
    const { commandId } = req.params;
    
    const command = commandService.getCommand(commandId);
    
    if (!command) {
      return res.status(404).json({ error: 'Command not found' });
    }

    res.json({
      success: true,
      command: {
        id: command.id,
        type: command.type,
        status: command.status,
        createdAt: command.createdAt,
        completedAt: command.completedAt,
        result: command.result
      }
    });

  } catch (error) {
    logger.error('Get command status error', { error: error.message });
    res.status(500).json({ error: 'Failed to get command status' });
  }
}

/**
 * Get active alerts
 * GET /api/alerts
 */
async function getAlerts(req, res) {
  try {
    const { agentId, acknowledged } = req.query;
    
    let alerts;
    if (agentId) {
      alerts = anomalyService.getAlertsForAgent(agentId);
    } else {
      alerts = anomalyService.getActiveAlerts();
    }

    if (acknowledged === 'true') {
      alerts = alerts.filter(a => a.acknowledged);
    } else if (acknowledged === 'false') {
      alerts = alerts.filter(a => !a.acknowledged);
    }

    res.json({
      success: true,
      count: alerts.length,
      alerts
    });

  } catch (error) {
    logger.error('Get alerts error', { error: error.message });
    res.status(500).json({ error: 'Failed to get alerts' });
  }
}

/**
 * Acknowledge an alert
 * POST /api/alerts/:alertId/acknowledge
 */
async function acknowledgeAlert(req, res) {
  try {
    const { alertId } = req.params;
    
    const success = anomalyService.acknowledgeAlert(alertId);
    
    if (!success) {
      return res.status(404).json({ error: 'Alert not found' });
    }

    res.json({
      success: true,
      message: 'Alert acknowledged'
    });

  } catch (error) {
    logger.error('Acknowledge alert error', { error: error.message });
    res.status(500).json({ error: 'Failed to acknowledge alert' });
  }
}

/**
 * Get command service statistics
 * GET /api/commands/stats
 */
async function getCommandStats(req, res) {
  try {
    const commandStats = commandService.getStats();
    const alertStats = anomalyService.getStats();

    res.json({
      success: true,
      commands: commandStats,
      alerts: alertStats
    });

  } catch (error) {
    logger.error('Get command stats error', { error: error.message });
    res.status(500).json({ error: 'Failed to get stats' });
  }
}

module.exports = {
  killProcess,
  restartProcess,
  reniceProcess,
  handleCommandResult,
  getCommandStatus,
  getAlerts,
  acknowledgeAlert,
  getCommandStats
};
