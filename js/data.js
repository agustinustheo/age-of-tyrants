// All balance data: ages, factions, units, buildings, technologies.
// Costs: f food, w wood, g gold, s stone.

export const AGES = ['Nesting Age', 'Feather Age', 'Fang Age', 'Tyrant Age'];
export const RES = { f: 'Food', w: 'Wood', g: 'Gold', s: 'Stone' };

export const FORMATIONS = {
  line: { name: 'Line', desc: 'Broad ranks: melee in front, ranged behind, siege at the rear.' },
  box: { name: 'Box', desc: 'Sturdy units form a ring around archers, shamans and siege.' },
  stagger: { name: 'Staggered', desc: 'Loose ranks that suffer less from bombs and cannon.' },
  flank: { name: 'Flank', desc: 'Split into two wings that strike from both sides.' },
};
export const STANCES = {
  aggressive: { name: 'Aggressive', desc: 'Chase any enemy in sight.' },
  defensive: { name: 'Defensive', desc: 'Engage nearby enemies, then return to post.' },
  stand: { name: 'Stand ground', desc: 'Never move; attack only what comes in range.' },
  passive: { name: 'No attack', desc: 'Hold fire.' },
};

// ---------------------------------------------------------------- units
// domain: land | water | amph | air.  ar: [melee, pierce] armour.  aa: can hit flyers.
const U = {
  villager: { name: 'Villager', cat: 'villager', hp: 30, atk: 3, rate: 2, ar: [0, 0], speed: 1.0, los: 5, cost: { f: 50 }, time: 20, age: 0, r: .2, h: .8, bonus: { building: 3 }, desc: 'Gathers, builds and repairs.' },

  militia: { name: 'Militia', cat: 'infantry', hp: 42, atk: 4, rate: 2, ar: [0, 1], speed: 1.0, los: 5, cost: { f: 60, g: 20 }, time: 18, age: 0, r: .22, h: .85, bonus: { building: 2 }, desc: 'All-round sword infantry.' },
  spearman: { name: 'Spearman', cat: 'infantry', hp: 45, atk: 3, rate: 2.6, ar: [0, 0], speed: 1.05, los: 5, cost: { f: 35, w: 25 }, time: 18, age: 1, r: .22, h: .85, bonus: { mounted: 15, heavy: 12 }, desc: 'Cheap answer to anything with claws. Strong against mounts.' },

  archer: { name: 'Archer', cat: 'archer', hp: 32, atk: 4, range: 4.5, rate: 2, ar: [0, 0], speed: 1.0, los: 7, cost: { w: 25, g: 45 }, time: 26, age: 1, r: .2, h: .82, proj: 'arrow', pierce: 1, aa: 1, bonus: { air: 2 }, desc: 'Ranged infantry. Can shoot flyers.' },
  skirmisher: { name: 'Skirmisher', cat: 'archer', hp: 34, atk: 2, range: 4.5, rate: 2.8, ar: [0, 3], speed: 1.02, los: 7, cost: { f: 25, w: 35 }, time: 20, age: 1, r: .2, h: .82, proj: 'javelin', pierce: 1, aa: 1, bonus: { archer: 4, air: 8 }, desc: 'Javelins that punish archers and bring down flyers.' },
  duneRunner: { name: 'Dune Runner', cat: 'archer', hp: 55, atk: 6, range: 4, rate: 2, ar: [0, 1], speed: 1.55, los: 7, cost: { w: 40, g: 65 }, time: 28, age: 2, r: .42, h: 1.65, tags: ['mounted'], proj: 'arrow', pierce: 1, aa: 1, bonus: { infantry: 1 }, desc: 'Mounted archer on a Gallimimus. Hit and run.' },

  flanker: { name: 'Flanker', cat: 'cavalry', hp: 50, atk: 4, rate: 2, ar: [0, 2], speed: 1.7, los: 7, cost: { f: 80 }, time: 24, age: 0, r: .42, h: 1.5, tags: ['mounted'], bonus: { monk: 10, siege: 5, archer: 2 }, desc: 'Fast raptor cavalry for scouting, flanking and pursuit.' },
  royalGuard: { name: 'Royal Guard', cat: 'cavalry', hp: 105, atk: 10, rate: 1.9, ar: [2, 2], speed: 1.4, los: 5, cost: { f: 60, g: 75 }, time: 30, age: 2, r: .6, h: 2.2, tags: ['mounted'], bonus: {}, desc: 'Elite Allosaurus lancers sworn to the crown.' },

  breacher: { name: 'Breacher', cat: 'siege', hp: 230, atk: 8, rate: 3, ar: [1, 14], speed: .72, los: 4, cost: { w: 160, g: 75 }, time: 34, age: 2, r: .8, h: 2.1, tags: ['heavy'], bonus: { building: 95, wall: 60 }, desc: 'Armoured Triceratops that breaks gates and walls.' },
  spinethrower: { name: 'Spinethrower', cat: 'siege', hp: 90, atk: 38, range: 7, minRange: 2, rate: 6, ar: [0, 6], speed: .68, los: 8, cost: { w: 160, g: 135 }, time: 40, age: 2, r: .78, h: 2.2, tags: ['heavy'], proj: 'rock', splash: 1.1, siegeDmg: 1, bonus: { building: 25, siege: 12 }, desc: 'Stegosaurus with a stone thrower. Devastates packed formations.' },
  powderback: { name: 'Powderback', cat: 'siege', hp: 130, atk: 45, range: 10, minRange: 3, rate: 6.5, ar: [2, 6], speed: .62, los: 11, cost: { w: 225, g: 225 }, time: 50, age: 3, r: .78, h: 2.2, tags: ['heavy'], proj: 'cannon', splash: .7, siegeDmg: 1, bonus: { building: 180, ship: 40 }, desc: 'Ankylosaurus artillery. Outranges castles.' },

  skyback: { name: 'Skyback', cat: 'air', domain: 'air', hp: 38, atk: 4, range: 2.5, rate: 2.2, ar: [0, 0], speed: 2.3, los: 10, cost: { f: 60, g: 20 }, time: 24, age: 1, r: .55, h: .9, proj: 'javelin', pierce: 1, aa: 1, bonus: { villager: 2 }, desc: 'Pteranodon scout. Crosses water, forest and walls.' },
  skylancer: { name: 'Skylancer', cat: 'air', domain: 'air', hp: 80, atk: 8, range: 1.2, rate: 2, ar: [1, 1], speed: 2.05, los: 7, cost: { f: 70, g: 60 }, time: 30, age: 2, r: .65, h: 1.1, proj: 'javelin', pierce: 1, aa: 1, bonus: { air: 12, siege: 8 }, desc: 'Diving lancer. Hunts other flyers and siege.' },
  skybomber: { name: 'Skybomber', cat: 'air', domain: 'air', hp: 95, atk: 28, range: .5, rate: 5, ar: [0, 1], speed: 1.55, los: 7, cost: { f: 100, g: 140 }, time: 42, age: 3, r: .85, h: 1.1, proj: 'bomb', splash: 1.2, siegeDmg: 1, bomber: 1, bonus: { building: 60 }, desc: 'Quetzalcoatlus that drops powder kegs on the move. Helpless against other flyers.' },

  shaman: { name: 'Shaman', cat: 'monk', hp: 32, atk: 0, range: 8, rate: 1, ar: [0, 0], speed: .8, los: 9, cost: { g: 100 }, time: 38, age: 2, r: .2, h: .9, bonus: {}, desc: 'Heals the wounded, converts enemies and carries amber relics.' },

  fishingShip: { name: 'Fishing Boat', cat: 'ship', domain: 'water', hp: 60, atk: 0, rate: 2, ar: [0, 4], speed: 1.2, los: 5, cost: { w: 75 }, time: 30, age: 0, r: .65, h: 1.3, bonus: {}, desc: 'Gathers fish and returns it to a dock.' },
  transport: { name: 'Transport Ship', cat: 'ship', domain: 'water', hp: 160, atk: 0, rate: 2, ar: [3, 8], speed: 1.5, los: 5, cost: { w: 125 }, time: 36, age: 0, r: 1.05, h: 2.2, cap: 12, bonus: {}, desc: 'Ferries up to 12 units over water.' },
  galley: { name: 'Galley', cat: 'ship', domain: 'water', hp: 125, atk: 6, range: 5.5, rate: 2.6, ar: [0, 6], speed: 1.45, los: 8, cost: { w: 90, g: 30 }, time: 36, age: 1, r: .95, h: 2.3, proj: 'arrow', pierce: 1, aa: 1, bonus: { ship: 4, building: 3, air: 2 }, desc: 'Archer warship. The backbone of a fleet.' },
  fireShip: { name: 'Fire Ship', cat: 'ship', domain: 'water', hp: 130, atk: 3, range: 2, rate: .5, ar: [0, 6], speed: 1.55, los: 5, cost: { w: 75, g: 45 }, time: 36, age: 1, r: .8, h: 2, proj: 'fire', bonus: { ship: 3, amph: 3 }, desc: 'Close-range flames that burn hulls and swimmers.' },
  cannonGalleon: { name: 'Cannon Galleon', cat: 'ship', domain: 'water', hp: 140, atk: 40, range: 11, minRange: 2, rate: 8, ar: [0, 6], speed: 1.25, los: 12, cost: { w: 200, g: 150 }, time: 46, age: 3, r: 1.15, h: 3.2, proj: 'cannon', splash: .6, siegeDmg: 1, bonus: { building: 160 }, desc: 'Shore bombardment from beyond castle range.' },
  tideRider: { name: 'Tide Rider', cat: 'ship', domain: 'water', hp: 110, atk: 11, rate: 1.9, ar: [1, 3], speed: 1.85, los: 6, cost: { f: 80, g: 50 }, time: 32, age: 2, r: .75, h: 2, bonus: { ship: 8 }, desc: 'Plesiosaur lancer. Fast, and runs down archers’ galleys.' },
  marshRanger: { name: 'Marsh Ranger', cat: 'cavalry', domain: 'amph', hp: 95, atk: 8, rate: 2, ar: [2, 3], speed: 1.15, los: 6, cost: { f: 70, g: 45 }, time: 30, age: 1, r: .7, h: 1.4, tags: ['mounted', 'amph'], bonus: { ship: 7, villager: 3 }, desc: 'Giant crocodile rider. Raids from river to road.' },

  // unique units
  tyrantRider: { name: 'Tyrant Rider', cat: 'cavalry', hp: 260, atk: 24, rate: 2.4, ar: [3, 4], speed: 1.2, los: 6, cost: { f: 160, g: 130 }, time: 46, age: 2, pop: 2, r: 1, h: 3.1, tags: ['mounted', 'heavy', 'unique'], splash: .9, bonus: { infantry: 6, building: 15 }, desc: 'Tyrannosaurus shock cavalry. Everyone dies.' },
  shadeAgent: { name: 'Shade Agent', cat: 'archer', hp: 60, atk: 9, range: 3.5, rate: 1.9, ar: [1, 2], speed: 1.4, los: 8, cost: { f: 50, g: 70 }, time: 24, age: 2, r: .3, h: .85, tags: ['unique'], proj: 'arrow', pierce: 1, aa: 1, stealth: 1, bonus: { villager: 6, monk: 12, cavalry: 3 }, desc: 'Hooded killer with a trained velociraptor. Unseen until it strikes.' },
  siegeWarden: { name: 'Siege Warden', cat: 'siege', hp: 420, atk: 7, range: 6, rate: 1.1, ar: [2, 8], speed: .72, los: 9, cost: { f: 200, w: 120, g: 100 }, time: 52, age: 2, pop: 3, r: 1.3, h: 6.6, tags: ['heavy', 'unique'], proj: 'arrow', pierce: 1, aa: 1, volley: 3, bonus: { building: 4, air: 3 }, desc: 'Brachiosaurus carrying a fortress of archers.' },
  boneTyrant: { name: 'Bone Tyrant', cat: 'cavalry', hp: 190, atk: 19, rate: 2.2, ar: [1, 9], speed: 1.25, los: 6, cost: { f: 60, g: 140 }, time: 38, age: 2, pop: 2, r: .95, h: 3, tags: ['heavy', 'unique'], splash: .7, bonus: { villager: 6 }, desc: 'Reanimated tyrant. Arrows pass through its ribs.' },
  frostclaw: { name: 'Frostclaw', cat: 'cavalry', hp: 150, atk: 15, rate: 1.8, ar: [2, 3], speed: 1.4, los: 6, cost: { f: 90, g: 75 }, time: 30, age: 2, r: .68, h: 2.7, tags: ['mounted', 'unique'], regen: 1, bonus: { building: 5, infantry: 3 }, desc: 'Therizinosaur berserker. Its wounds close by themselves.' },
  riverReaper: { name: 'River Reaper', cat: 'cavalry', domain: 'amph', hp: 230, atk: 18, rate: 2, ar: [3, 4], speed: 1.25, los: 6, cost: { f: 120, g: 110 }, time: 40, age: 2, pop: 2, r: .95, h: 3, tags: ['mounted', 'heavy', 'amph', 'unique'], bonus: { ship: 20, building: 6 }, desc: 'Spinosaurus heavy cavalry, at home on land and in water.' },
  jadeCrest: { name: 'Crest Samurai', cat: 'cavalry', hp: 120, atk: 13, rate: 1.35, ar: [2, 3], speed: 1.5, los: 6, cost: { f: 70, g: 80 }, time: 26, age: 2, r: .48, h: 1.9, tags: ['mounted', 'unique'], bonus: { unique: 14, heavy: 6 }, desc: 'Lightning-quick duelist. Cuts down other factions’ champions.' },
  stormQuetzal: { name: 'Storm Quetzal', cat: 'air', domain: 'air', hp: 170, atk: 36, range: .6, rate: 3.6, ar: [1, 3], speed: 1.75, los: 8, cost: { f: 120, g: 120 }, time: 40, age: 2, pop: 2, r: 1.05, h: 1.3, tags: ['unique'], proj: 'bomb', splash: 1.5, siegeDmg: 1, bomber: 1, bonus: { building: 45 }, desc: 'Giant bombardier that rains lit powder.' },
  skeleton: { name: 'Risen Bone', cat: 'infantry', hp: 35, atk: 5, rate: 2, ar: [0, 2], speed: 1.05, los: 5, cost: {}, time: 1, age: 0, pop: 0, r: .22, h: .85, bonus: {}, hidden: 1, desc: 'A fallen enemy, called back to serve. Crumbles after a while.' },

  // Gaia
  proto: { name: 'Protoceratops', cat: 'animal', hp: 8, atk: 0, rate: 2, ar: [0, 0], speed: .7, los: 3, r: .22, h: .4, food: 120, herd: 1, hidden: 1, bonus: {}, desc: 'A tame herd animal. Walk near it to claim it.' },
  dryo: { name: 'Dryosaurus', cat: 'animal', hp: 6, atk: 0, rate: 2, ar: [0, 0], speed: 1.5, los: 4, r: .26, h: .7, food: 160, flee: 1, hidden: 1, bonus: {}, desc: 'Skittish prey. It bolts when hunted.' },
  pachy: { name: 'Pachycephalosaurus', cat: 'animal', hp: 75, atk: 7, rate: 2, ar: [0, 0], speed: 1.1, los: 5, r: .34, h: .9, food: 380, hidden: 1, bonus: {}, desc: 'A great deal of food, and it fights back.' },
  wildRaptor: { name: 'Wild Raptor', cat: 'animal', hp: 28, atk: 4, rate: 2, ar: [0, 0], speed: 1.2, los: 4.5, r: .3, h: .75, food: 0, hostile: 1, hidden: 1, bonus: {}, desc: 'It hunts anything that wanders too close.' },
};
for (const [id, u] of Object.entries(U)) {
  u.id = id; u.domain ||= 'land'; u.tags ||= []; u.range ||= 0; u.minRange ||= 0; u.pop ??= u.cat === 'animal' ? 0 : 1; u.age ??= 0; u.cost ||= {};
}
export const UNITS = U;

