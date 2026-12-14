"Simulation budgétaire Monte-Carlo reproductible : recettes (effectif × frais × recouvrement) − charges."
function budget_monte_carlo(; students::Float64, fee::Float64, collection_mean::Float64, collection_sd::Float64,
                            expenses::Float64, growth_sd::Float64, runs::Int=5000, seed::Integer=42)
    rng = Rng(seed); res = Vector{Float64}(undef, runs)
    for i in 1:runs
        n = students * (1 + growth_sd * randn!(rng))
        c = clamp(collection_mean + collection_sd * randn!(rng), 0.0, 1.0)
        res[i] = n * fee * c - expenses
    end
    sort!(res)
    q(p) = res[clamp(ceil(Int, p * runs), 1, runs)]
    return (mean = mean(res), p05 = q(0.05), p50 = q(0.5), p95 = q(0.95),
            prob_deficit = count(<(0), res) / runs, runs = runs, seed = seed, calc_version = CALC_VERSION)
end
