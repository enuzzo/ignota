import { gaitOf } from './gaits';
import type { Population } from './population';
import { measure, plateOf } from './specimen';

// Art-directed adult studies. Linear measurements are in thousandths
// of a model length, including the caudal fin but excluding filaments.
type Zone = 'surface' | 'open' | 'hover' | 'bottom' | 'graze';
type Profile = [mouth: number, brow: number, shoulder: number, back: number, throat: number,
  belly: number, vent: number, stalk: number, halfWidth: number];
type Orbit = [station: number, height: number, radius: number, operculum: number];
type Fins = [dorsalStart: number, dorsalEnd: number, dorsalHeight: number,
  analStart: number, analHeight: number, caudalSpan: number, fork: number, pectoralLength: number];
function entry(id: string, name: string, common: string, zone: Zone, profile: Profile, orbit: Orbit, fins: Fins) {
  const [mouth, brow, shoulder, back, throat, belly, vent, stalk, w] = profile;
  const [ex, ey, radius, hinge] = orbit;
  const broad = zone === 'graze' || id === 'cory' || id === 'mandarin';
  const form = {
    upper: [mouth,mouth*.68+brow*.32,mouth*.36+brow*.64,brow,brow*.6+shoulder*.4,
      shoulder*.93,shoulder,shoulder*.57+back*.43,back,back*.55+stalk*.45,stalk*1.09,stalk,stalk*.68],
    lower: [mouth,mouth*.66-throat*.34,mouth*.31-throat*.69,-throat,-throat*.43-belly*.57,
      -belly*.97,-belly,-belly*.64-vent*.36,-vent,-vent*.51-stalk*.49,-stalk*1.1,-stalk,-stalk*.65],
    girth: (broad ? [0,.32,.56,.85,.97,1,.94,.8,.53,.33,.2,.15,.05]
      : [0,.18,.39,.63,.81,.94,1,.94,.74,.44,.28,.18,.06]).map(v=>w*v),
    eye: [ex/1000,ey/1000,radius/1000], hinge: hinge/1000,
  };
  const plate = plateOf(id);
  return {id,name,common,zone,form:plate ? measure(plate,form.girth) : form,fins,...gaitOf(id,form.hinge)};
}
/** `plate` names the picture an animal is cast from, when it is not the first of its species. */
export type Species = ReturnType<typeof entry> & { plate?: string };