// ---------------------------------------------------------------- buildings
const B = {
  tc: { name: 'Town Center', size: 4, hp: 2400, cost: { w: 275, s: 100 }, time: 110, age: 2, pop: 5, los: 9, ar: [3, 5], garrison: 15, arrows: 1, atk: 5, range: 6.5, drop: 'fwgs', h: 3.8, desc: 'Trains villagers, advances the age, shelters them under fire.' },
  house: { name: 'House', size: 2, hp: 600, cost: { w: 25 }, time: 18, age: 0, pop: 5, los: 3, ar: [0, 6], h: 1.9, desc: 'Supports 5 population.' },
  mill: { name: 'Mill', size: 2, hp: 600, cost: { w: 100 }, time: 26, age: 0, los: 5, ar: [0, 6], drop: 'f', h: 2.4, desc: 'Drop-off for food. Improves farms.' },
  lumber: { name: 'Lumber Camp', size: 2, hp: 600, cost: { w: 100 }, time: 26, age: 0, los: 5, ar: [0, 6], drop: 'w', h: 1.55, desc: 'Drop-off for wood. Improves woodcutting.' },
  mining: { name: 'Mining Camp', size: 2, hp: 600, cost: { w: 100 }, time: 26, age: 0, los: 5, ar: [0, 6], drop: 'gs', h: 1.5, desc: 'Drop-off for gold and stone. Improves mining.' },
  farm: { name: 'Farm', size: 3, hp: 400, cost: { w: 60 }, time: 12, age: 0, los: 1, ar: [0, 0], food: 175, walk: 1, h: .3, req: 'mill', desc: 'A steady source of food for one villager. Reseeds itself while you have wood.' },
  dock: { name: 'Dock', size: 3, hp: 1600, cost: { w: 150 }, time: 34, age: 0, los: 6, ar: [0, 6], drop: 'f', water: 1, h: 2, desc: 'Builds boats and trains water riders. Place on a shoreline.' },
  barracks: { name: 'Barracks', size: 3, hp: 1200, cost: { w: 175 }, time: 42, age: 0, los: 6, ar: [0, 7], h: 2.3, desc: 'Trains infantry.' },
  palisade: { name: 'Palisade', size: 1, hp: 250, cost: { w: 3 }, time: 5, age: 0, los: 1, ar: [2, 6], wall: 1, h: 1.15, desc: 'Cheap wooden wall. Drag to draw a line.' },
  range: { name: 'Archery Range', size: 3, hp: 1200, cost: { w: 175 }, time: 42, age: 1, los: 6, ar: [0, 7], req: 'barracks', h: 2.05, desc: 'Trains archers, skirmishers and Dune Runners.' },
  stable: { name: 'Raptor Pens', size: 3, hp: 1200, cost: { w: 175 }, time: 42, age: 1, los: 6, ar: [0, 7], req: 'barracks', h: 2.3, desc: 'Trains Flankers and the Royal Guard.' },
  aerie: { name: 'Aerie', size: 3, hp: 1000, cost: { w: 200 }, time: 44, age: 1, los: 9, ar: [0, 7], req: 'barracks', h: 4, desc: 'Roost for flying units.' },
  blacksmith: { name: 'Blacksmith', size: 2, hp: 1200, cost: { w: 150 }, time: 34, age: 1, los: 5, ar: [0, 7], h: 2.05, desc: 'Improves weapons and armour.' },
  market: { name: 'Market', size: 3, hp: 1200, cost: { w: 175 }, time: 42, age: 1, los: 5, ar: [0, 7], h: 1.95, desc: 'Buy and sell resources for gold.' },
  tower: { name: 'Watch Tower', size: 1, hp: 850, cost: { w: 25, s: 125 }, time: 50, age: 1, los: 9, ar: [1, 7], garrison: 5, arrows: 1, atk: 5, range: 8, h: 3.2, desc: 'Fires on enemies, including flyers.' },
  wall: { name: 'Stone Wall', size: 1, hp: 1500, cost: { s: 5 }, time: 8, age: 1, los: 2, ar: [8, 10], wall: 1, h: 1.4, desc: 'Strong wall. Drag to draw a line.' },
  gate: { name: 'Gate', size: 1, w: 3, d: 1, hp: 2200, cost: { s: 30 }, time: 40, age: 1, los: 4, ar: [6, 10], wall: 1, gate: 1, h: 2.4, desc: 'Opens for you and your allies. Press R to turn it.' },
  siege: { name: 'Siege Pens', size: 3, hp: 1400, cost: { w: 200 }, time: 40, age: 2, los: 6, ar: [0, 7], req: 'blacksmith', h: 2.6, desc: 'Trains siege beasts.' },
  shrine: { name: 'Shrine', size: 3, hp: 1800, cost: { w: 175 }, time: 40, age: 2, los: 6, ar: [0, 7], h: 2.9, desc: 'Trains shamans. Amber relics kept here yield gold.' },
  university: { name: 'Scriptorium', size: 3, hp: 1800, cost: { w: 200 }, time: 50, age: 2, los: 5, ar: [0, 7], h: 2.8, desc: 'Studies ballistics, masonry and fortification.' },
  castle: { name: 'Castle', size: 4, hp: 4800, cost: { s: 650 }, time: 140, age: 2, los: 11, ar: [8, 11], garrison: 20, arrows: 4, atk: 11, range: 9, pop: 20, h: 5.6, desc: 'Fortress. Trains your faction’s unique unit.' },
  wonder: { name: 'Wonder', size: 5, hp: 4800, cost: { w: 1000, g: 1000, s: 1000 }, time: 500, age: 3, los: 8, ar: [3, 10], h: 8, desc: 'Defend it for 200 seconds to win the game.' },
};
for (const [id, b] of Object.entries(B)) { b.id = id; b.w ||= b.size; b.d ||= b.size; b.los ||= 4; }
export const BUILDINGS = B;

