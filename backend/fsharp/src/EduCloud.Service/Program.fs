/// Petit service .NET PRIVÉ (§9.1) : HTTP interne JSON versionné, SANS accès PostgreSQL.
/// POST /v1/academic/bulletin · /v1/financial/schedule · /v1/accounting/propose · /v1/payroll/payslip · GET /healthz
open System.Text.Json
open System.Text.Json.Serialization
open Microsoft.AspNetCore.Builder
open Microsoft.AspNetCore.Http
open EduCloud.Contracts

let json =
    let o = JsonSerializerOptions(PropertyNamingPolicy = JsonNamingPolicy.CamelCase)
    o.Converters.Add(JsonFSharpConverter())
    o

/// Refuse tout payload contenant une clé de connexion/base/tenant (§7.2, §9.3) avant toute désérialisation métier.
let rec keysOf (e: JsonElement) : string list =
    match e.ValueKind with
    | JsonValueKind.Object -> [ for p in e.EnumerateObject() do yield p.Name; yield! keysOf p.Value ]
    | JsonValueKind.Array -> [ for x in e.EnumerateArray() do yield! keysOf x ]
    | _ -> []

let handle<'i, 'o> (f: Envelope<'i> -> CalcResult<'o>) (ctx: HttpContext) =
    task {
        use! doc = JsonDocument.ParseAsync(ctx.Request.Body)
        match Guard.containsForbidden (keysOf doc.RootElement) with
        | [] ->
            let env = JsonSerializer.Deserialize<Envelope<'i>>(doc.RootElement.GetRawText(), json)
            return Results.Json(f env, json)
        | bad -> return Results.Json({| errors = [ for k in bad -> {| code = "FORBIDDEN_KEY"; message = $"Clé interdite : {k}" |} ] |}, json, statusCode = 400)
    }

[<EntryPoint>]
let main args =
    let app = WebApplication.CreateBuilder(args).Build()
    app.MapGet("/healthz", fun () -> "ok") |> ignore
    app.MapPost("/v1/academic/bulletin", fun ctx -> handle EduCloud.AcademicCalculations.Academic.calculate ctx) |> ignore
    app.MapPost("/v1/financial/schedule", fun ctx -> handle EduCloud.FinancialRules.Financial.calculate ctx) |> ignore
    app.MapPost("/v1/accounting/propose", fun ctx -> handle EduCloud.AccountingRules.Accounting.calculate ctx) |> ignore
    app.MapPost("/v1/payroll/payslip", fun ctx -> handle EduCloud.PayrollRules.Payroll.calculate ctx) |> ignore
    app.Run()
    0
