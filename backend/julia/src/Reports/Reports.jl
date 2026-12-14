"Synthèse consolidée à partir d'agrégats par bâtiment (jamais de lignes nominatives, §13.3)."
function consolidated_summary(per_building::Dict{String,Float64})
    vals = collect(values(per_building))
    return (total = sum(vals), mean = mean(vals), max_building = argmax(per_building),
            min_building = argmin(per_building), buildings = length(vals), calc_version = CALC_VERSION)
end
