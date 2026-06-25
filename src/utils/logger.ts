import winston from 'winston';

// Patterns for sensitive data redaction (PCI DSS, NPCI compliance)
const SENSITIVE_PATTERNS: RegExp[] = [
  /\b(?:\d[ -]*?){13,19}\b/g, // Card numbers
  /\b[0-9]{3,4}\b/g, // CVV (contextual, best effort)
  /"cardNumber"\s*:\s*"\d{12,19}"/gi,
  /"cvv"\s*:\s*"\d{3,4}"/gi,
  /"expiry"\s*:\s*"\d{2,4}\/\d{2,4}"/gi,
  /"exp.*?"\s*:\s*".*?"/gi,
  /"token"\s*:\s*".*?"/gi,
  /"secret"\s*:\s*".*?"/gi,
  /"password"\s*:\s*".*?"/gi,
  /"apiKey"\s*:\s*".*?"/gi,
  /"accessKey"\s*:\s*".*?"/gi,
  /"authorization"\s*:\s*".*?"/gi,
];

// Redact sensitive data from log messages
function redactSensitiveData(input: any): any {
  if (typeof input === 'string') {
    let redacted = input;
    for (const pattern of SENSITIVE_PATTERNS) {
      redacted = redacted.replace(pattern, '[REDACTED]');
    }
    return redacted;
  }
  if (typeof input === 'object' && input !== null) {
    // Recursively redact all string fields
    const clone: any = Array.isArray(input) ? [] : {};
    for (const key in input) {
      if (!Object.prototype.hasOwnProperty.call(input, key)) continue;
      if (typeof input[key] === 'string') {
        clone[key] = redactSensitiveData(input[key]);
      } else if (typeof input[key] === 'object' && input[key] !== null) {
        clone[key] = redactSensitiveData(input[key]);
      } else {
        clone[key] = input[key];
      }
    }
    return clone;
  }
  return input;
}

// Winston logger configuration
const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.errors({ stack: true }),
    winston.format.printf(({ timestamp, level, message, ...meta }) => {
      let msg = typeof message === 'string' ? message : JSON.stringify(message);
      msg = redactSensitiveData(msg);

      // Redact meta fields as well
      let metaStr = '';
      if (Object.keys(meta).length > 0) {
        metaStr = JSON.stringify(redactSensitiveData(meta));
      }
      return `[${timestamp}] [${level}] ${msg}${metaStr ? ' | ' + metaStr : ''}`;
    })
  ),
  transports: [
    new winston.transports.Console(),
    // Optionally add file or external logging transports here
  ],
});

/**
 * Centralized logger with redaction for sensitive data.
 * Usage: logger.info('message', { meta });
 */
export { logger };