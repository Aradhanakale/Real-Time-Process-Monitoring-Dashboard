/**
 * Agents Controller
 * Handles agent registration and management API endpoints
 */

const agentRegistry = require('../services/agentRegistry');
const dataIngestService = require('../services/dataIngestService');
const logger = require('../utils/logger');

/**
 * Register a new agent
 * POST /api/agents/register
 */
async function registerAgent(req, res) {
  try {
    const { agentId, hostname, platform, version } = req.body;

    if (!agentId) {
      return res.status(400).json({ error: 'Agent ID is required' });
    }

    const agent = agentRegistry.register({
      agentId,
      hostname,
      platform,
      version
    });

    logger.info('Agent registered via HTTP', { agentId, hostname });

    res.status(201).json({
      success: true,
      agent: {
        agentId: agent.agentId,
        hostname: agent.hostname,
        platform: agent.platform,
        status: agent.status,
        registeredAt: agent.registeredAt
      }
    });

  } catch (error) {
    logger.error('Agent registration error', { error: error.message });
    res.status(500).json({ error: 'Failed to register agent' });
  }
}

/**
 * List all registered agents
 * GET /api/agents/list
 */
async function listAgents(req, res) {
  try {
    const agents = agentRegistry.getAllAgents().map(agent => ({
      agentId: agent.agentId,
      hostname: agent.hostname,
      platform: agent.platform,
      status: agent.status,
      registeredAt: agent.registeredAt,
      lastSeen: agent.lastSeen,
      telemetryCount: agent.telemetryCount
    }));

    res.json({
      success: true,
      count: agents.length,
      agents
    });

  } catch (error) {
    logger.error('List agents error', { error: error.message });
    res.status(500).json({ error: 'Failed to list agents' });
  }
}

/**
 * Get single agent details
 * GET /api/agents/:agentId
 */
async function getAgent(req, res) {
  try {
    const { agentId } = req.params;
    const agent = agentRegistry.getAgent(agentId);

    if (!agent) {
      return res.status(404).json({ error: 'Agent not found' });
    }

    // Get latest telemetry for the agent
    const telemetry = dataIngestService.getLatestTelemetry(agentId);
    const history = dataIngestService.getHistory(agentId);

    res.json({
      success: true,
      agent: {
        agentId: agent.agentId,
        hostname: agent.hostname,
        platform: agent.platform,
        status: agent.status,
        registeredAt: agent.registeredAt,
        lastSeen: agent.lastSeen,
        telemetryCount: agent.telemetryCount,
        version: agent.version
      },
      latestTelemetry: telemetry,
      historyPoints: history.length
    });

  } catch (error) {
    logger.error('Get agent error', { error: error.message });
    res.status(500).json({ error: 'Failed to get agent' });
  }
}

/**
 * Get pending commands for an agent (HTTP polling mode)
 * GET /api/agents/:agentId/commands
 */
async function getAgentCommands(req, res) {
  try {
    const { agentId } = req.params;
    
    // Update heartbeat
    agentRegistry.heartbeat(agentId);
    
    // Get and clear pending commands
    const commands = agentRegistry.getPendingCommands(agentId);

    res.json({
      success: true,
      commands
    });

  } catch (error) {
    logger.error('Get agent commands error', { error: error.message });
    res.status(500).json({ error: 'Failed to get commands' });
  }
}

/**
 * Unregister an agent
 * DELETE /api/agents/:agentId
 */
async function unregisterAgent(req, res) {
  try {
    const { agentId } = req.params;
    
    const agent = agentRegistry.getAgent(agentId);
    if (!agent) {
      return res.status(404).json({ error: 'Agent not found' });
    }

    agentRegistry.unregister(agentId);

    res.json({
      success: true,
      message: `Agent ${agentId} unregistered`
    });

  } catch (error) {
    logger.error('Unregister agent error', { error: error.message });
    res.status(500).json({ error: 'Failed to unregister agent' });
  }
}

/**
 * Get agent registry statistics
 * GET /api/agents/stats
 */
async function getAgentStats(req, res) {
  try {
    const stats = agentRegistry.getStats();

    res.json({
      success: true,
      stats
    });

  } catch (error) {
    logger.error('Get agent stats error', { error: error.message });
    res.status(500).json({ error: 'Failed to get stats' });
  }
}

module.exports = {
  registerAgent,
  listAgents,
  getAgent,
  getAgentCommands,
  unregisterAgent,
  getAgentStats
};
