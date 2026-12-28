// ICE WATER - shared constants: items, levels, maps, tuning. Runs in the browser and in Node.
globalThis.IW = globalThis.IW || {};
(() => {
  const IW = globalThis.IW;

  IW.RULES = {
    TICK: 30, PLAYERS: 20, HUNTERS: 2, MATCH_SECONDS: 180, MIN_PRIVATE: 3,
    FREEZE_COINS: 5, RESCUE_COINS: 5, HUNTER_WIN: 100, SEEKER_WIN: 50,
    REACH: 2.7,          // what the authority accepts
    REACH_SHOWN: 2.4,    // when the button appears
    ICE_COOLDOWN: 0.9, RESCUE_SHIELD: 2.5,
    WALK: 4.9, SPRINT: 7.7,   // the same for hunters and seekers
    LIVES: 3,                // the third freeze is permanent
    STAMINA_DRAIN: 27, STAMINA_REGEN: 15, STAMINA_READY: 25
  };

  IW.CATS = [
    ['hat', 'Hats'], ['glasses', 'Glasses'], ['top', 'Shirts and dresses'], ['pants', 'Pants'],
    ['shoes', 'Shoes'], ['acc', 'Accessories'], ['trail', 'Walking trails'], ['fx', 'Special effects']
  ];
  // Position in this list is the item id that is saved and sent. Only ever append.
  const I = [null];
  const add = (cat, key, name, price, a, b) => I.push({ id: I.length, cat, key, name, price, a, b });
  add('hat', 'beanie', 'Bobble beanie', 500, '#ff5a4f', '#ffffff');
  add('hat', 'party', 'Party cone', 1000, '#ffc83d', '#e0489b');
  add('hat', 'chef', 'Chef hat', 1750, '#ffffff', '#dfe8ee');
  add('hat', 'tophat', 'Top hat', 2750, '#27313f', '#ff5a4f');
  add('hat', 'cowboy', 'Cowboy hat', 3000, '#a8683a', '#5d3518');
  add('hat', 'viking', 'Viking helmet', 6000, '#9fb0bd', '#fff1d0');
  add('hat', 'halo', 'Halo', 8500, '#ffe27a', '#fff6c9');
  add('hat', 'crown', 'Royal crown', 11000, '#ffc83d', '#e8344e');
  add('hat', 'icespikes', 'Ice king spikes', 14500, '#8fe3ff', '#d8f7ff');
  add('glasses', 'round', 'Round specs', 500, '#27313f', '#cfeeff');
  add('glasses', 'patch', 'Eye patch', 1000, '#1d2430', '#1d2430');
  add('glasses', 'goggles', 'Ski goggles', 1500, '#ff8a2a', '#3fd0ff');
  add('glasses', 'star', 'Star shades', 2500, '#ffc83d', '#e0489b');
  add('glasses', 'heart', 'Heart shades', 2500, '#ff3f6e', '#ff9ab5');
  add('glasses', 'monocle', 'Gold monocle', 3750, '#ffc83d', '#dff6ff');
  add('top', 'stripe', 'Striped jumper', 750, '#ffffff', '#ff5a4f');
  add('top', 'raincoat', 'Yellow raincoat', 1500, '#ffcf2e', '#e0a800');
  add('top', 'puffer', 'Puffer vest', 1750, '#ff7a3d', '#d9531a');
  add('top', 'snowdress', 'Snowflake dress', 3000, '#7fc9f5', '#ffffff');
  add('top', 'kurta', 'Festive kurta', 3250, '#c22f6b', '#ffd35c');
  add('top', 'tuxedo', 'Tuxedo', 4750, '#222a36', '#ffffff');
  add('top', 'gown', 'Winter ball gown', 6000, '#8257d6', '#f3d9ff');
  add('pants', 'plain', 'Red joggers', 500, '#d8443d', '#ffffff');
  add('pants', 'shorts', 'Beach shorts', 1000, '#18b5a4', '#ffe27a');
  add('pants', 'padded', 'Snow pants', 1250, '#4a5f8a', '#aebfe0');
  add('pants', 'check', 'Checked trousers', 1750, '#7c4b2a', '#e8c79a');
  add('pants', 'plain', 'Solid gold pants', 7000, '#ffc21f', '#fff0a8');
  add('shoes', 'sneaker', 'Red trainers', 500, '#ef4136', '#ffffff');
  add('shoes', 'ski', 'Ski boots', 1500, '#2f7de0', '#ffc83d');
  add('shoes', 'bunny', 'Bunny slippers', 2250, '#ffb7cf', '#ffffff');
  add('shoes', 'skates', 'Ice skates', 3000, '#ffffff', '#b9c9d6');
  add('shoes', 'rocket', 'Rocket boots', 8500, '#cfd8df', '#ff5a1f');
  add('acc', 'scarf', 'Long scarf', 750, '#2fae66', '#ffffff');
  add('acc', 'backpack', 'Explorer backpack', 1500, '#b5542b', '#ffcf6b');
  add('acc', 'cape', 'Hero cape', 4250, '#e02f3f', '#ffc83d');
  add('acc', 'guitar', 'Travel guitar', 4750, '#c97a35', '#4c2a12');
  add('acc', 'penguin', 'Penguin buddy', 5500, '#23303f', '#ffffff');
  add('acc', 'wings', 'Snow wings', 11500, '#ffffff', '#cfefff');
  add('trail', 'puff', 'Snow puffs', 1750, '#ffffff', '#d5ecfa');
  add('trail', 'bubble', 'Bubbles', 2500, '#7fdcff', '#ffffff');
  add('trail', 'heart', 'Hearts', 3500, '#ff4f86', '#ffa9c4');
  add('trail', 'star', 'Shooting stars', 5500, '#ffd84a', '#fff4bd');
  add('trail', 'ember', 'Embers', 6000, '#ff6a1f', '#ffc83d');
  add('trail', 'rainbow', 'Rainbow road', 9500, '#ff4f4f', '#4f8cff');
  add('fx', 'sparkle', 'Sparkles', 4250, '#fff2a8', '#ffffff');
  add('fx', 'frost', 'Frost aura', 4750, '#a6ecff', '#ffffff');
  add('fx', 'orbit', 'Orbiting snowballs', 6500, '#ffffff', '#cfe6f5');
  add('fx', 'cloud', 'Personal snow cloud', 8000, '#eef4f8', '#ffffff');
  add('fx', 'glow', 'Golden glow', 12000, '#ffd34d', '#fff0b0');
  IW.ITEMS = I;

  IW.SKINS = ['#ffd9b8', '#f2b98c', '#d49363', '#a9693f', '#7a4626', '#4f2c18', '#9fd8ff', '#b8f0c2', '#e3c6ff'];
  // cosmetics array: [skin, hat, glasses, top, pants, shoes, acc, trail, fx]
  IW.SLOT = { skin: 0, hat: 1, glasses: 2, top: 3, pants: 4, shoes: 5, acc: 6, trail: 7, fx: 8 };
  IW.cleanCos = c => {
    const out = [1, 0, 0, 0, 0, 0, 0, 0, 0];
    if (!Array.isArray(c)) return out;
    if (Number.isInteger(c[0]) && c[0] >= 0 && c[0] < IW.SKINS.length) out[0] = c[0];
    IW.CATS.forEach(([cat], i) => { const it = I[c[i + 1]]; if (it && it.cat === cat) out[i + 1] = it.id; });
    return out;
  };
  IW.cleanName = s => {
    s = String(s ?? '').normalize('NFKC').replace(/[^\p{L}\p{M}\p{N} _.-]/gu, '').replace(/\s+/g, ' ').trim();
    return [...s].slice(0, 14).join('').trim();
  };

  // Levels come from everything ever earned, so spending never lowers them.
  IW.levelNeed = l => 50 * l * (l - 1);
  IW.nameKey = n => IW.cleanName(n).toLowerCase();  // two names that differ only in capitals are the same name
  IW.level = earned => Math.floor((1 + Math.sqrt(1 + 4 * Math.max(0, earned) / 50)) / 2 + 1e-9);

  IW.MAPS = [
    { id: 'city', name: 'Frozen City', blurb: 'Back alleys, a covered car park and a metro tunnel.' },
    { id: 'forest', name: 'Ice Forest', blurb: 'Dense pines, a frost maze and an ice cave.' },
    { id: 'school', name: 'Abandoned School', blurb: 'Two floors of classrooms, a gym and a playground.' },
    { id: 'mountain', name: 'Snow Mountain', blurb: 'Climb three terraces or cut through the tunnels.' },
    { id: 'factory', name: 'Frozen Factory', blurb: 'Machine hall, catwalks and a container maze.' }
  ];

  IW.BOT_NAMES = ['Aarav', 'MiloTheFox', 'snowpea', 'Zoya_K', 'JetLagged', 'Kavya07', 'NoodleCat', 'ryuken', 'Ishaan', 'LilyPad',
    'Oskar', 'TurboTaro', 'maya.b', 'Chillbert', 'Dev_99', 'PixelPia', 'Anaya', 'FrostByte', 'Yuki', 'samosa king',
    'Rohan22', 'BeepBop', 'Nova', 'iceicebibi', 'Tomasz', 'Diya', 'QuickNick', 'Waffles', 'Arjun_X', 'Penny',
    'slideywhale', 'Meera', 'Captain Sid', 'Luca', 'mintchip', 'Tara', 'Bruno', 'Zed', 'Priya_P', 'Hopscotch'];

  IW.rng = seed => { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
})();
