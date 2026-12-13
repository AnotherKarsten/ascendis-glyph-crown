// Ascendis: Glyph Crown – statische Spieldaten (Planetentypen, Gebäude, Forschung, Schiffe, Völker)
window.ST = window.ST || {};

ST.DATA = (function () {
  const PLANET_TYPES = {
    terran:   { pop: 1.0, food: 1.2, ore: 0.8, crystal: 0.3, tech: 0, colors: ['#3d7fd1', '#3f9a52', '#e8eef5'] },
    ocean:    { pop: 0.9, food: 1.4, ore: 0.4, crystal: 0.5, tech: 0, colors: ['#1f5fa8', '#2b86c9', '#d8eaf7'] },
    desert:   { pop: 0.6, food: 0.5, ore: 1.1, crystal: 0.6, tech: 0, colors: ['#c99a55', '#a8743a', '#f2dcb3'] },
    ice:      { pop: 0.5, food: 0.4, ore: 0.7, crystal: 1.2, tech: 1, colors: ['#bcd9ee', '#8fb7d6', '#ffffff'] },
    lava:     { pop: 0.3, food: 0.2, ore: 1.6, crystal: 1.0, tech: 2, colors: ['#5a1d12', '#e2541f', '#ffb347'] },
    asteroid: { pop: 0.2, food: 0.1, ore: 2.0, crystal: 1.4, tech: 2, colors: ['#6b6258', '#8e857a', '#b5ada2'] },
    gas:      { pop: 0.4, food: 0.3, ore: 0.3, crystal: 2.0, tech: 3, colors: ['#c98a4b', '#e6c28a', '#9a5f34'] },
  };
  const PLANET_TYPE_WEIGHTS = [['terran', 2], ['ocean', 2], ['desert', 3], ['ice', 3], ['lava', 2], ['asteroid', 2], ['gas', 3]];

  const STAR_TYPES = [
    { id: 'yellow', color: '#ffe08a', glow: 'rgba(255,214,120,', w: 4 },
    { id: 'white', color: '#f4f7ff', glow: 'rgba(200,220,255,', w: 2 },
    { id: 'blue', color: '#9cc4ff', glow: 'rgba(110,160,255,', w: 2 },
    { id: 'red', color: '#ff9a7a', glow: 'rgba(255,110,80,', w: 3 },
    { id: 'orange', color: '#ffbe73', glow: 'rgba(255,160,80,', w: 3 },
    { id: 'neutron', color: '#e6f6ff', glow: 'rgba(160,220,255,', w: 0 },
  ];
  // Neutronensterne: selten, ermöglichen die Neutronenschmiede und damit Superschiffe
  const NEUTRON_SHARE = 0.07;

  // Gebäude: Kosten für Stufe l (Zielstufe)
  const BUILDINGS = {
    shipyard:  { max: 3, cost: l => [null, { ind: 40, ore: 30, crystal: 0 }, { ind: 90, ore: 50, crystal: 15 }, { ind: 150, ore: 85, crystal: 40 }][Math.min(3, Math.max(1, l))] },   // Stufe 1 kleine, 2 mittlere, 3 große Schiffe
    farm:      { max: 5, cost: l => ({ ind: 25 * l, ore: 10 * l, crystal: 0 }) },
    mine:      { max: 5, cost: l => ({ ind: 30 * l, ore: 5 * l, crystal: 0 }) },
    factory:   { max: 5, cost: l => ({ ind: 40 * l, ore: 20 * l, crystal: 0 }) },
    lab:       { max: 5, cost: l => ({ ind: 40 * l, ore: 10 * l, crystal: 10 * l }) },
    spaceport: { max: 3, cost: l => ({ ind: 50 * l, ore: 20 * l, crystal: 10 * l }) },
    depot:     { max: 4, cost: l => ({ ind: 35 * l, ore: 10 * l, crystal: 0 }) },                                   // Lagerhalle: Lager +100 % je Stufe
    habitat:   { max: 3, req: { planetary: 2 }, cost: l => ({ ind: 60 * l, ore: 30 * l, crystal: 20 * l }) },
    shield:    { max: 5, req: { defense: 1 }, cost: l => ({ ind: 40 * l, ore: 15 * l, crystal: 15 * l }) },
    battery:   { max: 5, cost: l => ({ ind: 35 * l, ore: 25 * l, crystal: 0 }) },
    barracks:  { max: 3, cost: l => ({ ind: 30 * l, ore: 10 * l, crystal: 0 }) },
    // nur an Neutronensternen: Neutronenwaffen für die ganze Flotte und Bau der Superschiffe
    forge:     { max: 1, req: { weapons: 4, construct: 3 }, neutron: true, cost: l => ({ ind: 220, ore: 120, crystal: 120 }) },
    // Bauwerke, die die Forschungsstufen füllen (jede Stufe bringt etwas Greifbares)
    dock:      { max: 2, req: { construct: 1 }, cost: l => ({ ind: 50 * l, ore: 30 * l, crystal: 0 }) },               // +25 % Industrie für Schiffsbau je Stufe
    genelab:   { max: 3, req: { bio: 1 }, cost: l => ({ ind: 40 * l, ore: 10 * l, crystal: 15 * l }) },              // +20 % Wachstum, +5 % Nahrung je Stufe
    academy:   { max: 3, req: { psi: 1 }, cost: l => ({ ind: 45 * l, ore: 10 * l, crystal: 20 * l }) },              // +10 % Forschung, +3 Zufriedenheit je Stufe
    radar:     { max: 1, req: { sensors: 1 }, cost: l => ({ ind: 50, ore: 20, crystal: 20 }) },                      // doppelte Sichtweite von diesem Planeten
    jumpgate:  { max: 1, req: { drive: 3 }, cost: l => ({ ind: 120, ore: 60, crystal: 40 }) },                    // Flotten starten hier mit +50 % Tempo
    platform:  { max: 3, req: { defense: 3 }, cost: l => ({ ind: 60 * l, ore: 40 * l, crystal: 10 * l }) },          // +60 Abwehr, +4 Raketenplätze je Stufe
    weather:   { max: 1, req: { planetary: 4 }, cost: l => ({ ind: 100, ore: 30, crystal: 40 }) },                // +30 % Nahrung, +5 Zufriedenheit
    refinery:  { max: 3, req: { planetary: 6 }, cost: l => ({ ind: 70 * l, ore: 30 * l, crystal: 0 }) },             // +2 Kristall je Stufe (Gasriesen/Asteroiden doppelt)
    arcology:  { max: 2, req: { bio: 6 }, cost: l => ({ ind: 110 * l, ore: 50 * l, crystal: 30 * l }) },             // +3 Mio. Platz, +3 Zufriedenheit je Stufe
    beacon:    { max: 1, req: { psi: 6 }, cost: l => ({ ind: 140, ore: 40, crystal: 80 }) },                      // feindliche Invasion −30 %, +5 Zufriedenheit
    jammer:    { max: 1, req: { sensors: 7 }, cost: l => ({ ind: 130, ore: 50, crystal: 70 }) },                  // Gegner trifft hier 10 % schlechter
  };
  const BUILDING_ORDER = ['shipyard', 'farm', 'mine', 'factory', 'lab', 'spaceport', 'depot', 'habitat', 'shield', 'battery', 'barracks', 'dock', 'genelab', 'academy', 'radar', 'jumpgate', 'platform', 'weather', 'refinery', 'arcology', 'beacon', 'jammer', 'forge'];

  // Technologien: dauerhafte Erfindungen mit messbarer Wirkung für das ganze Reich (fx wird aufsummiert)
  const TECHS = {
    ion:         { req: { drive: 1 }, fx: { speed: 0.1 } },
    hyperjump:   { req: { drive: 5 }, fx: { range: 0.3 } },
    cloak:       { req: { drive: 6, sensors: 3 }, fx: { cloak: 1 } },
    transwarp:   { req: { drive: 8 }, fx: { speed: 0.3, range: 0.5 } },
    plasma:      { req: { weapons: 6 }, fx: { atk: 0.15 } },
    antimatter:  { req: { weapons: 8 }, fx: { atk: 0.2, bombard: 0.5 } },
    duranium:    { req: { defense: 2 }, fx: { hull: 0.15 } },
    regen:       { req: { defense: 4 }, fx: { shield: 0.15 } },
    ablative:    { req: { defense: 6 }, fx: { hull: 0.2 } },
    deflector:   { req: { defense: 7 }, fx: { shield: 0.25 } },
    phaseshield: { req: { defense: 8 }, fx: { planetDef: 0.3 } },
    worldengine: { req: { planetary: 8 }, fx: { maxPop: 0.1, yield: 0.1 } },
    deepscan:    { req: { sensors: 3 }, fx: { sensor: 0.1, findHidden: 1 } },
    firecontrol: { req: { sensors: 4 }, fx: { hit: 0.05 } },
    tracking:    { req: { sensors: 5 }, fx: { sensor: 0.1, seeCloak: 1 } },
    hyperscan:   { req: { sensors: 6, drive: 3 }, fx: { seeAll: 1 } },
    omniscience: { req: { sensors: 8 }, fx: { mapAll: 1 } },
    prefab:      { req: { construct: 3 }, fx: { buildCost: 0.15 } },
    logistics:   { req: { construct: 4 }, fx: { logistics: 1 } },
    automation:  { req: { construct: 5 }, fx: { upkeep: 0.25 } },
    cloning:     { req: { bio: 2 }, fx: { troops: 0.25 } },
    vaccine:     { req: { bio: 5 }, fx: { plagueRes: 0.5, morale: 3 } },
    longevity:   { req: { bio: 8 }, fx: { growth: 0.5, morale: 5 } },
    propaganda:  { req: { psi: 2 }, fx: { morale: 5 } },
    mindshield:  { req: { psi: 3 }, fx: { noFlee: 1, invDef: 0.2 } },
    telepathy:   { req: { psi: 4 }, fx: { attitude: 1 } },
    precog:      { req: { psi: 5 }, fx: { hit: 0.05, earlyRetreat: 1 } },
    hypnosis:    { req: { psi: 7 }, fx: { hypnosis: 1 } },
    psistorm:    { req: { psi: 8 }, fx: { enemyAtk: 0.1, flee: 1 } },
  };

  // Planetenprojekte: einmalige Vorhaben auf einem Planeten
  const PROJECTS = {
    missiles:  { req: null, cost: pl => ({ ind: 30, ore: 15, crystal: 0 }) },                       // +4 Abwehrraketen
    terraform: { req: { bio: 3, planetary: 3 }, cost: pl => ({ ind: 160, ore: 40, crystal: 60 }) },   // Planetentyp verbessern
    extend:    { req: { construct: 4, planetary: 2 }, cost: pl => ({ ind: 120 + 40 * pl.size, ore: 80, crystal: 20 }) }, // Größe +1
    probe:     { req: { sensors: 2 }, cost: pl => ({ ind: 40, ore: 10, crystal: 10 }) },                        // erkundet alle Systeme im weiten Umkreis
    fortress:  { req: { defense: 5 }, once: true, cost: pl => ({ ind: 200, ore: 120, crystal: 40 }) },          // Abwehr ×1,5, Truppen +50 %
    deepcore:  { req: { planetary: 5 }, once: true, cost: pl => ({ ind: 180, ore: 40, crystal: 60 }) },         // Erz und Kristall +50 %
    orbitalcity: { req: { construct: 6 }, once: true, cost: pl => ({ ind: 240, ore: 120, crystal: 60 }) },      // +4 Mio. Platz
    paradise:  { req: { bio: 7 }, once: true, types: ['terran', 'ocean'], cost: pl => ({ ind: 260, ore: 60, crystal: 120 }) }, // +25 % Platz, +50 % Nahrung
    ecumenopolis: { req: { planetary: 7 }, once: true, cost: pl => ({ ind: 320, ore: 160, crystal: 80 }) },     // Platz ×1,4, Nahrung −20 %
    dyson:     { req: { construct: 8 }, once: true, cost: pl => ({ ind: 400, ore: 200, crystal: 150 }) },       // Industrie +50 %, Forschung +25 %
  };
  const MISSILE = { atk: 5, hull: 5, perBattery: 6, base: 8, batch: 4 };
  const TERRAFORM = { lava: 'desert', desert: 'terran', ice: 'ocean', asteroid: 'desert', gas: null, ocean: 'terran', terran: null };
  const MAX_SIZE = 6;

  // Weltwunder: eines je Planetentyp, in der ganzen Galaxie nur einmal baubar
  const WONDERS = {
    terran:   { id: 'skycity',   effect: 'pop',      req: { planetary: 3 }, cost: { ind: 320, ore: 120, crystal: 80 } },
    ocean:    { id: 'deepmind',  effect: 'research', req: { planetary: 3 }, cost: { ind: 340, ore: 80, crystal: 140 } },
    desert:   { id: 'solarspire', effect: 'credits', req: { planetary: 3 }, cost: { ind: 300, ore: 140, crystal: 60 } },
    ice:      { id: 'cryocore',  effect: 'sensor',   req: { planetary: 4 }, cost: { ind: 360, ore: 100, crystal: 160 } },
    lava:     { id: 'magmaforge', effect: 'industry', req: { planetary: 5 }, cost: { ind: 420, ore: 200, crystal: 100 } },
    asteroid: { id: 'deepdock',  effect: 'mining',   req: { planetary: 5 }, cost: { ind: 380, ore: 160, crystal: 120 } },
    gas:      { id: 'stormaegis', effect: 'shield',  req: { planetary: 6 }, cost: { ind: 460, ore: 160, crystal: 200 } },
  };
  // Stärke der Effekte
  const WONDER_FX = { pop: 0.6, research: 0.25, credits: 0.4, sensor: 0.5, industry: 0.2, mining: 0.5, shield: 1.0 };

  // Forschung: 8 Wissenschaften, je 8 Stufen
  const TECH_BRANCHES = ['drive', 'weapons', 'defense', 'planetary', 'sensors', 'construct', 'bio', 'psi'];
  const TECH_MAX = 8;
  const techCost = lvl => Math.round(30 * Math.pow(2.1, lvl));
  // Querverbindungen: Stufe n eines Zweigs verlangt Stufen in anderen Zweigen.
  // Jeder Zweig hat drei Schwellen (3, 5, 7) mit gleich hohen Anforderungen (1, 2, 4), also für alle Zweige gleich schwer.
  const TECH_REQ = {
    drive:     { 3: { sensors: 1 },   5: { construct: 2 }, 7: { sensors: 4 } },
    weapons:   { 3: { defense: 1 },   5: { drive: 2 },     7: { construct: 4 } },
    defense:   { 3: { construct: 1 }, 5: { weapons: 2 },   7: { planetary: 4 } },
    planetary: { 3: { bio: 1 },       5: { defense: 2 },   7: { drive: 4 } },
    sensors:   { 3: { drive: 1 },     5: { psi: 2 },       7: { weapons: 4 } },
    construct: { 3: { planetary: 1 }, 5: { weapons: 2 },   7: { defense: 4 } },
    bio:       { 3: { planetary: 1 }, 5: { sensors: 2 },   7: { psi: 4 } },
    psi:       { 3: { sensors: 1 },   5: { bio: 2 },       7: { planetary: 4 } },
  };
  // Erfindungen: Gegenstände mit Voraussetzungen werden nach Erreichen der Stufen mit 50 % je Runde entdeckt,
  // sofort, wenn alle verlangten Stufen übertroffen sind.
  const DISCOVERY_CHANCE = 0.5;

  // Schiffsklassen
  // bomb: Schadensfaktor gegen Planetenabwehr; wings: Jägerstaffeln (Träger); flak: doppelter Schaden gegen kleine Ziele;
  // raid: 1,5-fach gegen Zivilschiffe; ram: Einweg-Rammangriff; bio: Seuchenangriff; anchor: wird zur Kunstwelt; forge: nur mit Neutronenschmiede
  const SHIPS = {
    scout:      { ind: 15, ore: 5, crystal: 0, atk: 0, hull: 6, shield: 0, speed: 1.5, upkeep: 0.1, civil: true, size: 1 },
    colony:     { ind: 100, ore: 40, crystal: 15, req: { planetary: 2 }, atk: 0, hull: 12, shield: 0, speed: 0.9, upkeep: 0.3, civil: true, size: 2 },
    freighter:  { ind: 30, ore: 10, crystal: 0, atk: 0, hull: 14, shield: 0, speed: 1.0, upkeep: 0.2, civil: true, size: 2, cargo: 8 },
    transport:  { ind: 35, ore: 20, crystal: 0, atk: 0, hull: 16, shield: 0, speed: 1.0, upkeep: 0.3, civil: true, troops: 5, size: 2, cargo: 4, consumed: true },
    gunboat:    { ind: 18, ore: 8, crystal: 0, atk: 3, hull: 8, shield: 0, speed: 0.6, upkeep: 0.15, size: 1, bomb: 0.3 },
    fighter:    { ind: 20, ore: 10, crystal: 0, atk: 4, hull: 10, shield: 0, speed: 1.3, upkeep: 0.3, size: 1 },
    raider:     { ind: 40, ore: 16, crystal: 4, atk: 7, hull: 16, shield: 3, speed: 2.0, upkeep: 0.5, req: { drive: 2 }, size: 2, raid: true },
    destroyer:  { ind: 45, ore: 22, crystal: 5, atk: 8, hull: 22, shield: 5, speed: 1.1, upkeep: 0.6, req: { weapons: 1, sensors: 1 }, size: 2, flak: true },
    cruiser:    { ind: 60, ore: 30, crystal: 10, atk: 11, hull: 34, shield: 10, speed: 1.0, upkeep: 1.0, req: { weapons: 1 }, size: 3 },
    escort:     { ind: 60, ore: 28, crystal: 6, atk: 0, hull: 26, shield: 6, speed: 1.0, upkeep: 0.8, req: { construct: 2 }, size: 3, wings: 3 },
    assault:    { ind: 70, ore: 35, crystal: 10, atk: 4, hull: 50, shield: 10, speed: 1.0, upkeep: 1.0, req: { weapons: 2, construct: 2 }, size: 3, troops: 4, bomb: 2.5 },
    sporeship:  { ind: 60, ore: 20, crystal: 30, atk: 0, hull: 30, shield: 5, speed: 0.9, upkeep: 0.6, req: { bio: 4, planetary: 2 }, size: 2, bio: true },
    lancer:     { ind: 90, ore: 40, crystal: 20, atk: 16, hull: 40, shield: 16, speed: 1.8, upkeep: 1.4, req: { drive: 4, weapons: 3 }, size: 3 },
    drone:      { ind: 34, ore: 20, crystal: 12, atk: 60, hull: 6, shield: 0, speed: 0.6, upkeep: 0.1, req: { weapons: 4, sensors: 2 }, size: 1, ram: true },
    carrier:    { ind: 135, ore: 60, crystal: 25, atk: 2, hull: 60, shield: 20, speed: 0.9, upkeep: 1.6, req: { construct: 4, drive: 2 }, size: 4, wings: 6 },
    battleship: { ind: 155, ore: 75, crystal: 30, atk: 25, hull: 80, shield: 30, speed: 0.8, upkeep: 2.5, req: { weapons: 3, defense: 2 }, size: 5 },
    siege:      { ind: 160, ore: 90, crystal: 30, atk: 8, hull: 160, shield: 40, speed: 0.6, upkeep: 2.6, req: { weapons: 5, defense: 4 }, size: 6, bomb: 5 },
    phantom:    { ind: 280, ore: 120, crystal: 110, atk: 48, hull: 110, shield: 50, speed: 2.0, upkeep: 4.0, req: { drive: 7, weapons: 6 }, size: 5, forge: true },
    leviathan:  { ind: 300, ore: 150, crystal: 90, atk: 45, hull: 200, shield: 70, speed: 0.7, upkeep: 4.5, req: { weapons: 7, defense: 6 }, size: 7, forge: true, troops: 6, bomb: 4, wings: 4 },
    citadel:    { ind: 500, ore: 250, crystal: 150, atk: 10, hull: 400, shield: 120, speed: 0.35, upkeep: 3.0, req: { construct: 7, planetary: 5 }, size: 8, anchor: true },
  };
  const SHIP_ORDER = ['scout', 'colony', 'freighter', 'transport', 'gunboat', 'fighter', 'raider', 'destroyer', 'cruiser', 'escort', 'assault', 'sporeship',
    'lancer', 'drone', 'carrier', 'battleship', 'siege', 'phantom', 'leviathan', 'citadel'];
  const WING = { atk: 3, hull: 6 };
  // Angriff, den die Jagdstaffeln eines Schiffs zusammen beisteuern
  const wingAtk = sd => (sd.wings || 0) * WING.atk;
  // Nötige Werftstufe nach Schiffsgröße: klein (1–2) überall, mittel (3–4) ab Stufe 2, groß (5+) ab Stufe 3
  function yardLevel(cls) { const z = SHIPS[cls].size || 1; return z >= 5 ? 3 : z >= 3 ? 2 : 1; }
  // Werftstufen: jede Stufe öffnet größere Klassen und arbeitet schneller; Stufe 3 baut auch billiger
  const YARD_BONUS = [{ speed: 0, cost: 0 }, { speed: 0, cost: 0 }, { speed: 0.2, cost: 0 }, { speed: 0.4, cost: 0.1 }];
  const yardBonus = l => YARD_BONUS[Math.max(0, Math.min(3, l || 0))];
  // Planetenstufen: Siedlung (1), Kolonie (2), Stadtwelt (3), Kernwelt (4). Stufe t erlaubt Gebäude bis Stufe t+1.
  // Ausbau ist ein Bauauftrag: kostet Rohstoffe und braucht Einwohner (bei kleinen Welten ein Anteil des Platzes).
  const TIER_MAX = 4;
  const TIERS = {
    2: { ind: 25, ore: 10, crystal: 0, pop: 3, share: 0.4 },
    3: { ind: 110, ore: 45, crystal: 15, pop: 8, share: 0.6 },
    4: { ind: 200, ore: 80, crystal: 40, pop: 14, share: 0.75 },
  };
  const tierCap = t => Math.min(5, (t || 1) + 1);
  const TIER_ROOM = 0.1;      // +10 % Platz je Stufe über Siedlung
  // Kolonieschiff-Ladung: leicht = 1 Mio. Siedler; voll = 2 Mio. Siedler + Startvorrat, aber langsamer
  const COLONY_LOAD = { light: { pop: 1, ore: 0, crystal: 0, speed: 1 }, full: { pop: 2, ore: 60, crystal: 20, speed: 0.7 } };
  // Bodenkampf: Verlust je Runde (Anteil der gegnerischen Stärke), Abschlag ohne Versorgung, Einwohner je Truppe, Ertrag während der Kämpfe
  const GROUND = { lossMin: 0.15, lossMax: 0.55, cutOff: 0.3, popPerTroop: 0.2, prodCut: 0.5 };
  const TRANSIT_TURNS = 3;    // Materiallieferung an Welten ohne Raumhafen
  const PLANET_HIT = 40;      // je so viele Trefferpunkte durch den Schild wird ein Gebäude beschädigt


  // Schwerpunkte: Gebäudestufen im ganzen Reich zählen als Punkte (Gewicht je Stufe); Stufen ab 8/24/50 Punkten.
  // Nur der stärkste Schwerpunkt erreicht Stufe 3, der zweite höchstens 2, alle übrigen höchstens 1.
  // fx: Bonus je Stufe 1..3 (für Spieler und KI gleich)
  const FOCUS_STEPS = [8, 24, 50];
  const FOCUS = {
    war:       { icon: 'shipyard', color: '#e25c5c', w: { shipyard: 1.5, dock: 2, barracks: 1.5, forge: 4 },
                 fx: { warCost: [0.05, 0.1, 0.15], buildSpeed: [0.15, 0.3, 0.45] } },
    science:   { icon: 'lab', color: '#4fd1c5', w: { lab: 1.5, academy: 2, jammer: 2 },
                 fx: { equip: [0.05, 0.1, 0.15], planetDef: [0.1, 0.2, 0.3] } },
    trade:     { icon: 'spaceport', color: '#f0b429', w: { mine: 1, refinery: 1.5, depot: 1, spaceport: 1.5 },
                 fx: { credits: [0.1, 0.2, 0.3], upkeep: [0.1, 0.15, 0.2], trade: [0.25, 0.5, 0.75] } },
    growth:    { icon: 'farm', color: '#7bd15a', w: { farm: 0.75, habitat: 1.5, genelab: 1.5, weather: 2, arcology: 2, beacon: 2 },
                 fx: { growth: [0.1, 0.2, 0.3], morale: [2, 4, 6], militia: [0.1, 0.2, 0.3] } },
    expansion: { icon: 'jumpgate', color: '#b07ef0', w: { radar: 2, jumpgate: 3 }, colony: 3,
                 fx: { range: [0.1, 0.2, 0.3], colonyCost: [0.1, 0.15, 0.2], sensor: [0.1, 0.2, 0.3] } },
  };
  const FOCUS_ORDER = ['war', 'science', 'trade', 'growth', 'expansion'];
  // Welche Strategie welchen Schwerpunkt sucht (KI-Bauvorliebe)
  const STRATEGY_FOCUS = { militarist: 'war', technologist: 'science', industrialist: 'trade', ecologist: 'growth', expansionist: 'expansion' };

  // Befehle vor der Schlacht
  const ORDERS = {
    attack:  { atk: 1.0, taken: 1.0 },
    defend:  { atk: 0.8, taken: 0.75 },
    evade:   { atk: 0.6, taken: 1.0, hideCivil: true },
    breach:  { atk: 1.0, taken: 1.15, planetFirst: true, bomb: 1.4 },
    ram:     { atk: 1.5, taken: 1.4 },
  };
  const ALLOUT = { atk: 1.4, taken: 1.3 };

  // KI-Persönlichkeit: Strategie, Taktik, Haltung
  const TRAITS = {
    strategy: ['industrialist', 'technologist', 'ecologist', 'militarist', 'expansionist'],
    tactics: ['cautious', 'prudent', 'reckless', 'manic'],
    stance: ['peaceful', 'isolationist', 'defensive', 'aggressive', 'xenophobic'],
  };

  // Stärken der Strategien (gleichwertig, aber unterschiedlich; gelten für jedes Volk mit dieser Strategie)
  const PERKS = {
    // Jede Strategie hat eine Stärke und eine Schwäche (negative Werte), für Spieler und KI gleich
    industrialist: { industry: 0.1, growth: -0.15 },
    technologist: { research: 0.1, warCost: -0.1 },
    ecologist: { growth: 0.25, food: 0.1, industry: -0.1 },
    militarist: { warCost: 0.2, troops: 0.25, research: -0.1 },
    expansionist: { colonyCost: 0.3, range: 0.15, food: -0.1 },
  };

  const FORMATIONS = {
    line:   { atk: 1.0, dmgTaken: 1.0 },
    wedge:  { atk: 1.2, dmgTaken: 1.1 },
    pincer: { atk: 1.1, dmgTaken: 1.0, firstRound: 1.3 },
    ring:   { atk: 0.9, dmgTaken: 1.0, civilTaken: 0.5 },
  };
  const PRIORITIES = ['biggest', 'weakest', 'civil', 'defenses'];

  const FACTIONS = [
    { name: 'Vael-Kollektiv', species: 'vael', color: '#4fd1c5', personality: 'scientist', traits: { strategy: 'technologist', tactics: 'prudent', stance: 'defensive' } },
    { name: 'Orrin-Hegemonie', species: 'orrin', color: '#e25c5c', personality: 'aggressive', traits: { strategy: 'militarist', tactics: 'reckless', stance: 'aggressive' } },
    { name: 'Sythari', species: 'sythari', color: '#b07ef0', personality: 'expansive', traits: { strategy: 'expansionist', tactics: 'prudent', stance: 'isolationist' } },
    { name: 'Kordan-Bund', species: 'kordan', color: '#f0b429', personality: 'trader', traits: { strategy: 'industrialist', tactics: 'cautious', stance: 'peaceful' } },
    { name: 'Ixxen-Schwarm', species: 'ixxen', color: '#7bd15a', personality: 'aggressive', traits: { strategy: 'militarist', tactics: 'manic', stance: 'xenophobic' } },
    { name: 'Lumen-Konvent', species: 'lumen', color: '#f78fb3', personality: 'expansive', traits: { strategy: 'ecologist', tactics: 'cautious', stance: 'peaceful' } },
  ];
  const PLAYER_COLORS = ['#4da3ff', '#4fd1c5', '#e25c5c', '#b07ef0', '#f0b429', '#7bd15a', '#f78fb3', '#ff8c42'];

  const SYLLABLES_A = ['Al', 'Ber', 'Cor', 'Dra', 'El', 'Fen', 'Gal', 'Hel', 'Ir', 'Jor', 'Kal', 'Lyr', 'Mor', 'Nex', 'Or', 'Pra', 'Quel', 'Ryn', 'Sol', 'Tar', 'Ul', 'Vor', 'Wen', 'Xan', 'Yr', 'Zet', 'Ae', 'Bel', 'Cyn', 'Dor', 'Esk', 'Ka', 'Mi', 'Nor', 'Ses', 'Th'];
  const SYLLABLES_B = ['a', 'e', 'i', 'o', 'u', 'ae', 'io', 'ar', 'en', 'is', 'on', 'ur'];
  const SYLLABLES_C = ['ra', 'nis', 'tor', 'lon', 'dar', 'mis', 'thos', 'vex', 'ria', 'gon', 'phis', 'nar', 'kesh', 'lia', 'dun', 'sar', 'tis', 'ron', 'vel', 'mar'];

  const MAP_SIZES = {
    small:  { systems: 24, w: 1200, h: 820 },
    medium: { systems: 40, w: 1550, h: 1050 },
    large:  { systems: 64, w: 1950, h: 1320 },
  };

  return {
    PLANET_TYPES, PLANET_TYPE_WEIGHTS, STAR_TYPES, NEUTRON_SHARE, BUILDINGS, BUILDING_ORDER, PROJECTS, MISSILE, TERRAFORM, MAX_SIZE,
    WONDERS, WONDER_FX, PERKS, TECHS, TECH_REQ, DISCOVERY_CHANCE, TECH_BRANCHES, TECH_MAX, techCost, SHIPS, SHIP_ORDER, yardLevel, yardBonus, TIER_MAX, TIERS, tierCap, TIER_ROOM, COLONY_LOAD, GROUND, TRANSIT_TURNS, PLANET_HIT, WING, wingAtk, ORDERS, ALLOUT, TRAITS, FOCUS, FOCUS_STEPS, FOCUS_ORDER, STRATEGY_FOCUS,
    FORMATIONS, PRIORITIES,
    FACTIONS, PLAYER_COLORS, SYLLABLES_A, SYLLABLES_B, SYLLABLES_C, MAP_SIZES,
  };
})();