export const TRAINS = {
  tc: ['villager'],
  barracks: ['militia', 'spearman'],
  range: ['archer', 'skirmisher', 'duneRunner'],
  stable: ['flanker', 'royalGuard'],
  siege: ['breacher', 'spinethrower', 'powderback'],
  aerie: ['skyback', 'skylancer', 'skybomber'],
  shrine: ['shaman'],
  dock: ['fishingShip', 'transport', 'galley', 'fireShip', 'marshRanger', 'tideRider', 'cannonGalleon'],
  castle: ['@unique'],
};

export const BUILD_MENU = {
  eco: ['house', 'mill', 'mining', 'lumber', 'dock', 'farm', 'blacksmith', 'market', 'shrine', 'university', 'tc', 'wonder'],
  mil: ['barracks', 'range', 'stable', 'siege', 'aerie', 'tower', 'palisade', 'wall', 'gate', 'castle'],
};

// ---------------------------------------------------------------- technologies
// fx: ['u', selector, stat, op, value] units, ['b', selector, ...] buildings, ['p', key, op, value] player.
// line: [unit, new name] marks an upgrade of a unit line.
const T = {};
const tech = (id, name, at, age, cost, time, desc, fx, more = {}) => { T[id] = { id, name, at, age, cost, time, desc, fx, ...more }; };

