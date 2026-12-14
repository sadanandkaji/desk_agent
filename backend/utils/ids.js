const crypto = require('crypto');

const randomToken = (bytes = 24) => crypto.randomBytes(bytes).toString('hex');

const generatePrefixedId = (prefix) => `${prefix}_${crypto.randomBytes(8).toString('hex')}`;

const generateCallId = () => generatePrefixedId('call');
const generateStreamId = () => generatePrefixedId('stream');
const generateStreamKey = () => `rtmp_key_${crypto.randomBytes(12).toString('hex')}`;
const generateMessageId = () => generatePrefixedId('msg');
const generateConversationId = () => generatePrefixedId('conv');
const generateRecordingId = () => generatePrefixedId('rec');
const generateNotificationId = () => generatePrefixedId('notif');
const generateEventId = () => generatePrefixedId('evt');
const generateBoardId = () => generatePrefixedId('board');
const generateRequestId = () => generatePrefixedId('req');
const generateAiSessionId = () => generatePrefixedId('aisess');
const generateAiMessageId = () => generatePrefixedId('aimsg');
const generateAiMemoryId = () => generatePrefixedId('aimem');
const generateAiToolRunId = () => generatePrefixedId('aitool');

const hashToken = (token) => crypto.createHash('sha256').update(String(token)).digest('hex');

const generateBackupCodes = (count = 5) => {
  const codes = [];
  for (let i = 0; i < count; i += 1) {
    const raw = crypto.randomBytes(5).toString('hex').toUpperCase();
    codes.push(`${raw.slice(0, 3)}-${raw.slice(3, 6)}-${raw.slice(6, 9)}`);
  }
  return codes;
};

const generateNumericCode = (digits = 6) => {
  const min = 10 ** (digits - 1);
  const max = 10 ** digits - 1;
  return String(crypto.randomInt(min, max + 1));
};

const makeDirectKey = (userA, userB) => [userA, userB].sort().join(':');

module.exports = {
  randomToken,
  generatePrefixedId,
  generateCallId,
  generateStreamId,
  generateStreamKey,
  generateMessageId,
  generateConversationId,
  generateRecordingId,
  generateNotificationId,
  generateEventId,
  generateBoardId,
  generateRequestId,
  generateAiSessionId,
  generateAiMessageId,
  generateAiMemoryId,
  generateAiToolRunId,
  hashToken,
  generateBackupCodes,
  generateNumericCode,
  makeDirectKey,
};
