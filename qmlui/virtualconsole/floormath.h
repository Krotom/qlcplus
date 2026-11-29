/*
  Q Light Controller Plus
  floormath.h

  Licensed under the Apache License, Version 2.0 (the "License");
  you may not use this file except in compliance with the License.
  You may obtain a copy of the License at

      http://www.apache.org/licenses/LICENSE-2.0.txt

  Unless required by applicable law or agreed to in writing, software
  distributed under the License is distributed on an "AS IS" BASIS,
  WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
  See the License for the specific language governing permissions and
  limitations under the License.
*/

#ifndef FLOORMATH_H
#define FLOORMATH_H

#include <cmath>
#include <vector>

/**
 * Picking the Pan / Tilt pair of a moving head for the XY pad's floor control.
 *
 * A head that can pan more than half a turn and tilt past the vertical reaches
 * every direction in several ways. With the tilt measured as a travel position
 * (0 .. maxTilt, the middle being the reference axis, usually straight down):
 *
 *   (pan + 360 k, tilt)                   the head turned k whole turns further
 *   (pan + 180 + 360 k, maxTilt - tilt)   the head tipped over the vertical
 *
 * All of them point the beam at the same spot. This picks the one that is
 * inside the travel of both axes, needs the least movement from where the head
 * is now, and keeps away from the end stops when it can. When the target moves
 * across the point right below the head, the head tilts through the vertical
 * instead of spinning its pan by half a turn.
 */
struct FloorAim
{
    double pan;     // degrees of pan travel, 0 .. maxPan
    double tilt;    // degrees of tilt travel, 0 .. maxTilt
    bool tipped;    // true when the head is tipped over the vertical (the 180 degree solution)
};

/** With allowTip false only the whole-turn solutions are used (the head never tips over the vertical). */
inline FloorAim chooseFloorAim(double pan, double tilt, double maxPan, double maxTilt,
                               double refPan, double refTilt, bool allowTip = true)
{
    FloorAim best = { pan, tilt, false };

    if (maxPan <= 0.0)
        return best;

    const bool canTip = maxTilt > 0.0;
    const double eps = 1e-6;

    // a margin of 3 % of the travel is "close to the end stop"
    const double panMargin = maxPan * 0.03;
    const double tiltMargin = canTip ? maxTilt * 0.03 : 0.0;

    double bestCost = -1.0;
    double base = std::fmod(pan, 180.0);
    if (base < 0.0)
        base += 180.0;
    // the parity of the first candidate, so that tipped / not tipped is kept right after the fmod
    const long firstIndex = long(std::floor(pan / 180.0 + 1e-9));
    const double firstPan = base;

    for (long k = 0; firstPan + 180.0 * double(k) <= maxPan + eps; k++)
    {
        const double candPan = firstPan + 180.0 * double(k);
        const bool tipped = ((firstIndex + k) % 2 + 2) % 2 == 1;

        double candTilt = tilt;
        if (tipped)
        {
            if (!canTip || !allowTip)
                continue;
            candTilt = maxTilt - tilt;
        }

        if (candTilt < -eps || (canTip && candTilt > maxTilt + eps))
            continue;

        double cost = std::fabs(candPan - refPan) / maxPan;
        if (canTip)
            cost += std::fabs(candTilt - refTilt) / maxTilt;

        // stay clear of the end stops (cables, no room to follow the target any further)
        const double panEdge = std::fmin(candPan, maxPan - candPan);
        if (panEdge < panMargin)
            cost += 0.2 * (1.0 - panEdge / panMargin);
        if (canTip)
        {
            const double tiltEdge = std::fmin(candTilt, maxTilt - candTilt);
            if (tiltEdge < tiltMargin)
                cost += 0.2 * (1.0 - tiltEdge / tiltMargin);
        }

        // on a tie, do not tip the head
        if (tipped)
            cost += 0.001;

        if (bestCost < 0.0 || cost < bestCost)
        {
            bestCost = cost;
            best.pan = candPan;
            best.tilt = candTilt;
            best.tipped = tipped;
        }
    }

    return best;
}

/**
 * Walking the target along a straight line on the floor.
 *
 * Pan and tilt of a head move on their own, one axis faster than the other. A target that jumps (a fast drag, a
 * click far away) makes the beam run a curve to the new spot, and close to the point below a head it makes the beam
 * swing around it. Moving the aiming point along the floor line in steps small enough for the heads to follow keeps
 * the beam on that line. The steps are sized so that no axis has to move more than maxDegrees.
 *
 * moveFraction: of the way from the current to the wanted point, the part that may be done in one step, given how many
 * degrees the farthest axis would have to move for the whole way (neededDegrees). 1 = all the way.
 */
inline double floorStepFraction(double neededDegrees, double maxDegrees)
{
    if (maxDegrees <= 0.0 || neededDegrees <= maxDegrees)
        return 1.0;
    return maxDegrees / neededDegrees;
}

/**
 * Keep-out zones on the stage floor: rectangles in metres (x0 <= x1, z0 <= z1) that the aiming point must not enter.
 */
struct FloorZone
{
    double x0, z0, x1, z1;
};

inline bool floorZoneContains(const FloorZone &zone, double x, double z)
{
    return x >= zone.x0 && x <= zone.x1 && z >= zone.z0 && z <= zone.z1;
}

inline bool floorInAnyZone(const std::vector<FloorZone> &zones, double x, double z)
{
    for (const FloorZone &zone : zones)
    {
        if (floorZoneContains(zone, x, z))
            return true;
    }
    return false;
}

/**
 * Moves (x, z) to the nearest point outside every zone and inside [minX, maxX] x [minZ, maxZ].
 * Returns false, leaving the point alone, when there is no such point (the zones cover the whole area).
 */
inline bool moveOutsideFloorZones(const std::vector<FloorZone> &zones, double minX, double minZ, double maxX, double maxZ,
                                  double &x, double &z)
{
    if (!floorInAnyZone(zones, x, z))
        return true;

    const double eps = 1e-3; // just outside the edge
    bool found = false;
    double bestX = x, bestZ = z, bestDist = 0.0;

    auto consider = [&](double cx, double cz)
    {
        if (cx < minX || cx > maxX || cz < minZ || cz > maxZ || floorInAnyZone(zones, cx, cz))
            return;

        const double dist = (cx - x) * (cx - x) + (cz - z) * (cz - z);
        if (!found || dist < bestDist)
        {
            found = true;
            bestDist = dist;
            bestX = cx;
            bestZ = cz;
        }
    };

    for (const FloorZone &zone : zones)
    {
        // straight out through each of the four edges, and the four corners (for zones that touch each other)
        consider(zone.x0 - eps, z);
        consider(zone.x1 + eps, z);
        consider(x, zone.z0 - eps);
        consider(x, zone.z1 + eps);
        consider(zone.x0 - eps, zone.z0 - eps);
        consider(zone.x0 - eps, zone.z1 + eps);
        consider(zone.x1 + eps, zone.z0 - eps);
        consider(zone.x1 + eps, zone.z1 + eps);
    }

    if (!found)
        return false;

    x = bestX;
    z = bestZ;
    return true;
}

#endif // FLOORMATH_H
