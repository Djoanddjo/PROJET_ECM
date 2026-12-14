/// Règles de paie. BARÈME DE DÉMONSTRATION (CM-DEMO-1.0.0) : les taux, plafonds et tranches sont des PARAMÈTRES
/// versionnés, à faire valider par un juriste/expert paie avant toute mise en production (document §17.1).
module EduCloud.PayrollRules.Payroll

open EduCloud.Contracts
open EduCloud.Rules

type Bracket = { UpTo: decimal option; Rate: decimal }   // annuel
type PayrollParams =
    { PensionEmployeeRate: decimal; PensionCeiling: decimal   // cotisation salarié plafonnée (mensuel)
      CfcRate: decimal                                        // contribution sur salaire brut
      ProfessionalAbatement: decimal                          // abattement forfaitaire sur l'assiette fiscale
      Brackets: Bracket list }

let demoParams =
    { PensionEmployeeRate = 0.028m; PensionCeiling = 750000m; CfcRate = 0.01m; ProfessionalAbatement = 0.30m
      Brackets = [ { UpTo = Some 2000000m; Rate = 0.10m }; { UpTo = Some 3000000m; Rate = 0.15m }
                   { UpTo = Some 5000000m; Rate = 0.25m }; { UpTo = None; Rate = 0.35m } ] }

type PayslipInput = { Gross: decimal; Allowances: decimal; Params: PayrollParams }
type Payslip = { Gross: decimal; Pension: decimal; Cfc: decimal; IncomeTax: decimal; Allowances: decimal; Net: decimal }

let progressiveTax (brackets: Bracket list) (annualBase: decimal) =
    let rec go lower remaining acc = function
        | [] -> acc
        | b :: rest ->
            let upper = defaultArg b.UpTo System.Decimal.MaxValue
            let slice = min remaining (upper - lower)
            if slice <= 0m then acc else go upper (remaining - slice) (acc + slice * b.Rate) rest
    go 0m annualBase 0m brackets

let payslip (i: PayslipInput) : Payslip =
    let p = i.Params
    let pension = Rounding.round 0 (min i.Gross p.PensionCeiling * p.PensionEmployeeRate)
    let cfc = Rounding.round 0 (i.Gross * p.CfcRate)
    let annualBase = max 0m ((i.Gross - pension) * 12m * (1m - p.ProfessionalAbatement))
    let tax = Rounding.round 0 (progressiveTax p.Brackets annualBase / 12m)
    { Gross = i.Gross; Pension = pension; Cfc = cfc; IncomeTax = tax; Allowances = i.Allowances
      Net = i.Gross - pension - cfc - tax + i.Allowances }

let calculate (env: Envelope<PayslipInput>) : CalcResult<Payslip> =
    let errs = Guard.validateEnvelope env @ [ if env.Payload.Gross < 0m then yield { Code = "GROSS"; Message = "Brut négatif"; Field = Some "gross" } ]
    { CorrelationId = env.CorrelationId; CalcVersion = Version.Payroll
      Value = (if errs.IsEmpty then Some(payslip env.Payload) else None)
      Warnings = [ { Code = "DEMO_RATES"; Message = "Barème de démonstration non validé légalement" } ]; Errors = errs }
