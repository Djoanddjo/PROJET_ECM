/// Contrats d'échange Rust → F# (document directeur §9.3) : JSON versionné, entrées explicites,
/// aucun secret DB, aucun identifiant de base/tenant. F# ne décide jamais de la cible DB.
namespace EduCloud.Contracts

open System

module Constants =
    [<Literal>]
    let SchemaVersion = 1

type Currency = XAF | EUR | USD

type Envelope<'T> =
    { CorrelationId: Guid
      SchemaVersion: int
      IdempotencyKey: string
      TimeoutMs: int
      RuleVersion: string
      Payload: 'T }

type Warning = { Code: string; Message: string }
type CalcError = { Code: string; Message: string; Field: string option }

type CalcResult<'T> =
    { CorrelationId: Guid
      CalcVersion: string
      Value: 'T option
      Warnings: Warning list
      Errors: CalcError list }

module Guard =
    /// Clés interdites dans tout payload (§7.2 : jamais de secret DB ni de pouvoir de sélection de base vers F#/Julia)
    let forbiddenKeys =
        set [ "connection_string"; "connectionstring"; "db_name"; "database"; "database_ref"; "secret_ref"
              "password"; "tenant_id"; "dsn"; "host" ]

    let containsForbidden (keys: string seq) =
        keys |> Seq.filter (fun k -> forbiddenKeys.Contains(k.ToLowerInvariant())) |> Seq.toList

    let validateEnvelope (e: Envelope<'T>) : CalcError list =
        [ if e.SchemaVersion <> Constants.SchemaVersion then
              yield { Code = "SCHEMA_VERSION"; Message = $"Version de schéma non supportée : {e.SchemaVersion}"; Field = Some "schemaVersion" }
          if String.IsNullOrWhiteSpace e.IdempotencyKey then
              yield { Code = "IDEMPOTENCY_KEY"; Message = "Clé d'idempotence obligatoire"; Field = Some "idempotencyKey" }
          if e.TimeoutMs <= 0 || e.TimeoutMs > 30000 then
              yield { Code = "TIMEOUT"; Message = "Délai maximum requis (1..30000 ms)"; Field = Some "timeoutMs" } ]
