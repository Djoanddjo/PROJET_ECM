/// Primitives déterministes communes : arrondis explicites, unités, versions de règles.
namespace EduCloud.Rules

open System

module Rounding =
    /// Arrondi « half away from zero » explicite (jamais l'arrondi bancaire par défaut de .NET).
    let round (decimals: int) (x: decimal) = Math.Round(x, decimals, MidpointRounding.AwayFromZero)

module Version =
    [<Literal>]
    let Academic = "ACAD-1.0.0"
    [<Literal>]
    let Financial = "FIN-1.0.0"
    [<Literal>]
    let Accounting = "ACC-1.0.0"
    /// Barème de démonstration : à valider juridiquement avant production (document §17.1).
    [<Literal>]
    let Payroll = "CM-DEMO-1.0.0"

module Policy =
    /// Validation de politique métier générique : liste de règles (nom, prédicat) → violations.
    let check (rules: (string * ('a -> bool)) list) (x: 'a) =
        rules |> List.filter (fun (_, p) -> not (p x)) |> List.map fst