tech('age1', 'Feather Age', 'tc', 0, { f: 500 }, 85, 'Unlocks the Archery Range, Raptor Pens, Aerie, towers and stone walls. Needs two Nesting Age buildings.', [], { ageUp: 1, icon: 'age' });
tech('age2', 'Fang Age', 'tc', 1, { f: 800, g: 200 }, 105, 'Unlocks castles, siege beasts, shamans and your unique unit. Needs two Feather Age buildings.', [], { ageUp: 2, icon: 'age' });
tech('age3', 'Tyrant Age', 'tc', 2, { f: 1000, g: 800 }, 125, 'Unlocks cannon, bombers and the Wonder. Needs two Fang Age buildings, or a castle.', [], { ageUp: 3, icon: 'age' });

tech('loom', 'Hide Jerkins', 'tc', 0, { g: 50 }, 20, 'Villagers +15 hit points and armour.', [['u', 'villager', 'hp', '+', 15], ['u', 'villager', 'mAr', '+', 1], ['u', 'villager', 'pAr', '+', 2]], { icon: 'shield' });
tech('wheelbarrow', 'Pack Harness', 'tc', 1, { f: 175, w: 50 }, 50, 'Villagers walk 10% faster and carry 30% more.', [['u', 'villager', 'speed', '*', 1.1], ['p', 'carry', '*', 1.3]], { icon: 'cart' });
tech('handcart', 'Saurian Carts', 'tc', 2, { f: 300, w: 200 }, 55, 'Villagers walk 10% faster and carry 50% more.', [['u', 'villager', 'speed', '*', 1.1], ['p', 'carry', '*', 1.5]], { icon: 'cart', req: 'wheelbarrow' });
tech('watch', 'Town Watch', 'tc', 1, { f: 75 }, 20, 'Buildings see 4 tiles farther.', [['b', '*', 'los', '+', 4]], { icon: 'eye' });

tech('axe1', 'Double-Bit Axe', 'lumber', 1, { f: 100, w: 50 }, 25, 'Woodcutters work 20% faster.', [['p', 'gw', '*', 1.2]], { icon: 'axe' });
tech('axe2', 'Bow Saw', 'lumber', 2, { f: 150, w: 100 }, 40, 'Woodcutters work 20% faster.', [['p', 'gw', '*', 1.2]], { icon: 'axe', req: 'axe1' });
tech('axe3', 'Raptor-Drawn Saw', 'lumber', 3, { f: 300, w: 200 }, 60, 'Woodcutters work 15% faster.', [['p', 'gw', '*', 1.15]], { icon: 'axe', req: 'axe2' });
tech('farm1', 'Hadrosaur Collar', 'mill', 1, { f: 75, w: 75 }, 20, 'Farms hold 75 more food.', [['p', 'farmFood', '+', 75]], { icon: 'wheat' });
tech('farm2', 'Heavy Plough', 'mill', 2, { f: 125, w: 125 }, 35, 'Farms hold 125 more food; farmers 10% faster.', [['p', 'farmFood', '+', 125], ['p', 'gfarm', '*', 1.1]], { icon: 'wheat', req: 'farm1' });
tech('farm3', 'Crop Rotation', 'mill', 3, { f: 250, w: 250 }, 55, 'Farms hold 175 more food.', [['p', 'farmFood', '+', 175]], { icon: 'wheat', req: 'farm2' });
tech('gold1', 'Gold Mining', 'mining', 1, { f: 100, w: 75 }, 25, 'Gold miners work 15% faster.', [['p', 'gg', '*', 1.15]], { icon: 'pick' });
tech('gold2', 'Shaft Mining', 'mining', 2, { f: 200, w: 150 }, 45, 'Gold miners work 15% faster.', [['p', 'gg', '*', 1.15]], { icon: 'pick', req: 'gold1' });
tech('stone1', 'Stone Mining', 'mining', 1, { f: 100, w: 75 }, 25, 'Stone miners work 15% faster.', [['p', 'gs', '*', 1.15]], { icon: 'pick' });

