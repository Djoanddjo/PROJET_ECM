/* ============================================================================
   GESCOLA · Catalogue des niveaux et modules (DATA, SECTION_ORDER)
   ============================================================================ */

/*=======================================================================
  DONNÉES
  ======================================================================= */
const DATA = {
  primaire: {
    label:"Primaire", color:"var(--primaire)", colorDark:"var(--primaire-dark)",
    num:"Onglet 01 — Cycle 1", sub:"6 – 11 ans · classes CI à CM2",
    description:"Le cycle des fondamentaux : suivi individualisé de l'enfant, lien constant avec les parents, et une administration légère pour les équipes pédagogiques.",
    stats:[
      {val:"1 240", lbl:"Élèves inscrits"},
      {val:"42", lbl:"Classes actives"},
      {val:"96%", lbl:"Taux de présence"},
      {val:"58", lbl:"Enseignants"}
    ],
    modules:[
      {title:"Inscriptions & dossiers élèves", desc:"Fiche d'identité, pièces justificatives et historique scolaire de chaque enfant."},
      {title:"Gestion des classes & effectifs", desc:"Répartition par classe (CI, CP, CE1, CE2, CM1, CM2), affectation des titulaires."},
      {title:"Emploi du temps", desc:"Grilles horaires par classe, matières et enseignants, imprimables pour affichage."},
      {title:"Carnet de notes & bulletins", desc:"Évaluations trimestrielles, moyennes, appréciations et édition automatique des bulletins."},
      {title:"Présences & absences", desc:"Pointage quotidien, justificatifs, alertes automatiques aux parents en cas d'absence."},
      {title:"Communication parents", desc:"Messagerie, carnet de liaison numérique, convocations et rappels de réunions."},
      {title:"Cantine scolaire", desc:"Menus, inscriptions, suivi des paiements et allergies alimentaires."},
      {title:"Transport scolaire", desc:"Circuits de ramassage, affectation aux bus, suivi des trajets."},
      {title:"Bibliothèque scolaire", desc:"Catalogue des ouvrages, prêts et retours, suivi de la lecture par classe."},
      {title:"Frais de scolarité", desc:"Échéancier des paiements, reçus, relances et tableau de bord des impayés."},
      {title:"Santé scolaire", desc:"Infirmerie, carnet de vaccination, fiches médicales et allergies."},
      {title:"Activités extrascolaires", desc:"Clubs, sport, ateliers créatifs et inscriptions aux activités du mercredi."}
    ]
  },
  secondaire: {
    label:"Secondaire", color:"var(--secondaire)", colorDark:"var(--secondaire-dark)",
    num:"Onglet 02 — Cycle 2", sub:"1er & 2nd cycle · 6e à Terminale",
    description:"Premier et second cycle : gestion des séries et options, préparation aux examens officiels, et suivi disciplinaire et académique renforcé.",
    stats:[
      {val:"2 380", lbl:"Élèves inscrits"},
      {val:"64", lbl:"Classes / séries"},
      {val:"89%", lbl:"Taux de réussite BEPC/BAC"},
      {val:"112", lbl:"Enseignants"}
    ],
    modules:[
      {title:"Dossiers académiques élèves", desc:"Parcours complet de la 6e à la Terminale, redoublements, transferts et relevés."},
      {title:"Gestion des enseignants", desc:"Affectations par matière, charge horaire, remplacements et évaluations."},
      {title:"Classes, séries & options", desc:"Répartition A, C, D, TI et autres séries, gestion des options et spécialités."},
      {title:"Notes & bulletins", desc:"Notes par séquence et trimestre, moyennes coefficientées, classement de classe."},
      {title:"Examens officiels", desc:"Suivi des candidats au BEPC, Probatoire et Baccalauréat : dépôt en ligne du dossier complet (toutes les pièces scannées), récépissé et statistiques."},
      {title:"Présences & discipline", desc:"Registre d'absences, retenues, conseils de discipline et sanctions."},
      {title:"Orientation scolaire", desc:"Conseils de classe, avis d'orientation et accompagnement post-Terminale."},
      {title:"Frais de scolarité", desc:"Tranches de paiement, bourses internes et suivi des impayés."},
      {title:"Communication parents-enseignants", desc:"Carnet de correspondance numérique et notifications de résultats."},
      {title:"Bibliothèque & ressources", desc:"Manuels scolaires, fiches de révision et centre de documentation."},
      {title:"Vie scolaire", desc:"Clubs, associations, événements sportifs et culturels."},
      {title:"Statistiques & rapports", desc:"Tableaux de bord de performance par classe, matière et enseignant."}
    ]
  },
  superieur: {
    label:"Supérieur", color:"var(--superieur)", colorDark:"var(--superieur-dark)",
    num:"Onglet 03 — Cycle 3", sub:"Université · formation · instituts",
    description:"Un onglet qui se déplie en trois sous-dossiers, pour couvrir la diversité des parcours après le baccalauréat.",
    subs:{
      universite:{
        label:"Université", icon:"🎓",
        stats:[
          {val:"6 400", lbl:"Étudiants"},
          {val:"9", lbl:"Facultés"},
          {val:"38", lbl:"Filières LMD"},
          {val:"310", lbl:"Enseignants-chercheurs"}
        ],
        modules:[
          {title:"Admissions & inscriptions LMD", desc:"Dossiers de candidature, concours d'entrée et inscriptions administratives/pédagogiques."},
          {title:"Facultés, départements & filières", desc:"Organisation des unités d'enseignement (UE) et parcours Licence, Master, Doctorat."},
          {title:"Crédits ECTS & cursus", desc:"Suivi de la progression, capitalisation des crédits et passerelles entre filières."},
          {title:"Emplois du temps & amphis", desc:"Réservation de salles et amphithéâtres, planification des enseignements."},
          {title:"Notes & délibérations", desc:"Relevés de notes, jurys, délibérations de fin de semestre et diplômes."},
          {title:"Corps enseignant-chercheur", desc:"Charges d'enseignement, encadrement de thèses et évaluations pédagogiques."},
          {title:"Bibliothèque universitaire", desc:"Fonds documentaire, ressources numériques et espaces de recherche."},
          {title:"Bourses & aides financières", desc:"Attribution des bourses d'État, prêts étudiants et exonérations."},
          {title:"Recherche & publications", desc:"Suivi des laboratoires, projets financés et production scientifique."},
          {title:"Stages & insertion professionnelle", desc:"Conventions de stage, suivi des tuteurs et devenir des diplômés."},
          {title:"Vie associative & campus", desc:"Associations étudiantes, logement universitaire et services aux étudiants."}
        ]
      },
      cfs:{
        label:"Centre de formation spécialisée", icon:"🛠️",
        stats:[
          {val:"840", lbl:"Apprenants"},
          {val:"27", lbl:"Modules courts"},
          {val:"63", lbl:"Formateurs / intervenants"},
          {val:"91%", lbl:"Taux de certification"}
        ],
        modules:[
          {title:"Catalogue des formations", desc:"Modules courts, thématiques et sessions par métier (BTP, informatique, santé, hôtellerie)."},
          {title:"Inscriptions & sessions", desc:"Gestion des cohortes, calendriers de sessions et listes d'attente."},
          {title:"Formateurs & intervenants", desc:"Profils, disponibilités et évaluation des formateurs vacataires."},
          {title:"Certifications & attestations", desc:"Édition des attestations, certificats professionnels et livrets de compétences."},
          {title:"Stages, alternance & apprentissage", desc:"Conventions avec les entreprises partenaires et suivi terrain."},
          {title:"Évaluation des compétences", desc:"Grilles d'évaluation pratiques, référentiels métiers et jurys de fin de formation."},
          {title:"Financements & partenariats", desc:"Suivi des financements publics, entreprises et bailleurs de fonds."},
          {title:"Suivi & insertion des apprenants", desc:"Placement en emploi, enquêtes d'insertion à 6 et 12 mois."}
        ]
      },
      autres:{
        label:"Autres établissements", icon:"🏛️",
        stats:[
          {val:"4", lbl:"Types d'établissements"},
          {val:"1 150", lbl:"Effectif cumulé"},
          {val:"15", lbl:"Partenariats"}
        ],
        modules:[
          {title:"Écoles techniques & professionnelles", desc:"Filières industrielles et tertiaires, plateaux techniques et ateliers pratiques."},
          {title:"Instituts spécialisés", desc:"Santé, informatique, arts, journalisme — cursus courts et diplômants."},
          {title:"Grandes écoles & concours", desc:"Préparation aux concours d'entrée, classement des admis et quotas."},
          {title:"Formation à distance & e-learning", desc:"Plateformes de cours en ligne, classes virtuelles et suivi asynchrone."},
          {title:"Partenariats internationaux", desc:"Accords d'échange, double-diplomation et mobilité étudiante."}
        ]
      }
    }
  }
};

const SECTION_ORDER = ["primaire","secondaire","superieur"];
