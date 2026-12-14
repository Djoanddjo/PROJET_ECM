# backend/julia — analytique, prévision, simulation, optimisation (ADR-010)
Modules : Forecasting (Holt, tendance, Mann-Kendall), FinancialAnalytics, Optimization (hongrois, LPT), Simulation (Monte-Carlo, graine explicite), Reports.
Principes (§9.2) : données minimisées/agrégées, aucun accès base, aucune écriture métier, résultats reproductibles (PRNG mulberry32 partagé avec le miroir JS).
Lancer : `julia --project=. -e 'using Pkg; Pkg.test()'`.
> Statut : code écrit mais **non exécuté** dans l'environnement de livraison (pas de Julia). Le miroir JS du frontend reproduit les mêmes algorithmes.
