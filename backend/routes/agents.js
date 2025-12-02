/**
 * Agents Routes
 * API routes for agent management
 */

const express = require('express');
const router = express.Router();
const agentsController = require('../controllers/agentsController');
const { validateAgentApiKey } = require('../utils/authMiddleware');

// Register new agent
router.post('/register', validateAgentApiKey, agentsController.registerAgent);

// List all agents (no auth required for frontend)
router.get('/list', agentsController.listAgents);

// Get agent statistics
router.get('/stats', agentsController.getAgentStats);

// Get single agent details
router.get('/:agentId', agentsController.getAgent);

// Get pending commands for agent (polling mode)
router.get('/:agentId/commands', validateAgentApiKey, agentsController.getAgentCommands);

// Unregister agent
router.delete('/:agentId', agentsController.unregisterAgent);

module.exports = router;
