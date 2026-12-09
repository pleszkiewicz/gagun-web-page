# Orbit.al

Orbit.al is a local Gravity game at `/orbital` in Games. Its wordmark is **ORBIT.AL**, with the coloured dot after T. Wide screens support two, three, or four players sharing **Space**. Narrow screens and devices with a coarse primary pointer use a two-player portrait layout with touch controls. The interface follows the site's English locale.

## Controls and match rules

On a wide screen, choose **2**, **3**, or **4** players using the buttons or number keys. On a phone, the game selects two players. Space or **Start match** starts a three-second countdown. Starting the match does not fire a shot, even if Space stays held down.

During a turn, the active cannon sweeps automatically within the saved angular range, with ±83° as the default. The debug lab can adjust this limit from 0° to 90° per side. A fresh press of Space fires for that player. The **Fire** button sits directly below **Players** and performs the same action. On a phone, tapping the arena also fires. Holding Space never repeats a shot, and presses or taps during flight, growth, or handoff are discarded. The active player's row and cannon identify whose turn it is.

Every round begins with a neutral orb at the centre, with radius 22 and three hit points. It intercepts a direct opening shot toward the opposite cannon. New rounds and rematches restore it.

Shots bounce off force fields and stationary orbs, slow down, and curve toward stationary orbs. Larger orbs bend the trajectory more strongly at the same distance. Attraction changes only the direction of motion. Drag slows the shot independently, and impacts also reduce its speed. Attraction weakens as the shot slows and reaches zero at rest. A stopped shot grows until it touches the nearest force field or orb. Each orb starts with three hit points. A separate impact removes one hit point. An orb disappears at zero. Colours identify who created an orb, but every orb is a shared obstacle.

The active player's glowing force field is lethal to their returning shot. The other three fields reflect shots and keep them out of the protected territories. Orbs cannot grow across any field. Cannon bodies and barrels remain entirely behind their fields at every aiming angle. If an orb blocks the launch angle at the field, firing eliminates that player. An orb touching a field can block a direct shot while leaving an angled shot open.

After the shot and growth finish, the next surviving player takes a turn. Eliminated players remain out for the round. The last survivor earns one round win, and the first player with three round wins wins the match. Space advances from results to the next round or a new match.

## Fixed rectangular field

The desktop world measures 1000 × 760 units for every player count. The mobile world measures 760 × 1000 units. The outer frame is 36 units inside its edges, with force fields a further 52 units inward. Those boundaries remain fixed during a match, including after eliminations. The portrait field gives the phone layout more usable height. Orb numbers keep a readable minimum size as the drawing scales down.

Crossing into the narrow-screen layout returns to a two-player lobby. Returning to a wide screen restores the saved desktop player count. Resizing within the same layout, including rotating a phone with a coarse primary pointer, rescales the drawing without restarting play. The phone layout stacks Players and Fire below the arena in portrait orientation and beside it in landscape orientation.

Cannons sit 34 units behind their fields. Their bodies have radius 18, and their barrels reach 28 units from the pivot. These dimensions keep the whole cannon in its protected territory throughout its sweep. The shot enters the shared area where the cannon's firing ray crosses its field. The launch checks that short path so a shot cannot appear beyond a blocking orb. Near-parallel directions can miss the rectangle. These directions do not create a shot or eliminate the player; regular play waits for an angle that enters the field. At exactly 90°, the firing ray is parallel to the field.

In the first desktop round, P1 starts at the bottom, P2 at the top, P3 at the right, and P4 at the left. Unused stations are absent. Each subsequent desktop round rotates all stations by 90 degrees. On phones, P1 stays at the bottom and P2 at the top throughout rounds and rematches. Both layouts advance the starting player each round.

## Debug physics lab

Open `/orbital?mode=debug` for a separate physics lab. Click or touch the arena to aim the cannon toward that position. Dragging with the mouse button or finger held down updates the direction. Aiming clears existing shots and starts a new attempt immediately. The actual angle appears beside **Physics lab**, and the angular-range setting limits aiming on both sides of straight ahead.

The cannon repeats the selected shot every second through three fixed orbs of radii 70, 100, and 55. Multiple shots can be in flight. Full trajectory lines make the bending visible. Returning shots do not end the session, and the orbs stay in place without damage or growth. Directions that miss the shared field show a message until you aim inside it.

The four sliders stay visible beside the arena, or below it on narrow screens. Changing a value immediately clears existing shots and starts a new test without a dialog or automatic pause. **Pause** freezes the lab, and **Restore defaults** resets the coefficients and angular range. **Back to game** removes the debug parameter. Ordinary play has no settings button or sliders.

| Setting | Range | Default | Effect |
| --- | --- | --- | --- |
| Initial speed | 200–1400 units/s | 900 | Sets the shot's launch speed. |
| Orb attraction | 0–24 | 6.0 | Scales bending toward all orbs. Zero disables attraction. |
| Drag | 0–2 per second | 0.9 | Slows the shot exponentially. Zero disables drag, but impacts still reduce speed. |
| Angular range | 0–90° per side | 83° | Limits mouse/touch aiming in the lab and automatic cannon sweeping in regular matches. Zero locks the cannon straight ahead. |

The attraction slider preserves the radius-squared dependence. At equal centre distance and shot speed, doubling an orb's radius quadruples its contribution before the combined turn limit. Shots still settle after at most seven seconds, including with zero drag. Saved coefficients also apply to regular matches when opening the game.

## Pause and preferences

Escape and the pause button pause or resume the game. Opening the guide or navigation, switching tabs, or losing window focus pauses active play. Closing the guide or navigation requires an explicit resume. Leaving during the initial countdown cancels it and returns to the start screen.