tech('forge1', 'Forging', 'blacksmith', 1, { f: 150 }, 35, 'Infantry and mounts +1 attack.', [['u', 'infantry', 'atk', '+', 1], ['u', 'cavalry', 'atk', '+', 1]], { icon: 'sword' });
tech('forge2', 'Iron Casting', 'blacksmith', 2, { f: 220, g: 120 }, 50, 'Infantry and mounts +1 attack.', [['u', 'infantry', 'atk', '+', 1], ['u', 'cavalry', 'atk', '+', 1]], { icon: 'sword', req: 'forge1' });
tech('forge3', 'Blast Furnace', 'blacksmith', 3, { f: 275, g: 225 }, 65, 'Infantry and mounts +2 attack.', [['u', 'infantry', 'atk', '+', 2], ['u', 'cavalry', 'atk', '+', 2]], { icon: 'sword', req: 'forge2' });
tech('arrow1', 'Fletching', 'blacksmith', 1, { f: 100, g: 50 }, 30, 'Archers, galleys and towers +1 attack and range.', [['u', 'shooter', 'atk', '+', 1], ['u', 'shooter', 'range', '+', .7], ['b', 'arrows', 'atk', '+', 1], ['b', 'arrows', 'range', '+', .7]], { icon: 'arrow' });
tech('arrow2', 'Bodkin Points', 'blacksmith', 2, { f: 200, g: 100 }, 40, 'Archers, galleys and towers +1 attack and range.', [['u', 'shooter', 'atk', '+', 1], ['u', 'shooter', 'range', '+', .7], ['b', 'arrows', 'atk', '+', 1], ['b', 'arrows', 'range', '+', .7]], { icon: 'arrow', req: 'arrow1' });
tech('arrow3', 'Claw Bracers', 'blacksmith', 3, { f: 300, g: 200 }, 50, 'Archers, galleys and towers +1 attack and range.', [['u', 'shooter', 'atk', '+', 1], ['u', 'shooter', 'range', '+', .7], ['b', 'arrows', 'atk', '+', 1], ['b', 'arrows', 'range', '+', .7]], { icon: 'arrow', req: 'arrow2' });
tech('mail1', 'Scale Armour', 'blacksmith', 1, { f: 100 }, 35, 'Infantry +1/+1 armour.', [['u', 'infantry', 'mAr', '+', 1], ['u', 'infantry', 'pAr', '+', 1]], { icon: 'shield' });
tech('mail2', 'Chain Armour', 'blacksmith', 2, { f: 200, g: 100 }, 45, 'Infantry +1/+1 armour.', [['u', 'infantry', 'mAr', '+', 1], ['u', 'infantry', 'pAr', '+', 1]], { icon: 'shield', req: 'mail1' });
tech('mail3', 'Plate Armour', 'blacksmith', 3, { f: 300, g: 150 }, 55, 'Infantry +1/+2 armour.', [['u', 'infantry', 'mAr', '+', 1], ['u', 'infantry', 'pAr', '+', 2]], { icon: 'shield', req: 'mail2' });
tech('bard1', 'Scale Barding', 'blacksmith', 1, { f: 150 }, 35, 'Mounts +1/+1 armour.', [['u', 'cavalry', 'mAr', '+', 1], ['u', 'cavalry', 'pAr', '+', 1]], { icon: 'claw' });
tech('bard2', 'Chain Barding', 'blacksmith', 2, { f: 250, g: 150 }, 45, 'Mounts +1/+1 armour.', [['u', 'cavalry', 'mAr', '+', 1], ['u', 'cavalry', 'pAr', '+', 1]], { icon: 'claw', req: 'bard1' });
tech('bard3', 'Plate Barding', 'blacksmith', 3, { f: 350, g: 200 }, 55, 'Mounts +1/+2 armour.', [['u', 'cavalry', 'mAr', '+', 1], ['u', 'cavalry', 'pAr', '+', 2]], { icon: 'claw', req: 'bard2' });
tech('pad1', 'Padded Hides', 'blacksmith', 1, { f: 100 }, 30, 'Archers +1/+1 armour.', [['u', 'archer', 'mAr', '+', 1], ['u', 'archer', 'pAr', '+', 1]], { icon: 'hide' });
tech('pad2', 'Leather Hides', 'blacksmith', 2, { f: 150, g: 150 }, 40, 'Archers +1/+2 armour.', [['u', 'archer', 'mAr', '+', 1], ['u', 'archer', 'pAr', '+', 2]], { icon: 'hide', req: 'pad1' });

tech('militia2', 'Man-at-Arms', 'barracks', 1, { f: 100, g: 40 }, 30, 'Militia become Men-at-Arms.', [['u', 'militia', 'atk', '+', 2], ['u', 'militia', 'hp', '+', 5]], { line: ['militia', 'Man-at-Arms'] });
tech('militia3', 'Longsword', 'barracks', 2, { f: 200, g: 65 }, 40, 'Men-at-Arms become Longswords.', [['u', 'militia', 'atk', '+', 3], ['u', 'militia', 'hp', '+', 13], ['u', 'militia', 'mAr', '+', 1]], { line: ['militia', 'Longsword'], req: 'militia2' });
tech('militia4', 'Champion', 'barracks', 3, { f: 500, g: 250 }, 60, 'Longswords become Champions.', [['u', 'militia', 'atk', '+', 4], ['u', 'militia', 'hp', '+', 15], ['u', 'militia', 'pAr', '+', 1]], { line: ['militia', 'Champion'], req: 'militia3' });
tech('spear2', 'Pikeman', 'barracks', 2, { f: 215, g: 90 }, 40, 'Spearmen become Pikemen.', [['u', 'spearman', 'atk', '+', 1], ['u', 'spearman', 'hp', '+', 10], ['u', 'spearman', 'bonus.mounted', '+', 9], ['u', 'spearman', 'bonus.heavy', '+', 12]], { line: ['spearman', 'Pikeman'] });
tech('spear3', 'Halberdier', 'barracks', 3, { f: 300, g: 350 }, 50, 'Pikemen become Halberdiers.', [['u', 'spearman', 'atk', '+', 2], ['u', 'spearman', 'hp', '+', 8], ['u', 'spearman', 'bonus.mounted', '+', 12], ['u', 'spearman', 'bonus.heavy', '+', 16]], { line: ['spearman', 'Halberdier'], req: 'spear2' });
tech('squires', 'Squires', 'barracks', 2, { f: 100 }, 30, 'Infantry move 10% faster.', [['u', 'infantry', 'speed', '*', 1.1]], { icon: 'boot' });

