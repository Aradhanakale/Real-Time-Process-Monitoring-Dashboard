/**
 * Processes Routes
 * API routes for process data
 */

const express = require('express');
const router = express.Router();
const processController = require('../controllers/processController');
const { validateAgentApiKey } = require('../utils/authMiddleware');

// Get live process data for all agents
router.get('/live', processController.getLiveProcesses);

// Get top processes by resource usage
router.get('/top', processController.getTopProcesses);

// Get processes for specific agent
router.get('/agent/:agentId', processController.getAgentProcesses);

// Get process history for an agent
router.get('/history/:agentId', processController.getProcessHistory);

// Get specific process by PID
router.get('/:agentId/:pid', processController.getProcessByPid);

module.exports = router;
