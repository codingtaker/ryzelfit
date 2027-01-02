/** Le catalogue rangé par matériel, avec la calisthénie à part. */
export const GROUPS = [["calisthenie", "Calisthénie"], ["barre", "Calisthénie à la barre"], ["aucun", "Sans matériel"], ["elastiques", "Avec élastiques"], ["halteres", "Avec haltères"], ["salle", "En salle"]] as const;
export const groupOf = (e: { equipment: string; skill: boolean }) => (e.skill && e.equipment === "aucun" ? "calisthenie" : e.equipment);
