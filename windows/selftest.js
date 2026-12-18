// node_modules/.bin/electron selftest.js : opens the app like main.js, runs checks in the page, saves a screenshot, quits.
process.env.HOMPERO_SELFTEST = process.argv.includes('pedal') ? 'pedal' : '1';
require('./main.js');
