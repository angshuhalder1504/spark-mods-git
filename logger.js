const fs = require('fs');
const path = require('path');
const chalk = require('chalk');

// Vercel filesystem is read-only; use console logging there
let logStream = null;

if (!process.env.VERCEL) {
  const logsDir = path.join(__dirname, 'logs');
  if (!fs.existsSync(logsDir)) {
    fs.mkdirSync(logsDir);
  }
  logStream = fs.createWriteStream(path.join(logsDir, 'server.log'), { flags: 'a' });
}

const methodColors = {
  GET: chalk.bold.green,
  POST: chalk.bold.blue,
  PUT: chalk.bold.yellow,
  DELETE: chalk.bold.red,
  PATCH: chalk.bold.magenta,
  OPTIONS: chalk.bold.cyan,
  INFO: chalk.bold.white,
  WARN: chalk.bold.yellow,
  ERROR: chalk.bold.red,
};

const methodEmojis = {
  GET: '🟢',
  POST: '🔵',
  PUT: '🟡',
  DELETE: '🔴',
  PATCH: '🟣',
  OPTIONS: '🔵',
  INFO: 'ℹ️',
  WARN: '⚠️',
  ERROR: '❌',
};

function log(method = 'INFO', message = '') {
  const now = new Date().toLocaleString();
  const paddedMethod = method.padEnd(7, ' ');
  const colorFn = methodColors[method] || chalk.bold.white;
  const emoji = methodEmojis[method] || '';

  const consoleOutput = `${chalk.gray(now)} [${colorFn(paddedMethod)}] ${emoji} ${message}`;
  console.log(consoleOutput);

  // Save plain version to file
  const fileOutput = `${now} [${method}] ${message}\n`;
  if (logStream) logStream.write(fileOutput);
}

async function startupSequence() {
  info('Starting server...');
  await sleep(500);
  info('Loading routes...');
  await sleep(500);
  info('Connecting to database...');
  await sleep(500);
  success('Server started successfully!');
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function fatal(message) {
  log('ERROR', `[FATAL] ${message}`);
}

function error(message) {
  log('ERROR', `[ERROR] ${message}`);
}

function success(message) {
  log('SUCCESS', `[SUCCESS] ${message}`);
}

function info(message) {
  log('INFO', `[INFO] ${message}`);
}

function warn(message) {
  log('WARN', `[WARN] ${message}`);
}

module.exports = {
  log,
  fatal,
  error,
  info,
  warn,
  success,
  startupSequence
};
``