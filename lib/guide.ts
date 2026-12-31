import { plank, STEP, type Pose } from "./figure.ts";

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
};
export const hasGuide = (id: string | null | undefined): id is string => !!id && Object.hasOwn(GUIDES, id);
