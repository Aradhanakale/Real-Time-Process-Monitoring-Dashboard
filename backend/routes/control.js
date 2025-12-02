/**
 * Control Routes
 * API routes for process control commands
 */

const express = require('express');
const router = express.Router();
const controlController = require('../controllers/controlController');

// Kill a process
router.post('/processes/:agentId/:pid/kill', controlController.killProcess);

// Restart a process
router.post('/processes/:agentId/:pid/restart', controlController.restartProcess);

// Change process priority
router.post('/processes/:agentId/:pid/renice', controlController.reniceProcess);

// Handle command result from agent
router.post('/commands/result', controlController.handleCommandResult);

// Get command status
router.get('/commands/:commandId', controlController.getCommandStatus);

// Get command statistics
router.get('/commands/stats', controlController.getCommandStats);

// Get alerts
router.get('/alerts', controlController.getAlerts);

// Acknowledge alert
router.post('/alerts/:alertId/acknowledge', controlController.acknowledgeAlert);

module.exports = router;