Sound, player count, flight settings, and angular range are saved locally when storage is available. The mouse/touch aiming direction is local to the debug session. Short sound effects use browser audio synthesis after user interaction. There are no external audio or artwork requests. Reduced-motion preferences disable decorative particles, grid distortion, and interface transitions.

When the bundled tuning defaults change, the four saved tuning values reset once on the next visit. Sound and player preferences stay unchanged. Subsequent debug adjustments are saved normally until the bundled defaults change again.

## Implementation

- `assets/orbital/engine.js` owns physics, turns, eliminations, round wins, station rotation, and match resets.
- `assets/orbital/renderer.js` draws the Canvas arena, gravity grid, orbs, cannons, trails, and effects.
- `assets/orbital/audio.js` owns sound generation and cleanup.
- `assets/orbital/debug.js` owns the optional physics lab, automatic shots, fixed obstacles, and persistent tuning controls. Each shot uses `createMatch` and the regular physics step, with independent obstacle copies and restored hit points. The renderer draws all active shots and full paths in one scene.
- `pages/orbital.js` owns player selection, shared keyboard input, countdown, pause, results, layout, and page cleanup.
- `pages/orbital.css` styles the game and fits it within the viewport.
- `locales/en.js` contains the interface text and guide.

The engine exposes `createMatch(playerCount, { layout, physics, aimRangeDegrees })`, with `desktop` as the default layout. The `mobile` layout accepts exactly two players. The result contains `state`, `fire()`, `advance(seconds)`, `nextRound()`, `setPhysics(values)`, `setAimRange(degrees)`, and `drainEvents()`. `physics` accepts `launchSpeed`, `gravityTurnRate`, and `drag`. `physicsControls` defines their bounds, steps, and defaults. `aimRangeControl` defines the 0–90° range and default. `setPhysics` updates selected settings for future shots. Each shot retains an immutable settings object. Rounds and rematches preserve the settings.

`state.arena` defines the world dimensions and territory bounds for collisions, growth, drawing, and responsive sizing. `getLaunch(player, aimAngle, arena)` gives the engine and renderer the same shot entry point, or `null` for directions that cannot enter the field. The lab exposes `aimAt(x, y)` in arena coordinates and `setAimRange(degrees)`. Its controller converts pointer coordinates from the displayed canvas into arena coordinates. The controller reads match state rather than keeping a second copy of scores or turns. The static deployment workflow discovers the registered page and generates its route automatically.

Physics uses a fixed 1/120-second step, swept collision detection, softened attraction, drag, and damped reflections. Each orb contributes a signed turn rate proportional to its radius squared, with inverse-square distance falloff and a 32-unit softening distance. The combined rate is capped at 3 radians per second, then multiplied by `min(1, speed / launchSpeed)`. Rotating the velocity by this angle preserves its magnitude. Exponential drag is applied separately, so attraction cannot speed up or slow down a shot. Slow shots turn more gently, and stationary shots stay still. Shots settle after at most seven seconds of simulation time. These values are tuning choices for this adaptation. A contact must separate before another impact on the same orb removes a hit point.

## Verification

Run `node --test tests/orbital.test.cjs` for lab physics matching the game, aimed repeat shots, 0–90° angular limits, safe rejection of directions outside the field, fixed debug obstacles, bounded shots and trails, immediate coefficient changes, zero attraction and drag, settings retained during flight and round resets, the default ±83° sweep, escape shots beside large orbs, the centre obstacle, protected cannons, force-field collisions and growth, radius-dependent bending, unchanged speed under attraction, shared-fire behaviour, line eliminations, refresh-rate independence, complete matches, and route registration.

Serve the repository over HTTP and open `tests/orbital-ui-check.html`. **Run UI regression check** exercises the real controller and engine with a controlled clock. It checks the debug URL flag, mouse and touch aiming, dragging, angular limits and angle readouts, blocked-direction feedback, persistent sliders, automatic shots, immediate restarts, defaults, saved coefficients and angular range used by regular matches, manual lab pause and resume, all desktop player counts, the two-player touch layout, shared Space input, arena taps, held-key rejection, guide, focus loss, navigation, turn changes, three-round victories, rematches, score updates, layout changes, saved desktop preferences, and cleanup. The drawing and audio are replaced during this check; visual checks use the actual game page.

The full repository checks are `node --test tests/*.test.cjs` and `python3 -B -m unittest discover -s tests -p 'test_*.py'`.

The [desktop screenshot](game.jpg) and [phone screenshot](mobile.jpg) show the shared field during a turn. The phone layout supports touch input and has no desktop-only availability gate. The in-app preview rejected native full-screen requests.

## Original game and adaptation choices

Bitforge's Orbital dates to 2009. Its [official teaser](https://www.youtube.com/watch?v=vNqVvIbroRA) was published on 13 August 2009. The [developer's App Store description](https://apps.apple.com/za/app/orbital/id324012853) documents expanding orbs, three hits, the death line, and single-player and two-player modes. The [2009 browser version's instructions](https://www.newgrounds.com/portal/view/517022) describe gravity fields. A [first-hand review](https://www.windowscentral.com/orbital-review) describes automatic aiming and alternating multiplayer shots.

The shared Space key, three-player and four-player rules, fixed rectangular field, station rotation, first-to-three scoring, blocked-launch rule, and physics constants are explicit choices for this browser adaptation. The centre obstacle, protected territories, and weaker attraction at lower speeds follow the requested corrections to the first implementation. This version includes only local multiplayer Gravity.
