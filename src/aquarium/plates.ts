import { freshwater, marine } from './species';
import type { Layout } from './catalog';
import type { Kind } from './grazers/walk';
import type { Tetra } from './anatomy';

export const titles: Record<Layout,string> = {iwagumi:'Iwagumi', ryuboku:'Ryuboku', sanzon:'Sanzon', reef:'Corallium'};
export const fishNames: Record<Tetra,string> = {
  cardinal:'Paracheirodon axelrodi',
  rummy:'Petitella bleheri',
  ember:'Hyphessobrycon amandae',
};
export const sections = {
  flora:['Plants','Piante'],
  algae:['Algae','Alghe'],
  bed:['Materials','Materiali'],
  fish:['Fish','Pesci'],
  fauna:['Invertebrates','Invertebrati'],
  coral:['Corals','Coralli']
} as const;
export type Section=keyof typeof sections;
export type Station = [x:number,y:number,z:number,span:number];
export interface Plate {
  id:string;
  layout:Layout;
  section:Section;
  name:string;
  detail:[string,string];
  at?:Station;
  angle?:[yaw:number,pitch:number];
  micro?:Kind;
  species?:string;
}

// These are optical targets in tank coordinates. The same stations drive
// the index, the automatic tour, share links and the photographs.
export const plates:Plate[] = [
  {id:'mini', layout:'sanzon', section:'flora',name:"Eleocharis pusilla 'Mini'",detail:['Dwarf hairgrass','Prato basso'],at:[-.89,-1.74,.96,.76]},
  {id:'monte-carlo',layout:'ryuboku',section:'flora',name:"Micranthemum tweediei 'Monte Carlo'",detail:['Creeping carpet','Tappeto strisciante'],at:[-3.126,-2.23,1.93,.309],angle:[.105,.748]},
  {id:'vivipara',layout:'iwagumi',section:'flora',name:'Eleocharis vivipara',detail:['Umbrella hairgrass','Fondo alto'],at:[-4.73,-.45,-1.79,1.36]},
  {id:'riccia',layout:'iwagumi',section:'flora',name:'Riccia fluitans',detail:['Liverwort','Epatica'],at:[-3.86,-1.336,.659,.52]},
  {id:'taxiphyllum',layout:'ryuboku',section:'flora',name:'Taxiphyllum barbieri',detail:['Java moss','Muschio di Giava'],at:[-.599,1.044,-.54,.628]},
  {id:'trident',layout:'ryuboku',section:'flora',name:"Microsorum pteropus 'Trident'",detail:['Java fern','Felce di Giava'],at:[-2.39,.476,-.39,1.085]},
  {id:'petite',layout:'ryuboku',section:'flora',name:"Anubias barteri 'Petite'",detail:['Rhizome','Rizoma'],at:[-2.528,-.737,.809,.598]},
  {id:'wendtii',layout:'ryuboku',section:'flora',name:"Cryptocoryne wendtii 'Tropica'",detail:['Rosette','Rosetta'],at:[-2.8,-1.584,1.18,.769]},
  {id:'rotala',layout:'ryuboku',section:'flora',name:"Rotala rotundifolia 'H’ra'",detail:['Stem','Fusto'],at:[-3.347,1.318,-1.761,1.194]},
  {id:'periphyton',layout:'iwagumi',section:'algae',name:'Periphyton',detail:['Green spots','Patina verde'],at:[-2.835,-.674,.403,.492]},
  {id:'ryuoh',layout:'iwagumi',section:'bed',name:'Ryuoh',detail:['Veined stone','Pietra venata'],at:[-2.359,.057,.21,1.863]},
  {id:'hakkai',layout:'sanzon',section:'bed',name:'Hakkai',detail:['Water-worn stone','Pietra levigata'],at:[2.42,-.007,.136,2.78]},
  {id:'root',layout:'ryuboku',section:'bed',name:'Ryuboku',detail:['Driftwood','Legno sommerso'],at:[-1.44,.325,-.215,1.567]},
  {id:'aquasoil',layout:'sanzon',section:'bed',name:'Aqua Soil',detail:['Granular substrate','Fondo granulare'],at:[-1.847,-2.407,2.499,.51]},
  {id:'quartz',layout:'ryuboku',section:'bed',name:'SiO₂',detail:['Quartz sand','Sabbia di quarzo'],at:[1.475,-2.16,.569,.321],angle:[-.29,.407]},
  {id:'cardinal',layout:'iwagumi',section:'fish',name:fishNames.cardinal,detail:['Cardinal tetra','Cardinale']},
  {id:'rummy',layout:'ryuboku',section:'fish',name:fishNames.rummy,detail:['Firehead tetra','Tetra testa rossa']},
  {id:'ember',layout:'sanzon',section:'fish',name:fishNames.ember,detail:['Ember tetra','Tetra ambrato']},
  ...[...freshwater,...marine].map((f):Plate=>({
    id:'species-'+f.id, species:f.id, layout:marine.includes(f)?'reef':'ryuboku', section:'fish',name:f.name,
    detail: [marine.includes(f)?'Marine':'Freshwater',f.common],
  })),
  {id:'crystal-red',layout:'ryuboku',section:'fauna',name:"Caridina 'Crystal Red'",detail:['Bee shrimp','Gamberetto ape'],micro:'shrimp'},
  {id:'planorbella',layout:'ryuboku',section:'fauna',name:'Planorbella duryi',detail:['Ramshorn snail','Chiocciola d’acqua dolce'],micro:'snails'},
  {id:'acropora',layout:'reef',section:'coral',name:'Acropora sp.',detail:['Corymbose branches','Rami a corimbo'],at:[-2.6,.26,-1.08,.94]},
  {id:'table',layout:'reef',section:'coral',name:'Acropora sp.',detail:['Table coral','Corallo tabulare'],at:[2.393,.154,-.965,1.41]},
  {id:'folia',layout:'reef',section:'coral',name:'Montipora sp.',detail:['Foliose colony','Colonia laminare'],at:[-2.69,-1.301,.65,1.357]},
  {id:'maze',layout:'reef',section:'coral',name:'Scleractinia',detail:['Meandroid valleys','Valli meandriformi'],at:[.29,-2.08,.85,.79]},
  {id:'polyps',layout:'reef',section:'coral',name:'Anthozoa',detail:['Fleshy polyps','Polipi carnosi'],at:[1.47,-1.56,.671,1.015]},
  {id:'fan',layout:'reef',section:'coral',name:'Octocorallia',detail:['Sea fan','Gorgonia'],at:[-.422,-.091,-1.19,1.012]},
];

export const tours:Record<Layout,string[]> = {
  iwagumi:['ryuoh','vivipara','periphyton','riccia'],
  ryuboku:['root','trident','petite','quartz'],
  sanzon:['hakkai','mini','aquasoil'],
  reef:['acropora','folia','maze','polyps'],
};
export const findPlate=(id:string|null)=>plates.find(p=>p.id===id);
