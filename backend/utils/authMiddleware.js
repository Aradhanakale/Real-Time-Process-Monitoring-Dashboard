/**
 * Authentication Middleware
 * Validates API key for agent and API requests
 */

const config = require('../config');
const logger = require('./logger');

/**
 * Middleware to validate API key from agents
 */
function validateAgentApiKey(req, res, next) {
  const apiKey = req.headers['x-api-key'];
  const agentId = req.headers['x-agent-id'];

  if (!apiKey) {
    logger.warn('Missing API key in request', { 
      ip: req.ip, 
      path: req.path 
    });
    return res.status(401).json({ 
      error: 'Unauthorized', 
      message: 'API key is required' 
    });
  }

  if (apiKey !== config.apiKey) {
    logger.warn('Invalid API key', { 
      ip: req.ip, 
      path: req.path,
      agentId 
    });
    return res.status(401).json({ 
      error: 'Unauthorized', 
      message: 'Invalid API key' 
    });
  }

  // Attach agent ID to request for later use
  req.agentId = agentId;
  next();
}

/**
 * Middleware to validate WebSocket connection
 * Used in Socket.IO authentication
 */
function validateSocketConnection(socket, next) {
  const { apiKey, agentId, hostname, platform } = socket.handshake.auth;

  if (!apiKey) {
    logger.warn('WebSocket connection missing API key', { 
      socketId: socket.id 
    });
    return next(new Error('API key is required'));
  }

  if (apiKey !== config.apiKey) {
    logger.warn('WebSocket connection invalid API key', { 
      socketId: socket.id,
      agentId 
    });
    return next(new Error('Invalid API key'));
  }

  // Attach agent info to socket
  socket.agentId = agentId;
  socket.agentHostname = hostname;
  socket.agentPlatform = platform;

  logger.info('WebSocket connection authenticated', { 
    socketId: socket.id, 
    agentId, 
    hostname 
  });

  next();
}

/**
 * Optional: Validate frontend requests (for dashboard API)
 * This is a simpler validation for frontend clients
 */
function validateFrontendRequest(req, res, next) {
  // For now, allow all frontend requests
  // In production, implement proper JWT or session-based auth
  next();
}

/**
 * Rate limiting helper (simple in-memory implementation)
 */
const requestCounts = new Map();
const RATE_LIMIT_WINDOW = 60000; // 1 minute
const RATE_LIMIT_MAX = 100; // Max requests per window

function rateLimiter(req, res, next) {
  const identifier = req.ip || req.headers['x-agent-id'] || 'unknown';
  const now = Date.now();
  
  if (!requestCounts.has(identifier)) {
    requestCounts.set(identifier, { count: 1, windowStart: now });
    return next();
  }

  const record = requestCounts.get(identifier);
  
  // Reset window if expired
  if (now - record.windowStart > RATE_LIMIT_WINDOW) {
    record.count = 1;
    record.windowStart = now;
    return next();
  }

  // Check rate limit
  if (record.count >= RATE_LIMIT_MAX) {
    logger.warn('Rate limit exceeded', { identifier });
    return res.status(429).json({ 
      error: 'Too Many Requests', 
      message: 'Rate limit exceeded. Try again later.' 
    });
  }

  record.count++;
  next();
}

// Clean up old rate limit records periodically
setInterval(() => {
  const now = Date.now();
  for (const [key, value] of requestCounts.entries()) {
    if (now - value.windowStart > RATE_LIMIT_WINDOW * 2) {
      requestCounts.delete(key);
    }
  }
}, RATE_LIMIT_WINDOW);

module.exports = {
  validateAgentApiKey,
  validateSocketConnection,
  validateFrontendRequest,
  rateLimiter
};