export const freshwater = [
  entry('hatchet','Carnegiella strigata','Pesce accetta','surface',
    [49,76,80,65,89,257,139,32,58],[105,13,41,211],[552,655,114,458,76,125,104,307]),
  entry('angel','Pterophyllum scalare','Scalare','hover',
    [-22,85,271,221,126,268,199,54,95],[131,34,39,248],[195,718,342,368,322,174,-20,242]),
  entry('cory','Gastrodermus pygmaeus','Corydoras pigmeo','bottom',
    [-67,49,136,92,97,108,79,37,94],[139,28,33,239],[306,441,154,592,72,105,67,183]),
  entry('guppy','Poecilia reticulata','Guppy delta','open',
    [27,65,89,61,52,99,52,37,57],[89,18,29,186],[420,571,112,397,51,207,-82,115]),
  entry('betta','Betta splendens','Betta mezzaluna','hover',
    [25,86,111,88,66,127,94,55,71],[106,28,31,209],[355,695,136,275,171,231,-107,141]),
  entry('danio','Danio rerio','Danio zebrato','open',
    [18,59,82,71,54,88,68,36,55],[88,13,29,189],[507,622,99,484,85,113,92,128]),
  entry('rasbora','Trigonostigma heteromorpha','Rasbora arlecchino','open',
    [-5,82,141,103,83,132,97,34,66],[97,16,35,197],[404,523,141,549,69,134,122,146]),
  entry('barb','Puntigrus tetrazona','Barbo tigre','open',
    [-14,97,186,147,101,168,131,48,85],[113,24,39,216],[394,548,141,576,91,151,104,142]),
  entry('molly','Poecilia sphenops','Molly nero','open',
    [34,99,148,133,83,158,114,75,95],[112,44,34,229],[428,635,134,443,84,138,-45,167]),
  entry('platy','Xiphophorus maculatus','Platy corallo','open',
    [24,99,162,132,81,172,111,66,92],[103,31,34,199],[411,568,131,478,88,136,-44,158]),
  entry('sword','Xiphophorus hellerii','Portaspada','open',
    [23,75,111,93,62,107,79,49,69],[93,27,28,193],[365,567,99,424,52,109,-12,136]),
  entry('honey','Trichogaster chuna','Gourami miele','hover',
    [19,112,198,166,102,182,167,59,87],[117,45,39,218],[306,717,96,243,84,119,-38,169]),
  entry('discus','Symphysodon aequifasciatus','Discus','hover',
    [-19,145,325,301,176,335,282,63,109],[146,55,45,265],[202,763,86,352,85,155,-34,208]),
  entry('ram','Mikrogeophagus ramirezi','Ramirezi','hover',
    [-21,98,185,161,113,179,148,66,88],[129,36,41,239],[209,741,121,491,95,143,-23,181]),
  entry('loach','Chromobotia macracanthus','Botia pagliaccio','bottom',
    [-59,55,146,114,102,124,96,43,82],[137,33,28,237],[428,577,119,596,82,167,113,159]),
  entry('bristle','Ancistrus cirrhosus','Ancistrus','graze',
    [-66,23,103,78,82,84,73,39,131],[191,48,25,286],[284,602,176,579,56,129,56,244]),
  entry('oto','Otocinclus vittatus','Otocinclus','graze',
    [-48,45,97,61,73,78,64,31,78],[137,24,28,213],[337,482,112,542,65,104,72,167]),
  entry('boesemani','Melanotaenia boesemani','Arcobaleno di Boeseman','open',
    [11,85,183,155,101,179,134,45,83],[109,21,31,211],[355,718,106,398,88,133,71,167]),
  entry('kuhli','Pangio kuhlii','Cobite kuhli','bottom',
    [-13,24,34,35,34,38,35,29,33],[31,8,13,95],[655,711,41,762,32,76,-12,55]),
  entry('pearl','Trichopodus leerii','Gurami perla','hover',
    [6,96,130,118,111,161,128,48,76],[86,18,29,156],[362,592,142,242,168,181,71,150]),
  entry('killi','Aphyosemion australe','Killi capo Lopez','surface',
    [9,48,57,51,56,76,71,46,58],[77,18,27,183],[539,657,98,512,94,151,38,130]),
  entry('apisto','Apistogramma cacatuoides','Ciclide cacatua','bottom',
    [-24,81,120,118,97,126,109,51,81],[99,26,32,252],[212,719,231,492,117,148,57,170]),
  entry('twig','Farlowella vittata','Pesce ramoscello','graze',
    [1,8,17,14,9,21,17,8,27],[138,3,9,187],[358,424,119,365,102,39,58,75]),
  entry('congo','Phenacogrammus interruptus','Tetra del Congo','open',
    [-8,72,129,115,81,120,96,41,69],[72,11,31,176],[356,538,177,468,134,152,83,170]),
  entry('galaxy','Danio margaritatus','Galassia','open',
    [-9,69,93,78,76,97,81,57,61],[77,11,34,205],[439,549,101,537,83,157,64,150]),
];