tech('archer2', 'Crossbowman', 'range', 2, { f: 125, g: 75 }, 30, 'Archers become Crossbowmen.', [['u', 'archerUnit', 'atk', '+', 1], ['u', 'archerUnit', 'hp', '+', 6], ['u', 'archerUnit', 'range', '+', .6]], { line: ['archer', 'Crossbowman'] });
tech('archer3', 'Arbalester', 'range', 3, { f: 350, g: 300 }, 45, 'Crossbowmen become Arbalesters.', [['u', 'archerUnit', 'atk', '+', 2], ['u', 'archerUnit', 'hp', '+', 8]], { line: ['archer', 'Arbalester'], req: 'archer2' });
tech('skirm2', 'Elite Skirmisher', 'range', 2, { w: 230, g: 130 }, 40, 'Skirmishers become elite.', [['u', 'skirmisher', 'atk', '+', 1], ['u', 'skirmisher', 'hp', '+', 6], ['u', 'skirmisher', 'pAr', '+', 1], ['u', 'skirmisher', 'bonus.air', '+', 5]], { line: ['skirmisher', 'Elite Skirmisher'] });
tech('dune2', 'Dune Raider', 'range', 3, { f: 500, g: 350 }, 50, 'Dune Runners become Dune Raiders.', [['u', 'duneRunner', 'atk', '+', 2], ['u', 'duneRunner', 'hp', '+', 20], ['u', 'duneRunner', 'mAr', '+', 1]], { line: ['duneRunner', 'Dune Raider'] });
tech('thumbring', 'Thumb Ring', 'range', 2, { f: 250, w: 200 }, 40, 'Archers fire 15% faster.', [['u', 'archer', 'rate', '*', .85]], { icon: 'bow' });

tech('flank2', 'Outrider', 'stable', 2, { f: 150, g: 50 }, 35, 'Flankers become Outriders.', [['u', 'flanker', 'atk', '+', 3], ['u', 'flanker', 'hp', '+', 18]], { line: ['flanker', 'Outrider'] });
tech('flank3', 'Night Talon', 'stable', 3, { f: 450, g: 350 }, 50, 'Outriders become Night Talons.', [['u', 'flanker', 'atk', '+', 2], ['u', 'flanker', 'hp', '+', 18], ['u', 'flanker', 'mAr', '+', 1]], { line: ['flanker', 'Night Talon'], req: 'flank2' });
tech('guard2', 'Crown Guard', 'stable', 3, { f: 300, g: 300 }, 60, 'Royal Guards become Crown Guards.', [['u', 'royalGuard', 'atk', '+', 3], ['u', 'royalGuard', 'hp', '+', 35], ['u', 'royalGuard', 'pAr', '+', 1]], { line: ['royalGuard', 'Crown Guard'] });
tech('bloodlines', 'Bloodlines', 'stable', 1, { f: 150, g: 100 }, 40, 'Mounted units +20 hit points.', [['u', 'mounted', 'hp', '+', 20]], { icon: 'heart' });
tech('husbandry', 'Husbandry', 'stable', 2, { f: 150 }, 35, 'Mounted units move 10% faster.', [['u', 'mounted', 'speed', '*', 1.1]], { icon: 'boot' });

tech('ram2', 'Gatecrusher', 'siege', 3, { f: 300, g: 200 }, 50, 'Breachers become Gatecrushers.', [['u', 'breacher', 'hp', '+', 80], ['u', 'breacher', 'atk', '+', 3], ['u', 'breacher', 'bonus.building', '+', 40]], { line: ['breacher', 'Gatecrusher'] });
tech('spine2', 'Bonecaster', 'siege', 3, { f: 500, g: 300 }, 50, 'Spinethrowers become Bonecasters.', [['u', 'spinethrower', 'hp', '+', 30], ['u', 'spinethrower', 'atk', '+', 14], ['u', 'spinethrower', 'range', '+', 1]], { line: ['spinethrower', 'Bonecaster'] });

tech('bones', 'Hollow Bones', 'aerie', 1, { f: 100, g: 60 }, 30, 'Flyers move 12% faster.', [['u', 'air', 'speed', '*', 1.12]], { icon: 'wing' });
tech('harness', 'Hide Harness', 'aerie', 2, { f: 200, g: 120 }, 40, 'Flyers +1/+2 armour.', [['u', 'air', 'mAr', '+', 1], ['u', 'air', 'pAr', '+', 2]], { icon: 'shield' });
tech('talons', 'Steel Talons', 'aerie', 2, { f: 200, g: 200 }, 40, 'Skybacks and Skylancers +2 attack.', [['u', 'skyback', 'atk', '+', 2], ['u', 'skylancer', 'atk', '+', 2]], { icon: 'claw' });
tech('lancer2', 'Storm Lancer', 'aerie', 3, { f: 400, g: 300 }, 50, 'Skylancers become Storm Lancers.', [['u', 'skylancer', 'atk', '+', 3], ['u', 'skylancer', 'hp', '+', 30]], { line: ['skylancer', 'Storm Lancer'] });

tech('gillnets', 'Gillnets', 'dock', 1, { f: 100, w: 150 }, 30, 'Fishing boats work 25% faster.', [['p', 'gfish', '*', 1.25]], { icon: 'fish' });
tech('galley2', 'War Galley', 'dock', 2, { f: 230, g: 100 }, 40, 'Galleys become War Galleys.', [['u', 'galley', 'atk', '+', 1], ['u', 'galley', 'hp', '+', 20], ['u', 'galley', 'range', '+', .6]], { line: ['galley', 'War Galley'] });
tech('galley3', 'Galleon', 'dock', 3, { f: 400, w: 315 }, 55, 'War Galleys become Galleons.', [['u', 'galley', 'atk', '+', 2], ['u', 'galley', 'hp', '+', 35]], { line: ['galley', 'Galleon'], req: 'galley2' });
tech('careen', 'Careening', 'dock', 2, { f: 250, g: 150 }, 40, 'Ships +2 pierce armour and 15% faster.', [['u', 'ship', 'pAr', '+', 2], ['u', 'ship', 'speed', '*', 1.15]], { icon: 'anchor' });

