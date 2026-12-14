"""
Affectation enseignants→cours à coût minimal : algorithme hongrois O(n³) (matrice carrée).
Retourne (assignment[i] = colonne affectée à la ligne i, total_cost).
"""
function assign_teachers(cost::Matrix{Float64})
    n = size(cost, 1); size(cost, 2) == n || throw(ArgumentError("matrice carrée requise"))
    u = zeros(n)                       # potentiels lignes 1..n
    v = zeros(n + 1)                   # potentiels colonnes : index j+1 pour la colonne j (0..n)
    p = zeros(Int, n + 1)              # p[j+1] = ligne affectée à la colonne j
    way = zeros(Int, n + 1)
    for i in 1:n
        p[1] = i; j0 = 0
        minv = fill(Inf, n + 1); used = fill(false, n + 1)
        while true
            used[j0+1] = true; i0 = p[j0+1]; delta = Inf; j1 = 0
            for j in 1:n
                used[j+1] && continue
                cur = cost[i0, j] - u[i0] - v[j+1]
                if cur < minv[j+1]; minv[j+1] = cur; way[j+1] = j0; end
                if minv[j+1] < delta; delta = minv[j+1]; j1 = j; end
            end
            for j in 0:n
                if used[j+1]; u[p[j+1]] += delta; v[j+1] -= delta; else; minv[j+1] -= delta; end
            end
            j0 = j1
            p[j0+1] == 0 && break
        end
        while true
            j1 = way[j0+1]; p[j0+1] = p[j1+1]; j0 = j1
            j0 == 0 && break
        end
    end
    assignment = zeros(Int, n)
    for j in 1:n; assignment[p[j+1]] = j; end
    return (assignment = assignment, total_cost = sum(cost[i, assignment[i]] for i in 1:n), calc_version = CALC_VERSION)
end

"Équilibrage de charge (LPT) : répartit des tâches (heures) sur k ressources (salles, surveillants)."
function schedule_load_balance(hours::Vector{Float64}, k::Int)
    load = zeros(k); owner = zeros(Int, length(hours))
    for i in sortperm(hours; rev = true)
        r = argmin(load); load[r] += hours[i]; owner[i] = r
    end
    return (owner = owner, load = load, makespan = maximum(load), calc_version = CALC_VERSION)
end
