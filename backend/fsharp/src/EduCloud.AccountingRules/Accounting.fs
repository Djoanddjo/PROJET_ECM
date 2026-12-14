/// Règles comptables : PROPOSE des écritures équilibrées (plan OHADA paramétrable). Rust valide et persiste ;
/// F# n'a pas d'autorité sur l'écriture finale.
module EduCloud.AccountingRules.Accounting

open EduCloud.Contracts
open EduCloud.Rules

type AccountMap = { Customers: string; Revenue: string; Cash: string; Bank: string; MobileMoney: string }
/// Valeurs par défaut de DÉMONSTRATION (SYSCOHADA) : à confirmer par l'expert-comptable de l'établissement.
let defaultMap = { Customers = "411"; Revenue = "706"; Cash = "571"; Bank = "521"; MobileMoney = "585" }

type Line = { Account: string; Debit: decimal; Credit: decimal; Memo: string }
type PaymentMethod = Cash | MobileMoney | BankTransfer | Cheque | Card
type Source = InvoiceIssued of total: decimal | PaymentReceived of amount: decimal * PaymentMethod

let private treasury (m: AccountMap) = function
    | Cash -> m.Cash
    | MobileMoney -> m.MobileMoney
    | BankTransfer | Cheque | Card -> m.Bank

let propose (map: AccountMap) (s: Source) : Line list =
    match s with
    | InvoiceIssued t ->
        [ { Account = map.Customers; Debit = t; Credit = 0m; Memo = "Facture élève" }
          { Account = map.Revenue; Debit = 0m; Credit = t; Memo = "Frais de scolarité" } ]
    | PaymentReceived(a, m) ->
        [ { Account = treasury map m; Debit = a; Credit = 0m; Memo = "Encaissement" }
          { Account = map.Customers; Debit = 0m; Credit = a; Memo = "Règlement client" } ]

let isBalanced (lines: Line list) =
    let d = lines |> List.sumBy (fun l -> l.Debit)
    let c = lines |> List.sumBy (fun l -> l.Credit)
    d = c && d > 0m

let calculate (env: Envelope<AccountMap * Source>) : CalcResult<Line list> =
    let map, src = env.Payload
    let lines = propose map src
    let errs = Guard.validateEnvelope env @ [ if not (isBalanced lines) then yield { Code = "UNBALANCED"; Message = "Écriture non équilibrée ou nulle"; Field = None } ]
    { CorrelationId = env.CorrelationId; CalcVersion = Version.Accounting
      Value = (if errs.IsEmpty then Some lines else None); Warnings = []; Errors = errs }
