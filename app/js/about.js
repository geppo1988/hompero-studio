// About page: version, what the app does, how it is connected, credits and licences.
import { h } from './dom.js';

export const VERSION = '0.1.10 alpha';
export const REPO = 'https://github.com/geppo1988/hompero-studio';
export const BUG_URL = `${REPO}/issues/new?template=bug.yml`;

const link = (href, text) => h('a', { href, target: '_blank', rel: 'noopener' }, text);
const credit = (who, what, href) => h('li', {}, href ? link(href, who) : h('b', {}, who), ` — ${what}`);

/** Body of the About sheet. `conn` = {kind: 'usb'|'bt'|'demo'|'file'|null, firmware, title}. */
export function aboutBody(conn) {
  const logo = document.querySelector('.brand')?.cloneNode(true);
  logo?.classList.add('about-logo');
  const state = !conn ? 'Not connected.'
    : conn.kind === 'demo' ? 'Demo: a virtual pedal, nothing is sent anywhere.'
      : conn.kind === 'file' ? `Reading a file: ${conn.title}.`
        : `Connected over ${conn.kind === 'bt' ? 'Bluetooth' : 'USB'}, pedal firmware ${conn.firmware}.`;
  return [
    h('div', { class: 'about-head' }, logo || '', h('p', { class: 'about-ver' }, `Version ${VERSION} · made for firmware V1.7.0`)),
    h('p', {}, 'Hompero Studio shows what your Hotone Ampero II Stage is doing and makes it easier to use: chains drawn the way the pedal builds them, every effect with a picture and what it is based on, scenes, footswitches and all settings explained, backups, NAM models and IRs (also straight from TONE3000).'),
    h('p', {}, 'The Ampero II (MP-350, the floor model with the built-in pedal) and the Ampero II Stomp (MP-300, three footswitches) are supported in beta: they are recognised and can be edited, but nobody has tried them on one yet: make a backup first, and please tell us how it goes. Try them without a pedal with ?demo=ampero2 and ?demo=stomp.'),
    h('p', {}, 'With a pedal connected you hear each change at once; it stays on the pedal only when you press Save. In the demo you can try everything.'),
    h('p', { class: 'about-state' }, state),
    h('h3', {}, 'Free and open source'),
    h('p', {}, 'MIT licence. ', REPO ? link(REPO, 'Source code on GitHub') : 'The source code will be published on GitHub.', ' · ', h('a', { href: 'LICENSES.txt', target: '_blank' }, 'All licences')),
    h('h3', {}, 'Found a bug?'),
    h('p', {}, 'Tell us on GitHub: what you did, what happened, and your pedal and firmware. ', link(BUG_URL, 'Report a bug'), ' · ', link(`${REPO}/issues`, 'Known issues')),
    h('h3', {}, 'Thanks to'),
    h('ul', { class: 'about-credits' },
      credit('dtnprt', 'Ampero II web editor and protocol notes: the USB code, LZO and file formats come from there (MIT)', 'https://github.com/dtnprt'),
      credit('jpfaria', 'hotone-ampero-2: Stage request formats and the real pedal images used by the tests (MIT)', 'https://github.com/jpfaria/hotone-ampero-2'),
      credit('TONE3000', 'NAM models and IRs, the API, and nam-binary-loader for the NAM file conversion (MIT)', 'https://www.tone3000.com'),
      credit('The Oswald Project Authors', 'Oswald font (SIL Open Font License)', 'https://github.com/googlefonts/OswaldFont')),
    h('p', { class: 'quiet' }, 'Independent project: not made, approved or supported by Hotone. "Hotone" and "Ampero" are trademarks of their owner and are used only to say which pedal this app works with. Effect names are the pedal\'s own; "based on" names real gear only to describe the sound.'),
  ];
}
