const fs = require('fs');
const path = require('path');

const logsDir = path.join(__dirname, '../logs');

// Create logs directory if it doesn't exist
if (!fs.existsSync(logsDir)) {
  fs.mkdirSync(logsDir, { recursive: true });
}

/**
 * Logger Utility
 */
class Logger {
  constructor(filename = 'app.log') {
    this.filepath = path.join(logsDir, filename);
  }

  /**
   * Format log message
   */
  formatLog(level, message, data = {}) {
    return JSON.stringify({
      timestamp: new Date().toISOString(),
      level,
      message,
      data: Object.keys(data).length > 0 ? data : undefined,
      pid: process.pid
    });
  }

  /**
   * Write to file
   */
  writeLog(logMessage) {
    fs.appendFileSync(this.filepath, logMessage + '\n');
  }

  /**
   * Console log
   */
  consoleLog(level, message, data) {
    const colors = {
      INFO: '\x1b[36m',    // Cyan
      SUCCESS: '\x1b[32m', // Green
      WARN: '\x1b[33m',    // Yellow
      ERROR: '\x1b[31m',   // Red
      DEBUG: '\x1b[35m'    // Magenta
    };
    const reset = '\x1b[0m';

    const color = colors[level] || '';
    console.log(`${color}[${level}]${reset} ${message}`, data || '');
  }

  /**
   * Info Log
   */
  info(message, data = {}) {
    const logMessage = this.formatLog('INFO', message, data);
    this.writeLog(logMessage);
    if (process.env.LOG_LEVEL !== 'error') {
      this.consoleLog('INFO', message, data);
    }
  }

  /**
   * Success Log
   */
  success(message, data = {}) {
    const logMessage = this.formatLog('SUCCESS', message, data);
    this.writeLog(logMessage);
    if (process.env.LOG_LEVEL !== 'error') {
      this.consoleLog('SUCCESS', message, data);
    }
  }

  /**
   * Warning Log
   */
  warn(message, data = {}) {
    const logMessage = this.formatLog('WARN', message, data);
    this.writeLog(logMessage);
    if (process.env.LOG_LEVEL !== 'error') {
      this.consoleLog('WARN', message, data);
    }
  }

  /**
   * Error Log
   */
  error(message, error, data = {}) {
    const errorData = {
      ...data,
      stack: error?.stack,
      message: error?.message
    };
    const logMessage = this.formatLog('ERROR', message, errorData);
    this.writeLog(logMessage);
    this.consoleLog('ERROR', message, errorData);
  }

  /**
   * Debug Log
   */
  debug(message, data = {}) {
    if (process.env.NODE_ENV === 'development') {
      const logMessage = this.formatLog('DEBUG', message, data);
      this.writeLog(logMessage);
      this.consoleLog('DEBUG', message, data);
    }
  }

  /**
   * API Request Log
   */
  request(req, res, duration) {
    const logData = {
      method: req.method,
      url: req.originalUrl,
      ip: req.ip,
      statusCode: res.statusCode,
      duration: `${duration}ms`,
      userAgent: req.get('user-agent')
    };
    this.info(`${req.method} ${req.originalUrl}`, logData);
  }

  /**
   * Clear old logs
   */
  clearOldLogs(daysOld = 7) {
    const now = Date.now();
    const maxAge = daysOld * 24 * 60 * 60 * 1000;

    try {
      const files = fs.readdirSync(logsDir);
      files.forEach(file => {
        const filepath = path.join(logsDir, file);
        const stat = fs.statSync(filepath);
        if (now - stat.mtime.getTime() > maxAge) {
          fs.unlinkSync(filepath);
          this.info(`Deleted old log file: ${file}`);
        }
      });
    } catch (error) {
      this.error('Error clearing old logs', error);
    }
  }
}

module.exports = new Logger();
