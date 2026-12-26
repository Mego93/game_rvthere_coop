import { CHARACTER_IDS, CHARACTER_NAMES, PLAYER_COLOURS } from '@lodgy/shared';

// What the walls say, in order: the six friends, who made the game, and everyone whose work is in it. The licences stay in CREDITS.md.

export interface CreditPanel {
  title: string;
  lines: readonly { text: string; colour?: string }[];
}

const PER_PANEL = 8;

// The authors of the models, as CREDITS.md names them.
const MODELLERS: readonly string[] = [
  'Merc_TV', 'Libau Media', 'lionsharp', 'longtail', 'bilgehan.korkmaz', 'not_lonely', 'perz_scans', 'PlantCatalog', 'depro777ru', 'WireframeArt', 'gilles.schaeck',
  'KillTheSaint', 'zbrojmistrz', 'Colin.Greenall', 'The_Structure_World', 'Nicholas01', 'Luissantos2', 'evolveduk', 'evseevdaniil0011', 'martin.topolski',
  'abazibiz', 'Марк', 'Ruslan Koschey', 'SoapyCanine', 'Avramania', 'ehsan.avard', 'qb', '4mecharmi', 'NORBERTO-3D', 'Zafflex', 'Gibbonsoft', 'mira9', 'PT34',
  'SimplePolygon', 'Lucas Philippe', 'milkmanfromhell', 'jjmax30', 'DJMaesen', 'effacestudios', 'SuperMopsek', 'Ecler', 'OverLord', 'Diamonddogkz', 'Exactly',
  'Alexander Kurmanin', 'Andriy Shekh', 'Wersaus33', 'Avgust9', 'Bart Huylebroeck', 'Henry VIII', 'own.guest', 'nerk2184', 'sillypyxl', 'DKDTheGreat1', 'Ankledot',
  'senthil123', 'rodestrela', 'Harold.Llanos', 'ktarsis', 'Vagabondare', 'burunduk', 'Pixel-bit', 'germydan', 'paulekins2007', 'daedalJS', 'Gerhald', 'omarme37',
  'Oussama Laabidate', 'Geraldo Pratama Wahyu Teddy', 'iDamian', 'arlinetjandra', 'Olli_one', 'menX1151', 'kozlovchik', 'rocz3d', 'sousinho', 'luca3d', 'Its_Bucks',
  'FameProductions', 'Sebastian.Hamish.Webster', 'pinokio21', 'rodrigogelmi', 'ar.jethin', 'yadrogames', 'yorre.detavernier', 'noears6', 'kapookkt', 'ellisfossett504',
  'Mentailst', 'milionna', 'TSB3DMODELS', 'aeroux', 'scailman', 'fdgasd7', 'anDDDres', 'jetsu', 'tikoavp', 'patrick.young', 'kirsel91', 'ROGUEENGINEER', 'Ellemieke25',
  'Ingenuitee', 'ahmagh2e', 'lowpolyartwork', 'algiersthewhite', 'fr0m_1ns1d3', 'castleonsandYT', 'ellisrb', 'bumstrum', 'strielecki', 'sergeilihandristov',
  'Xlay3D', 'Smokahontas', 'marcin_malcherek', 'sauti', 'meerschaumdigital', 'topfrank2013', 'alekswistle12', 'zhmyhers', 'grapxly', 'shooter24994', 'AleixoAlonso',
  'Digital_MHC', 'wagnerlima07', 'hippostance', 'buresin.eduard', 'Mraz3D', 'andrej.grave', 'TampaJoey', 'thethieme', 'marcoZakaria', 'ChubbyPanda', 'rivetech',
  'caboose3d', 'OfekDavid', 'MaX3Dd', 'ptl.king', 'MH...', '3dworldvibes', 'Bonvikt', 'mana5677', 'apariciosilva3D', 'Draft_Mach', 'Eleanie', 'clockworkcreations',
  'E.A.Cornell', 'victorberdugo1', 'mustafasahinfb', 'n-malmberg', 'Lionsharp Studios', 'Serial Designation N-0X0010010', 'Thcyrax', 'Orzechu', 'Agor_2012',
  'ramanrafiq', 'herda', 'zachiar', 'lilyjoyhanna', 'albentan2012', 'CGDELUXE', 'richardsp8.2', 'patrickmatthew', 'zeroual.elmehdi', 'MeroJin', 'borcore',
  'alekseimoskvin1', 'elenakozlova479', 'conkin', 'maestronoov', 'halilkantarci', 'irs1182', 'yanix', 'medbunz', 'twilightfox', 'chris_models', 'MelaSoliToll',
  'li82545683', 'Lexyc16', 'kurojishi', 'katmeister', '333DDD-oficial', 'comrade1280', 'jamiemcfarlane', 'tina.hill', 'thisisruslan', 'richterbelmont26', 'Vyacheslav_SD',
  'RafalTlalka', 'sergeyzhizhikin', 'netinfonour', 'ie-niels', 'ouadierifi', 'ShiroKuro_.', 'theoreticalmodeling', 'yenvydinh2295', 'S.Stecca1', 'MateenOsa',
  'Sky_Hunter', 'alex.yefremov', 'mismeirart', 'nicode', '3DCraftsman', 'Helyeouka', 'morrrtu1o', 'doomsentinel', 'jeffkolada', 'jafar200620', 'AyoubBani',
  'meshbounty', 'rigsters', 'araon', 'maxipub', 'Zack_Hawley',
];

const panels = (title: string, names: readonly string[]): CreditPanel[] =>
  Array.from({ length: Math.ceil(names.length / PER_PANEL) }, (_, i) => ({ title, lines: names.slice(i * PER_PANEL, (i + 1) * PER_PANEL).map((text) => ({ text })) }));

export const CREDIT_PANELS: readonly CreditPanel[] = [
  { title: 'Six friends', lines: CHARACTER_IDS.map((id, i) => ({ text: CHARACTER_NAMES[id], colour: PLAYER_COLOURS[i]! })) },
  // The owner confirms the names to put here.
  { title: 'Made by', lines: [{ text: 'the friends, for the friends' }] },
  ...panels('Made with', ['Three.js', 'Rapier', 'Vite', 'TypeScript', 'Node.js', 'MakeHuman', 'Claude Code']),
  ...panels('Models', MODELLERS),
  ...panels('Figures', ['Data Collection AB', 'Joel Palmius', 'Jonas Hauquier', 'Margaret Toigo', 'Elvaerwyn', 'culturalibre', 'RehmanPolanski', 'aethelraed', 'mindfront', 'wdg', 'Quaternius']),
  ...panels('Textures and skies', ['Rob Tuytel', 'Rico Cilliers', 'Greg Zaal', 'Jarod Guest', 'Poly Haven']),
  ...panels('Fonts', ['Hubert & Fischer', 'Meir Sadan', 'Rasmus Andersson', 'Noto Project Authors']),
  ...panels('Sounds', ['Kenney', 'bart', 'domasx2', 'BMacZero', 'Ylmir']),
  { title: 'Thank you', lines: [{ text: 'for playing' }, { text: 'and for the trip' }] },
];

export function creditAt(slot: number): CreditPanel {
  return CREDIT_PANELS[((Math.floor(slot) % CREDIT_PANELS.length) + CREDIT_PANELS.length) % CREDIT_PANELS.length]!;
}
