"Projection d'encaissements à partir d'un taux de recouvrement historique par échéance."
function collection_projection(due::Vector{Float64}, historical_rates::Vector{Float64})
    length(due) == length(historical_rates) || throw(ArgumentError("longueurs différentes"))
    expected = due .* historical_rates
    return (expected = expected, total_due = sum(due), total_expected = sum(expected),
            collection_rate = sum(expected) / sum(due), calc_version = CALC_VERSION)
end
