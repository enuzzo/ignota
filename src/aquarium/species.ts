// Art-directed adult studies. Linear measurements are in thousandths
// of a model length, including the caudal fin but excluding filaments.
type Zone = 'surface' | 'open' | 'hover' | 'bottom' | 'graze';
type Profile = [mouth: number, brow: number, shoulder: number, back: number, throat: number,
  belly: number, vent: number, stalk: number, halfWidth: number];
type Orbit = [station: number, height: number, radius: number, operculum: number];
type Fins = [dorsalStart: number, dorsalEnd: number, dorsalHeight: number,
  analStart: number, analHeight: number, caudalSpan: number, fork: number, pectoralLength: number];
type Gait = [size: number, cruise: number, tempo: number, lag: number, displacement: number, rowing: number];
function entry(id: string, name: string, common: string, zone: Zone, profile: Profile, orbit: Orbit,
  fins: Fins, gait: Gait, colours: string) {
  const [mouth, brow, shoulder, back, throat, belly, vent, stalk, w] = profile;
  const [ex, ey, radius, hinge] = orbit;
  const [size, cruise, tempo, lag, displacement, rowing] = gait;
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
  const wave = { onset: Math.max(.15,form.hinge-.032),lag,displacement,roll:.05+displacement*.68 };
  return {id,name,common,zone,form,fins,size,cruise,tempo,wave,rowing,colours:colours.split(' ')};
}
export type Species = ReturnType<typeof entry>;

export const freshwater = [
  entry('hatchet','Carnegiella strigata','Pesce accetta','surface',
    [49,76,80,65,89,257,139,32,58],[105,13,41,211],[552,655,114,458,76,125,104,307],[.44,.79,.9,4.65,.145,1.17],'b9ac93 3c3029 f2ddb1'),
  entry('angel','Pterophyllum scalare','Scalare','hover',
    [-22,85,271,221,126,268,199,54,95],[131,34,39,248],[195,718,342,368,322,174,-20,242],[.94,.64,.63,3.19,.082,1.56],'c1c4bf 151d24 f9c765'),
  entry('cory','Gastrodermus pygmaeus','Corydoras pigmeo','bottom',
    [-67,49,136,92,97,108,79,37,94],[139,28,33,239],[306,441,154,592,72,105,67,183],[.32,.77,1.09,5.34,.164,1.21],'b6b8ab 222327 f7eac5'),
  entry('guppy','Poecilia reticulata','Guppy delta','open',
    [27,65,89,61,52,99,52,37,57],[89,18,29,186],[420,571,112,397,51,207,-82,115],[.39,.82,1.04,4.68,.161,1.04],'249acf 10172f ff8128'),
  entry('betta','Betta splendens','Betta mezzaluna','hover',
    [25,86,111,88,66,127,94,55,71],[106,28,31,209],[355,695,136,275,171,231,-107,141],[.56,.58,.71,4.72,.158,1.39],'15509b 041a44 f53840'),
  entry('danio','Danio rerio','Danio zebrato','open',
    [18,59,82,71,54,88,68,36,55],[88,13,29,189],[507,622,99,484,85,113,92,128],[.37,1.21,1.18,5.52,.185,.86],'e1cb89 162960 7cd7eb'),
  entry('rasbora','Trigonostigma heteromorpha','Rasbora arlecchino','open',
    [-5,82,141,103,83,132,97,34,66],[97,16,35,197],[404,523,141,549,69,134,122,146],[.385,1,.97,4.73,.161,.87],'e8a16a 14152b e84821'),
  entry('barb','Puntigrus tetrazona','Barbo tigre','open',
    [-14,97,186,147,101,168,131,48,85],[113,24,39,216],[394,548,141,576,91,151,104,142],[.51,1.13,1.16,4.72,.17,1.06],'ecab54 171c21 f94f23'),
  entry('molly','Poecilia sphenops','Molly nero','open',
    [34,99,148,133,83,158,114,75,95],[112,44,34,229],[428,635,134,443,84,138,-45,167],[.65,.92,.83,4.33,.16,1.16],'232936 080c15 6586a1'),
  entry('platy','Xiphophorus maculatus','Platy corallo','open',
    [24,99,162,132,81,172,111,66,92],[103,31,34,199],[411,568,131,478,88,136,-44,158],[.48,.94,.91,4.15,.156,1.13],'ff7829 2f1917 ffd04b'),
  entry('sword','Xiphophorus hellerii','Portaspada','open',
    [23,75,111,93,62,107,79,49,69],[93,27,28,193],[365,567,99,424,52,109,-12,136],[.64,1.07,.87,4.76,.158,.94],'9aab66 9d3925 ffc62f'),
  entry('honey','Trichogaster chuna','Gourami miele','hover',
    [19,112,198,166,102,182,167,59,87],[117,45,39,218],[306,717,96,243,84,119,-38,169],[.49,.62,.68,3.93,.107,1.58],'ef9023 19293a ffea68'),
  entry('discus','Symphysodon aequifasciatus','Discus','hover',
    [-19,145,325,301,176,335,282,63,109],[146,55,45,265],[202,763,86,352,85,155,-34,208],[.99,.56,.6,3.4,.064,1.68],'df692c 343b4a 64d7d0'),
  entry('ram','Mikrogeophagus ramirezi','Ramirezi','hover',
    [-21,98,185,161,113,179,148,66,88],[129,36,41,239],[209,741,121,491,95,143,-23,181],[.55,.78,.87,4.01,.117,1.33],'efac3e 191c24 36dcff'),
  entry('loach','Chromobotia macracanthus','Botia pagliaccio','bottom',
    [-59,55,146,114,102,124,96,43,82],[137,33,28,237],[428,577,119,596,82,167,113,159],[.76,.96,.91,5.5,.191,.97],'f9aa3d 191721 ff5129'),
  entry('bristle','Ancistrus cirrhosus','Ancistrus','graze',
    [-66,23,103,78,82,84,73,39,131],[191,48,25,286],[284,602,176,579,56,129,56,244],[.74,.55,.69,5.74,.19,1.23],'5b493b 201e21 d8b379'),
  entry('oto','Otocinclus vittatus','Otocinclus','graze',
    [-48,45,97,61,73,78,64,31,78],[137,24,28,213],[337,482,112,542,65,104,72,167],[.37,.78,.98,5.61,.178,1.16],'a49872 202120 e5ddc6'),
  entry('boesemani','Melanotaenia boesemani','Arcobaleno di Boeseman','open',
    [11,85,183,155,101,179,134,45,83],[109,21,31,211],[355,718,106,398,88,133,71,167],[.69,1.06,.86,4.24,.148,.95],'3d73be 243056 fca327'),
];

