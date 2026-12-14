module EduCloud.Tests
open System
open Xunit
open FsCheck.Xunit
open EduCloud.Contracts
open EduCloud.AcademicCalculations.Academic
open EduCloud.FinancialRules.Financial
open EduCloud.AccountingRules.Accounting
open EduCloud.PayrollRules.Payroll

[<Fact>]
let ``moyenne ponderee ignore les absents`` () =
    let marks = [ { Score = Some 12m; MaxScore = 20m; Weight = 1m; Absent = false }
                  { Score = Some 18m; MaxScore = 20m; Weight = 2m; Absent = false }
                  { Score = None; MaxScore = 20m; Weight = 1m; Absent = true } ]
    Assert.Equal(Some 16m, subjectAverage 20m 2 marks)

[<Fact>]
let ``rangs ex aequo`` () =
    Assert.Equal<(string * int) list>([ "a", 1; "b", 2; "c", 2; "d", 4 ], rank [ "a", 15m; "b", 12m; "c", 12m; "d", 8m ])

[<Property>]
let ``echeancier conserve le total`` (total: uint32) (n: byte) =
    let n = int n % 24 + 1
    let i = { Total = decimal total; Currency = XAF; Installments = n; FirstDue = DateOnly(2026, 10, 1); IntervalMonths = 1; Decimals = 0 }
    List.sumBy (fun x -> x.Amount) (schedule i) = decimal total

[<Fact>]
let ``ecritures equilibrees`` () =
    Assert.True(isBalanced (propose defaultMap (InvoiceIssued 100000m)))
    Assert.True(isBalanced (propose defaultMap (PaymentReceived(50000m, MobileMoney))))

[<Fact>]
let ``paie : net = brut - retenues + indemnites`` () =
    let p = payslip { Gross = 300000m; Allowances = 10000m; Params = demoParams }
    Assert.Equal(p.Gross - p.Pension - p.Cfc - p.IncomeTax + p.Allowances, p.Net)

[<Fact>]
let ``cle de base interdite detectee`` () =
    Assert.Equal<string list>([ "connection_string" ], Guard.containsForbidden [ "amount"; "connection_string" ])
