import { BENCH, hang, plank, STEP, type Pose } from "./figure.ts";

export type Guide = {
  /** Ce que le mot veut dire, pour quelqu'un qui ne l'a jamais entendu. */
  what: string;
  muscles: string;
  steps: { pose: Pose; text: string }[];
  mistakes: string[];
  easier: string;
};

const debout: Pose = { torso: -90, leg: [90, 90, 0], arm: [84, 78], arm2: [98, 92] };
const accroupi: Pose = { torso: -58, leg: [8, 116, 0], arm: [4, -4], head: -72 };
const haut = plank([90, 90]), bas = plank([196, 82]);
const genouxHaut = plank([90, 90], { knees: true }), genouxBas = plank([196, 82], { knees: true });
const planche = plank([90, 0]);
const incline = { torso: -28, leg: [78, 104, 0], head: -20 } satisfies Partial<Pose>;
const pique: Pose = { torso: 42, leg: [112, 112, 58], arm: [70, 70], head: 62 };
const groupee: Pose = { torso: 2, leg: [30, 184, 184], arm: [110, 110], head: -14, on: "mains" };
const avancee: Pose = { torso: 0, leg: [84, 180, 184], arm: [112, 112], head: -14, on: "mains" };
const pleine: Pose = { torso: 0, leg: [180, 180, 182], arm: [122, 122], head: -14, on: "mains" };
const suspendu: Pose = { torso: -90, leg: [92, 92, 74], arm: [-90, -90] };
const tire: Pose = { torso: -94, leg: [98, 124, 108], arm: [62, -82] };
const surBanc = plank([84, 84], { bench: BENCH }), auBanc = plank([180, 72], { bench: BENCH });
const unBras: Partial<Pose> = { arm2: [205, 160], leg2: [166, 166, 58] };
const debutSac: Pose = { ...incline, arm: [90, 90], prop: "sac" };