tech('masonry', 'Masonry', 'university', 2, { f: 150, w: 175 }, 40, 'Buildings +15% hit points and armour.', [['b', '*', 'hp', '*', 1.15], ['b', '*', 'pAr', '+', 1], ['b', '*', 'mAr', '+', 1]], { icon: 'tower' });
tech('ballistics', 'Ballistics', 'university', 2, { w: 300, g: 175 }, 45, 'Missiles lead moving targets.', [['p', 'ballistics', '+', 1]], { icon: 'arrow' });
tech('towers2', 'Guard Towers', 'university', 2, { f: 100, w: 250 }, 40, 'Towers +2 attack and +350 hit points.', [['b', 'tower', 'atk', '+', 2], ['b', 'tower', 'hp', '+', 350]], { icon: 'tower' });
tech('flak', 'Sky Nets', 'university', 2, { f: 150, w: 200 }, 40, 'Towers, castles and town centers +8 attack against flyers.', [['b', 'arrows', 'air', '+', 8]], { icon: 'wing' });
tech('siegeEng', 'Siege Engineers', 'university', 3, { f: 500, w: 600 }, 55, 'Siege +1 range and +20% damage to buildings.', [['u', 'siege', 'range1', '+', 1], ['u', 'siege', 'bonus.building', '*', 1.2]], { icon: 'gear' });
tech('chemistry', 'Chemistry', 'university', 3, { f: 300, g: 200 }, 55, 'Missile units, cannon and bombs +2 attack.', [['u', 'ranged', 'atk', '+', 2], ['b', 'arrows', 'atk', '+', 1]], { icon: 'flask' });

tech('sanctity', 'Sanctity', 'shrine', 2, { g: 120 }, 35, 'Shamans +18 hit points.', [['u', 'shaman', 'hp', '+', 18]], { icon: 'heart' });
tech('fervor', 'Fervour', 'shrine', 2, { g: 140 }, 35, 'Shamans move 20% faster.', [['u', 'shaman', 'speed', '*', 1.2]], { icon: 'boot' });
tech('illumination', 'Amber Sight', 'shrine', 3, { g: 180 }, 45, 'Shamans convert 35% faster.', [['p', 'convert', '*', 1.35]], { icon: 'eye' });
tech('coinage', 'Coinage', 'market', 1, { f: 150, g: 50 }, 30, 'Lowers the market fee.', [['p', 'fee', '+', -.15]], { icon: 'coin' });
tech('hoardings', 'Hoardings', 'castle', 3, { f: 400, w: 400 }, 50, 'Castles +1200 hit points.', [['b', 'castle', 'hp', '+', 1200]], { icon: 'tower' });
tech('conscription', 'Conscription', 'castle', 3, { f: 150, g: 150 }, 50, 'Military units train 33% faster.', [['p', 'trainMil', '*', 1.33]], { icon: 'flag' });

