# backend/fsharp — règles métier déterministes (ADR-009)
Projets : Contracts, Rules, AcademicCalculations, FinancialRules, AccountingRules, PayrollRules, Service (HTTP interne), tests (xUnit + FsCheck).
Principes (§9.1) : entrées explicites (unités, arrondis, devise, version de règle) ; sortie = résultat + `calcVersion` + avertissements + erreurs ;
**aucun accès PostgreSQL**, aucune décision d'autorisation, aucun secret DB (le service rejette les clés `connection_string`, `database`, `tenant_id`…).
Génération de la solution : `dotnet new sln -n EduCloud.FSharp && dotnet sln add src/*/*.fsproj tests/*/*.fsproj` puis `dotnet test`.
> Statut : code écrit mais **non compilé** dans l'environnement de livraison (pas de SDK .NET). À compiler/tester avant usage. Barème de paie = démonstration.
