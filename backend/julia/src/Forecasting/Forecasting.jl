"Lissage exponentiel double (Holt) avec intervalle approximatif ; tendance OLS ; test de Mann-Kendall."
function holt_forecast(y::Vector{Float64}, h::Int; α=0.5, β=0.3)
    n = length(y); n >= 3 || throw(ArgumentError("au moins 3 observations"))
    level, trend = y[1], y[2] - y[1]
    resid = Float64[]
    for t in 2:n
        pred = level + trend
        push!(resid, y[t] - pred)
        new_level = α * y[t] + (1 - α) * (level + trend)
        trend = β * (new_level - level) + (1 - β) * trend
        level = new_level
    end
    σ = std(resid)
    pts = [level + k * trend for k in 1:h]
    return (forecast = pts, lower = [p - 1.96σ * sqrt(k) for (k, p) in enumerate(pts)],
            upper = [p + 1.96σ * sqrt(k) for (k, p) in enumerate(pts)], sigma = σ, calc_version = CALC_VERSION)
end

function linear_trend(y::Vector{Float64})
    n = length(y); x = collect(1.0:n)
    slope = cov(x, y) / var(x)
    return (slope = slope, intercept = mean(y) - slope * mean(x), r2 = cor(x, y)^2)
end

"Mann-Kendall : :increasing / :decreasing / :none au seuil ~5 % (z = ±1.96)."
function mann_kendall(y::Vector{Float64})
    n = length(y); s = 0
    for i in 1:n-1, j in i+1:n; s += sign(y[j] - y[i]); end
    v = n * (n - 1) * (2n + 5) / 18
    z = s > 0 ? (s - 1) / sqrt(v) : s < 0 ? (s + 1) / sqrt(v) : 0.0
    return (S = s, z = z, trend = z > 1.96 ? :increasing : z < -1.96 ? :decreasing : :none)
end

"Prévision d'effectifs par bâtiment : entrée = effectifs annuels agrégés (aucune donnée nominative)."
enrollment_forecast(history::Vector{Float64}, horizon::Int) =
    (; holt_forecast(history, horizon)..., trend = mann_kendall(history).trend)
