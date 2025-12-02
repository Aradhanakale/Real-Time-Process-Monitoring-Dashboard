/**
 * Command Executor Service
 * Executes control commands like kill, restart, and renice
 */

const { exec, spawn } = require('child_process');
const os = require('os');
const logger = require('../utils/logger');

class CommandExecutor {
  constructor() {
    this.platform = os.platform();
    this.runningCommands = new Map();
  }

  /**
   * Kill a process by PID
   * @param {number} pid - Process ID to kill
   * @param {string} signal - Signal to send (default: SIGTERM)
   * @returns {Promise<Object>} Result of kill operation
   */
  async killProcess(pid, signal = 'SIGTERM') {
    logger.info('Attempting to kill process', { pid, signal });

    return new Promise((resolve, reject) => {
      try {
        // Validate PID
        if (!pid || pid <= 0) {
          throw new Error('Invalid PID provided');
        }

        // Prevent killing critical system processes
        if (this.isCriticalProcess(pid)) {
          throw new Error('Cannot kill critical system process');
        }

        let command;
        if (this.platform === 'win32') {
          // Windows: use taskkill
          const forceFlag = signal === 'SIGKILL' ? '/F' : '';
          command = `taskkill /PID ${pid} ${forceFlag}`;
        } else {
          // Unix/Linux: use kill command
          const signalMap = {
            'SIGTERM': '15',
            'SIGKILL': '9',
            'SIGINT': '2',
            'SIGHUP': '1'
          };
          const signalNum = signalMap[signal] || '15';
          command = `kill -${signalNum} ${pid}`;
        }

        exec(command, (error, stdout, stderr) => {
          if (error) {
            logger.error('Failed to kill process', { pid, error: error.message });
            reject(new Error(`Failed to kill process ${pid}: ${error.message}`));
          } else {
            logger.info('Process killed successfully', { pid, signal });
            resolve({
              success: true,
              pid,
              signal,
              message: `Process ${pid} terminated with signal ${signal}`
            });
          }
        });

      } catch (error) {
        logger.error('Kill process error', { pid, error: error.message });
        reject(error);
      }
    });
  }

  /**
   * Restart a process by command
   * @param {Object} options - Restart options
   * @param {number} options.pid - Current PID to kill (optional)
   * @param {string} options.command - Command to restart
   * @param {string} options.cwd - Working directory (optional)
   * @param {Object} options.env - Environment variables (optional)
   * @returns {Promise<Object>} Result with new PID
   */
  async restartProcess(options) {
    const { pid, command, cwd, env } = options;
    
    logger.info('Attempting to restart process', { pid, command });

    try {
      // Kill existing process if PID provided
      if (pid) {
        try {
          await this.killProcess(pid, 'SIGTERM');
          // Wait a moment for process to terminate
          await this.sleep(1000);
        } catch (killError) {
          logger.warn('Failed to kill existing process, proceeding with restart', { 
            pid, 
            error: killError.message 
          });
        }
      }

      // Start new process
      const result = await this.startProcess(command, { cwd, env });
      
      logger.info('Process restarted successfully', { 
        oldPid: pid, 
        newPid: result.pid 
      });

      return {
        success: true,
        oldPid: pid,
        newPid: result.pid,
        command,
        message: `Process restarted successfully`
      };

    } catch (error) {
      logger.error('Restart process error', { command, error: error.message });
      throw error;
    }
  }

  /**
   * Start a new process
   * @param {string} command - Command to execute
   * @param {Object} options - Spawn options
   * @returns {Promise<Object>} Result with PID
   */
  async startProcess(command, options = {}) {
    return new Promise((resolve, reject) => {
      try {
        const [cmd, ...args] = command.split(' ');
        
        const spawnOptions = {
          cwd: options.cwd || process.cwd(),
          env: { ...process.env, ...(options.env || {}) },
          detached: true,
          stdio: 'ignore'
        };

        const child = spawn(cmd, args, spawnOptions);
        
        child.unref(); // Allow parent to exit independently

        // Store reference to running command
        this.runningCommands.set(child.pid, {
          command,
          startTime: Date.now(),
          pid: child.pid
        });

        child.on('error', (error) => {
          logger.error('Process spawn error', { command, error: error.message });
          this.runningCommands.delete(child.pid);
          reject(error);
        });

        // Give it a moment to ensure it started
        setTimeout(() => {
          if (child.pid) {
            resolve({ pid: child.pid, command });
          } else {
            reject(new Error('Failed to start process'));
          }
        }, 500);

      } catch (error) {
        reject(error);
      }
    });
  }

