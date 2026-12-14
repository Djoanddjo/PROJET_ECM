/// Règles financières : échéancier de frais, pénalités de retard. Ne touche jamais à la base.
module EduCloud.FinancialRules.Financial

open System
open EduCloud.Contracts
open EduCloud.Rules

type ScheduleInput = { Total: decimal; Currency: Currency; Installments: int; FirstDue: DateOnly; IntervalMonths: int; Decimals: int }
type Installment = { No: int; Due: DateOnly; Amount: decimal }

/// Répartition exacte : le total est conservé au centime près (le reliquat va à la dernière échéance).
/// XAF n'a pas de subdivision : Decimals = 0.
let schedule (i: ScheduleInput) : Installment list =
    let each = Rounding.round i.Decimals (i.Total / decimal i.Installments)
    [ for n in 1 .. i.Installments ->
        let amount = if n = i.Installments then i.Total - each * decimal (i.Installments - 1) else each
        { No = n; Due = i.FirstDue.AddMonths((n - 1) * i.IntervalMonths); Amount = amount } ]

/// Pénalité de retard simple : taux par mois entamé, plafonnée.
let latePenalty (amountDue: decimal) (monthlyRate: decimal) (monthsLate: int) (capRate: decimal) decimals =
    let raw = amountDue * monthlyRate * decimal monthsLate
    Rounding.round decimals (min raw (amountDue * capRate))

let calculate (env: Envelope<ScheduleInput>) : CalcResult<Installment list> =
    let errs =
        Guard.validateEnvelope env
        @ [ if env.Payload.Installments < 1 || env.Payload.Installments > 24 then
                yield { Code = "INSTALLMENTS"; Message = "Entre 1 et 24 échéances"; Field = Some "installments" }
            if env.Payload.Total < 0m then
                yield { Code = "TOTAL"; Message = "Montant négatif"; Field = Some "total" } ]
    match errs with
    | [] -> { CorrelationId = env.CorrelationId; CalcVersion = Version.Financial; Value = Some(schedule env.Payload); Warnings = []; Errors = [] }
    | e -> { CorrelationId = env.CorrelationId; CalcVersion = Version.Financial; Value = None; Warnings = []; Errors = e }