export const marine = [
  entry('clown','Amphiprion ocellaris','Pesce pagliaccio','hover',
    [5,107,188,147,105,178,134,61,98],[127,44,35,239],[231,711,92,507,76,128,-41,194]),
  entry('regal','Paracanthurus hepatus','Chirurgo blu','open',
    [-33,87,215,174,119,196,158,43,78],[131,37,27,232],[199,753,73,386,66,175,87,183]),
  entry('yellow','Zebrasoma flavescens','Chirurgo giallo','open',
    [-64,56,242,206,102,234,189,43,71],[187,72,31,252],[205,729,131,338,129,151,35,194]),
  entry('chromis','Chromis viridis','Chromis verde','open',
    [-4,99,159,129,87,151,124,39,79],[114,24,36,224],[237,687,68,501,64,149,139,144]),
  entry('gramma','Gramma loreto','Gramma reale','hover',
    [24,84,114,96,82,123,94,45,65],[103,22,32,212],[229,733,69,505,62,117,-15,152]),
  entry('banggai','Pterapogon kauderni','Cardinale di Banggai','hover',
    [2,105,169,126,105,172,123,48,84],[128,26,52,242],[261,632,219,421,148,211,168,147]),
  entry('fire','Nemateleotris magnifica','Pesce fuoco','hover',
    [32,59,74,59,44,73,59,33,51],[94,18,27,179],[212,745,82,384,68,96,22,164]),
  entry('cleaner','Labroides dimidiatus','Labride pulitore','open',
    [3,56,78,63,49,77,64,39,45],[84,12,19,169],[215,744,38,449,33,82,-15,125]),
  entry('sixline','Pseudocheilinus hexataenia','Labride sei linee','open',
    [-1,75,142,125,88,132,104,49,74],[108,25,31,206],[204,743,62,468,59,99,-24,157]),
  entry('damsel','Chrysiptera parasema','Damigella coda gialla','open',
    [-5,99,173,131,96,156,112,51,78],[124,32,38,223],[246,704,78,469,73,123,51,155]),
  entry('purple','Zebrasoma xanthurum','Chirurgo viola','open',
    [-56,71,232,201,119,212,183,46,79],[173,69,31,248],[203,738,126,345,116,148,43,189]),
  entry('mandarin','Synchiropus splendidus','Pesce mandarino','bottom',
    [-41,89,126,77,91,107,77,42,119],[128,69,41,251],[266,682,151,441,76,124,-64,238]),
  entry('flame','Centropyge loricula','Angelo fiamma','hover',
    [-28,90,192,182,136,154,129,58,87],[98,38,33,228],[209,784,97,506,104,151,-19,200]),
  entry('copper','Chelmon rostratus','Farfalla rostrata','hover',
    [2,62,213,196,87,171,155,38,59],[231,55,25,299],[331,776,102,538,99,142,-22,150]),
  entry('goby','Cryptocentrus cinctus','Ghiozzo giallo','bottom',
    [11,68,61,52,63,74,69,49,74],[88,71,26,222],[251,748,116,433,74,136,-26,200]),
  entry('fairy','Cirrhilabrus solorensis','Labride fatato','open',
    [3,67,109,99,79,103,91,52,70],[77,19,24,179],[189,716,94,441,88,149,-21,160]),
  entry('anthias','Pseudanthias squamipinnis','Anthias','open',
    [2,99,144,129,96,121,96,46,76],[83,26,37,225],[198,682,109,491,102,164,112,200]),
  // The Mediterranean cliff.
  entry('castagnola','Chromis chromis','Castagnola','open',
    [2,104,172,140,98,166,132,43,82],[112,28,38,230],[240,690,82,500,78,176,150,160]),
  entry('barbier','Anthias anthias','Castagnola rossa','open',
    [0,101,152,132,98,132,102,47,78],[88,27,38,228],[205,684,112,492,104,170,120,180]),
  entry('julis','Coris julis','Donzella','open',
    [2,52,74,68,50,74,66,37,48],[92,12,20,200],[215,752,46,470,38,80,8,120]),
  // The masters' reefs: docs/library/reef-masters.md.
  entry('gem','Zebrasoma gemmatum','Chirurgo gemma','open',
    [-56,71,232,201,119,212,183,46,78],[173,69,31,248],[203,738,126,345,116,148,30,189]),
  entry('conspic','Chaetodontoplus conspicillatus','Angelo cospicuo','hover',
    [-20,100,205,205,130,190,185,66,92],[120,30,30,240],[230,790,90,520,85,140,-20,190]),
  entry('daedalma','Chaetodon daedalma','Farfalla ferro battuto','hover',
    [-10,95,245,235,130,215,200,55,66],[125,35,32,235],[250,780,90,560,85,130,-10,170]),
  entry('powder','Acanthurus leucosternon','Chirurgo polvere blu','open',
    [-60,110,225,200,140,200,175,42,76],[125,60,30,220],[215,770,75,400,70,170,60,190]),
  entry('femina','Anampses femininus','Labride femminile','open',
    [0,80,115,108,80,115,100,60,56],[95,16,18,210],[230,770,45,480,42,100,-5,130]),
  entry('goldflake','Apolemichthys xanthopunctatus','Angelo fiocchi d’oro','hover',
    [-20,110,215,205,140,200,180,62,90],[120,34,30,240],[240,780,95,520,95,140,-15,180]),
  entry('leopard','Macropharyngodon ornatus','Labride leopardo','bottom',
    [0,95,150,138,95,145,122,65,66],[110,25,24,230],[230,760,55,480,50,110,-10,140]),
  entry('bartlett','Pseudanthias bartlettorum','Anthias di Bartlett','open',
    [0,85,130,115,85,120,95,42,68],[85,20,33,220],[210,700,80,490,80,170,130,180]),
  entry('threadfin','Zoramia leptacantha','Cardinale filamentoso','hover',
    [-10,100,150,125,110,150,115,42,62],[115,25,52,240],[290,660,130,480,110,150,80,150]),
  entry('redbar','Pseudanthias rubrizonatus','Anthias barra rossa','open',
    [0,95,140,122,95,130,102,46,74],[85,25,34,225],[205,700,85,490,85,165,90,190]),
  entry('snapper','Symphorichthys spilurus','Lutiano dai filamenti','bottom',
    [-50,120,190,160,120,165,130,52,88],[130,40,30,250],[260,760,110,520,90,180,80,210]),
];