  /**
   * Change process priority (renice)
   * @param {number} pid - Process ID
   * @param {number} priority - New priority (-20 to 19 on Unix, -2 to 2 on Windows)
   * @returns {Promise<Object>} Result of renice operation
   */
  async reniceProcess(pid, priority) {
    logger.info('Attempting to renice process', { pid, priority });

    return new Promise((resolve, reject) => {
      try {
        // Validate inputs
        if (!pid || pid <= 0) {
          throw new Error('Invalid PID provided');
        }

        let command;
        let normalizedPriority;

        if (this.platform === 'win32') {
          // Windows priority classes
          // Map -20 to 19 range to Windows priority classes
          const priorityMap = {
            '-2': 'REALTIME',
            '-1': 'HIGH',
            '0': 'NORMAL',
            '1': 'BELOW_NORMAL',
            '2': 'IDLE'
          };
          
          // Normalize priority to Windows range
          if (priority <= -10) normalizedPriority = '-2';
          else if (priority <= -1) normalizedPriority = '-1';
          else if (priority <= 1) normalizedPriority = '0';
          else if (priority <= 10) normalizedPriority = '1';
          else normalizedPriority = '2';

          const winPriority = priorityMap[normalizedPriority];
          command = `wmic process where processid="${pid}" CALL setpriority "${winPriority}"`;

        } else {
          // Unix/Linux: use renice
          // Priority range: -20 (highest) to 19 (lowest)
          normalizedPriority = Math.max(-20, Math.min(19, priority));
          command = `renice -n ${normalizedPriority} -p ${pid}`;
        }

        exec(command, (error, stdout, stderr) => {
          if (error) {
            // On Unix, non-root users can only increase niceness
            if (error.message.includes('Permission denied') || error.message.includes('Operation not permitted')) {
              logger.warn('Insufficient permissions for renice', { pid, priority });
              reject(new Error(`Permission denied: Cannot set priority ${priority} for PID ${pid}. Try running as administrator/root.`));
            } else {
              logger.error('Failed to renice process', { pid, error: error.message });
              reject(new Error(`Failed to renice process ${pid}: ${error.message}`));
            }
          } else {
            logger.info('Process priority changed successfully', { pid, priority: normalizedPriority });
            resolve({
              success: true,
              pid,
              priority: normalizedPriority,
              message: `Process ${pid} priority changed to ${normalizedPriority}`
            });
          }
        });

      } catch (error) {
        logger.error('Renice process error', { pid, error: error.message });
        reject(error);
      }
    });
  }

  /**
   * Check if a PID is a critical system process
   * @param {number} pid - Process ID
   * @returns {boolean}
   */
  isCriticalProcess(pid) {
    const criticalPids = [0, 1, 4]; // PID 0, 1 (init), 4 (Windows System)
    return criticalPids.includes(pid);
  }

  /**
   * Sleep helper function
   * @param {number} ms - Milliseconds to sleep
   * @returns {Promise<void>}
   */
  sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Get list of processes started by this executor
   * @returns {Array} List of running commands
   */
  getRunningCommands() {
    return Array.from(this.runningCommands.values());
  }

  /**
   * Execute a custom shell command (with safety restrictions)
   * @param {string} command - Shell command
   * @param {Object} options - Execution options
   * @returns {Promise<Object>} Command output
   */
  async executeCommand(command, options = {}) {
    // Whitelist of allowed commands for security
    const allowedPrefixes = ['systemctl', 'service', 'pm2', 'docker'];
    const isAllowed = allowedPrefixes.some(prefix => command.startsWith(prefix));
    
    if (!isAllowed && !options.force) {
      throw new Error('Command not in allowed list. Use force option to override.');
    }

    logger.info('Executing custom command', { command });

    return new Promise((resolve, reject) => {
      exec(command, { 
        timeout: options.timeout || 30000,
        cwd: options.cwd 
      }, (error, stdout, stderr) => {
        if (error) {
          reject(new Error(`Command failed: ${error.message}\n${stderr}`));
        } else {
          resolve({
            success: true,
            stdout: stdout.trim(),
            stderr: stderr.trim()
          });
        }
      });
    });
  }
}

module.exports = new CommandExecutor();
