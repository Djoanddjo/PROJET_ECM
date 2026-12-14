/// Calculs académiques déterministes : moyennes pondérées, rangs, mentions, bulletin.
module EduCloud.AcademicCalculations.Academic

open EduCloud.Contracts
open EduCloud.Rules

type Mark = { Score: decimal option; MaxScore: decimal; Weight: decimal; Absent: bool }
type SubjectInput = { SubjectCode: string; Coefficient: decimal; Marks: Mark list }
type SubjectAverage = { SubjectCode: string; Coefficient: decimal; Average: decimal option; Rank: int option }
type BulletinInput = { ScaleMax: decimal; PassMark: decimal; Decimals: int; Subjects: SubjectInput list }
type Bulletin = { Lines: SubjectAverage list; Average: decimal option; Mention: string; Passed: bool }

/// Moyenne d'une matière ramenée à ScaleMax. Absents non justifiés exclus ; aucune note => None.
let subjectAverage scaleMax decimals (marks: Mark list) =
    let valid = marks |> List.filter (fun m -> not m.Absent && m.Score.IsSome && m.MaxScore > 0m && m.Weight > 0m)
    match valid with
    | [] -> None
    | _ ->
        let num = valid |> List.sumBy (fun m -> m.Score.Value / m.MaxScore * scaleMax * m.Weight)
        let den = valid |> List.sumBy (fun m -> m.Weight)
        Some(Rounding.round decimals (num / den))

let mention scaleMax (avg: decimal) =
    let r = avg / scaleMax * 20m   // seuils exprimés sur 20
    if r >= 16m then "Très bien" elif r >= 14m then "Bien" elif r >= 12m then "Assez bien" elif r >= 10m then "Passable" else "Insuffisant"

let bulletin (i: BulletinInput) : Bulletin =
    let lines =
        i.Subjects |> List.map (fun s ->
            ({ SubjectCode = s.SubjectCode; Coefficient = s.Coefficient
               Average = subjectAverage i.ScaleMax i.Decimals s.Marks; Rank = None } : SubjectAverage))
    let graded = lines |> List.choose (fun l -> l.Average |> Option.map (fun a -> a, l.Coefficient))
    let den = graded |> List.sumBy snd
    let avg = if den = 0m then None else Some(Rounding.round i.Decimals ((graded |> List.sumBy (fun (a, c) -> a * c)) / den))
    { Lines = lines; Average = avg
      Mention = avg |> Option.map (mention i.ScaleMax) |> Option.defaultValue "Non classé"
      Passed = avg |> Option.exists (fun a -> a >= i.PassMark) }

/// Rangs « compétition » : à égalité, même rang, puis saut (1,2,2,4).
let rank (averages: (string * decimal) list) : (string * int) list =
    let sorted = averages |> List.sortByDescending snd
    sorted |> List.mapi (fun idx (id, a) -> id, 1 + (sorted |> List.findIndex (fun (_, b) -> b = a)))

let calculate (env: Envelope<BulletinInput>) : CalcResult<Bulletin> =
    match Guard.validateEnvelope env with
    | [] ->
        let b = bulletin env.Payload
        let w = [ if b.Average.IsNone then yield { Code = "NO_MARKS"; Message = "Aucune note exploitable" } ]
        { CorrelationId = env.CorrelationId; CalcVersion = Version.Academic; Value = Some b; Warnings = w; Errors = [] }
    | errs -> { CorrelationId = env.CorrelationId; CalcVersion = Version.Academic; Value = None; Warnings = []; Errors = errs }