export const GUIDES: Record<string, Guide> = {
  squats: {
    what: "Une flexion des jambes : tu descends comme pour t'asseoir sur une chaise, puis tu te relèves.",
    muscles: "Cuisses et fessiers",
    steps: [
      { pose: { ...debout, arm: [20, 0], arm2: [20, 0] }, text: "Debout, pieds écartés à la largeur des épaules, bras devant toi." },
      { pose: { ...accroupi, leg: [42, 106, 0], torso: -70, arrow: "bas" }, text: "Pousse les fesses en arrière et plie les genoux, dos droit." },
      { pose: accroupi, text: "Descends jusqu'à avoir les cuisses presque à l'horizontale, talons au sol." },
      { pose: { ...debout, arm: [20, 0], arm2: [20, 0], arrow: "haut" }, text: "Pousse dans les talons pour remonter. C'est une répétition." },
    ],
    mistakes: ["Les talons se décollent du sol.", "Les genoux rentrent vers l'intérieur.", "Le dos s'arrondit."],
    easier: "Pose une chaise derrière toi et touche-la avec les fesses avant de remonter.",
  },
  squats_sautes: {
    what: "Un squat qui finit par un petit saut.",
    muscles: "Cuisses, fessiers, mollets et souffle",
    steps: [
      { pose: accroupi, text: "Descends en squat, dos droit et talons au sol." },
      { pose: { torso: -88, leg: [92, 94, 60], arm: [-70, -84], lift: 20, arrow: "haut" }, text: "Pousse fort dans les jambes et saute, bras vers le haut." },
      { pose: { ...accroupi, leg: [38, 108, 0], torso: -68, arrow: "bas" }, text: "Retombe en douceur en pliant les genoux, puis enchaîne." },
    ],
    mistakes: ["Retomber jambes tendues : amortis toujours.", "Sauter trop haut et perdre l'équilibre."],
    easier: "Monte sur la pointe des pieds au lieu de sauter.",
  },
  pompes: {
    what: "Face au sol, sur les mains et la pointe des pieds, tu descends la poitrine puis tu repousses le sol.",
    muscles: "Poitrine, épaules et arrière des bras",
    steps: [
      { pose: haut, text: "Mains au sol un peu plus larges que les épaules, bras tendus, corps droit de la tête aux talons." },
      { pose: { ...bas, arrow: "bas" }, text: "Plie les coudes près du corps et descends la poitrine tout près du sol." },
      { pose: { ...haut, arrow: "haut" }, text: "Repousse le sol jusqu'à tendre les bras, ventre serré." },
    ],
    mistakes: ["Le bassin tombe ou les fesses montent.", "Les coudes s'écartent à l'équerre.", "Descendre seulement à moitié."],
    easier: "Fais-les sur les genoux, ou debout, mains contre un mur.",
  },
  pompes_genoux: {
    what: "Des pompes avec les genoux posés au sol : le même geste, en plus léger.",
    muscles: "Poitrine, épaules et arrière des bras",
    steps: [
      { pose: genouxHaut, text: "Genoux au sol, bras tendus, dos droit des genoux à la tête." },
      { pose: { ...genouxBas, arrow: "bas" }, text: "Plie les coudes et descends la poitrine près du sol." },
      { pose: { ...genouxHaut, arrow: "haut" }, text: "Repousse le sol sans creuser le dos." },
    ],
    mistakes: ["Les fesses restent en arrière.", "Le dos se creuse."],
    easier: "Debout face à un mur, mains à hauteur des épaules.",
  },
  pompes_declinees: {
    what: "Des pompes avec les pieds surélevés : les bras portent plus de poids.",
    muscles: "Haut de la poitrine et épaules",
    steps: [
      { pose: plank([90, 90], { raised: STEP }), text: "Pieds sur une marche ou un banc bien stable, mains au sol, corps droit." },
      { pose: { ...plank([196, 82], { raised: STEP }), arrow: "bas" }, text: "Descends la poitrine vers le sol, coudes près du corps." },
      { pose: { ...plank([90, 90], { raised: STEP }), arrow: "haut" }, text: "Repousse le sol jusqu'à tendre les bras." },
    ],
    mistakes: ["Un support qui glisse : vérifie-le avant.", "Le bas du dos se creuse."],
    easier: "Repose les pieds au sol : ce sont des pompes classiques.",
  },
  gainage: {
    what: "Aussi appelé « la planche » : tu restes immobile, corps droit, sur les avant-bras et la pointe des pieds.",
    muscles: "Ventre, dos et épaules",
    steps: [
      { pose: { ...plank([90, 0], { knees: true }) }, text: "Pose les avant-bras au sol, coudes sous les épaules, genoux au sol." },
      { pose: { ...planche, arrow: "haut" }, text: "Décolle les genoux : seuls les avant-bras et les pieds touchent le sol." },
      { pose: planche, text: "Serre le ventre et les fesses, garde le corps droit et respire. Tiens le temps demandé." },
    ],
    mistakes: ["Le bassin tombe vers le sol.", "Les fesses montent trop haut.", "Bloquer sa respiration."],
    easier: "Garde les genoux au sol.",
  },
  gainage_lateral: {
    what: "La planche sur le côté : tu tiens sur un seul avant-bras, corps droit.",
    muscles: "Côtés du ventre et épaules",
    steps: [
      { pose: { torso: -28, leg: [174, 181, 200], arm: [90, 0], arm2: [150, 150] }, text: "Allonge-toi sur le côté, coude sous l'épaule, jambes l'une sur l'autre." },
      { pose: { ...planche, arm2: [-90, -90], arrow: "haut" }, text: "Monte le bassin pour aligner la tête, le bassin et les pieds. Lève l'autre bras si tu es stable." },
      { pose: { ...planche, arm2: [168, 200] }, text: "Tiens sans bouger, puis change de côté à la série suivante." },
    ],
    mistakes: ["Le bassin redescend.", "Le coude est loin de l'épaule."],
    easier: "Plie les jambes et garde le genou du dessous au sol.",
  },
  fentes: {
    what: "Un grand pas en avant, puis tu plies les deux jambes.",
    muscles: "Cuisses et fessiers",
    steps: [
      { pose: debout, text: "Debout, pieds écartés à la largeur du bassin." },
      { pose: { torso: -90, leg: [62, 90, 0], leg2: [112, 128, 30], arm: [70, 20], arm2: [110, 70], arrow: "avant" }, text: "Fais un grand pas en avant, buste droit." },
      { pose: { torso: -90, leg: [10, 92, 0], leg2: [128, 172, 40], arm: [70, 10], arm2: [70, 10], arrow: "bas" }, text: "Descends : le genou arrière s'approche du sol, le genou avant reste au-dessus du pied." },
      { pose: { ...debout, arrow: "haut" }, text: "Pousse sur la jambe avant pour revenir, puis change de jambe. Compte les deux jambes." },
    ],
    mistakes: ["Un pas trop court : le genou avant part loin devant.", "Le buste penche en avant."],
    easier: "Tiens-toi à un mur ou descends moins bas.",
  },
  montees_genoux: {
    what: "Courir sur place en montant les genoux haut.",
    muscles: "Cuisses, ventre et souffle",
    steps: [
      { pose: debout, text: "Debout, pieds sous les hanches, ventre serré." },
      { pose: { torso: -88, leg: [-2, 88, 10], leg2: [90, 90, 0], arm: [125, 45], arm2: [55, -40] }, text: "Monte un genou à hauteur de hanche, avec le bras opposé." },
      { pose: { torso: -88, leg: [90, 90, 0], leg2: [-2, 88, 10], arm: [55, -40], arm2: [125, 45] }, text: "Repose le pied en douceur et monte l'autre. Chaque genou compte pour une répétition." },
    ],
    mistakes: ["Se pencher en arrière.", "Taper fort des pieds au sol."],
    easier: "Fais-les en marchant, sans sauter.",
  },
  mountain_climbers: {
    what: "« L'alpiniste » : en position de pompe, tu ramènes un genou vers la poitrine, puis l'autre, comme pour grimper.",
    muscles: "Ventre, épaules et souffle",
    steps: [
      { pose: haut, text: "Position de pompe, bras tendus, corps droit." },
      { pose: { ...haut, leg: [14, 155, 62], leg2: haut.leg, arrow: "avant" }, text: "Ramène un genou vers la poitrine sans lever les fesses." },
      { pose: { ...haut, leg2: [14, 155, 62] }, text: "Repars en arrière et ramène l'autre. Chaque genou compte pour une répétition." },
    ],
    mistakes: ["Les fesses montent.", "Les mains partent devant les épaules."],
    easier: "Ramène les genoux lentement, un par un, en marchant.",
  },
  burpees: {
    what: "Un enchaînement complet : accroupi, planche, retour, saut.",
    muscles: "Tout le corps et le souffle",
    steps: [
      { pose: debout, text: "Debout, pieds écartés à la largeur des épaules." },
      { pose: { torso: -10, leg: [22, 128, 0], arm: [84, 86], head: -16, arrow: "bas" }, text: "Accroupis-toi et pose les mains au sol devant toi." },
      { pose: haut, text: "Envoie les pieds en arrière : te voilà en planche, corps droit." },
      { pose: { torso: -10, leg: [22, 128, 0], arm: [84, 86], head: -16, arrow: "avant" }, text: "Ramène les pieds près des mains." },
      { pose: { torso: -88, leg: [92, 94, 60], arm: [-70, -84], lift: 18, arrow: "haut" }, text: "Relève-toi et saute, bras en l'air. C'est une répétition." },
    ],
    mistakes: ["Le dos se creuse dans la planche.", "Partir trop vite et s'arrêter au bout de trois."],
    easier: "Recule un pied après l'autre et remplace le saut par une montée sur la pointe des pieds.",
  },
  marche: {
    what: "Marcher plus vite que d'habitude, assez pour être un peu essoufflé.",
    muscles: "Jambes et cœur",
    steps: [
      { pose: { torso: -88, leg: [68, 76, -8], leg2: [106, 122, 48], arm: [118, 60], arm2: [62, 10] }, text: "Tiens-toi droit, regarde devant toi et pose le talon en premier." },
      { pose: { torso: -86, leg: [106, 122, 48], leg2: [68, 76, -8], arm: [62, 10], arm2: [118, 60], arrow: "avant" }, text: "Plie les coudes et balance les bras. Tu dois encore pouvoir parler." },
    ],
    mistakes: ["Regarder ses pieds ou son téléphone.", "Faire des pas trop grands."],
    easier: "Coupe la durée en deux sorties dans la journée.",
  },
  course: {
    what: "Courir à une allure tranquille, sans chercher la vitesse.",
    muscles: "Jambes et cœur",
    steps: [
      { pose: { torso: -86, leg: [68, 76, -8], leg2: [106, 122, 48], arm: [118, 60], arm2: [62, 10] }, text: "Commence par quelques minutes de marche rapide pour t'échauffer." },
      { pose: { torso: -80, leg: [30, 104, 10], leg2: [112, 172, 110], arm: [135, 45], arm2: [45, -40], lift: 5, arrow: "avant" }, text: "Cours à petits pas, épaules relâchées, le pied posé sous toi." },
      { pose: { torso: -88, leg: [76, 84, -4], leg2: [102, 112, 36], arm: [104, 60], arm2: [72, 30] }, text: "Tu dois pouvoir parler. Essoufflé ? Marche une minute, puis repars." },
    ],
    mistakes: ["Partir trop vite.", "Taper du talon loin devant soi."],
    easier: "Alterne une minute de course et une minute de marche.",
  },
  etirements: {
    what: "Des positions douces, tenues sans bouger, pour assouplir les muscles.",
    muscles: "Cuisses, dos et hanches",
    steps: [
      { pose: { torso: -89, leg: [92, 250, 200], leg2: [90, 90, 0], arm: [112, 82], arm2: [20, 0] }, text: "Avant de la cuisse : debout, ramène un talon vers la fesse et tiens la cheville. Aide-toi d'un mur." },
      { pose: { torso: 29, leg: [93, 88, 0], arm: [92, 92], head: 60 }, text: "Arrière des cuisses : penche-toi en avant, genoux un peu pliés, et laisse pendre les bras." },
      { pose: { torso: -86, leg: [2, 92, 0], leg2: [118, 176, 178], arm: [58, 60], arm2: [58, 60] }, text: "Hanches : un genou au sol, avance doucement le bassin, buste droit." },
    ],
    mistakes: ["Donner des à-coups.", "Forcer jusqu'à la douleur : ça doit tirer, pas faire mal."],
    easier: "Tiens 15 secondes au lieu de 30, et recommence.",
  },
  tirage_elastique: {
    what: "Tu tires un élastique fixé devant toi en ramenant les coudes vers l'arrière.",
    muscles: "Dos et avant des bras",
    steps: [
      { pose: { torso: -90, leg: [84, 96, 0], arm: [4, -2], prop: "elastique-mur" }, text: "Élastique bien fixé à hauteur de poitrine. Recule jusqu'à le tendre, bras devant toi." },
      { pose: { torso: -92, leg: [84, 96, 0], arm: [140, -14], prop: "elastique-mur", arrow: "arriere" }, text: "Tire les coudes vers l'arrière, près du corps, en serrant les omoplates." },
      { pose: { torso: -90, leg: [84, 96, 0], arm: [4, -2], prop: "elastique-mur", arrow: "avant" }, text: "Reviens lentement, sans te laisser emporter par l'élastique." },
    ],
    mistakes: ["Un point d'attache fragile : teste-le avant.", "Se pencher en arrière pour tirer."],
    easier: "Avance d'un pas : l'élastique sera moins tendu.",
  },
  squats_elastique: {
    what: "Un squat avec un élastique sous les pieds, tenu aux épaules : remonter demande plus de force.",
    muscles: "Cuisses et fessiers",
    steps: [
      { pose: { ...debout, arm: [70, -84], arm2: [70, -84], prop: "elastique-pieds" }, text: "Debout sur l'élastique, tiens les deux bouts à hauteur des épaules." },
      { pose: { ...accroupi, arm: [70, -84], arm2: [70, -84], prop: "elastique-pieds", arrow: "bas" }, text: "Descends comme pour t'asseoir, talons au sol, dos droit." },
      { pose: { ...debout, arm: [70, -84], arm2: [70, -84], prop: "elastique-pieds", arrow: "haut" }, text: "Remonte en poussant dans les talons, contre l'élastique." },
    ],
    mistakes: ["L'élastique mal placé sous les pieds peut sauter.", "Le dos s'arrondit."],
    easier: "Prends un élastique plus souple, ou fais-les sans.",
  },
  rowing_halteres: {
    what: "Buste penché, tu tires les haltères vers les hanches, comme pour démarrer une tondeuse.",
    muscles: "Dos et avant des bras",
    steps: [
      { pose: { ...incline, arm: [90, 90], prop: "halteres" }, text: "Genoux un peu pliés, buste penché, dos plat, haltères au bout des bras." },
      { pose: { ...incline, arm: [186, 84], prop: "halteres", arrow: "haut" }, text: "Tire les coudes vers le haut et l'arrière, haltères près des hanches." },
      { pose: { ...incline, arm: [90, 90], prop: "halteres", arrow: "bas" }, text: "Redescends lentement, sans bouger le buste." },
    ],
    mistakes: ["Le dos s'arrondit.", "Donner un élan avec le buste."],
    easier: "Un bras à la fois, l'autre main posée sur une chaise.",
  },
  developpe_halteres: {
    what: "Tu pousses les haltères des épaules jusqu'au-dessus de la tête.",
    muscles: "Épaules et arrière des bras",
    steps: [
      { pose: { torso: -90, leg: [90, 90, 0], arm: [62, -88], prop: "halteres" }, text: "Debout, ventre serré, haltères à hauteur des épaules." },
      { pose: { torso: -90, leg: [90, 90, 0], arm: [-76, -88], prop: "halteres", arrow: "haut" }, text: "Pousse vers le haut jusqu'à presque tendre les bras." },
      { pose: { torso: -90, leg: [90, 90, 0], arm: [62, -88], prop: "halteres", arrow: "bas" }, text: "Redescends lentement jusqu'aux épaules." },
    ],
    mistakes: ["Creuser le bas du dos.", "Prendre trop lourd et donner un élan avec les jambes."],
    easier: "Fais-le assis, avec des haltères plus légers ou deux petites bouteilles d'eau.",
  },
  squats_goblet: {
    what: "Un squat avec un haltère tenu à deux mains contre la poitrine.",
    muscles: "Cuisses, fessiers et ventre",
    steps: [
      { pose: { ...debout, arm: [72, -62], arm2: [72, -62], prop: "goblet" }, text: "Debout, l'haltère vertical contre la poitrine, tenu à deux mains." },
      { pose: { ...accroupi, torso: -66, arm: [72, -62], arm2: [72, -62], prop: "goblet", arrow: "bas" }, text: "Descends entre tes jambes, dos droit, talons au sol." },
      { pose: { ...debout, arm: [72, -62], arm2: [72, -62], prop: "goblet", arrow: "haut" }, text: "Remonte en poussant dans les talons." },
    ],
    mistakes: ["L'haltère s'éloigne de la poitrine.", "Les talons se décollent."],
    easier: "Fais des squats sans poids.",
  },
  velo: {
    what: "Pédaler sur un vélo fixe, à une allure régulière.",
    muscles: "Cuisses et cœur",
    steps: [
      { pose: { torso: -62, leg: [66, 100, 8], leg2: [18, 108, 8], arm: [44, 14], prop: "velo" }, text: "Règle la selle : pédale en bas, le genou reste un peu plié." },
      { pose: { torso: -62, leg: [18, 108, 8], leg2: [66, 100, 8], arm: [44, 14], prop: "velo", arrow: "avant" }, text: "Dos droit, épaules relâchées, pédale sans à-coups. Tu dois pouvoir parler." },
    ],
    mistakes: ["Une selle trop basse fatigue les genoux.", "S'appuyer lourdement sur le guidon."],
    easier: "Baisse la résistance et garde le même rythme.",
  },
  rameur: {
    what: "Une machine qui imite l'aviron : tu pousses avec les jambes, puis tu tires la poignée.",
    muscles: "Jambes, dos et cœur",
    steps: [
      { pose: { torso: -72, leg: [-38, 78, -50], arm: [22, 4], prop: "rameur" }, text: "Genoux pliés, bras tendus, dos droit, pieds bien attachés." },
      { pose: { torso: -88, leg: [6, 6, -62], arm: [30, 8], prop: "rameur", arrow: "arriere" }, text: "Pousse d'abord avec les jambes, bras encore tendus." },
      { pose: { torso: -104, leg: [6, 6, -62], arm: [118, -10], prop: "rameur", arrow: "arriere" }, text: "Termine en tirant la poignée vers le bas de la poitrine." },
      { pose: { torso: -72, leg: [-38, 78, -50], arm: [22, 4], prop: "rameur", arrow: "avant" }, text: "Reviens dans l'ordre inverse : bras, buste, puis jambes." },
    ],
    mistakes: ["Tirer avec les bras avant de pousser avec les jambes.", "Arrondir le dos."],
    easier: "Rame plus lentement, sans chercher la puissance.",
  },
  pont_fessier: {
    what: "Allongé sur le dos, tu montes le bassin en poussant dans les pieds.",
    muscles: "Fessiers et arrière des cuisses",
    steps: [
      { pose: { torso: 180, leg: [-50, 62, 0], arm: [0, 0], lift: 6 }, text: "Allonge-toi sur le dos, genoux pliés, pieds à plat près des fesses." },
      { pose: { torso: 155, leg: [-20, 82, 0], arm: [0, 0], head: 180, lift: 6, arrow: "haut" }, text: "Pousse dans les talons et monte le bassin jusqu'à aligner genoux, hanches et épaules." },
      { pose: { torso: 180, leg: [-50, 62, 0], arm: [0, 0], lift: 6, arrow: "bas" }, text: "Serre les fesses une seconde en haut, puis redescends lentement." },
    ],
    mistakes: ["Creuser le bas du dos pour monter plus haut.", "Pousser sur la pointe des pieds."],
    easier: "Monte moins haut et fais une pause au sol entre deux répétitions.",
  },
  superman: {
    what: "Sur le ventre, tu décolles les bras et les jambes, comme si tu volais.",
    muscles: "Bas du dos, fessiers et épaules",
    steps: [
      { pose: { torso: 0, leg: [180, 180, 150], arm: [-10, 10], lift: 6, on: "ventre" }, text: "Allonge-toi sur le ventre, bras tendus devant toi, regard vers le sol." },
      { pose: { torso: -12, leg: [190, 190, 190], arm: [-20, -20], lift: 6, on: "ventre", arrow: "haut" }, text: "Décolle en même temps les bras, la poitrine et les jambes." },
      { pose: { torso: -12, leg: [190, 190, 190], arm: [-20, -20], lift: 6, on: "ventre" }, text: "Tiens la position en respirant, sans à-coups, puis repose-toi." },
    ],
    mistakes: ["Lever la tête et casser la nuque.", "Monter par à-coups."],
    easier: "Lève un bras et la jambe opposée, puis change de côté.",
  },
  pompes_inclinees: {
    what: "Des pompes avec les mains sur un banc ou une table : les pieds portent une partie du poids. C'est par là qu'on commence.",
    muscles: "Poitrine, épaules et arrière des bras",
    steps: [
      { pose: surBanc, text: "Mains sur un banc solide, calé contre un mur. Bras tendus, corps droit de la tête aux talons." },
      { pose: { ...auBanc, arrow: "bas" }, text: "Plie les coudes près du corps et descends la poitrine vers le bord du banc." },
      { pose: { ...surBanc, arrow: "haut" }, text: "Repousse le banc jusqu'à tendre les bras, ventre serré." },
    ],
    mistakes: ["Un banc ou une table qui glisse.", "Les fesses restent en arrière."],
    easier: "Mains plus haut, sur une table ou contre un mur.",
  },
  rowing_sac: {
    what: "Buste penché, tu tires un sac à dos rempli vers le ventre. Aucun matériel à acheter.",
    muscles: "Dos et avant des bras",
    steps: [
      { pose: { torso: -88, leg: [90, 90, 0], arm: [74, 74], prop: "sac" }, text: "Remplis un sac à dos de livres ou de bouteilles. Debout, tiens-le à deux mains par la poignée." },
      { pose: { ...debutSac, arrow: "bas" }, text: "Plie un peu les genoux et penche le buste, dos plat, bras tendus vers le sol." },
      { pose: { ...incline, arm: [176, 66], prop: "sac", arrow: "haut" }, text: "Tire le sac vers le ventre, coudes en arrière, en serrant les omoplates." },
      { pose: { ...debutSac, arrow: "bas" }, text: "Redescends lentement, sans bouger le buste. C'est une répétition." },
    ],
    mistakes: ["Le dos s'arrondit.", "Donner un élan avec le buste."],
    easier: "Retire quelques livres du sac.",
  },
  cobra: {
    what: "Sur le ventre, tu décolles la poitrine et tu tires les épaules en arrière, comme un cobra qui se dresse.",
    muscles: "Haut et bas du dos, arrière des épaules",
    steps: [
      { pose: { torso: 0, leg: [180, 180, 170], arm: [176, 176], lift: 6, on: "ventre" }, text: "Allonge-toi sur le ventre, bras le long du corps, front près du sol." },
      { pose: { torso: -16, leg: [180, 180, 170], arm: [182, 182], head: -8, lift: 6, on: "ventre", arrow: "haut" }, text: "Décolle la poitrine et les bras, pouces vers le haut." },
      { pose: { torso: -16, leg: [180, 180, 170], arm: [182, 182], head: -8, lift: 6, on: "ventre" }, text: "Serre les omoplates et tiens en respirant, regard vers le sol." },
    ],
    mistakes: ["Lever la tête et casser la nuque.", "Monter trop haut et pincer le bas du dos."],
    easier: "Décolle la poitrine de quelques centimètres seulement.",
  },
  presse_coudes: {
    what: "Sur le dos, tu pousses les coudes dans le sol : le haut du dos se décolle et travaille sans matériel.",
    muscles: "Haut du dos et arrière des épaules",
    steps: [
      { pose: { torso: 180, leg: [-50, 62, 0], arm: [0, -88], lift: 6 }, text: "Allonge-toi sur le dos, genoux pliés, coudes au sol près du corps, poings vers le plafond." },
      { pose: { torso: 194, leg: [-50, 62, 0], arm: [26, -84], head: 186, lift: 6, arrow: "bas" }, text: "Pousse les coudes dans le sol pour décoller le haut du dos." },
      { pose: { torso: 194, leg: [-50, 62, 0], arm: [26, -84], head: 186, lift: 6 }, text: "Serre les omoplates et tiens en respirant, puis repose-toi doucement." },
    ],
    mistakes: ["Tirer le menton vers la poitrine.", "Pousser avec les pieds au lieu des coudes."],
    easier: "Pousse moins fort, sans chercher à décoller le dos.",
  },
  pompes_archer: {
    what: "Mains très écartées, tu descends sur un bras pendant que l'autre reste tendu, comme un archer.",
    muscles: "Poitrine, épaules et arrière des bras",
    steps: [
      { pose: { ...haut, front: { x: 0, y: -50, hands: 58 } }, text: "Position de pompe, mains bien plus larges que les épaules, doigts vers l'extérieur." },
      { pose: { ...haut, front: { x: -30, y: -21, hands: 58 }, arrow: "bas" }, text: "Descends vers une main : ce bras se plie, l'autre reste tendu." },
      { pose: { ...haut, front: { x: 0, y: -50, hands: 58 }, arrow: "haut" }, text: "Repousse le sol pour revenir au milieu, épaules à la même hauteur." },
      { pose: { ...haut, front: { x: 30, y: -21, hands: 58 } }, text: "Descends de l'autre côté. Chaque côté compte pour une répétition." },
    ],
    mistakes: ["Le bras tendu se plie.", "Le bassin tourne ou tombe."],
    easier: "Fais-les sur les genoux, ou descends à moitié.",
  },
  pompes_un_bras: {
    what: "Une pompe sur une seule main. Les jambes écartées aident à garder l'équilibre.",
    muscles: "Poitrine, épaules, arrière des bras et ventre",
    steps: [
      { pose: { ...plank([84, 84], { bench: BENCH }), ...unBras, leg2: [136, 136, 50] }, text: "Commence avec la main sur un banc solide, pieds écartés, l'autre main dans le dos." },
      { pose: { ...haut, ...unBras }, text: "Quand c'est propre, passe au sol : main sous l'épaule, pieds bien écartés." },
      { pose: { ...bas, ...unBras, leg2: [174, 174, 58], arrow: "bas" }, text: "Descends lentement, coude près du corps, hanches face au sol." },
      { pose: { ...haut, ...unBras, arrow: "haut" }, text: "Repousse le sol d'un bloc. Change de bras : chacun compte pour une répétition." },
    ],
    mistakes: ["Les hanches s'ouvrent sur le côté.", "Le coude part loin du corps."],
    easier: "Garde la main sur le banc, ou fais des pompes archer.",
  },
  pompes_diamant: {
    what: "Des pompes mains rapprochées : pouces et index se touchent et dessinent un diamant.",
    muscles: "Arrière des bras et poitrine",
    steps: [
      { pose: haut, text: "En position de pompe, rapproche les mains sous la poitrine jusqu'à former un diamant." },
      { pose: { ...bas, arrow: "bas" }, text: "Descends la poitrine vers les mains, coudes près du corps." },
      { pose: { ...haut, arrow: "haut" }, text: "Repousse le sol jusqu'à tendre les bras, ventre serré." },
    ],
    mistakes: ["Les coudes partent sur les côtés.", "Forcer si les poignets font mal : écarte un peu les mains."],
    easier: "Fais-les sur les genoux.",
  },
  pompes_piquees: {
    what: "Des pompes avec les fesses en l'air : ce sont surtout les épaules qui poussent.",
    muscles: "Épaules et arrière des bras",
    steps: [
      { pose: pique, text: "Depuis la position de pompe, avance les pieds et monte les fesses : ton corps forme un V renversé." },
      { pose: { torso: 60, leg: [112, 112, 58], arm: [150, 85], head: 78, arrow: "bas" }, text: "Plie les coudes et descends le haut de la tête vers le sol, entre les mains." },
      { pose: { ...pique, arrow: "haut" }, text: "Repousse le sol jusqu'à tendre les bras, sans baisser les fesses." },
    ],
    mistakes: ["Les fesses redescendent : ça devient une pompe classique.", "La tête tombe vite vers le sol."],
    easier: "Pose les mains sur une marche ou descends à moitié.",
  },
  dips_chaise: {
    what: "Mains sur une chaise derrière toi, tu descends les fesses devant, puis tu remontes à la force des bras.",
    muscles: "Arrière des bras et épaules",
    steps: [
      { pose: { torso: -90, leg: [22, 38, -50], arm: [110, 95], prop: "chaise" }, text: "Cale une chaise solide contre un mur. Mains au bord, fesses dans le vide, jambes devant toi." },
      { pose: { torso: -88, leg: [-5, 35, -50], arm: [170, 85], prop: "chaise", arrow: "bas" }, text: "Plie les coudes vers l'arrière et descends, dos près de la chaise." },
      { pose: { torso: -90, leg: [22, 38, -50], arm: [110, 95], prop: "chaise", arrow: "haut" }, text: "Pousse dans les mains pour remonter jusqu'à tendre les bras." },
    ],
    mistakes: ["Descendre trop bas : arrête-toi quand les coudes sont à angle droit.", "Une chaise à roulettes ou qui glisse."],
    easier: "Plie les genoux et rapproche les pieds.",
  },
  gainage_creux: {
    what: "Sur le dos, le corps en forme de banane : c'est la base de presque toutes les figures de calisthénie.",
    muscles: "Ventre et avant des hanches",
    steps: [
      { pose: { torso: 180, leg: [-50, 62, 0], arm: [0, 0], lift: 6 }, text: "Allonge-toi sur le dos et plaque le bas du dos contre le sol." },
      { pose: { torso: 196, leg: [-16, -16, -30], arm: [0, 0], lift: 6, on: "dos", arrow: "haut" }, text: "Décolle les épaules et tends les jambes au-dessus du sol, bras le long du corps." },
      { pose: { torso: 196, leg: [-14, -14, -30], arm: [204, 204], lift: 6, on: "dos" }, text: "Pour aller plus loin, tends les bras derrière la tête. Tiens en respirant." },
    ],
    mistakes: ["Le bas du dos se décolle : remonte les jambes.", "Tirer sur la nuque."],
    easier: "Garde les genoux pliés au-dessus des hanches.",
  },
  equerre: {
    what: "Assis, tu te soulèves sur les mains et tu gardes les jambes tendues devant toi, en forme de L.",
    muscles: "Ventre, épaules et cuisses",
    steps: [
      { pose: { torso: -90, leg: [0, 0, -80], arm: [100, 80], lift: 6 }, text: "Assis jambes tendues, pose les mains à plat au sol, de chaque côté des hanches." },
      { pose: { torso: -88, leg: [-60, 62, 0], arm: [92, 92], on: "mains", arrow: "haut" }, text: "Pousse fort dans les mains, épaules basses, et décolle les fesses, genoux pliés." },
      { pose: { torso: -88, leg: [-12, -12, -60], arm: [92, 92], on: "mains" }, text: "Tends une jambe, puis l'autre. Tiens sans bloquer ta respiration." },
    ],
    mistakes: ["Les épaules remontent vers les oreilles.", "Les coudes se plient."],
    easier: "Mains sur deux gros livres stables, et garde les genoux pliés.",
  },
  squats_chaise: {
    what: "Tu t'assieds sur une chaise et tu te relèves, sur une seule jambe.",
    muscles: "Cuisses, fessiers et équilibre",
    steps: [
      { pose: { torso: -88, leg: [90, 90, 0], leg2: [50, 50, -20], arm: [10, 0], prop: "siege" }, text: "Debout devant une chaise calée contre un mur, décolle un pied et tends les bras." },
      { pose: { torso: -66, leg: [0, 94, 0], leg2: [4, 4, -70], arm: [4, 0], prop: "siege", arrow: "bas" }, text: "Recule les fesses et descends lentement sur une jambe, jusqu'à t'asseoir." },
      { pose: { torso: -88, leg: [90, 90, 0], leg2: [50, 50, -20], arm: [10, 0], prop: "siege", arrow: "haut" }, text: "Penche-toi un peu et remonte sur la même jambe. Change de jambe à chaque répétition." },
    ],
    mistakes: ["Se laisser tomber sur la chaise.", "Le genou part vers l'intérieur."],
    easier: "Descends sur une jambe, remonte sur les deux.",
  },
  squats_une_jambe: {
    what: "Aussi appelé « pistol squat » : un squat complet sur une jambe, l'autre tendue devant toi.",
    muscles: "Cuisses, fessiers et équilibre",
    steps: [
      { pose: { torso: -88, leg: [90, 90, 0], leg2: [40, 40, -30], arm: [10, 0] }, text: "Debout sur une jambe, l'autre tendue devant toi, bras en avant pour l'équilibre." },
      { pose: { torso: -60, leg: [25, 112, 0], leg2: [12, 12, -60], arm: [0, 0], arrow: "bas" }, text: "Recule les fesses et descends lentement, talon bien au sol." },
      { pose: { torso: -52, leg: [-14, 110, 0], leg2: [-8, -8, -80], arm: [0, 0], head: -66 }, text: "Descends le plus bas que tu contrôles, jambe libre tendue." },
      { pose: { torso: -88, leg: [90, 90, 0], leg2: [40, 40, -30], arm: [10, 0], arrow: "haut" }, text: "Pousse dans le talon pour remonter, puis change de jambe." },
    ],
    mistakes: ["Le talon se décolle.", "Le genou rentre vers l'intérieur.", "Se laisser tomber en bas."],
    easier: "Tiens-toi à un montant de porte, ou passe par le squat une jambe sur chaise.",
  },
  pompes_scapulaires: {
    what: "Une mini-pompe bras tendus : seules les omoplates bougent. Elle prépare les épaules à porter tout ton poids.",
    muscles: "Autour des omoplates et épaules",
    steps: [
      { pose: haut, text: "Position de pompe, bras tendus, corps droit. Échauffe d'abord tes poignets en faisant des cercles." },
      { pose: { ...haut, arrow: "bas" }, text: "Sans plier les coudes, laisse la poitrine descendre un peu : les omoplates se rapprochent." },
      { pose: { ...haut, arrow: "haut" }, text: "Repousse le sol le plus loin possible : le haut du dos s'arrondit et les omoplates s'écartent." },
    ],
    mistakes: ["Plier les coudes.", "Bouger le bassin au lieu des omoplates."],
    easier: "Fais-les sur les genoux, ou debout contre un mur.",
  },
  planche_penchee: {
    what: "« Planche lean » : en position de pompe, tu avances les épaules devant les mains. Les bras tendus apprennent à porter plus lourd.",
    muscles: "Épaules, avant des bras, poignets et ventre",
    steps: [
      { pose: haut, text: "Position de pompe, bras tendus, doigts un peu tournés vers l'extérieur." },
      { pose: { ...plank([112, 112]), arrow: "avant" }, text: "Avance doucement les épaules devant les mains, coudes verrouillés." },
      { pose: plank([118, 118]), text: "Arrondis le haut du dos, serre les fesses et tiens. Plus tu avances, plus c'est dur." },
    ],
    mistakes: ["Les coudes se plient.", "Le bassin tombe.", "Continuer malgré une douleur aux poignets."],
    easier: "Avance les épaules de quelques centimètres seulement.",
  },
  pompes_penchees: {
    what: "« Pseudo planche push-ups » : des pompes avec les mains près des hanches et les épaules en avant.",
    muscles: "Épaules, poitrine et avant des bras",
    steps: [
      { pose: plank([114, 114]), text: "Mains au sol à hauteur du bas des côtes, doigts vers l'extérieur, épaules devant les mains." },
      { pose: { ...plank([206, 96]), arrow: "bas" }, text: "Descends en gardant les épaules en avant, coudes près du corps." },
      { pose: { ...plank([114, 114]), arrow: "haut" }, text: "Repousse le sol sans reculer les épaules." },
    ],
    mistakes: ["Les épaules reculent en remontant.", "Les fesses montent pour tricher."],
    easier: "Avance moins les épaules, ou fais-les sur les genoux.",
  },
  grenouille: {
    what: "« Frog stand » : accroupi, tu bascules sur les mains, genoux posés contre les bras. C'est ton premier équilibre.",
    muscles: "Épaules, poignets et ventre",
    steps: [
      { pose: { torso: -10, leg: [22, 128, 0], arm: [84, 86], head: -16 }, text: "Accroupis-toi, mains au sol à largeur d'épaules, doigts écartés. Pose un coussin devant toi." },
      { pose: { torso: 2, leg: [48, 152, 60], arm: [125, 80], head: -14, arrow: "avant" }, text: "Plie un peu les coudes, cale les genoux contre les bras et avance le poids sur les mains." },
      { pose: { torso: 8, leg: [52, 176, 190], arm: [128, 78], head: -10, on: "mains" }, text: "Regarde devant toi, décolle un pied puis l'autre, et tiens en corrigeant avec les doigts." },
    ],
    mistakes: ["Regarder ses pieds : tu bascules vers l'avant.", "Sauter au lieu d'avancer le poids doucement."],
    easier: "Garde la pointe d'un pied au sol.",
  },
  planche_groupee: {
    what: "« Tuck planche » : seules les mains touchent le sol, bras tendus et genoux contre la poitrine.",
    muscles: "Épaules, avant des bras et ventre",
    steps: [
      { pose: { torso: -10, leg: [22, 128, 0], arm: [84, 86], head: -16 }, text: "Accroupis-toi, mains au sol, bras tendus, doigts un peu vers l'extérieur." },
      { pose: { ...groupee, leg: [34, 172, 120], arrow: "avant" }, text: "Avance les épaules devant les mains et serre les genoux contre la poitrine." },
      { pose: groupee, text: "Décolle les pieds, pousse le sol loin de toi et tiens, bras bien tendus." },
    ],
    mistakes: ["Les coudes se plient.", "Les épaules restent au-dessus des mains : il faut pencher vers l'avant."],
    easier: "Décolle un seul pied à la fois, ou reviens à la grenouille.",
  },
  planche_groupee_avancee: {
    what: "La planche groupée, mais avec le dos plat et les genoux sous les hanches : les épaules portent plus loin.",
    muscles: "Épaules, avant des bras, ventre et dos",
    steps: [
      { pose: groupee, text: "Installe-toi en planche groupée, bras tendus." },
      { pose: { ...avancee, arrow: "arriere" }, text: "Recule les genoux jusqu'à les avoir sous les hanches, et aplatis le dos." },
      { pose: avancee, text: "Avance les épaules pour garder l'équilibre et tiens, hanches à hauteur des épaules." },
    ],
    mistakes: ["Les hanches tombent.", "Le dos reste rond.", "Y passer avant de tenir la planche groupée sans trembler."],
    easier: "Recule les genoux de quelques centimètres seulement.",
  },
  pompes_planche_groupee: {
    what: "Des pompes sans les pieds : tu restes groupé, et seuls les bras travaillent.",
    muscles: "Épaules, poitrine et arrière des bras",
    steps: [
      { pose: groupee, text: "Installe-toi en planche groupée, bras tendus, épaules en avant." },
      { pose: { torso: 0, leg: [8, 180, 180], arm: [195, 85], head: -8, on: "mains", arrow: "bas" }, text: "Plie les coudes vers l'arrière et descends, hanches à hauteur des épaules." },
      { pose: { ...groupee, arrow: "haut" }, text: "Repousse le sol sans poser les pieds ni lever les fesses." },
    ],
    mistakes: ["Les hanches montent pendant la poussée.", "Descendre vite et perdre l'équilibre."],
    easier: "Descends seulement à moitié, ou garde la pointe d'un pied au sol.",
  },
  pompes_planche: {
    what: "La figure finale : des pompes avec tout le corps à l'horizontale, pieds en l'air.",
    muscles: "Épaules, poitrine, bras et tout le tronc",
    steps: [
      { pose: pleine, text: "En planche complète : bras tendus, épaules loin devant les mains, corps droit et jambes serrées." },
      { pose: { ...pleine, arm: [198, 85], arrow: "bas" }, text: "Plie les coudes près du corps et descends d'un bloc, sans casser les hanches." },
      { pose: { ...pleine, arrow: "haut" }, text: "Repousse le sol jusqu'à tendre les bras, corps toujours à l'horizontale." },
    ],
    mistakes: ["Essayer sans tenir d'abord la planche groupée avancée.", "Les hanches cassent ou montent.", "S'entraîner avec une douleur au coude ou au poignet."],
    easier: "Écarte les jambes, ou reste sur les pompes en planche groupée.",
  },
  suspension: {
    what: "Tu te tiens suspendu à une barre, bras tendus. La prise et les épaules se préparent aux tractions.",
    muscles: "Mains, avant-bras, épaules et dos",
    steps: [
      { pose: hang(suspendu), text: "Attrape une barre solide, mains à largeur d'épaules, pouces autour de la barre." },
      { pose: { ...hang({ ...suspendu, arm: [-84, -96] }), arrow: "bas" }, text: "Baisse les épaules, loin des oreilles, et serre le ventre." },
      { pose: hang(suspendu), text: "Tiens sans te balancer, puis redescends en posant les pieds, sans sauter." },
    ],
    mistakes: ["Une barre de porte mal fixée : teste-la avant.", "Se balancer."],
    easier: "Garde la pointe des pieds sur une chaise pour alléger ton poids.",
  },
  tractions_australiennes: {
    what: "Des tractions à l'horizontale : pieds au sol, tu tires la poitrine vers une barre basse.",
    muscles: "Dos et avant des bras",
    steps: [
      { pose: { torso: 198, leg: [18, 18, -60], arm: [-90, -90], prop: "barre" }, text: "Allonge-toi sous une barre basse et solide. Attrape-la bras tendus, corps droit, talons au sol." },
      { pose: { torso: 212, leg: [32, 32, -50], arm: [0, -95], prop: "barre" }, text: "Tire la poitrine vers la barre en serrant les omoplates." },
      { pose: { torso: 198, leg: [18, 18, -60], arm: [-90, -90], prop: "barre" }, text: "Redescends lentement jusqu'à tendre les bras, fesses serrées." },
    ],
    mistakes: ["Les fesses tombent.", "Tirer avec le cou.", "Utiliser une table qui peut basculer."],
    easier: "Choisis une barre plus haute, ou plie les genoux.",
  },
  releves_genoux: {
    what: "Suspendu à une barre, tu montes les genoux devant toi.",
    muscles: "Ventre, avant des hanches et prise",
    steps: [
      { pose: hang(suspendu), text: "Suspends-toi bras tendus, épaules basses, jambes serrées." },
      { pose: { ...hang({ ...suspendu, leg: [0, 92, 30] }), arrow: "haut" }, text: "Monte les genoux à hauteur de hanches en soufflant." },
      { pose: { ...hang(suspendu), arrow: "bas" }, text: "Redescends lentement, sans te balancer." },
    ],
    mistakes: ["Prendre de l'élan.", "Laisser tomber les jambes d'un coup."],
    easier: "Monte un genou à la fois.",
  },
  tractions_negatives: {
    what: "Seulement la descente de la traction, très lente. C'est le chemin le plus court vers la première vraie traction.",
    muscles: "Dos, avant des bras et prise",
    steps: [
      { pose: hang(tire), text: "Monte sur une chaise ou saute pour placer le menton au-dessus de la barre." },
      { pose: { ...hang({ ...suspendu, arm: [-20, -100], leg: [98, 120, 105] }), arrow: "bas" }, text: "Décolle les pieds et descends en comptant cinq secondes." },
      { pose: hang(suspendu), text: "Arrive bras tendus, repose les pieds et recommence depuis le haut." },
    ],
    mistakes: ["Lâcher d'un coup au milieu.", "Remonter en forçant au lieu de reprendre la chaise."],
    easier: "Garde un pied sur la chaise pendant la descente.",
  },
  tractions: {
    what: "Suspendu à une barre, tu te hisses jusqu'à passer le menton au-dessus.",
    muscles: "Dos, avant des bras et prise",
    steps: [
      { pose: hang(suspendu), text: "Suspends-toi bras tendus, mains un peu plus larges que les épaules, paumes vers l'avant." },
      { pose: { ...hang(tire), arrow: "haut" }, text: "Baisse les épaules, puis tire les coudes vers le bas jusqu'à passer le menton au-dessus de la barre." },
      { pose: { ...hang(suspendu), arrow: "bas" }, text: "Redescends en contrôlant jusqu'à tendre les bras. C'est une répétition." },
    ],
    mistakes: ["Donner des coups de jambes.", "S'arrêter à mi-descente."],
    easier: "Passe un élastique solide sous un pied, ou fais des tractions négatives.",
  },
};
export const hasGuide = (id: string | null | undefined): id is string => !!id && Object.hasOwn(GUIDES, id);
