/**
 * Field notes of the modelled sea animals, by the family each builder reports
 * ("swimmer slug"). The forms are drawn from the creature key, which the genome alone cannot
 * tell, so the notes state only what every animal of a form has. The Latin names stay as they
 * were: a seed keeps its name for ever (names.ts).
 */
type Pair = [english: string, italian: string];
export interface SeaNote { form: Pair; detail: Pair }

const note = (formEn: string, formIt: string, detailEn: string, detailIt: string): SeaNote =>
  ({ form: [formEn, formIt], detail: [detailEn, detailIt] });

const NOTES: Record<string, SeaNote> = {
  'ammonite ribbed': note('Flat coil of open whorls', 'Spirale piana a giri scoperti', '2 eyes under the shell mouth', '2 occhi sotto la bocca del guscio'),
  'ammonite nautilus': note('Last whorl hides the others', 'L’ultimo giro copre gli altri', '2 eyes under the shell mouth', '2 occhi sotto la bocca del guscio'),
  'ammonite spiny': note('Coil armed with hollow spines', 'Spirale armata di spine cave', '2 eyes under the shell mouth', '2 occhi sotto la bocca del guscio'),
  'ammonite hook': note('Coil that opens into a hook', 'Spirale che si apre a uncino', '2 eyes under the shell mouth', '2 occhi sotto la bocca del guscio'),
  'ammonite disc': note('Thin disc with a sharp keel', 'Disco sottile a carena tagliente', '2 eyes under the shell mouth', '2 occhi sotto la bocca del guscio'),
  'ammonite tower': note('Tall tower of round whorls', 'Alta torre di giri tondi', '2 eyes under the shell mouth', '2 occhi sotto la bocca del guscio'),
  'ammonite open': note('Open coil, whorls apart', 'Spirale aperta a giri staccati', '2 eyes under the shell mouth', '2 occhi sotto la bocca del guscio'),
  'swimmer slug': note('Soft body on a creeping foot', 'Corpo molle su un piede', '2 ringed horns on the head', '2 corni ad anelli sul capo'),
  'swimmer radiodont': note('Overlapping lobes on each flank', 'Lobi sovrapposti sui fianchi', '2 grasping limbs, 2 stalked eyes', '2 arti prensili, 2 occhi peduncolati'),
  'swimmer scaleworm': note('Long back roofed with scales', 'Lungo dorso coperto di squame', '2 rows of overlapping scales', '2 file di squame sovrapposte'),
  'swimmer glassworm': note('Clear trunk, forked paddles', 'Tronco trasparente, remi biforcuti', '2 long trailing cirri', '2 lunghi cirri'),
  'swimmer comb': note('Clear body, wide mouth', 'Corpo trasparente, ampia bocca', '8 rows of beating combs', '8 file di pettini battenti'),
  'swimmer isopod': note('Arched, jointed armour', 'Corazza arcuata e articolata', '2 shields, at head and tail', '2 scudi, sul capo e sulla coda'),
  'swimmer cucumber': note('Clear sack, webbed front veil', 'Sacco trasparente, velo anteriore', '2 webbed veils, front and rear', '2 veli palmati, davanti e dietro'),
  'urchin pencil': note('Few massive spines', 'Poche spine massicce', '10 columns of great spines', '10 colonne di grandi spine'),
  'urchin needle': note('Small test, very long needles', 'Guscio piccolo, aghi lunghissimi', '5 double lines of light', '5 doppie linee di luce'),
  'urchin dollar': note('Flat disc under a velvet of spines', 'Disco piatto coperto di velluto', '5 petals of breathing pores', '5 petali di pori respiratori'),
  'urchin heart': note('Egg-shaped, with a front groove', 'Ovoidale, con solco anteriore', '5 bands, 1 deep front groove', '5 bande, 1 solco anteriore'),
  'urchin shingle': note('Dome paved with flat tiles', 'Cupola lastricata di tegole', '2 rows of paddles at the base', '2 file di palette alla base'),
  'urchin flower': note('Globe hidden under small jaws', 'Globo nascosto da piccole ganasce', '3 jaws in each flower', '3 ganasce in ogni fiore'),
  'urchin fire': note('Soft cushion of a body', 'Corpo morbido come un cuscino', '5 swollen fields of spines', '5 campi rigonfi di spine'),
  'frond pen': note('Feather of leaves on a bulb', 'Piuma di foglie su un bulbo', '8 tentacles on each polyp', '8 tentacoli per polipo'),
  'frond soft': note('Swollen clear trunk, bouquets', 'Tronco gonfio e chiaro, mazzi', '8 tentacles on each polyp', '8 tentacoli per polipo'),
  'frond fan': note('Branches spread to the current', 'Rami aperti alla corrente', '8 tentacles on each polyp', '8 tentacoli per polipo'),
  'frond plume': note('Stand of jointed feathers', 'Ciuffo di piume articolate', '2 rows of branchlets on a stem', '2 file di rametti per stelo'),
  'frond wire': note('Unbranched whip in a spiral', 'Frusta a spirale senza rami', '1 row of polyps along the whip', '1 fila di polipi lungo la frusta'),
  'frond harp': note('Upright strings on low vanes', 'Corde diritte su bracci bassi', '1 globe at the tip of each string', '1 globo in cima a ogni corda'),
  'basket gorgon': note('Arms that fork again and again', 'Braccia che si biforcano', '10 ribs on the disc, 5 arms', '10 coste sul disco, 5 braccia'),
  'basket glass': note('Tube woven of glass threads', 'Tubo intessuto di fili di vetro', '1 sieve closes the mouth', '1 setaccio chiude la bocca'),
  'basket barnacle': note('Plated heads on leathery stalks', 'Capi a piastre su steli coriacei', '6 pairs of feathered legs', '6 paia di zampe piumate'),
  'basket net': note('Net of hollow tubes', 'Rete di tubi cavi', '3 rays in each spicule', '3 raggi in ogni spicola'),
  'basket squirt': note('Bunch of clear bottles', 'Mazzo di bottiglie trasparenti', '2 siphons on each body', '2 sifoni per ogni corpo'),
  'crinoid lily': note('Crown on a long jointed stalk', 'Corona su un lungo stelo', '5 cirri in each whorl', '5 cirri per verticillo'),
  'crinoid feather': note('Free crown gripping the rock', 'Corona libera, stretta alla roccia', '2 rows of pinnules on each arm', '2 file di pinnule per braccio'),
  'crinoid cup': note('Great plated cup, caged arms', 'Grande calice a piastre', '5 plates in each course', '5 piastre per ogni giro'),
  'crinoid bud': note('Closed bud with a brush of arms', 'Bocciolo chiuso, pennello di braccia', '5 petals on the bud', '5 petali sul bocciolo'),
  'crinoid fist': note('Stalkless cup, arms like fingers', 'Calice senza stelo, braccia a dita', '10 thick arms', '10 braccia robuste'),
  'knot ribbon': note('Smooth ribbon in an open knot', 'Nastro liscio in un nodo aperto', '2 loose ends, head and tail', '2 capi liberi, testa e coda'),
  'knot hag': note('Jawless eel tied in a knot', 'Anguilla senza mascelle, annodata', '2 rows of slime pores', '2 file di pori mucosi'),
  'knot serpent': note('Arms wound round a sea whip', 'Braccia avvolte a una gorgonia', '5 banded arms', '5 braccia ad anelli'),
  'knot horse': note('Ringed armour, gripping tail', 'Corazza ad anelli, coda prensile', '7 ridges along the trunk', '7 creste lungo il tronco'),
  'knot salp': note('Chain of clear barrels', 'Catena di barili trasparenti', '2 open ends on each barrel', '2 aperture per ogni barile'),
  'knot manytail': note('One head, a body that forks', 'Una testa, un corpo che si dirama', '1 head for all the tails', '1 testa per tutte le code'),
  'serpulid tree': note('Twin firs rooted in coral', 'Abeti gemelli nel corallo', '2 spiral crowns on each worm', '2 corone a spirale per verme'),
  'serpulid fan': note('Banded funnel on a soft tube', 'Imbuto ad anelli su tubo molle', '2 half circles in the crown', '2 semicerchi nella corona'),
  'serpulid twist': note('Crown that climbs in a spiral', 'Corona che sale a spirale', '1 spiral lobe', '1 lobo a spirale'),
  'serpulid stopper': note('Chalk tube with a cork', 'Tubo calcareo con tappo', '1 funnel that shuts the tube', '1 imbuto che chiude il tubo'),
  'serpulid snail': note('Uncoiled shell fixed to rock', 'Guscio srotolato, fisso alla roccia', '2 tentacles by the lid', '2 tentacoli accanto all’opercolo'),
  'serpulid lace': note('Thicket of chalk threads', 'Intrico di fili calcarei', '8 rays on each crown', '8 raggi per ogni corona'),
};

export const seaNote = (family: string): SeaNote | undefined => NOTES[family.replace(/ \([a-z]+\)/, '')];