// Lines fixed by breeders: one species, one shoal, another livery and another tail.
const bred: Record<string, string[]> = {
  guppy:['guppyred','guppyemerald','guppymoscow','guppylace','guppyjapan','guppyplatinum','guppytuxedo'],
};
const families = new Map<string, Species[]>();
/** Every line of a species, the first being the species as listed. */
export function linesOf(model: Species): Species[] {
  let lines = families.get(model.id);
  if (!lines) families.set(model.id, lines = [model, ...(bred[model.id] ?? []).filter(plateOf).map((plate) =>
    ({ ...model, plate, form: measure(plateOf(plate)!, model.form.girth) }))]);
  return lines;
}

export function strain(query: URLSearchParams) {
  if (query.has('alien')) return;
  const list = query.get('scape') === 'reef' ? marine : freshwater;
  return list.find(f=>f.id===query.get('species'));
}

/** Fish in an Ignota tank until somebody chooses. */
export const defaultCount = { iwagumi:96, ryuboku:84, sanzon:72, reef:90, galene:0 } as const;

/** Who lives in each tank when nobody has chosen. Sizes, levels and shapes differ on purpose. */
export const communities: Record<'iwagumi' | 'ryuboku' | 'sanzon' | 'reef', Population> = {
  iwagumi:{cardinal:64,danio:20,boesemani:8,guppy:24,platy:8,sword:6,molly:4,loach:5,oto:6},
  ryuboku:{rummy:44,hatchet:12,angel:5,discus:4,cory:10,apisto:3,bristle:2,twig:2,oto:6},
  sanzon:{ember:40,rasbora:16,galaxy:24,congo:9,pearl:4,killi:5,ram:3,kuhli:8},
  reef:{chromis:26,anthias:22,damsel:8,banggai:6,clown:4,fire:3,yellow:3,regal:2,purple:1,gramma:2,
    cleaner:2,sixline:1,fairy:3,flame:1,copper:1,mandarin:2,goby:2},
};

/** The same company, larger or smaller. While there is room every species keeps one fish. */
export function fit(population: Population, total: number): Population {
  const all = Object.entries(population), sum = all.reduce((n, [, k]) => n + k, 0) || 1;
  const goal = Math.max(0, Math.min(300, Math.floor(total)));
  const shares = all.map(([id, k]) => {
    const exact = k * goal / sum, n = Math.max(goal >= all.length ? 1 : 0, Math.floor(exact));
    return { id, n, short: exact - n };
  });
  let left = goal - shares.reduce((n, s) => n + s.n, 0);
  while (left) {
    const step = Math.sign(left);
    const next = shares.reduce((a, b) => (b.short - a.short) * step > 0 ? b : a);
    next.n += step; next.short -= step; left -= step;
  }
  return Object.fromEntries(shares.filter(s => s.n > 0).map(s => [s.id, s.n]));
}

// How many come with one tap, and how many of them a tank can bear.
const company: Record<string, [portion: number, most: number]> = {
  cardinal:[12,200],rummy:[12,200],ember:[12,200],danio:[8,80],rasbora:[8,80],galaxy:[8,80],guppy:[8,64],
  hatchet:[6,40],barb:[6,40],platy:[4,40],molly:[4,24],sword:[4,24],congo:[5,24],boesemani:[5,20],
  cory:[6,40],kuhli:[5,30],loach:[3,12],oto:[4,30],bristle:[1,5],twig:[1,5],
  honey:[2,12],pearl:[2,8],killi:[2,16],apisto:[2,8],ram:[2,12],angel:[2,8],discus:[2,8],betta:[1,1],
  chromis:[8,80],anthias:[8,60],damsel:[4,30],banggai:[3,20],clown:[2,10],fire:[2,10],gramma:[1,6],
  goby:[1,6],mandarin:[1,4],cleaner:[1,6],sixline:[1,4],fairy:[2,12],yellow:[1,8],regal:[1,6],purple:[1,3],
  flame:[1,3],copper:[1,3],castagnola:[8,80],barbier:[6,40],julis:[1,8],
  gem:[1,3],conspic:[1,3],daedalma:[2,4],powder:[1,3],femina:[1,6],goldflake:[1,3],leopard:[1,5],
  bartlett:[7,60],threadfin:[10,80],redbar:[6,40],snapper:[1,3],
};
export function groupOf(id: string) {
  const [portion, most] = company[id] ?? [6, 60];
  return { portion, most };
}
