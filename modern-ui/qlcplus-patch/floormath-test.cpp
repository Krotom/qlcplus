// Standalone checks of chooseFloorAim (the same header the XY pad uses).
#include <cstdio>
#include <cstdlib>
#include "floormath.h"

static int failures = 0;
#define CHECK(cond, ...) do { if (!(cond)) { failures++; std::printf("FAIL: "); std::printf(__VA_ARGS__); std::printf("\n"); } } while (0)

static bool samePoint(double pan, double tilt, double pan0, double tilt0, bool tipped)
{
    // same direction: pan differs by whole turns, or by 180 + whole turns with the tilt mirrored (270 total)
    double dp = std::fmod(std::fabs(pan - pan0), 360.0);
    if (!tipped) return (dp < 1e-6 || dp > 360 - 1e-6) && std::fabs(tilt - tilt0) < 1e-6;
    return std::fabs(dp - 180.0) < 1e-6 && std::fabs(tilt - (270.0 - tilt0)) < 1e-6;
}

int main()
{
    const double maxPan = 540.0, maxTilt = 270.0;

    // 1. every result points in the same direction as the input and stays inside the travel
    srand(1);
    for (int i = 0; i < 100000; i++)
    {
        double pan = fmod(double(rand()) / RAND_MAX * 360.0, 360.0);
        double tilt = double(rand()) / RAND_MAX * 135.0 + 67.5;     // 67.5 .. 202.5, a plausible span of tilt positions
        double rp = double(rand()) / RAND_MAX * maxPan, rt = double(rand()) / RAND_MAX * maxTilt;
        FloorAim a = chooseFloorAim(pan, tilt, maxPan, maxTilt, rp, rt);
        CHECK(a.pan >= -1e-6 && a.pan <= maxPan + 1e-6, "pan %.3f out of travel", a.pan);
        CHECK(a.tilt >= -1e-6 && a.tilt <= maxTilt + 1e-6, "tilt %.3f out of travel", a.tilt);
        CHECK(samePoint(a.pan, a.tilt, pan, tilt, a.tipped), "pan %.2f tilt %.2f -> %.2f / %.2f (tipped %d) is another direction", pan, tilt, a.pan, a.tilt, a.tipped);
    }

    // 2. the move is never longer than what the old scheme (whole turns only) would do
    double worse = 0, better = 0, total = 0;
    for (int i = 0; i < 100000; i++)
    {
        double pan = fmod(double(rand()) / RAND_MAX * 360.0, 360.0);
        double tilt = double(rand()) / RAND_MAX * 135.0 + 67.5;
        double rp = double(rand()) / RAND_MAX * maxPan, rt = double(rand()) / RAND_MAX * maxTilt;
        FloorAim a = chooseFloorAim(pan, tilt, maxPan, maxTilt, rp, rt);
        double oldPan = pan, oldDist = std::fabs(pan - rp);
        for (double c = pan + 360.0; c <= maxPan; c += 360.0) if (std::fabs(c - rp) < oldDist) { oldDist = std::fabs(c - rp); oldPan = c; }
        double oldMove = std::fabs(oldPan - rp) / maxPan + std::fabs(tilt - rt) / maxTilt;
        double newMove = std::fabs(a.pan - rp) / maxPan + std::fabs(a.tilt - rt) / maxTilt;
        total += 1; if (newMove > oldMove + 0.2 + 1e-9) worse++; if (newMove < oldMove - 1e-9) better++;
        CHECK(newMove <= oldMove + 0.2 + 1e-9, "move got longer: %.3f vs %.3f", newMove, oldMove);
    }
    std::printf("shorter move in %.1f %% of random cases, never longer than old + the end-stop allowance\n", 100.0 * better / total);

    // 3. crossing the point right below the head: the target direction swings 180 degrees in pan with the tilt near its centre.
    //    The old scheme spins the pan about half a turn, the new one stays near the same pan and tips through the vertical.
    double refPan = 80.0, refTilt = 140.0;
    FloorAim after = chooseFloorAim(260.0, 130.0, maxPan, maxTilt, refPan, refTilt);   // target now on the other side
    std::printf("nadir crossing: from pan %.0f tilt %.0f, target pan 260 tilt 130 -> pan %.1f tilt %.1f tipped %d (old scheme: pan spin of 180)\n", refPan, refTilt, after.pan, after.tilt, after.tipped);
    CHECK(after.tipped && std::fabs(after.pan - refPan) < 120.0, "nadir crossing should tip the head");

    // 4. a head that can only turn 360 degrees and tilt 180: still valid
    FloorAim s = chooseFloorAim(100.0, 90.0, 360.0, 180.0, 300.0, 90.0);
    std::printf("360/180 head: pan %.1f tilt %.1f tipped %d\n", s.pan, s.tilt, s.tipped);
    CHECK(s.pan >= 0 && s.pan <= 360 && s.tilt >= 0 && s.tilt <= 180, "360/180 out of travel");

    // 5. first move from the middle of the travel keeps well away from the end stops
    FloorAim f = chooseFloorAim(10.0, 135.0 - 40.0, maxPan, maxTilt, maxPan / 2, maxTilt / 2);
    std::printf("first move: pan %.1f tilt %.1f tipped %d\n", f.pan, f.tilt, f.tipped);

    // 6. no tilt channel (maxTilt 0): only whole turns, tilt untouched
    FloorAim n = chooseFloorAim(30.0, 0.0, 540.0, 0.0, 400.0, 0.0);
    CHECK(!n.tipped && std::fabs(std::fmod(n.pan - 30.0, 360.0)) < 1e-6, "no-tilt head must not tip");

    // 7. tipping off: only whole-turn solutions, still the same direction and inside the travel
    srand(7);
    for (int i = 0; i < 100000; i++)
    {
        double pan = fmod(double(rand()) / RAND_MAX * 360.0, 360.0);
        double tilt = double(rand()) / RAND_MAX * 135.0 + 67.5;
        double rp = double(rand()) / RAND_MAX * maxPan, rt = double(rand()) / RAND_MAX * maxTilt;
        FloorAim a = chooseFloorAim(pan, tilt, maxPan, maxTilt, rp, rt, false);
        CHECK(!a.tipped, "allowTip=false returned a tipped solution");
        CHECK(std::fabs(a.tilt - tilt) < 1e-9, "allowTip=false changed the tilt");
        CHECK(a.pan >= -1e-6 && a.pan <= maxPan + 1e-6, "pan %.3f out of travel (no tip)", a.pan);
        double dp = std::fmod(std::fabs(a.pan - pan), 360.0);
        CHECK(dp < 1e-6 || dp > 360 - 1e-6, "allowTip=false pan %.2f is not pan %.2f plus whole turns", a.pan, pan);
    }

    // 8. keep-out zones
    {
        std::vector<FloorZone> zones = { { 4.0, 0.0, 7.0, 2.0 } };
        double x = 5.0, z = 1.5;                                  // inside, nearest edge is z = 2 (0.5 away)
        CHECK(moveOutsideFloorZones(zones, 0, 0, 11, 6, x, z), "zone: no exit found");
        CHECK(!floorInAnyZone(zones, x, z) && std::fabs(x - 5.0) < 1e-9 && z > 2.0 && z < 2.01, "zone: wrong exit %.4f %.4f", x, z);

        x = 8.0; z = 1.0;                                         // outside: untouched
        CHECK(moveOutsideFloorZones(zones, 0, 0, 11, 6, x, z) && x == 8.0 && z == 1.0, "zone: a free point moved");

        zones.push_back({ 4.0, 2.0, 7.0, 4.0 });                  // two touching zones: the exit must skip the neighbour
        x = 5.0; z = 1.5;
        CHECK(moveOutsideFloorZones(zones, 0, 0, 11, 6, x, z), "zones: no exit found");
        CHECK(!floorInAnyZone(zones, x, z), "zones: exit %.4f %.4f is still inside a zone", x, z);

        std::vector<FloorZone> all = { { 0.0, 0.0, 11.0, 6.0 } };  // the whole area: no free point
        x = 3.0; z = 3.0;
        CHECK(!moveOutsideFloorZones(all, 0, 0, 11, 6, x, z) && x == 3.0 && z == 3.0, "zone: whole-area case must fail and leave the point");

        // random: every result is outside the zones and inside the bounds, free points are never moved
        srand(9);
        for (int i = 0; i < 50000; i++)
        {
            std::vector<FloorZone> zs;
            for (int k = 0; k < 3; k++)
            {
                double a0 = double(rand()) / RAND_MAX * 10.0, b0 = double(rand()) / RAND_MAX * 5.0;
                zs.push_back({ a0, b0, a0 + double(rand()) / RAND_MAX * 3.0, b0 + double(rand()) / RAND_MAX * 2.0 });
            }
            double px = double(rand()) / RAND_MAX * 11.0, pz = double(rand()) / RAND_MAX * 6.0, ox = px, oz = pz;
            bool ok = moveOutsideFloorZones(zs, 0, 0, 11, 6, px, pz);
            if (ok)
            {
                CHECK(!floorInAnyZone(zs, px, pz), "random: result inside a zone");
                CHECK(px >= 0 && px <= 11 && pz >= 0 && pz <= 6, "random: result out of the stage");
                if (!floorInAnyZone(zs, ox, oz))
                    CHECK(px == ox && pz == oz, "random: a free point moved");
            }
            else
                CHECK(px == ox && pz == oz, "random: failed move changed the point");
        }
        std::printf("zones: exits, touching zones, whole-area and random checks done\n");
    }

    // walking the aiming point: the step is the part of the way that keeps the farthest axis within what it may move
    {
        CHECK(floorStepFraction(5.0, 10.0) == 1.0, "step: a short move is done at once");
        CHECK(floorStepFraction(10.0, 10.0) == 1.0, "step: a move of exactly the allowed size is done at once");
        CHECK(std::fabs(floorStepFraction(40.0, 10.0) - 0.25) < 1e-12, "step: 40 degrees at 10 per step is a quarter");
        CHECK(floorStepFraction(40.0, 0.0) == 1.0, "step: no limit means all the way");
        double done = 0.0;
        int steps = 0;
        while (done < 160.0 - 1e-9 && steps < 1000)
        {
            done += std::fmin(floorStepFraction(160.0 - done, 4.0) * (160.0 - done), 160.0 - done);
            steps++;
        }
        CHECK(steps == 40, "step: 160 degrees at 4 degrees a tick takes 40 ticks, took %d", steps);
        std::printf("walk: step fraction checks done\n");
    }

    std::printf(failures ? "\n%d FAILURES\n" : "\nall checks passed\n", failures);
    return failures ? 1 : 0;
}
