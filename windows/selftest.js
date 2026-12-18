// node_modules/.bin/electron selftest.js : opens the app like main.js, runs checks in the page, saves a screenshot, quits.
process.env.HOMPERO_SELFTEST = process.argv.includes('pedal') ? 'pedal' : process.argv.includes('bt') ? 'bt' : process.argv.includes('update') ? 'update' : process.argv.includes('picker') ? 'picker' : '1';
if (process.env.HOMPERO_SELFTEST === 'update') process.env.HOMPERO_UPDATE_DRYRUN = '1';
require('./main.js');
