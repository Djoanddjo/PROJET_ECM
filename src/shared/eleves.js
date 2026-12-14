/* ============================================================================
   GESCOLA · État partagé : classes, coefficients, élèves inscrits / admis
   ============================================================================ */

// À terme, ces données proviendront du module de configuration de l'établissement
// (à implémenter) : classe et titulaire seront alors renseignés automatiquement
// pour chaque établissement. Ce sont pour l'instant des valeurs de configuration
// à remplacer par les vraies données de l'établissement.
const CLASSES_CONFIG = [
  {classe:"CI",  titulaire:""},
  {classe:"CP",  titulaire:""},
  {classe:"CE1", titulaire:""},
  {classe:"CE2", titulaire:""},
  {classe:"CM1", titulaire:""},
  {classe:"CM2", titulaire:""}
];

// Coefficients par matière (saisis dans le carnet de notes). Par défaut 1
// tant qu'aucun coefficient n'a été renseigné pour la matière.
const MATIERE_COEFF = {};
function coefFor(matiere){
  const v = parseFloat(MATIERE_COEFF[matiere]);
  return isNaN(v) || v <= 0 ? 1 : v;
}
function setCoefFor(matiere, val){
  const v = parseFloat(val);
  if(!isNaN(v) && v > 0) MATIERE_COEFF[matiere] = v;
  else delete MATIERE_COEFF[matiere];
}

// Élèves réellement inscrits (alimentée par le module Inscription & dossier élève).
// Aucune donnée d'exemple : la liste démarre vide.
const STUDENTS = [];
let studentIdCounter = 1;

function studentsInClasse(classe){
  return STUDENTS.filter(s => s.classe === classe);
}

// Seuls les élèves admis définitivement (scolarité payée et validée) comptent
// pour les présences, notes et bulletins.
function admittedStudentsInClasse(classe){
  return studentsInClasse(classe).filter(s => s.statut === "admis");
}
