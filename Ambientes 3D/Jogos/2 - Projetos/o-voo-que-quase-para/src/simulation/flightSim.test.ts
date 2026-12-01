import assert from 'node:assert/strict';
import {
  FIXED_DT,
  HummingbirdSimulation,
  PERCH_POSITION,
} from './flightSim.ts';

function runTests(): void {
  console.log('Running O Voo que Quase Para — deterministic simulation test suite...');

  // TEST 1: Reproducibility with same seed
  {
    const simA = new HummingbirdSimulation('primeira-rota', 4207);
    const simB = new HummingbirdSimulation('primeira-rota', 4207);

    for (let i = 0; i < 120 * 14; i++) {
      simA.stepFixed(FIXED_DT);
      simB.stepFixed(FIXED_DT);
    }

    const tA = simA.getTelemetry();
    const tB = simB.getTelemetry();
    assert.deepEqual(tA.position, tB.position, 'Same seed must produce identical positions');
    assert.equal(tA.energy, tB.energy, 'Same seed must produce identical energy');
    assert.deepEqual(
      simA.getRouteComparison().current.visitedOrder,
      simB.getRouteComparison().current.visitedOrder,
      'Same seed must produce identical visit order',
    );
    console.log('  [PASS] Seed reproducibility');
  }

  // TEST 2: Slow-motion (0.25x) invariance — must NOT alter energy or recorded trajectories
  {
    const simNormal = new HummingbirdSimulation('primeira-rota', 4207);
    const simSlow = new HummingbirdSimulation('primeira-rota', 4207);
    simNormal.timeScale = 1;
    simSlow.timeScale = 0.25;

    // Advance 1x for 12 real seconds (720 frames @ 60fps = 12 sim seconds)
    const frameDt = 1 / 60;
    for (let i = 0; i < 720; i++) {
      simNormal.advanceRealTime(frameDt);
    }

    // Advance 0.25x for 48 real seconds (2880 frames @ 60fps = 12 sim seconds)
    for (let i = 0; i < 2880; i++) {
      simSlow.advanceRealTime(frameDt);
    }

    const rNormal = simNormal.getRouteComparison();
    const rSlow = simSlow.getRouteComparison();
    const tNormal = simNormal.getTelemetry();
    const tSlow = simSlow.getTelemetry();

    assert.ok(
      Math.abs(tNormal.simTime - tSlow.simTime) < 1e-6,
      `Simulated time should match (${tNormal.simTime} vs ${tSlow.simTime})`,
    );
    assert.ok(
      Math.abs(tNormal.energy - tSlow.energy) < 1e-6,
      `Energy must be invariant under slow-mo (${tNormal.energy} vs ${tSlow.energy})`,
    );
    assert.ok(
      Math.abs(rNormal.current.totalDistanceM - rSlow.current.totalDistanceM) < 1e-6,
      'Current route distance must be identical at 1x and 0.25x',
    );
    assert.ok(
      Math.abs(rNormal.current.relativeEnergySpent - rSlow.current.relativeEnergySpent) < 1e-6,
      'Current route energy must be identical at 1x and 0.25x',
    );
    assert.deepEqual(
      rNormal.previous?.visitedOrder,
      rSlow.previous?.visitedOrder,
      'Completed route visit sequence must be identical at 1x and 0.25x',
    );
    console.log('  [PASS] Slow-motion (1x vs 0.25x) invariance for energy and trajectories');
  }

  // TEST 3: Moving a feeder dynamically reroutes the bird, and undo restores position
  {
    const sim = new HummingbirdSimulation('primeira-rota', 4207);
    // Advance until bird is actively flying in 'aproximacao'
    let reachedFlight = false;
    for (let i = 0; i < 300; i++) {
      sim.stepFixed(FIXED_DT);
      if (sim.getTelemetry().state === 'aproximacao') {
        reachedFlight = true;
        break;
      }
    }
    assert.ok(reachedFlight, 'Bird should enter aproximacao flight state');

    const targetId = sim.getTelemetry().targetFeederId ?? 'A';
    const origPos = { ...sim.feeders.find((f) => f.id === targetId)!.position };
    sim.moveFeeder(targetId, { x: 0.58, y: 0.08, z: 0.25 }, true);
    assert.ok(sim.getTelemetry().routeJustRedirected, 'Moving target feeder must trigger immediate reroute');

    const undone = sim.undoFeederMove();
    assert.ok(undone, 'Undo must succeed');
    const restoredPos = sim.feeders.find((f) => f.id === targetId)!.position;
    assert.ok(
      Math.abs(restoredPos.x - origPos.x) < 1e-6 && Math.abs(restoredPos.z - origPos.z) < 1e-6,
      'Undo must restore exact original feeder coordinates',
    );
    console.log('  [PASS] Dynamic rerouting on feeder move + undo');
  }

  // TEST 4: Complete cycle — visits flowers, returns to perch, recovers energy, and takes off again
  {
    const sim = new HummingbirdSimulation('primeira-rota', 4207);
    let sawFeeding = false;
    let sawPerchLand = false;
    let energyAtLand = 100;
    let sawRecoveryTakeoff = false;

    for (let i = 0; i < 120 * 32; i++) {
      const events = sim.advanceRealTime(FIXED_DT);
      const tel = sim.getTelemetry();
      if (tel.state === 'alimentacao') sawFeeding = true;
      for (const ev of events) {
        if (ev.type === 'perch-land') {
          sawPerchLand = true;
          energyAtLand = tel.energy;
        }
      }
      if (sawPerchLand && tel.state === 'busca' && tel.energy > energyAtLand) {
        sawRecoveryTakeoff = true;
        break;
      }
    }

    assert.ok(sawFeeding, 'Bird must feed at tubular flowers');
    assert.ok(sawPerchLand, 'Bird must return and land on perch');
    assert.ok(sawRecoveryTakeoff, 'Bird must recover energy on perch and resume flight');
    const prevRoute = sim.getRouteComparison().previous;
    assert.ok(prevRoute && prevRoute.completed && prevRoute.visitedOrder.length >= 2, 'Completed route must be recorded');
    const lastPt = prevRoute.points[prevRoute.points.length - 1];
    assert.ok(
      Math.hypot(lastPt.x - PERCH_POSITION.x, lastPt.z - PERCH_POSITION.z) < 0.02,
      'Completed route must terminate at the perch',
    );
    console.log('  [PASS] Full flight -> feed -> perch recovery -> next flight cycle');
  }

  // TEST 5: Obstacles scenario triggers spline detours
  {
    const sim = new HummingbirdSimulation('obstaculos', 4207);
    for (let i = 0; i < 120 * 24; i++) {
      sim.stepFixed(FIXED_DT);
    }
    const routes = sim.getRouteComparison();
    const totalDetours = (routes.previous?.detourCount ?? 0) + routes.current.detourCount;
    assert.ok(totalDetours > 0, `Obstacles scenario must produce spline detours (got ${totalDetours})`);
    console.log(`  [PASS] Obstacles spline detouring (${totalDetours} detours recorded)`);
  }

  // TEST 6: Pause & reset do not corrupt state
  {
    const sim = new HummingbirdSimulation('primeira-rota', 4207);
    sim.advanceRealTime(0.5);
    sim.paused = true;
    const beforePause = sim.getTelemetry();
    sim.advanceRealTime(1.0);
    const afterPause = sim.getTelemetry();
    assert.equal(beforePause.simTime, afterPause.simTime, 'Paused simulation must not advance');

    sim.reset('primeira-rota', 4207);
    assert.equal(sim.getTelemetry().simTime, 0, 'Reset must restore simTime to 0');
    console.log('  [PASS] Pause and reset state integrity');
  }

  console.log('All 6 simulation tests passed!');
}

runTests();