export const marine = [
  entry('clown','Amphiprion ocellaris','Pesce pagliaccio','hover',
    [5,107,188,147,105,178,134,61,98],[127,44,35,239],[231,711,92,507,76,128,-41,194],[.64,.75,1.12,4.54,.162,1.3],'fc6612 181619 fff8ed'),
  entry('regal','Paracanthurus hepatus','Chirurgo blu','open',
    [-33,87,215,174,119,196,158,43,78],[131,37,27,232],[199,753,73,386,66,175,87,183],[.89,1.14,.79,3.86,.118,1.47],'254ee8 08132b ffd819'),
  entry('yellow','Zebrasoma flavescens','Chirurgo giallo','open',
    [-64,56,242,206,102,234,189,43,71],[187,72,31,252],[205,729,131,338,129,151,35,194],[.8,.94,.86,3.9,.116,1.52],'ffcf00 d47c0e fff250'),
  entry('chromis','Chromis viridis','Chromis verde','open',
    [-4,99,159,129,87,151,124,39,79],[114,24,36,224],[237,687,68,501,64,149,139,144],[.44,1.02,1.03,4.71,.164,1.17],'55c7be 256ca4 c4fff3'),
  entry('gramma','Gramma loreto','Gramma reale','hover',
    [24,84,114,96,82,123,94,45,65],[103,22,32,212],[229,733,69,505,62,117,-15,152],[.48,.78,.96,4.66,.144,1.26],'9027d3 1c172e ffd61e'),
  entry('banggai','Pterapogon kauderni','Cardinale di Banggai','hover',
    [2,105,169,126,105,172,123,48,84],[128,26,52,242],[261,632,219,421,148,211,168,147],[.56,.54,.7,3.97,.096,1.58],'dedfce 12151c ffffff'),
  entry('fire','Nemateleotris magnifica','Pesce fuoco','hover',
    [32,59,74,59,44,73,59,33,51],[94,18,27,179],[212,745,82,384,68,96,22,164],[.51,.8,.94,5.29,.181,1.29],'fdf0e0 902744 f34918'),
  entry('cleaner','Labroides dimidiatus','Labride pulitore','open',
    [3,56,78,63,49,77,64,39,45],[84,12,19,169],[215,744,38,449,33,82,-15,125],[.56,1.06,.87,5.78,.177,1.47],'f9eed5 0c1421 2f9bed'),
  entry('sixline','Pseudocheilinus hexataenia','Labride sei linee','open',
    [-1,75,142,125,88,132,104,49,74],[108,25,31,206],[204,743,62,468,59,99,-24,157],[.47,1.07,1.02,4.39,.112,1.62],'534baf 242342 f89028'),
  entry('damsel','Chrysiptera parasema','Damigella coda gialla','open',
    [-5,99,173,131,96,156,112,51,78],[124,32,38,223],[246,704,78,469,73,123,51,155],[.45,1.02,1.04,4.43,.14,1.25],'154be6 081859 ffcd16'),
  entry('purple','Zebrasoma xanthurum','Chirurgo viola','open',
    [-56,71,232,201,119,212,183,46,79],[173,69,31,248],[203,738,126,345,116,148,43,189],[.83,.99,.84,3.97,.121,1.46],'5739a9 171444 ffd024'),
  entry('mandarin','Synchiropus splendidus','Pesce mandarino','bottom',
    [-41,89,126,77,91,107,77,42,119],[128,69,41,251],[266,682,151,441,76,124,-64,238],[.53,.58,.77,5.25,.133,1.77],'19b9bc 071c37 e75e19'),
];

export function strain(query: URLSearchParams) {
  if (query.has('alien')) return;
  const list = query.get('scape') === 'reef' ? marine : freshwater;
  return list.find(f=>f.id===query.get('species'));
}

// The stock order is also the draw order. Slots 0, 3 and 5 remain
// the first representatives of the original three freshwater groups.
const roster = {
  iwagumi:['danio','oto','honey'],
  ryuboku:['hatchet','cory','angel'],
  sanzon:['rasbora','cory','ram'],
  reef:['chromis','damsel','banggai','clown','fire','yellow'],
};
export function communityStock(layout:keyof typeof roster) {
  const list=layout==='reef'?marine:freshwater;
  return roster[layout].map(id=>list.find(model=>model.id===id)!);
}
export const defaultCount = { iwagumi:96, ryuboku:84, sanzon:72, reef:90 } as const;
