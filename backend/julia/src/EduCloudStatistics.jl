"""
EduCloudStatistics — analytique, prévision, simulation et optimisation (ADR-010).
Règles (document §9.2) : jeux de données minimisés/agrégés ; AUCUN accès base ; aucune écriture métier
(Rust valide et persiste) ; résultats reproductibles (PRNG explicite, graine fournie par le contrat).
"""
module EduCloudStatistics
using Statistics, Dates
export Rng, next_float!, randn!, holt_forecast, linear_trend, mann_kendall, enrollment_forecast,
       collection_projection, budget_monte_carlo, assign_teachers, schedule_load_balance, consolidated_summary

const CALC_VERSION = "JL-1.0.0"

# PRNG mulberry32 : identique au miroir JavaScript du frontend → mêmes tirages pour une même graine.
mutable struct Rng; s::UInt32; end
Rng(seed::Integer) = Rng(UInt32(seed % UInt32))
function next_float!(r::Rng)
    r.s += 0x6D2B79F5
    t = (r.s ⊻ (r.s >> 15)) * (r.s | 0x00000001)
    t = (t + ((t ⊻ (t >> 7)) * (t | 0x00000061))) ⊻ t
    return Float64((t ⊻ (t >> 14))) / 4294967296.0
end
function randn!(r::Rng)            # Box-Muller
    u = max(next_float!(r), 1e-12); v = next_float!(r)
    return sqrt(-2log(u)) * cos(2π * v)
end

include("Forecasting/Forecasting.jl")
include("FinancialAnalytics/FinancialAnalytics.jl")
include("Optimization/Optimization.jl")
include("Simulation/Simulation.jl")
include("Reports/Reports.jl")
end
