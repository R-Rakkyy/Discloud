#!/usr/bin/env node
require('dotenv').config();
const { start } = require('./bootstrap/start');

start().catch(err => {
    console.error('Startup failed:', err);
    process.exit(1);
});
