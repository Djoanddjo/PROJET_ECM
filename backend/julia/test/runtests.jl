using Test, EduCloudStatistics
using EduCloudStatistics: Rng, next_float!
@testset "EduCloudStatistics" begin
    @test next_float!(Rng(42)) == next_float!(Rng(42))                     # reproductibilité
    @test 0 <= next_float!(Rng(1)) < 1
    f = holt_forecast([100.0, 110, 121, 130, 142], 2); @test f.forecast[2] > f.forecast[1] > 142
    @test mann_kendall([1.0, 2, 3, 4, 5, 6, 7, 8]).trend == :increasing
    @test linear_trend([2.0, 4, 6, 8]).slope ≈ 2
    r = assign_teachers([4.0 1 3; 2 0 5; 3 2 2]); @test r.total_cost == 5.0
    @test schedule_load_balance([5.0, 4, 3, 3, 3], 2).makespan == 10.0
    a = budget_monte_carlo(students=400.0, fee=150000.0, collection_mean=0.85, collection_sd=0.05, expenses=40_000_000.0, growth_sd=0.03, runs=2000, seed=7)
    b = budget_monte_carlo(students=400.0, fee=150000.0, collection_mean=0.85, collection_sd=0.05, expenses=40_000_000.0, growth_sd=0.03, runs=2000, seed=7)
    @test a == b
end
