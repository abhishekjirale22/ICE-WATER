// Puts ICE WATER on the internet with Railway. Run it again later to upload a new version.
const { spawnSync } = require('child_process'), fs = require('fs'), path = require('path'); process.chdir(__dirname);
const NAME = 'ice-water', DONE = '.online-steps.json', RW = 'npx -y @railway/cli@5';
let done = {}; try { done = JSON.parse(fs.readFileSync(DONE, 'utf8')); } catch { }
const run = (args, quiet) => spawnSync(RW + ' ' + args, { shell: true, encoding: 'utf8', stdio: quiet ? ['inherit', 'pipe', 'pipe'] : 'inherit' });
const stop = why => { console.log('\nSTOPPED: ' + why + '\nTake a screenshot of this window and send it to Claude.'); process.exit(1); };
// each finished step is remembered, so running this again never makes a second project or a second disk
const step = (key, text, args) => { if (done[key]) return; console.log('\n> ' + text); if (run(args).status !== 0) stop(text + ' did not work.'); done[key] = true; fs.writeFileSync(DONE, JSON.stringify(done)); };
console.log('Getting the Railway tool ready (the first time takes a minute)');
if (run('whoami', true).status !== 0) { console.log('\n> Sign in to Railway, or make a free account, in the browser window that opens'); if (run('login').status !== 0) stop('Sign-in did not finish.'); }
step('project', 'Making the project', 'init --name ' + NAME);
step('service', 'Making the game server', 'add --service ' + NAME);
step('link', 'Choosing the game server', 'service link ' + NAME);
step('disk', 'Adding storage so coins and logins are kept', `volume --service ${NAME} add --mount-path /data`);
console.log('\n> Uploading the game (a few minutes)'); if (run(`up --ci --service ${NAME}`).status !== 0) stop('The upload did not work.');
const out = done.site ? '' : (r => (r.stdout || '') + (r.stderr || ''))(run(`domain --service ${NAME} --json`, true)), site = done.site || (out.match(/[a-z0-9-]+\.up\.railway\.app/) || [])[0];
if (!site) stop('The game is uploaded, but its address was not found. ' + out);
done.site = site; fs.writeFileSync(DONE, JSON.stringify(done)); fs.writeFileSync('MY-WEBSITE.txt', `https://${site}\r\n`);
console.log(`\n==============================================\n  YOUR GAME IS ONLINE:  https://${site}\n==============================================\nSend this address to everyone. It is also saved in MY-WEBSITE.txt.\nIf the page is not ready yet, wait one minute and refresh.`);
if (process.platform === 'win32') spawnSync('start "" https://' + site, { shell: true });