// ---------------------------------------------------------------- factions
export const FACTIONS = {
  iron: {
    name: 'Iron Dominion', color: '#c62f1f', unique: 'tyrantRider', style: 'iron', motto: 'Black stone, red banners, and the largest jaws in the field.',
    perks: ['Infantry and mounts have +1 melee armour', 'Barracks and Raptor Pens train 20% faster', 'Walls and gates have 30% more hit points'],
    fx: [['u', 'infantry', 'mAr', '+', 1], ['u', 'cavalry', 'mAr', '+', 1], ['p', 'trainBarracks', '*', 1.2], ['p', 'trainStable', '*', 1.2], ['b', 'wall', 'hp', '*', 1.3], ['b', 'gate', 'hp', '*', 1.3]],
    tech: ['Iron Hides', 'Heavy beasts +3/+3 armour.', [['u', 'heavy', 'mAr', '+', 3], ['u', 'heavy', 'pAr', '+', 3]]], ai: { cavalry: 3, infantry: 2, archer: 1, siege: 1, air: .6 },
  },
  emerald: {
    name: 'Emerald Collective', color: '#2f8f4e', unique: 'shadeAgent', style: 'emerald', motto: 'You do not find the forest. The forest finds you.',
    perks: ['Woodcutters work 15% faster', 'Foot archers have +0.7 range', 'Buildings cost 10% less wood'],
    fx: [['p', 'gw', '*', 1.15], ['u', 'archerUnit', 'range', '+', .7], ['u', 'skirmisher', 'range', '+', .7], ['p', 'bldWood', '*', .9]],
    tech: ['Canopy Volleys', 'Archers and Shade Agents fire 25% faster.', [['u', 'archer', 'rate', '*', .78]]], ai: { archer: 4, cavalry: 1, infantry: 1, siege: .7, air: .7 },
  },
  ivory: {
    name: 'Ivory Sultanate', color: '#17a79a', unique: 'siegeWarden', style: 'ivory', motto: 'The city walks when the Sultan walks.',
    perks: ['Gold miners work 15% faster', 'Market fee is one third', 'Dune Runners have 20% more hit points'],
    fx: [['p', 'gg', '*', 1.15], ['p', 'fee', '+', -.2], ['u', 'duneRunner', 'hp', '*', 1.2]],
    tech: ['Howdah Bastions', 'Siege Wardens fire two more arrows.', [['u', 'siegeWarden', 'volley', '+', 2]]], ai: { archer: 3, siege: 2, cavalry: 1, infantry: 1, air: .6 },
  },
  pale: {
    name: 'Pale Covenant', color: '#8d4fc4', unique: 'boneTyrant', style: 'pale', motto: 'Every battlefield is a recruiting ground.',
    perks: ['Slain enemies have a 30% chance to rise as Risen Bones', 'Infantry cost 20% less', 'Shamans convert 25% faster'],
    fx: [['p', 'raise', '+', .3], ['u', 'infantry', 'cost', '*', .8], ['p', 'convert', '*', 1.25]],
    tech: ['Grave Pact', 'Risen Bones last longer, +25 hit points, +4 attack.', [['u', 'skeleton', 'hp', '+', 25], ['u', 'skeleton', 'atk', '+', 4], ['p', 'raise', '+', .15]]], ai: { infantry: 4, cavalry: 1.5, archer: 1, siege: 1, air: .5 },
  },
  frost: {
    name: 'Frostfang Clans', color: '#5fb4e6', unique: 'frostclaw', style: 'frost', motto: 'Winter has teeth, and we ride them.',
    perks: ['Infantry have 20% more hit points', 'Hunters and herders work 40% faster', 'Militia line +1 attack'],
    fx: [['u', 'infantry', 'hp', '*', 1.2], ['p', 'ghunt', '*', 1.4], ['u', 'militia', 'atk', '+', 1]],
    tech: ['Berserkergang', 'All infantry regenerate, Frostclaws twice as fast.', [['u', 'infantry', 'regen', '+', .8], ['u', 'frostclaw', 'regen', '+', 1.2]]], ai: { infantry: 3, cavalry: 2, archer: 1, siege: 1, air: .5 },
  },
  sapphire: {
    name: 'Sapphire Armada', color: '#2c5fd0', unique: 'riverReaper', style: 'sapphire', motto: 'Where the river goes, the Armada has already been.',
    perks: ['Ships cost 15% less and have 10% more hit points', 'Fishing boats work 25% faster', 'Marsh Rangers move 15% faster'],
    fx: [['u', 'ship', 'cost', '*', .85], ['u', 'ship', 'hp', '*', 1.1], ['p', 'gfish', '*', 1.25], ['u', 'marshRanger', 'speed', '*', 1.15]],
    tech: ['Tidal Harness', 'Amphibious riders +4 attack and 15% faster.', [['u', 'amph', 'atk', '+', 4], ['u', 'amph', 'speed', '*', 1.15]]], ai: { cavalry: 2, archer: 2, infantry: 1.5, siege: 1, air: .6, ship: 2 },
  },
  jade: {
    name: 'Jade Dynasty', color: '#4fb286', unique: 'jadeCrest', style: 'jade', motto: 'One cut, ten thousand mornings of practice.',
    perks: ['Infantry attack 20% faster', 'Technologies cost 15% less', 'Farmers work 10% faster'],
    fx: [['u', 'infantry', 'rate', '*', .82], ['p', 'techCost', '*', .85], ['p', 'gfarm', '*', 1.1]],
    tech: ['Way of the Crest', 'Crest Samurai and infantry +3 attack.', [['u', 'jadeCrest', 'atk', '+', 3], ['u', 'infantry', 'atk', '+', 2]]], ai: { infantry: 3, cavalry: 2, archer: 1.5, siege: 1, air: .6 },
  },
  sky: {
    name: 'Skybound Order', color: '#e08a26', unique: 'stormQuetzal', style: 'sky', motto: 'Bring powder. Bring goggles. Let go of the reins.',
    perks: ['Flyers cost 20% less', 'The Aerie trains 30% faster', 'Buildings see 2 tiles farther'],
    fx: [['u', 'air', 'cost', '*', .8], ['p', 'trainAerie', '*', 1.3], ['b', '*', 'los', '+', 2]],
    tech: ['Black Powder Rain', 'Bombs +8 attack with a wider blast.', [['u', 'bomber', 'atk', '+', 8], ['u', 'bomber', 'splash', '+', .5]]], ai: { air: 3.5, archer: 2, cavalry: 1, infantry: 1, siege: .5 },
  },
};
for (const [id, f] of Object.entries(FACTIONS)) {
  f.id = id;
  tech('ut_' + id, f.tech[0], 'castle', 3, { f: 500, g: 450 }, 50, f.tech[1], f.tech[2], { faction: id, icon: 'star' });
  const u = U[f.unique];
  tech('elite_' + id, 'Elite ' + u.name, 'castle', 3, { f: 800, g: 600 }, 60, `${u.name}s become elite: +20% hit points and attack.`, [['u', f.unique, 'hp', '*', 1.2], ['u', f.unique, 'atk', '*', 1.2]], { faction: id, line: [f.unique, 'Elite ' + u.name] });
}
export const TECHS = T;
export const LEADERS = { iron: 'Lord Varric', emerald: 'Sylwen', ivory: 'Sultan Azhar', pale: 'Mother Ossuary', frost: 'Jarl Hroth', sapphire: 'Admiral Corvane', jade: 'Lord Takeda', sky: 'Captain Bramwell' };
export const MAP_SIZE = { 1: 80, 2: 96, 3: 108, 4: 120, 5: 132 }; // by number of opponents
export const PLAYER_COLORS = ['#c62f1f', '#2c5fd0', '#2f8f4e', '#e0b526', '#17a79a', '#8d4fc4', '#e08a26', '#5fb4e6'];

export const MAPS = {
  plains: { name: 'Golden Steppe', desc: 'Open grassland and scattered woods. Fast raids, early battles.', biome: 'steppe' },
  river: { name: 'The Long River', desc: 'A river with shallow fords splits the land. Boats and crocodiles matter.', biome: 'forest' },
  isles: { name: 'Shattered Isles', desc: 'Everyone starts on an island. Win by sea, by swimming, or from the sky.', biome: 'forest' },
  dunes: { name: 'Dune Sea', desc: 'Desert with oases and little wood. Gold is plentiful.', biome: 'desert' },
  fjord: { name: 'Frostfjord', desc: 'Snowbound pine forest around a frozen-edged lake.', biome: 'snow' },
};
// calm: no attack before this many seconds. rest: pause between attacks. bands: an attack is one group, and later recruits stay home. most: largest attack. troops: army limit, and as many again for each age.
export const DIFFICULTY = {
  easy: { name: 'Squire', eco: .65, vills: 22, army: 10, think: 2.6, start: 0, calm: 840, rest: 240, grow: 1, bands: true, most: 14, troops: 6 },
  normal: { name: 'Knight', eco: 1, vills: 42, army: 16, think: 1.3, start: 0 },
  hard: { name: 'Warlord', eco: 1.15, vills: 62, army: 22, think: .9, start: 100 },
  brutal: { name: 'Tyrant', eco: 1.4, vills: 78, army: 28, think: .6, start: 300 },
};

// ---------------------------------------------------------------- helpers
const SHOOT = new Set(['arrow', 'javelin']);
export function matches(def, sel) {
  if (sel === '*' || sel === def.id || sel === def.cat) return true;
  if (def.tags && def.tags.includes(sel)) return true;
  if (sel === 'archerUnit') return def.id === 'archer';
  if (sel === 'shooter') return !!def.proj && SHOOT.has(def.proj);
  if (sel === 'ranged') return !!def.proj;
  if (sel === 'bomber') return !!def.bomber;
  if (sel === 'arrows') return !!def.arrows;
  return false;
}
export const unlockedUnits = (faction, bld) => (TRAINS[bld] || []).map(u => u === '@unique' ? FACTIONS[faction].unique : u);
